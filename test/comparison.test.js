const test = require('node:test')
const assert = require('node:assert/strict')
const { summarize } = require('../comparison')
const Push = require('../push'), Flop = require('../turn').Flop
const Turn = require('../turn'), River = require('../drill')
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7)
function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}
const streets = ['push', 'flop', 'turn', 'river']
const now = new Date(2026, 2, 11, 13, 37).getTime()
function answer(street, role, pot, ratio, loss, choice = 1, freq = 0.75) {
  const q = { model: street + '-lp-1', role, pot, bet: pot * ratio }
  if (street === 'push') Object.assign(q, { depth: ratio, bet: ratio - 0.5 })
  const row = { at: now, q, choice, freq, loss }
  if (street !== 'river') row.status = 'scored'
  return row
}

test('comparison: stable four-street structure, empty averages, valid scores of zero', () => {
  const empty = streets.map(street => ({ street, n: 0, loss: null, relative: null, spots: [] }))
  assert.deepEqual(summarize({}), empty)
  assert.deepEqual(summarize({ turn: null, push: {}, flop: [null, {}] }), empty)
  const [, flop] = summarize({ flop: [answer('flop', 'bet', 8, 1, 0)] }, 7, now)
  assert.equal(flop.loss, 0)
  assert.equal(flop.relative, 0)
  assert.equal(flop.spots[0].totalRelative, 0)
  assert.throws(() => summarize({}, 14), /Invalid trend period/)
  assert.throws(() => summarize({}, 7, NaN), /Invalid date/)
})

test('comparison: uses each starting pot, not the shove amount, depth or pooled chips', () => {
  const data = {
    push: [answer('push', 'call', 1.5, 20, 3, 0, 1), answer('push', 'bet', 1.5, 5, 0)],
    turn: [answer('turn', 'bet', 8, 0.75, 2, 0, 0.75), answer('turn', 'bet', 32, 0.75, 4, 1, 0.5),
      answer('turn', 'call', 8, 1.5, 3)],
  }
  const before = structuredClone(data)
  const [push, , turn] = summarize(data, 7, now)
  assert.deepEqual(data, before)
  assert.equal(push.loss, 1.5)
  assert.equal(push.relative, 100)
  assert.deepEqual(push.spots[0], {
    role: 'call', ratio: 20, n: 1, loss: 3, relative: 200, delta: -100, totalRelative: 200,
  })
  assert.equal(turn.loss, 3)
  assert.equal(turn.relative, 25)
  assert.deepEqual(turn.spots, [
    { role: 'bet', ratio: 0.75, n: 2, loss: 3, relative: 18.75, delta: -12.5, totalRelative: 37.5 },
    { role: 'call', ratio: 1.5, n: 1, loss: 3, relative: 37.5, delta: 25, totalRelative: 37.5 },
  ])
})

test('comparison: ranks by cumulative pot loss, then count, attack before defense and increasing size', () => {
  const river = [
    answer('river', 'call', 8, 0.5, 2), answer('river', 'bet', 8, 1.5, 2),
    answer('river', 'bet', 8, 1, 2), answer('river', 'call', 8, 1, 1),
    answer('river', 'call', 8, 1, 1), answer('river', 'call', 8, 1.5, 1.5),
    answer('river', 'call', 8, 1.5, 1.5),
  ]
  const { spots } = summarize({ river }, 7, now)[3]
  assert.deepEqual(spots.map(s => [s.role, s.ratio]), [
    ['call', 1.5], ['call', 1], ['bet', 1], ['bet', 1.5], ['call', 0.5],
  ])
  assert.deepEqual(summarize({ river: river.slice().reverse() }, 7, now)[3].spots, spots)
})

test('comparison: local 7/30-day windows include midnight, exclude future and have no 100-row cap', () => {
  for (const date of [new Date(2026, 2, 11), new Date(2026, 10, 4)]) {
    const end = date.getTime()
    for (const days of [7, 30]) {
      const first = new Date(date.getFullYear(), date.getMonth(), date.getDate() - days + 1).getTime()
      const row = answer('river', 'call', 8, 1, 1)
      const river = [first - 1, first, end + 1, ...Array(101).fill(end)].map(at => ({ ...row, at }))
      const result = summarize({ river }, days, end)[3]
      assert.equal(result.n, 102)
      assert.equal(result.spots[0].n, 102)
    }
  }
})

test('comparison: malformed, unscored, repeated and cross-model decisions never enter averages', () => {
  for (const [i, street] of streets.entries()) {
    const good = street === 'push' ? answer('push', 'bet', 1.5, 5, 1) : answer(street, 'call', 8, 1, 1)
    const rows = [good, ...[
      { retry: true }, { retryOf: now - 1 }, { reviewKey: 'key' }, { mode: 'manual' }, { mode: 'delayed' },
      { status: 'unscored' }, { status: 'unknown' }, { loss: -1 }, { loss: null }, { loss: Infinity },
      { loss: Number.MAX_VALUE }, { at: NaN }, { at: String(now) }, { freq: -0.1 }, { freq: 1.1 },
      { freq: null }, { choice: true }, { choice: 2 }, { q: null },
    ].map(patch => ({ ...good, ...patch })), ...[
      { model: 'future' }, { pot: 0 }, { pot: '8' }, { role: 'new' }, { bet: NaN }, { bet: 2 },
      street === 'push' ? { depth: 10, bet: 9.5 } : { pot: 4, bet: 4 },
    ].map(patch => ({ ...good, q: { ...good.q, ...patch } }))]
    const result = summarize(Object.fromEntries(streets.map(k => [k, rows])), 7, now)
    assert.deepEqual(result.map(r => r.n), streets.map((_, j) => Number(j === i)))
  }
})

test('comparison: all actual solvers agree with trends and corrected legacy grades supersede originals', () => {
  const rng = seeded(20271214)
  for (const [i, drill] of [Push, Flop, Turn, River].entries()) {
    const rows = [0, 1].map(choice => {
      const row = { ...drill.grade(drill.deal('call', rng, i === 0 ? 8 : 0.75), choice), at: now }
      return drill === River ? River.restore({ ...row, evaluator: 'old', loss: 9876 }) : row
    })
    if (drill === River) assert.equal(rows[0].originalGrade.loss, 9876)
    const result = summarize({ [streets[i]]: rows }, 7, now)[i]
    const trend = drill.trend(rows, 7, now).current
    assert.equal(result.n, 2)
    near(result.loss, trend.loss)
    near(result.spots[0].delta, trend.call.delta)
    near(result.relative, rows.reduce((sum, r) => sum + 50 * r.loss / r.q.pot, 0))
  }
})

test('comparison: most recent 100 counts eligible first attempts only', () => {
  const row = answer('flop', 'bet', 12, 1, 1)
  const flop = [{...row, retry:true}, {...row, status:'unscored'}, ...Array(100).fill(row), {...row, loss:8}]
  const result = summarize({flop}, 0, now)[1]
  assert.equal(result.n, 100)
  assert.equal(result.loss, 1)
})
