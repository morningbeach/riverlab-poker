const test = require('node:test'),
  assert = require('node:assert/strict')
const {
  evaluate,
  category,
  equity,
  deal,
  act,
  exercise,
  limits,
  untilHero,
  settle,
  pot,
  DECK,
} = require('../engine')
const split = (s) => s.split(' ')
test('hand classes, wheels, two sets, board ties and kickers', () => {
  const examples = [
    'As Qd Tc 7s 5c 4s 2d',
    'Ac Ah Qs 5c 7h 2c 3d',
    'As Ad Qh Qs Ts 3s 2d',
    'As Ad Ah Kc 7d 5s 8c',
    'Ac 5s 2h 3h 4d 7s 8s',
    'Kh Qh Jh 6h 4h Ac 3d',
    'Ks Kh Kd 7s 7h 7d Qc',
    '8s 8h 8d 8c As 3h 2s',
    'As Ks Qs Js Ts 2h 9h',
  ]
  examples.forEach((s, i) => assert.equal(category(split(s)), i))
  assert.ok(evaluate(split('2h 3s 4c 5s 6s')) > evaluate(split(examples[4])))
  assert.ok(evaluate(split('As Ad Ks Kd Qc 2h 3s')) > evaluate(split('As Ad Ks Kd Jc 2h 3s')))
  assert.equal(equity(['2s', '3h'], split('Ah Kh Qh Jh Th'), 3, 10), 0.25)
})
test('all 2,598,960 five-card combinations have the correct category counts', () => {
  const f = Array(9).fill(0)
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let d = c + 1; d < 51; d++)
          for (let e = d + 1; e < 52; e++) f[category([DECK[a], DECK[b], DECK[c], DECK[d], DECK[e]])]++
  assert.deepEqual(f, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40])
})
test('five independent exercises stop on hero, with no duplicate cards', () => {
  const tables = Array.from({ length: 5 }, (_, i) => exercise(i))
  for (let t of tables) {
    assert.equal(t.turn, 0)
    assert.equal(t.done, false)
    assert.equal(new Set([...t.deck, ...t.board, ...t.p.flatMap((p) => p.hole)]).size, 52)
  }
  assert.equal(pot(tables[0]), 14.5)
  assert.equal(limits(tables[2]).odds, 12 / 44)
  let before = JSON.stringify(tables.slice(1))
  act(tables[0], 'fold')
  untilHero(tables[0])
  assert.equal(JSON.stringify(tables.slice(1)), before)
})
test('short all-ins do not reopen a full raise', () => {
  let t = deal(0)
  act(t, 'raise', 4)
  t.p[4].stack = 5
  act(t, 'raise', 5)
  for (let i = 0; i < 4; i++) act(t, 'call')
  assert.equal(t.turn, 3)
  assert.equal(limits(t).raise, false)
  assert.equal(limits(t).call, 1)
  assert.throws(() => act(t, 'raise', 8))
})
test('main pot, side pot, uncalled excess, and folded money', () => {
  let t = deal(0)
  t.board = split('2s 4d 6c 8h Ts')
  t.p.forEach((p, i) => {
    p.total = [10, 30, 50, 5, 0, 0][i]
    p.stack = 100 - p.total
    p.fold = i > 2
  })
  ;['As Ac', 'Kd Kh', 'Qs Qh'].forEach((s, i) => (t.p[i].hole = split(s)))
  settle(t)
  assert.deepEqual(
    t.p.map((p) => p.win),
    [35, 40, 20, 0, 0, 0],
  )
  assert.deepEqual(t.winners, [0, 1])
})
test('odd chip is awarded clockwise after the button', () => {
  let t = deal(0)
  t.board = split('Ah Kh Qh Jh Th')
  t.p.forEach((p, i) => {
    p.total = [1, 1, 0.5, 0, 0, 0][i]
    p.fold = i > 1
  })
  settle(t)
  assert.equal(t.p[1].win, 1.5)
  assert.equal(t.p[0].win, 1)
})
test('10000 seeded hands: no stalls, duplicate cards or lost chips and identical replays', (ctx) => {
  let seed = 20271213
  const real = Math.random
  ctx.after(() => {
    Math.random = real
  })
  Math.random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const { handFrame } = require('../engine')
  for (let n = 0; n < 10000; n++) {
    const initialSeed = seed
    try {
      let t = deal(0, n + 1, [20, 40, 100, 200][n % 4], n % 6),
        steps = 0
      untilHero(t)
      while (!t.done) {
        assert.ok(++steps < 100)
        assert.equal(t.turn, 0)
        let l = limits(t),
          r = Math.random()
        if (l.raise && r < 0.4) act(t, 'raise', r < 0.15 ? l.max : l.min)
        else act(t, l.call && r > 0.85 ? 'fold' : 'call')
        untilHero(t)
      }
      assert.equal(new Set([...t.deck, ...t.board, ...t.p.flatMap((p) => p.hole)]).size, 52)
      const end = handFrame(t, t.log.length)
      assert.deepEqual(end.p, t.p)
      assert.deepEqual(end.pots, t.pots)
      assert.deepEqual(end.board, t.board)
      assert.ok(t.p.every((p) => p.stack >= 0))
      assert.equal(
        t.p.reduce((s, p) => s + p.stack - p.initial, 0),
        0,
      )
    } catch (e) {
      e.message += ' (hand ' + n + ', seed ' + initialSeed + ')'
      throw e
    }
  }
})
test('retry preserves original cards and actions up to the chosen decision', () => {
  const { replayDecision } = require('../engine')
  const original = exercise(2),
    t = structuredClone(original)
  act(t, 'fold')
  untilHero(t)
  const retry = replayDecision(t, original.log.length, 11)
  assert.deepEqual(retry.board, original.board)
  assert.deepEqual(retry.p, original.p)
  assert.deepEqual(retry.deck, original.deck)
  assert.deepEqual(retry.log, original.log)
  assert.equal(retry.turn, 0)
  assert.equal(retry.num, 11)
})
test('two incomplete all-ins cumulatively reopen action after a full raise increment', () => {
  const t = deal(0)
  act(t, 'raise', 4)
  t.p[4].stack = 5
  t.p[5].stack = 7
  act(t, 'raise', 5)
  act(t, 'raise', 7)
  for (let i = 0; i < 3; i++) act(t, 'call')
  assert.equal(t.turn, 3)
  assert.equal(limits(t).raise, true)
  assert.equal(limits(t).min, 10)
  assert.throws(() => act(t, 'raise', 9))
  act(t, 'raise', 10)
})

