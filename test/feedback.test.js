const test = require('node:test')
const assert = require('node:assert/strict')
const Coach = require('../feedback')
const River = require('../drill'), Push = require('../push'), Turn = require('../turn')

function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}
const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b)
const numbers = s => s.replaceAll('−', '-').match(/-?\d+(?:\.\d+)?/g).map(Number)
const river = {
  model: 'river-lp-1', role: 'bet', pot: 8, bet: 8, index: 0,
  board: ['Ts', 'Js', 'Qs', 'Ks', '2c'],
  btn: [['2h', '3h'], ['4h', '5h'], ['6h', '7h'], ['8h', '9h'], ['Th', 'Jh'], ['Qh', 'Kh']],
  bb: [['2h', '3d'], ['4h', '5d'], ['6d', '7d'], ['8d', '9d'], ['Td', 'Jd'], ['Qd', 'Kd']],
}

test('river excludes blocked combos and compares against positive check-back value', () => {
  const row = River.grade(river, 1)
  // 2h blocks one BB hand. Check wins 2/5 pots, shove wins 2/3
  // uncontested but always loses when called. Break-even is 70%, not 50%.
  near(row.ev[0], 3.2)
  near(row.ev[1], 8 / 3)
  const result = Coach.explain(row)
  assert.match(result.title, /過牌較好/)
  assert.match(result.reason, /棄牌率 66.67%，被跟注時權益 0%/)
  assert.match(result.cue, /70%/)
  assert.match(result.steps[0], /權益 40%/)
  assert.ok(result.steps[3].includes('(3.2 + 8) ÷ (8 + 8) ≈ 70%'))
  assert.equal(result.steps.length, 4)
  assert.deepEqual(Coach.explain(row, River.analyze(river)), result)
  assert.deepEqual(Coach.explain(River.restore({ ...row, evaluator: 'old' })), result)
})

test('reuse supplied range results and cache consecutive river reads without mutating the journal', t => {
  const q = { ...river, bet: 6 }
  const row = River.grade(q, 0), solution = River.analyze(q)
  const elsewhere = [Push, Turn.Flop, Turn].map(model => model.grade(model.deal('bet', rng(17)), 0))
  const solve = t.mock.method(River, 'analyze')
  const used = Coach.explain(row, solution)
  assert.ok(used)
  for (const item of elsewhere) assert.ok(Coach.explain(item))
  assert.equal(solve.mock.callCount(), 0)
  assert.deepEqual(Coach.explain(row), used)
  assert.deepEqual(Coach.explain(structuredClone(row)), used)
  assert.equal(solve.mock.callCount(), 1)
  assert.equal(Coach.explain({ ...row, q: river }), null)
  assert.equal(solve.mock.callCount(), 2)
})

test('defense compares conditional equity against pot odds and distinguishes mixed from pure ties', () => {
  const defend = i => Coach.explain(River.grade({ ...river, role: 'call', index: i }, 1))
  assert.match(defend(0).cue, /混合.*83.33%/)
  assert.match(defend(0).reason, /跟注門檻 33.33%。對全下範圍權益 33.33%，剛好打平/)
  assert.match(defend(1).title, /棄牌較好/)
  assert.match(defend(1).reason, /還差 33.33 個百分點/)
  assert.match(defend(1).steps[2], /−8 BB/)
  assert.match(defend(2).title, /等值/)
  assert.doesNotMatch(defend(2).cue, /混合/)
  assert.match(defend(3).title, /跟注較好/)
  assert.match(defend(3).reason, /高出 33.33 個百分點/)
  const bluff = Coach.explain(River.grade({ ...river, index: 1 }, 0))
  assert.match(bluff.title, /全下與過牌等值/)
  assert.match(bluff.cue, /混合.*50%/)
})

