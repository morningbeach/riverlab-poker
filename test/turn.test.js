const test = require('node:test')
const assert = require('node:assert/strict')
const Turn = require('../turn')
const River = require('../drill')
const near = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-7, a + ' vs ' + b)
const ranks = 'AKQJT98765432'
const deck = [...ranks].flatMap(r => [...'cdhs'].map(s => r + s))
function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

// Independent five-card oracle. Sort the rank groups first by multiplicity,
// then by rank, so only the five selected cards can break a tie.
function five(cards) {
  const groups = new Map()
  for (const card of cards) {
    const rank = 14 - ranks.indexOf(card[0])
    groups.set(rank, (groups.get(rank) || 0) + 1)
  }
  const sorted = [...groups.keys()].sort((a, b) => groups.get(b) - groups.get(a) || b - a)
  const pattern = sorted.map(rank => groups.get(rank)).join('')
  const flush = cards.every(card => card[1] === cards[0][1])
  if (sorted.length === 5) {
    const high = sorted[0] - sorted[4] === 4 ? sorted[0] :
      sorted[0] === 14 && sorted[1] === 5 ? 5 : 0
    if (high) return (flush ? 8 : 4) * 16 ** 5 + high
  }
  const category = flush ? 5 : { 41: 7, 32: 6, 311: 3, 221: 2, 2111: 1, 11111: 0 }[pattern]
  return sorted.reduce((v, rank) => v * 16 + rank, category) * 16 ** (5 - sorted.length)
}
function best(seven) {
  let score = 0
  for (let a = 0; a < 6; a++)
    for (let b = a + 1; b < 7; b++)
      score = Math.max(score, five(seven.filter((_, k) => k !== a && k !== b)))
  return score
}

// Every opponent holding removes two additional cards. In particular, the
// marginal probability of a river rank need not be a multiple of 1/46.
function oracle(q, x) {
  const flop = q.board.length === 3
  const live = deck.filter(c => !q.board.includes(c))
  // Count both orders independently for turn-card probabilities.
  const paths = flop ? live.flatMap(a => live.filter(b => a !== b).map(b => [a, b])) : live.map(a => [a])
  let ties = 0
  const runouts = h => {
    const six = [...q.board, ...h]
    const cache = new Map()
    return paths.map(path => {
      if (path.some(c => six.includes(c))) return null
      const key = [...path].sort().join('')
      if (!cache.has(key)) cache.set(key, best([...six, ...path]))
      return cache.get(key)
    })
  }
  const attack = q.btn.map(runouts), defend = q.bb.map(runouts)
  const byRank = Object.fromEntries([...ranks].map(rank => [rank, { mass: 0, share: 0 }]))
  const heroBTN = q.role === 'bet'
  const W = attack.map((lhs, i) => defend.map((rhs, j) => {
    if (new Set([...q.btn[i], ...q.bb[j]]).size !== 4) return null
    let n = 0, total = 0
    for (const [k, [card]] of paths.entries()) {
      if (lhs[k] === null || rhs[k] === null) continue
      const w = lhs[k] === rhs[k] ? 0.5 : Number(lhs[k] > rhs[k])
      if (w === 0.5) ties++
      total += w
      n++
      if (q.index === (heroBTN ? i : j)) {
        const r = byRank[card[0]]
        r.mass += heroBTN ? 1 : x[i]
        r.share += heroBTN ? w : (1 - w) * x[i]
      }
    }
    assert.equal(n, flop ? 1980 : 44)
    return total / n
  }))
  return { W, byRank, ties }
}
function verifyStrategies(q, r, W) {
  const mass = Array(6).fill(0), bbGain = Array(6).fill(0)
  const finalPot = q.pot + 2 * q.bet
  assert.ok([...r.x, ...r.y].every(p => p >= 0 && p <= 1))
  for (let i = 0; i < 6; i++) {
    let check = 0, shove = 0, pairs = 0
    for (let j = 0; j < 6; j++) {
      const w = W[i][j]
      if (w === null) continue
      pairs++
      check += q.pot * w
      shove += (1 - r.y[j]) * q.pot + r.y[j] * (finalPot * w - q.bet)
      bbGain[j] += r.x[i] * (finalPot * (1 - w) - q.bet)
      mass[j] += r.x[i]
    }
    near(r.attack[i][0] * q.pot, check / pairs)
    near(r.attack[i][1] * q.pot, shove / pairs)
    near((1 - r.x[i]) * check + r.x[i] * shove, Math.max(check, shove))
  }
  for (let j = 0; j < 6; j++) {
    near(r.y[j] * bbGain[j], Math.max(0, bbGain[j]))
    if (mass[j] > 1e-9) {
      near(r.defend[j][0], 0)
      near(r.defend[j][1] * q.pot, bbGain[j] / mass[j])
    } else assert.equal(r.defend[j], null)
  }
}
function verifyBreakdown(q, row, reference, model = Turn) {
  const breakdown = model.riverBreakdown(q)
  assert.equal(breakdown.map(r => r.rank).join(''), ranks)
  const total = Object.values(reference).reduce((n, r) => n + r.mass, 0)
  let weighted = 0
  for (const { rank, probability, equity } of breakdown) {
    const { mass, share } = reference[rank]
    near(probability, mass / total)
    if (mass > 1e-9) near(equity, share / mass)
    else assert.equal(equity, null)
    weighted += probability * (equity ?? 0)
  }
  near(weighted, q.role === 'bet' ? row.checkEquity : row.showdownEquity)
}

