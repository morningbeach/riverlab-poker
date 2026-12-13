const test = require('node:test'),
  assert = require('node:assert/strict')
const D = require('../drill')
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
test('polar river: equilibrium bluffs and bluff catching match closed forms', () => {
  for (const b of [0.5, 0.75, 1, 1.5]) {
    const r = D.solve([[1], [0]], b)
    near(r.x[0], 1)
    near(r.x[1], b / (1 + b))
    near(r.y[0], 1 / (1 + b))
    near(r.defend[0][1], 0)
    near(r.attack[1][1], 0)
  }
})
test('a blocked combo is impossible, ties split, payoff is incremental', () => {
  const r = D.solve(
    [
      [0.5, null],
      [1, 1],
    ],
    1,
  )
  near(r.attack[0][0], 0.5)
  near(r.attack[0][1], 1)
  near(r.attack[1][1], 1)
  near(r.defend[1][1], -1)
})
test('1,000 deals check both best responses and all reached conditional frequencies', () => {
  let seed = 107
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let n = 0; n < 1000; n++) {
    const q = D.deal(n % 2 ? 'bet' : 'call', rng)
    const r = D.analyze(q)
    assert.ok(r.gap < 1e-7)
    assert.ok(r.x.concat(r.y).every((x) => x >= 0 && x <= 1))
    for (const [i, v] of r.attack.entries()) {
      if (r.x[i] > 1e-7) assert.ok(v[1] >= v[0] - 1e-7)
      if (r.x[i] < 1 - 1e-7) assert.ok(v[1] <= v[0] + 1e-7)
    }
    for (const [i, v] of r.defend.entries()) {
      if (!v) continue
      if (r.y[i] > 1e-7) assert.ok(v[1] >= -1e-7)
      if (r.y[i] < 1 - 1e-7) assert.ok(v[1] <= 1e-7)
    }
    for (let a = 0; a <= 1; a++) {
      const row = D.grade(q, a)
      assert.ok(row.loss >= 0)
      near(row.deviationPP, (a - row.freq) * 100)
      assert.equal(row.action, (q.role === 'bet' ? ['check', 'shove'] : ['fold', 'call'])[a])
      if (row.frequency > 1e-7) near(row.loss, 0)
      assert.ok(D.valid(JSON.parse(JSON.stringify(row))))
    }
  }
})