test('a board-only split pays half, unreachable defense and zero call mass stay separate', () => {
  const split = { ...river, board: ['Ts', 'Js', 'Qs', 'Ks', 'As'] }
  const result = Coach.explain(River.grade(split, 0))
  assert.match(result.reason, /棄牌率 0%，被跟注時權益 50%.*全下 EV 為 4 BB，過牌 EV 為 4 BB/)
  const unreachable = River.grade({ ...split, role: 'call' }, 0)
  assert.equal(unreachable.status, 'unscored')
  assert.equal(Coach.explain(unreachable), null)
  assert.equal(Coach.simulate(Coach.explain(unreachable)?.experiment, 0.5), null)
  const nobodyCalls = {
    ...river, board: ['Kd', '8h', 'Kh', 'Kc', 'Ts'], index: 1,
    btn: [['7s', '4s'], ['2d', 'Td'], ['Ah', '5d'], ['8d', 'Qc'], ['7d', 'Ad'], ['6c', '8c']],
    bb: [['7s', '3h'], ['2d', '2c'], ['4c', 'Qs'], ['2h', '4d'], ['Ac', '2s'], ['As', '3d']],
  }
  const allFold = Coach.explain(River.grade(nobodyCalls, 1))
  assert.match(allFold.reason, /棄牌率 100%，沒有跟注組合/)
  assert.doesNotMatch(allFold.reason, /被跟注時權益/)
  assert.match(allFold.steps.at(-1), /全下 EV 就是 8 BB/)
  assert.equal(allFold.experiment, null)
  assert.equal(Coach.simulate(allFold.experiment, 0.5), null)
})

test('vary one assumption across a break-even point or a negative fold-rate slope', () => {
  const bluff = Coach.explain(River.grade(river, 1)).experiment
  near(Coach.simulate(bluff, 0.7).diff, 0)
  assert.ok(Coach.simulate(bluff, 0.6).diff < 0)
  assert.ok(Coach.simulate(bluff, 0.8).diff > 0)
  const value = Coach.explain(River.grade({ ...river, index: 3 }, 0)).experiment
  assert.ok(value.slope < 0)
  near(Coach.simulate(value, 0).active, 0.8 * 24 - 8)
  near(Coach.simulate(value, 1).active, 8)
  const defend = Coach.explain(River.grade({ ...river, role: 'call' }, 1)).experiment
  near(Coach.simulate(defend, 1 / 3).diff, 0)
  assert.deepEqual(Coach.simulate(defend, 0), { active: -8, diff: -8 })
  assert.deepEqual(Coach.simulate(defend, 1), { active: 16, diff: 16 })
})

test('invalid probability inputs and corrupt experiments never produce a numeric preview', () => {
  const experiment = Coach.explain(River.grade(river, 1)).experiment
  for (const x of [undefined, null, false, '0.5', NaN, Infinity, -0.001, 1.001, 50]) {
    assert.equal(Coach.simulate(experiment, x), null)
    assert.equal(Coach.simulate({ ...experiment, base: x }, 0.5), null)
  }
  for (const invalid of [null, {}, [], { ...experiment, axis: 'call' },
    { ...experiment, passive: NaN }, { ...experiment, slope: '1' },
    { ...experiment, intercept: Infinity }, { ...experiment, intercept: -100 },
    { ...experiment, slope: Number.MAX_VALUE, intercept: Number.MAX_VALUE },
  ]) assert.equal(Coach.simulate(invalid, 0), null)
})

test('posted SB and BB are sunk at each of the four preflop depths', () => {
  for (const depth of Push.depths) {
    const attack = Coach.explain(Push.grade(Push.deal('bet', rng(12), depth), 0))
    const defend = Coach.explain(Push.grade(Push.deal('call', rng(82), depth), 0))
    assert.deepEqual(numbers(attack.steps[0]), [0.5, 0, depth, 0.5, depth - 0.5])
    assert.doesNotMatch(attack.reason, /過牌/)
    const [cost, total, threshold] = numbers(defend.reason)
    assert.equal(cost, depth - 1)
    assert.equal(total, 2 * depth)
    near(threshold, (depth - 1) * 50 / depth, 0.005)
    assert.match(defend.reason, /對推牌範圍權益/)
  }
})

test('close comparisons remain distinguishable and bad records receive no coaching', () => {
  const row = Turn.grade(Turn.deal('call', rng(2), 0.75), 1)
  const { pot, bet } = row.q
  const total = pot + 2 * bet
  const close = {
    ...row, ev: [0, 0.00001], freq: 1, frequency: 1, loss: 0,
    showdownEquity: (bet + 0.00001) / total,
  }
  const result = Coach.explain(close)
  const [, , threshold, equity, margin] = numbers(result.reason)
  assert.ok(equity > threshold && margin > 0)
  assert.match(result.steps.at(-1), /0\.00001 BB/)
  for (const bad of [null, {}, { ...row, status: 'unscored' }, { ...row, status: 'pending' },
    { ...row, q: { ...row.q, model: 'full-table' } }, { ...row, freq: NaN },
    { ...row, frequency: 2 }, { ...row, loss: -1 }, { ...row, gap: 1 },
    { ...row, showdownEquity: Infinity }, { ...row, ev: [0, 1000] },
    { ...row, q: { ...row.q, index: 7 } }, { ...row, q: { ...row.q, board: [] } },
    { ...River.grade(river, 0), ev: [3.1, 2] },
  ]) assert.equal(Coach.explain(bad), null)
  const shove = Push.grade(Push.deal('bet', rng(12)), 1)
  for (const bad of [null, -0.1, 1, 1.1]) assert.equal(Coach.explain({ ...shove, foldEquity: bad }), null)
  assert.equal(Coach.explain({ ...shove, showdownEquity: null }), null)
})