for (const [street, model, size, count] of [['turn', Turn, 4, 32], ['flop', Turn.Flop, 3, 8]]) {
  test(`${street}: best-of-21 oracle checks runouts, best responses and rank effects in ${count} deals`, () => {
    const rng = seeded(20271213)
    for (let n = 0; n < count; n++) {
      const attack = n % 8 < 4
      const ratio = [0.5, 0.75, 1, 1.5][n % 4]
      const q = model.deal(attack ? 'bet' : 'call', rng, ratio)
      assert.equal(q.model, street + '-lp-1')
      assert.equal(q.board.length, size)
      assert.equal(q.bet / q.pot, ratio)
      const r = model.analyze(q), { W, byRank, ties } = oracle(q, r.x)
      if (size === 3) assert.ok(ties > 0)
      assert.deepEqual(r.W, W)
      verifyStrategies(q, r, W)
      const ev = (attack ? r.attack : r.defend)[q.index].map(v => v * q.pot)
      const frequency = (attack ? r.x : r.y)[q.index]
      for (const choice of [0, 1]) {
        const row = model.grade(q, choice)
        assert.equal(row.status, 'scored')
        assert.equal(row.street, street)
        assert.equal(row.boardsPerPair, size === 3 ? 990 : 44)
        assert.equal(row.position, attack ? 'BTN' : 'BB')
        assert.equal(row.action, (attack ? ['check', 'shove'] : ['fold', 'call'])[choice])
        assert.equal(row.additionalBB, choice ? q.bet : 0)
        assert.ok(row.gap >= 0 && row.gap <= 1e-8 * q.pot)
        near(row.ev[0], ev[0])
        near(row.ev[1], ev[1])
        near(row.loss, Math.max(...ev) - ev[choice])
        near(row.frequency, choice ? frequency : 1 - frequency)
        near(row.deviationPP, (choice - frequency) * 100)
        if (attack) {
          const calls = r.y.filter((_, j) => W[q.index][j] !== null)
          near(row.foldEquity, 1 - calls.reduce((a, b) => a + b, 0) / calls.length)
          near(row.checkEquity * q.pot, ev[0])
          if (1 - row.foldEquity < 1e-9) assert.equal(row.showdownEquity, null)
        }
        const fold = attack ? row.foldEquity : 0
        if (row.showdownEquity === null) near(ev[1], q.pot)
        else near(ev[1], fold * q.pot + (1 - fold) * ((q.pot + 2 * q.bet) * row.showdownEquity - q.bet))
        if (choice === 1) verifyBreakdown(q, row, byRank, model)
      }
    }
  })
}

const pairs = codes => codes.split(' ').map(h => [h.slice(0, 2), h.slice(2)])
const quads = {
  board: ['Ac', 'As', 'Ah', 'Ad'], model: 'turn-lp-1', role: 'bet', index: 0, pot: 12, bet: 12,
  btn: pairs('Kd2d Kh2h Ks2s Kc2c Qh3h Qs3s'),
  bb: pairs('Kh3s Qd3c Kd4d Jh7c Jd7h Th8s'),
}
test('turn: shared kings always chop on four aces, three live kings rescue a queen, blocked pairs never count', () => {
  const r = Turn.analyze(quads)
  near(r.W[0][0], 0.5)
  near(r.W[0][1], (41 + 3 / 2) / 44)
  assert.equal(r.W[0][2], null)
  const ace = Turn.riverBreakdown(quads).find(a => a.rank === 'A')
  assert.equal(ace.probability, 0)
  assert.equal(ace.equity, null)
  verifyBreakdown(quads, Turn.grade(quads, 0), oracle(quads, r.x).byRank)
})

