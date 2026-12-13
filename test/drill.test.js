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
test('weakness normalizes pot sizes, excludes retries and limits to 100 fresh hands', () => {
  const row = (role, pot, ratio, loss, retry = false) => ({
    q: { role, pot, bet: ratio * pot },
    loss,
    retry,
  })
  const a = row('bet', 32, 0.5, 4),
    b = row('call', 8, 1.5, 1)
  assert.equal(D.weakness([]), null)
  assert.equal(D.weakness([row('bet', 8, 1, 0), { ...a, retry: true }]), null)
  const set = [
    row('bet', 8, 0.75, 30, true),
    a,
    b,
    b,
    ...Array(97).fill(row('bet', 16, 1, 0)),
    row('bet', 8, 0.5, 30),
  ]
  assert.deepEqual(D.weakness(set), { role: 'call', ratio: 1.5, n: 2, loss: 2, cost: 0.25 })
  for (const ratio of [0.5, 0.75, 1, 1.5]) {
    const q = D.deal('call', Math.random, ratio)
    assert.equal(q.bet, ratio * q.pot)
    assert.ok(D.valid(D.grade(q, 1)))
  }
  assert.throws(() => D.deal('bet', Math.random, 2))
})
