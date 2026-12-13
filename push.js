// Heads-up, no ante or rake. Each entry in a range is a specific combo.
// Rotate suits globally, so blockers and exact all-in counts are invariant.
const Push = (() => {
  const base = typeof module === 'undefined' ? Drill : require('./drill')
  const data = typeof module === 'undefined' ? PreflopData : require('./equities')
  const model = 'push-lp-1', depths = [5, 8, 12, 20], suits = 'shdc'
  function range(ids, shift) {
    const card = (c) => c[0] + suits[(suits.indexOf(c[1]) + shift) % 4]
    return ids.map(i => {
      const h = data.pool[i]
      return [card(h.slice(0, 2)), card(h.slice(2))]
    })
  }
  function supported(q) {
    return q?.model === model && depths.includes(q.depth) && ['bet', 'call'].includes(q.role) &&
      q.pot === 1.5 && q.bet === q.depth - 0.5 && Array.isArray(q.board) && !q.board.length &&
      [0, 1, 2, 3].includes(q.shift) && ['btn', 'bb'].every(seat => {
        const ids = q.ids?.[seat]
        return Array.isArray(ids) && ids.length === 6 && new Set(ids).size === 6 &&
          ids.every(i => Number.isInteger(i) && i >= 0 && i < data.pool.length) &&
          JSON.stringify(q[seat]) === JSON.stringify(range(ids, q.shift))
      })
  }
  function analyze(q) {
    if (!supported(q)) throw Error('不符合翻前模型')
    const W = q.ids.btn.map(i => q.ids.bb.map(j => {
      const cell = data.matrix[i][j]
      if (!cell) return null
      const [wins, ties] = cell
      return (wins + ties / 2) / data.boards
    }))
    return { ...base.solve(W, 0, q.depth), W }
  }
  function deal(mode = 'mix', rng = Math.random, depth) {
    const pick = a => a[Math.floor(rng() * a.length)]
    const role = mode === 'mix' ? pick(['bet', 'call']) : mode
    depth = depth ?? pick(depths)
    function draw() {
      const left = data.pool.map((_, i) => i)
      return Array.from({ length: 6 }, () => left.splice(Math.floor(rng() * left.length), 1)[0])
    }
    for (let tries = 0; tries < 50; tries++) {
      const ids = { btn: draw(), bb: draw() }, shift = pick([0, 1, 2, 3])
      const q = {
        model, role, depth, ids, shift, pot: 1.5, bet: depth - 0.5, board: [],
        btn: range(ids.btn, shift), bb: range(ids.bb, shift),
      }
      if (role === 'bet') return { ...q, index: Math.floor(rng() * 6) }
      const r = analyze(q)
      const reached = r.defend.flatMap((ev, i) => ev ? [i] : [])
      if (reached.length) return { ...q, index: pick(reached) }
    }
    throw Error('無可達的防守題')
  }
  function grade(q, choice) {
    const attack = q.role === 'bet'
    const row = {
      q, choice, at: Date.now(), hero: (attack ? q.btn : q.bb)[q.index],
      action: choice ? (attack ? 'shove' : 'call') : 'fold',
      position: attack ? 'SB' : 'BB', street: 'preflop', blinds: [0.5, 1],
      additionalBB: choice ? q.depth - (attack ? 0.5 : 1) : 0,
      boardsPerPair: data.boards, evaluator: 'best5-v2',
    }
    try {
      const r = analyze(q)
      const ev = (attack ? r.attack : r.defend)[q.index]
      const freq = (attack ? r.x : r.y)[q.index]
      if (!ev || !ev.every(Number.isFinite) || !Number.isFinite(freq)) throw Error('unreachable')
      const loss = Math.max(...ev) - ev[choice]
      // Condition on the visible hand and on reaching showdown. Omit blocked
      // combos before normalizing and avoid inventing equity for zero mass.
      let mass = 0, share = 0, legal = 0
      const strategy = attack ? r.y : r.x
      strategy.forEach((weight, i) => {
        const w = attack ? r.W[q.index][i] : r.W[i][q.index]
        if (w == null) return
        legal++
        mass += weight
        share += weight * (attack ? w : 1 - w)
      })
      return {
        showdownEquity: mass > 1e-9 ? share / mass : null,
        foldEquity: attack ? 1 - mass / legal : null,
        ...row, status: 'scored', freq, frequency: choice ? freq : 1 - freq, ev,
        loss: loss < 1e-7 ? 0 : loss, gap: r.gap, deviationPP: (choice - freq) * 100,
      }
    } catch {
      return base.unscored(row)
    }
  }
  function valid(row) {
    return supported(row?.q) && Number.isInteger(row.q.index) && row.q.index >= 0 &&
      row.q.index < 6 && [0, 1].includes(row.choice) && Number.isFinite(row.at) &&
      (row.status === 'unscored' || (row.status === 'scored' &&
        [row.loss, row.freq, row.frequency, row.gap, row.ev?.[0], row.ev?.[1]].every(Number.isFinite)))
  }
  function remix(q, count) {
    const shift = (q.shift + 1 + count % 3) % 4
    return { ...q, shift, btn: range(q.ids.btn, shift), bb: range(q.ids.bb, shift) }
  }
  return {
    deal, grade, analyze, valid, remix, depths, sizeOf: base.sizeOf,
    weakness: base.weakness, reviews: base.reviews,
    trend: (rows, period, now, size) => base.trend(rows, period, now, size, model),
    scenarios: (rows, period, now, size) => base.scenarios(rows, period, now, size, model),
  }
})()
if (typeof module !== 'undefined') module.exports = Push