const low = pairs('2d3d 2h3h 2s3s 2c3c 4c4h 4s4d')
const high = pairs('KdJd KhJh KsJs KcJc QsQh QcQd')
test('turn: unreachable defense and unsupported inputs never get a score', () => {
  const q = { ...quads, role: 'call', btn: low, bb: high }
  assert.equal(Turn.analyze(q).defend[0], null)
  assert.deepEqual(Turn.riverBreakdown(q), [])
  for (const hand of [q, { ...quads, bet: 24 }, { ...quads, board: ['Ac', 'As', 'Ah', 'Kd'] }]) {
    const row = Turn.grade(hand, 1)
    assert.equal(row.status, 'unscored')
    for (const key of ['ev', 'loss', 'gap', 'frequency', 'freq', 'deviationPP']) assert.equal(row[key], null)
  }
  assert.ok(Turn.valid(Turn.grade(q, 1)))
  assert.throws(() => Turn.deal('bet', seeded(24), 2))
})

test('turn: no calls means full pot, undefined called equity, and only the missed check is due', () => {
  const q = { ...quads, btn: high, bb: low }
  const missed = Turn.grade(q, 0), day = 86400000
  near(missed.foldEquity, 1)
  assert.equal(missed.showdownEquity, null)
  near(missed.ev[1], q.pot)
  near(missed.loss, q.pot * 3 / 88)
  const river = { ...missed, q: { ...q, model: 'river-lp-1' }, loss: 100 }
  const rows = [river, { ...missed, retry: true }, missed]
  near(Turn.weakness(rows).loss, missed.loss)
  const due = Turn.reviews(rows, missed.at + day).due
  assert.equal(due.length, 1)
  const retry = Turn.grade(Turn.remix(due[0].q, 0), 1)
  const done = { ...retry, retry: true, at: missed.at + day, reviewKey: due[0].key }
  const next = Turn.reviews([done, ...rows], done.at)
  assert.equal(next.passed, 1)
  assert.equal(next.next, done.at + 3 * day)
})

test('turn: saved decisions survive JSON, suit remix preserves payoffs and trend samples stay separate', () => {
  const rng = seeded(401)
  const q = Turn.deal('call', rng, 0.75), before = structuredClone(q)
  const row = Turn.grade(q, 1), restored = JSON.parse(JSON.stringify(row))
  assert.ok(Turn.valid(restored))
  assert.deepEqual(Turn.restore(restored), row)
  assert.ok(!River.valid(row))
  const river = River.grade(River.deal('call', rng, 0.75), 1)
  assert.ok(!Turn.valid(river))
  const rows = [river, { ...row, retry: true }, { ...row, status: 'unscored' }, row]
  const now = Math.max(river.at, row.at)
  assert.equal(Turn.trend(rows, 7, now).current.n, 1)
  assert.equal(Turn.scenarios(rows, 7, now, 0.75)[0].current.n, 1)
  assert.equal(River.trend(rows, 7, now).current.n, 1)
  for (let i = 0; i < 3; i++) {
    const remix = Turn.remix(q, i)
    assert.notDeepEqual(remix.board, q.board)
    assert.deepEqual(Turn.analyze(remix), Turn.analyze(q))
    assert.ok(Turn.valid(Turn.grade(remix, 0)))
  }
  assert.deepEqual(q, before)
})

test('flop: incompatible deals stay unscored and reviews never mix streets', () => {
  const F = Turn.Flop, rng = seeded(124)
  const q = F.deal('bet', rng), row = F.grade(q, 1)
  const turn = Turn.grade(Turn.deal('bet', rng), 1)
  assert.ok(F.valid(JSON.parse(JSON.stringify(row))))
  assert.equal(Turn.valid(row), false)
  assert.equal(F.valid(turn), false)
  assert.equal(F.trend([row, turn, { ...row, retry: true }]).current.n, 1)
  assert.deepEqual(F.grade(F.remix(q, 1), 1).ev, row.ev)
  for (const invalid of [turn.q, { ...q, board: q.board.slice(1) }, { ...q, index: 6 }, { ...q, bet: 0 }]) {
    const r = F.grade(invalid, 0)
    assert.equal(r.status, 'unscored')
    assert.equal(r.loss, null)
  }
})