test('one pair uses three kickers and trips two, even when lower cards differ', () => {
  for (const board of ['As Ad Kh Qc 8d', 'As Ad Ah Kc 8d']) {
    const five = split(board)
    assert.equal(evaluate([...five, '7c', '6s']), evaluate(five))
    assert.equal(evaluate([...five, '3d', '2s']), evaluate(five))
    assert.ok(evaluate([...five, '9d', '2s']) > evaluate(five))
  }
})
test('seven-card scoring matches the best of all 21 five-card subsets', () => {
  let seed = 20261213
  for (let n = 0; n < 4000; n++) {
    const deck = DECK.slice()
    const seven = Array.from({length: 7}, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return deck.splice(Math.floor(seed * deck.length / 2 ** 32), 1)[0]
    })
    let best = 0
    for (let i = 0; i < 6; i++)
      for (let j = i + 1; j < 7; j++)
        best = Math.max(best, evaluate(seven.filter((_, k) => k !== i && k !== j)))
    assert.equal(evaluate(seven), best, seven.join(' '))
  }
})

test('historical extra-kicker payout is flagged, never rewritten', () => {
  const t = {
    show: true, board: split('As Ad Kh Qc 8d'), btn: 0, net: 5, winners: [0],
    p: [
      { id:0, initial:10, total:5, stack:15, win:10, hole:split('7c 6s') },
      { id:1, initial:10, total:5, stack:5, win:0, hole:split('3d 2s') },
    ],
  }
  const before = structuredClone(t)
  const result = require('../engine').showdownAudit(t)
  assert.equal(result.netBB, 0)
  assert.deepEqual(result.winners, [1,0])
  assert.deepEqual(t, before)
})
