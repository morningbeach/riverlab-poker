// Reuse the trend view's definition of a scored first attempt. All journals
// come from the trainers, newest first, after restoring legacy grades.
const CoachPlan = (() => {
  const { eligible } = typeof module === 'undefined' ? StreetComparison : require('./comparison')
  const streets = ['river', 'turn', 'flop', 'push']
  const focus = {
    river: {
      call: '先算跟注成本占跟注後總底池的比例，再估對上全下範圍的權益。',
      bet: '過牌能贏哪些牌？全下時，哪些較差的牌會跟注、較好的牌會棄牌？',
    },
    turn: {
      call: '哪些河牌能讓你反超？把平手也算進權益，再和跟注門檻比較。',
      bet: '哪些河牌會改變勝負？現在全下，能讓哪些有機會反超的牌棄牌？',
    },
    flop: {
      call: '還有兩張牌要發。估算對上全下範圍的權益，留意可能同時幫到對手的補牌。',
      bet: '比較過牌看完兩張牌的價值，與全下讓對手棄牌或跟注的結果。',
    },
    push: {
      call: '扣掉已下的大盲，算出還要補多少，再估對上小盲全下範圍的權益。',
      bet: '先算全下還要投入多少，再估大盲的棄牌機會和被跟注時的權益。',
    },
  }
  const ratioOf = (q) => q.model === 'push-lp-1' ? q.depth : q.bet / q.pot
  const key = (street, role, ratio) => street + '/' + role + '/' + ratio

  function metrics(rows) {
    const n = rows.length
    let loss = 0, relative = 0, delta = 0, clean = 0
    for (const row of rows) {
      loss += row.loss
      relative += 100 * row.loss / row.q.pot
      delta += 100 * (row.choice - row.freq)
      if (row.loss === 0) clean++
    }
    return { n, loss: n ? loss / n : null, relative: n ? relative / n : null, delta: n ? delta / n : null, clean }
  }

  // A session has one fixed spot. Never pool another role, model or size
  // with the first valid answer, even if a caller mixes its input.
  function score(rows, now = Date.now()) {
    const valid = []
    let spot
    for (const row of Array.isArray(rows) ? rows : []) {
      const street = streets.find(s => row?.q?.model === s + '-lp-1')
      if (!street || !eligible(row, street, null, now)) continue
      const id = key(street, row.q.role, ratioOf(row.q))
      if (!spot) spot = id
      if (spot === id) valid.push(row)
    }
    return metrics(valid)
  }

  function history(journals, now) {
    const today = new Date(now)
    if (!Number.isFinite(now) || !Number.isFinite(today.getTime())) throw RangeError('Invalid date')
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29).getTime()
    const groups = new Map()
    for (const street of streets) {
      const rows = journals?.[street]
      if (!Array.isArray(rows)) continue
      for (const row of rows) {
        if (!eligible(row, street, from, now)) continue
        const id = key(street, row.q.role, ratioOf(row.q))
        if (!groups.has(id)) groups.set(id, [])
        const group = groups.get(id)
        if (group.length < 20) group.push(row)
      }
    }
    return groups
  }

  function baseline(journals, { street, role, ratio }, now = Date.now()) {
    return metrics(history(journals, now).get(key(street, role, ratio)) || [])
  }

  function lessonAnswer(row, street, now) {
    if (row.mode !== 'coach' || typeof row.blind !== 'boolean' ||
        !Number.isFinite(row.at) || !Number.isFinite(new Date(row.at).getTime()) ||
        !Number.isInteger(row.coachIndex) || row.coachIndex < 0 || row.coachIndex > 4) return false
    if (row.status !== 'unscored') return eligible(row, street, null, now)
    // Validate the decision and model with the shared predicate. These
    // placeholders are only used for validation, never for the score.
    return row.loss === null && row.ev == null && row.freq == null &&
      eligible({ ...row, status: 'scored', loss: 0, freq: 0 }, street, null, now)
  }

  function timeline(journals, now = Date.now()) {
    const midnight = at => new Date(at).setHours(0, 0, 0, 0)
    const today = midnight(now)
    if (!Number.isFinite(now) || !Number.isFinite(today)) throw RangeError('Invalid date')
    const lessons = new Map(), spots = new Map()
    for (const street of streets) {
      if (!Array.isArray(journals?.[street])) continue
      for (const row of journals[street]) {
        const id = row?.coachId
        if (typeof id !== 'string' || !id.trim()) continue
        const lesson = lessons.get(id)
        if (lesson === null) continue
        // A conflicting row invalidates the entire ID, even when five
        // otherwise valid answers happen to be present.
        if (!lessonAnswer(row, street, now) ||
            (lesson && (lesson.street !== street || lesson.rows[row.coachIndex]))) {
          lessons.set(id, null)
          continue
        }
        const group = lesson || { street, rows: [], count: 0 }
        group.rows[row.coachIndex] = row
        group.count++
        if (!lesson) lessons.set(id, group)
      }
    }
    for (const [id, lesson] of lessons) {
      if (lesson?.count !== 5) continue
      const { street, rows } = lesson
      const { q, blind } = rows[0], role = q.role, ratio = ratioOf(q), at = rows[4].at
      if (rows.some(r => r.blind !== blind || r.q.role !== role || ratioOf(r.q) !== ratio)) continue
      const spot = key(street, role, ratio)
      if (!spots.has(spot)) spots.set(spot, { street, role, ratio, lastAt: at, guided: [], blind: [] })
      const group = spots.get(spot)
      group.lastAt = Math.max(group.lastAt, at)
      const graded = rows.filter(r => r.status !== 'unscored'), missed = [0, 0]
      for (const r of graded) if (r.loss > 0) missed[r.choice]++
      group[blind ? 'blind' : 'guided'].push({ id, at, ...metrics(graded), missed })
    }
    const groups = [...spots.values()].sort((a, b) => b.lastAt - a.lastAt)
    const newest = (a, b) => b.at - a.at
    for (const group of groups) {
      group.guided.sort(newest)
      group.blind.sort(newest)
    }
    // A same-day blind lesson is useful history but cannot verify recall
    // on a later local date. Calendar days may be 23 or 25 hours long.
    const due = groups.filter(({ guided, blind }) => {
      if (!guided.length) return false
      const day = midnight(guided[0].at)
      return day < today && !blind.some(s => s.n > 0 && midnight(s.at) > day)
    }).sort((a, b) => a.guided[0].at - b.guided[0].at)
    return { groups, due }
  }

  function suggest(journals, now = Date.now()) {
    const groups = history(journals, now)
    const spots = []
    for (const [i, size] of [0.5, 0.75, 1, 1.5].entries()) {
      for (const street of streets) {
        const ratio = street === 'push' ? [5, 8, 12, 20][i] : size
        for (const role of ['call', 'bet']) {
          const rows = groups.get(key(street, role, ratio)) || []
          const base = metrics(rows), { n, clean } = base
          const misses = n - clean
          // Count repeated losses, never their BB or % size across models.
          // Discount tiny samples by one five-hand block. Rest a spot after
          // five consecutive clean decisions, even if older losses remain.
          const priority = misses >= 2 && rows.slice(0, 5).some(r => r.loss > 0) ? misses / (n + 5) : 0
          spots.push({ street, role, ratio, base, n, misses, priority, last: rows[0]?.at ?? 0 })
        }
      }
    }
    const repeat = spots.filter(s => s.priority > 0).sort((a, b) => b.priority - a.priority || b.n - a.n)[0]
    const partial = spots.filter(s => s.n > 0 && s.n < 5).sort((a, b) => b.misses - a.misses || b.n - a.n)[0]
    const pick = repeat || partial || spots.sort((a, b) => a.n - b.n || a.last - b.last)[0]
    const { street, role, ratio, base, n, misses } = pick
    let reason
    if (!groups.size) reason = '近 30 天還沒有已評分的首答。先從河牌面對半池全下的 5 手開始，練習底池賠率。'
    else if (repeat) reason = `近 30 天，這個情境最近 ${n} 手首答中有 ${misses} 手出現 EV 損失。再練 5 手，看看損失能否降低。`
    else if (partial) reason = `近 30 天，這個情境只有 ${n} 手首答。先累積更多樣本，再看表現是否穩定。`
    else if (!n) reason = `近 30 天已練過 ${groups.size} 種情境。今天試試還沒練過的這一組。`
    else reason = `近 30 天已練過全部 ${groups.size} 種情境。再練這一組，對照最近 ${n} 手首答。`
    return { street, role, ratio, reason, baseline: base, focus: focus[street][role] }
  }
  return { suggest, baseline, score, timeline, focusFor: ({ street, role }) => focus[street][role] }
})()
if (typeof module !== 'undefined') module.exports = CoachPlan