test('flop: identical offsuit ranks chop, blocked hands vanish and only one royal beats quad aces', () => {
  const F = Turn.Flop
  const q = {
    board: ['Ac', 'As', 'Ad'], model: 'flop-lp-1', role: 'bet', index: 1, pot: 12, bet: 12,
    btn: pairs('KdQc AhQh KhQd KsJc JsTh JdTc'),
    bb: pairs('KhQd Kd3d 2s8s 4h4s JhTh QsKs'),
  }
  const result = F.analyze(q), reference = oracle(q, result.x)
  assert.deepEqual(result.W, reference.W)
  // KdQc vs KhQd cannot make a flush on this rainbow board, so every runout chops.
  near(result.W[0][0], 0.5)
  assert.equal(result.W[0][1], null) // shared Kd
  assert.equal(result.W[2][0], null) // both cards shared
  // Against QsKs, AhQh loses only to Js + Ts, in either order.
  near(result.W[1][5], 989 / 990)
  const bins = F.riverBreakdown(q)
  const ace = bins.find(b => b.rank === 'A')
  assert.equal(ace.probability, 0)
  assert.equal(ace.equity, null)
  // Three of the six possible BB holdings remove a king.
  near(bins.find(b => b.rank === 'K').probability, (4 - 3 / 6) / 45)
  verifyBreakdown(q, F.grade(q, 0), reference.byRank, F)
})

test('flop: independently solve mixed shove and call frequencies from indifference', () => {
  const F = Turn.Flop
  const q = {
    board: ['7s', 'Jh', 'Jd'], model: 'flop-lp-1', role: 'bet', index: 1, pot: 16, bet: 8,
    btn: pairs('6s8d Ts5s 6cKh 5h8c QhQc 9dAc'),
    bb: pairs('6s8h Ts7c 2dKd 9sTd 4cJs 3d5d'),
  }
  const { W } = oracle(q) // BTN checks through against the entire compatible range.
  // In pot units a half-pot shove gives BB 2(1 - equityBTN) - 0.5 by calling.
  const gain = (i, j) => 1.5 - 2 * W[i][j]
  // BTN shoves QQ and A9. Mix Ts5s just enough for BB's Kd2d to break even.
  const shove = -(gain(4, 2) + gain(5, 2)) / gain(1, 2)
  // Against Ts5s, BB always calls Td9s and Js4c. Ts7c is blocked.
  // Mix Kd2d so BTN's gains from folds equal BB's gains from calls.
  const allFoldGain = W[1].reduce((s, w) => s + (w === null ? 0 : 1 - w), 0)
  const call = (allFoldGain - gain(1, 3) - gain(1, 4)) / gain(1, 2)
  const result = F.analyze(q)
  verifyStrategies(q, result, W)
  for (const [role, index, freq] of [['bet', 1, shove], ['call', 2, call]]) {
    assert.ok(freq > 0 && freq < 1)
    for (const choice of [0, 1]) {
      const row = F.grade({ ...q, role, index }, choice)
      near(row.freq, freq)
      near(row.frequency, choice ? freq : 1 - freq)
      near(row.deviationPP, 100 * (choice - freq))
      near(row.ev[0], row.ev[1])
      assert.equal(row.loss, 0)
      if (role === 'call') near(row.showdownEquity, 0.25)
    }
  }
})

test('flop: absent calls give the entire pot, absent shoves leave no defense to grade', () => {
  const F = Turn.Flop
  const q = {
    board: ['Ac', 'As', 'Ad'], model: 'flop-lp-1', role: 'bet', index: 0, pot: 12, bet: 12,
    btn: pairs('KdQc KcQs KhQd KsQh JsTh JdTc'),
    bb: pairs('2d3c 2c3s 2h3d 2s3h 4d5c 4s5h'),
  }
  const check = F.grade(q, 0)
  near(check.foldEquity, 1)
  assert.equal(check.showdownEquity, null)
  near(check.ev[1], q.pot)
  assert.ok(check.loss > 0)
  near(check.loss, q.pot * (1 - check.checkEquity))
  const defense = { ...q, role: 'call', btn: q.bb, bb: q.btn }
  assert.equal(F.analyze(defense).defend[0], null)
  assert.deepEqual(F.riverBreakdown(defense), [])
  const unreachable = F.grade(defense, 1)
  assert.equal(unreachable.status, 'unscored')
  assert.equal(unreachable.ev, null)
  assert.equal(unreachable.loss, null)
})
