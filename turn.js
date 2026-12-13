// After BB checks, BTN may check through showdown or shove. No further betting.
// Each compatible pair is equally likely before observing a shove.
function createRunoutModel(street) {
  const base = typeof module === 'undefined' ? Drill : require('./drill')
  const { evaluate: score, DECK: deck } =
    typeof module === 'undefined' ? { evaluate, DECK } : require('./engine')
  const flop = street === 'flop'
  const model = street + '-lp-1', boardSize = flop ? 3 : 4
  const boards = flop ? 990 : 44, ranks = [...'AKQJT98765432']
  const pots = [8, 12, 16, 20, 24, 32], sizes = [0.5, 0.75, 1, 1.5]
  const hasIndex = q => Number.isInteger(q?.index) && q.index >= 0 && q.index < 6
  function supported(q) {
    return q?.model === model && ['bet', 'call'].includes(q.role) &&
      pots.includes(q.pot) && Number.isFinite(q.bet) && sizes.includes(q.bet / q.pot) &&
      Array.isArray(q.board) && q.board.length === boardSize &&
      [q.btn, q.bb].every(range => {
        if (!Array.isArray(range) || range.length !== 6 ||
            !range.every(h => Array.isArray(h) && h.length === 2)) return false
        const cards = [...q.board, ...range.flat()]
        return new Set(cards).size === boardSize + 12 && cards.every(c => deck.includes(c))
      })
  }

  // Score each holding once per unordered completion. Cards from other
  // hypothetical holdings are live unless they belong to this particular pair.
  // Keep only the last deal, since grading and the feedback share its runouts.
  let last
  function runouts(q) {
    if (!supported(q)) throw Error('不符合公共牌模型')
    const key = JSON.stringify([q.board, q.btn, q.bb])
    if (last?.key === key) return last
    const cards = deck.filter(c => !q.board.includes(c))
    const tails = flop
      ? cards.flatMap((a, i) => cards.slice(i + 1).map(b => [a, b]))
      : cards.map(c => [c])
    const values = h => tails.map(t => t.some(c => h.includes(c)) ? null : score([...q.board, ...h, ...t]))
    const btn = q.btn.map(values), bb = q.bb.map(values)
    const pairs = btn.map((a, i) => bb.map((b, j) => {
      if (q.btn[i].some(c => q.bb[j].includes(c))) return null
      return a.map((v, k) => v == null || b[k] == null ? null : v === b[k] ? 0.5 : +(v > b[k]))
    }))
    last = { key, tails, pairs }
    return last
  }
  function analyze(q) {
    const { pairs } = runouts(q)
    const W = pairs.map(row => row.map(pair => {
      if (!pair) return null
      const legal = pair.filter(v => v != null)
      if (legal.length !== boards) throw Error('公共牌組合數不符')
      return legal.reduce((sum, v) => sum + v, 0) / boards
    }))
    return { ...base.solve(W, q.bet / q.pot), W }
  }
  function deal(mode = 'mix', rng = Math.random, ratio) {
    if (ratio !== undefined && !sizes.includes(ratio)) throw Error('不支援的下注尺度')
    const pick = a => a[Math.floor(rng() * a.length)]
    const role = mode === 'mix' ? pick(['bet', 'call']) : mode
    if (!['bet', 'call'].includes(role)) throw Error('不支援的位置')
    for (let attempt = 0; attempt < 50; attempt++) {
      const cards = deck.slice()
      const draw = () => cards.splice(Math.floor(rng() * cards.length), 1)[0]
      const board = Array.from({ length: boardSize }, draw)
      const btn = Array.from({ length: 6 }, () => [draw(), draw()])
      const bb = Array.from({ length: 6 }, (_, i) => [i < 2 ? btn[i][0] : draw(), draw()])
      const pot = pick(pots), bet = pot * (ratio ?? pick(sizes))
      const q = { model, board, btn, bb, role, pot, bet }
      if (role === 'bet') return { ...q, index: Math.floor(rng() * 6) }
      const reached = analyze(q).defend.flatMap((v, i) => v ? [i] : [])
      if (reached.length) return { ...q, index: pick(reached) }
    }
    throw Error('無法產生防守題，請再試一次')
  }

  // Condition on hero's cards and the action already observed. For a check
  // back, all compatible BB hands reach showdown. For BB, weight by BTN shoves.
  function riverBreakdown(q) {
    if (!hasIndex(q)) return []
    const attack = q.role === 'bet'
    const { tails, pairs } = runouts(q)
    const strategy = attack ? null : analyze(q).x
    const bins = Object.fromEntries(ranks.map(rank => [rank, { mass: 0, share: 0 }]))
    let mass = 0
    for (let i = 0; i < 6; i++) {
      const pair = attack ? pairs[q.index][i] : pairs[i][q.index]
      const weight = attack ? 1 : strategy[i]
      if (!pair || !weight) continue
      mass += weight
      pair.forEach((w, k) => {
        if (w == null) return
        // On the flop each card in the pair is equally likely to come first.
        for (const card of tails[k]) {
          const bin = bins[card[0]]
          bin.mass += weight
          bin.share += weight * (attack ? w : 1 - w)
        }
      })
    }
    if (mass <= 1e-9) return []
    return ranks.map(rank => ({
      rank,
      probability: bins[rank].mass / (boards * (5 - boardSize) * mass),
      equity: bins[rank].mass ? bins[rank].share / bins[rank].mass : null,
    }))
  }
  function grade(q, choice) {
    const attack = q?.role === 'bet'
    const row = {
      q, choice, at: Date.now(), hero: (attack ? q?.btn : q?.bb)?.[q?.index],
      action: (attack ? ['check', 'shove'] : ['fold', 'call'])[choice],
      position: attack ? 'BTN' : 'BB', street, boardsPerPair: boards,
      additionalBB: choice ? q?.bet : 0, evaluator: 'best5-v2',
      checkEquity: null, showdownEquity: null, foldEquity: null,
    }
    if (!hasIndex(q) || ![0, 1].includes(choice)) return base.unscored(row)
    try {
      const r = analyze(q)
      const values = (attack ? r.attack : r.defend)[q.index]
      const freq = (attack ? r.x : r.y)[q.index]
      if (!values || !values.every(Number.isFinite) || !Number.isFinite(freq))
        return base.unscored(row)
      const ev = values.map(v => v * q.pot)
      const loss = Math.max(...ev) - ev[choice]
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
        ...row, status: 'scored', freq, frequency: choice ? freq : 1 - freq,
        ev, loss: loss < 1e-7 ? 0 : loss, gap: r.gap * q.pot,
        deviationPP: (choice - freq) * 100,
        checkEquity: attack ? values[0] : null,
        showdownEquity: mass > 1e-9 ? share / mass : null,
        foldEquity: attack ? 1 - mass / legal : null,
      }
    } catch {
      return base.unscored(row)
    }
  }
  function valid(row) {
    const q = row?.q
    if (!supported(q) || !hasIndex(q) || ![0, 1].includes(row.choice) ||
        !Number.isFinite(row.at)) return false
    if (row.status === 'unscored') return row.loss === null && row.ev === null
    return row.status === 'scored' &&
      [row.loss, row.freq, row.frequency, row.gap, row.ev?.[0], row.ev?.[1]].every(Number.isFinite) &&
      (q.role === 'bet'
        ? Number.isFinite(row.checkEquity) && Number.isFinite(row.foldEquity) &&
          (row.showdownEquity === null || Number.isFinite(row.showdownEquity))
        : Number.isFinite(row.showdownEquity))
  }
  const own = rows => rows.filter(r => r.q.model === model)
  return {
    deal, analyze, riverBreakdown, grade, valid, restore: row => row,
    remix: base.remix, sizeOf: base.sizeOf,
    weakness: rows => base.weakness(own(rows)),
    reviews: (rows, now) => base.reviews(own(rows), now),
    trend: (rows, period, now, size) => base.trend(rows, period, now, size, model),
    scenarios: (rows, period, now, size) => base.scenarios(rows, period, now, size, model),
  }
}
const Turn = createRunoutModel('turn')
const Flop = createRunoutModel('flop')
if (typeof module !== 'undefined') module.exports = { ...Turn, Flop }