test('replay the displayed equations for both choices at all sizes on all four streets', () => {
  const random = rng(567)
  for (const model of [Push, Turn.Flop, Turn, River]) {
    const pre = model === Push
    let checked = 0
    for (const size of pre ? Push.depths : [0.5, 0.75, 1, 1.5]) {
      const deal = model.deal('bet', random, size)
      const solution = model.analyze(deal)
      const { pot, bet } = deal
      const total = pre ? size * 2 : pot + bet * 2
      for (const role of ['bet', 'call']) for (let index = 0; index < 6; index++) {
        const q = { ...deal, index, role }
        const row = model.grade(q, 0)
        if (row.status === 'unscored') {
          assert.equal(Coach.explain(row), null)
          continue
        }
        const before = structuredClone(row)
        const result = Coach.explain(row, solution)
        assert.deepEqual(row, before)
        assert.deepEqual(result, Coach.explain(model.grade(q, 1)))
        assert.ok(result && result.steps.length >= 2 && result.steps.length <= 4)
        for (const s of [result.title, result.reason, result.cue, ...result.steps]) {
          assert.ok(typeof s === 'string' && s.length)
          assert.doesNotMatch(s, /NaN|Infinity|undefined|null|[<>]/)
        }
        const { steps, experiment } = result
        if (experiment) {
          const saved = JSON.parse(JSON.stringify(experiment))
          assert.deepEqual(saved, experiment)
          assert.equal(saved.axis, role === 'call' ? 'equity' : 'fold')
          near(saved.passive, row.ev[0])
          const base = Coach.simulate(saved, saved.base)
          near(base.active, row.ev[1])
          near(base.diff, row.ev[1] - row.ev[0])
          const zero = Coach.simulate(saved, 0), one = Coach.simulate(saved, 1)
          near(zero.diff, zero.active - row.ev[0])
          near(one.diff, one.active - row.ev[0])
          near(Coach.simulate(saved, 0.42).active, zero.active * 0.58 + one.active * 0.42)
          if (role === 'call') {
            const cost = pre ? size - 1 : bet
            near(zero.active, -cost)
            near(one.active, total - cost)
            near(Coach.simulate(saved, cost / total).diff, 0)
          } else {
            near(zero.active, numbers(steps[2]).at(-1), 0.00001)
            near(one.active, pot)
          }
          assert.deepEqual(saved, experiment)
        } else {
          assert.equal(role, 'bet')
          assert.match(result.reason, /沒有跟注組合/)
        }
        // Compute each payoff back from the displayed, rounded inputs.
        if (role === 'call') {
          const [pct, pool, cost, gain] = numbers(steps[2])
          assert.equal(cost, pre ? size - 1 : bet)
          assert.equal(pool, total)
          near(pct * pool / 100 - cost, row.ev[1], 0.00001)
          near(gain, row.ev[1], 0.00501)
        } else {
          if (!pre) near(numbers(steps[0])[0] * pot / 100, row.ev[0], 0.00001)
          else near(row.ev[0], 0)
          if (steps.length === 3) near(row.ev[1], pot)
          else {
            const [, fold, original, immediate] = numbers(steps[1])
            const [pool, equity, chips, cost, gain] = numbers(steps[2]).slice(-5)
            const [first, calls, called, value] = numbers(steps[3])
            assert.deepEqual([original, pool, chips, cost], [pot, total, total, bet])
            near(fold + calls, 100, 0.000011)
            near(immediate, fold * pot / 100, 0.00001)
            near(gain, equity * total / 100 - cost, 0.00002)
            near(first, immediate)
            near(called, gain)
            near(first + calls * called / 100, row.ev[1], 0.00002)
            near(value, row.ev[1], 0.00501)
            if (steps[3].includes('打平所需')) {
              const target = numbers(steps[3]).at(-1) / 100
              near(pot * target + called * (1 - target), row.ev[0], 0.005)
            }
          }
        }
        checked++
      }
    }
    assert.ok(checked >= 24)
  }
})
