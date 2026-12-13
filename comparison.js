// Each trainer supplies its validated, restored journal. This view only needs
// the recorded decision and its score, never private cards or a fresh solve.
const StreetComparison = (() => {
  const streets = ['push', 'flop', 'turn', 'river']
  const depths = [5, 8, 12, 20], sizes = [0.5, 0.75, 1, 1.5]
  const pots = [8, 12, 16, 20, 24, 32]

  function eligible(row, street, from, now) {
    if (!row || row.retry || row.retryOf != null || row.reviewKey != null ||
        row.mode === 'manual' || row.mode === 'delayed') return false
    // Scored river answers have no status field, including restored answers.
    if (row.status !== 'scored' && !(street === 'river' && row.status === undefined)) return false
    const { at, q, choice, freq, loss } = row
    if (!Number.isFinite(at) || (from !== null && at < from) || at > now ||
        q?.model !== street + '-lp-1' || !['bet', 'call'].includes(q.role) ||
        ![0, 1].includes(choice) || !Number.isFinite(freq) || freq < 0 || freq > 1 ||
        !Number.isFinite(loss) || loss < 0 || !Number.isFinite(q.bet) ||
        !Number.isFinite(q.pot) || loss > q.pot + q.bet + 1e-7) return false
    if (street === 'push')
      return q.pot === 1.5 && depths.includes(q.depth) && q.bet === q.depth - 0.5
    return pots.includes(q.pot) && sizes.includes(q.bet / q.pot)
  }

  function summarizeStreet(street, rows, from, now) {
    let n = 0, loss = 0, relative = 0
    const groups = new Map()
    for (const row of Array.isArray(rows) ? rows : []) {
      if (from === null && n === 100) break
      if (!eligible(row, street, from, now)) continue
      const { q, choice, freq } = row
      const role = q.role, ratio = street === 'push' ? q.depth : q.bet / q.pot
      const key = role + ratio
      if (!groups.has(key)) groups.set(key, { role, ratio, n: 0, loss: 0, delta: 0, totalRelative: 0 })
      const spot = groups.get(key)
      // Normalize each decision before aggregation, including BB facing a
      // shove. Its preflop reference pot is the two blinds, still 1.5 BB.
      const percent = 100 * row.loss / q.pot
      n++
      loss += row.loss
      relative += percent
      spot.n++
      spot.loss += row.loss
      spot.delta += 100 * (choice - freq)
      spot.totalRelative += percent
    }
    const spots = [...groups.values()]
    for (const spot of spots) {
      spot.loss /= spot.n
      spot.delta /= spot.n
      spot.relative = spot.totalRelative / spot.n
    }
    spots.sort((a, b) => b.totalRelative - a.totalRelative || b.n - a.n ||
      (a.role === b.role ? a.ratio - b.ratio : a.role === 'bet' ? -1 : 1))
    return { street, n, loss: n ? loss / n : null, relative: n ? relative / n : null, spots }
  }

  function summarize(journals, days = 7, now = Date.now()) {
    if (![0, 7, 30].includes(days)) throw RangeError('Invalid trend period')
    const today = new Date(now)
    if (!Number.isFinite(now) || !Number.isFinite(today.getTime())) throw RangeError('Invalid date')
    // Local calendar midnights can be 23 or 25 hours apart.
    const from = days === 0 ? null : new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1 - days).getTime()
    return streets.map(street => summarizeStreet(street, journals?.[street], from, now))
  }
  return { summarize, eligible }
})()
if (typeof module !== 'undefined') module.exports = StreetComparison
