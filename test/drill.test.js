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

test('calendar windows include today, separate prior periods and exclude retries and future decisions', () => {
  const now = new Date(2026, 11, 13, 18).getTime()
  const row = (days, loss, extra = {}) => ({
    q: { role: 'call', pot: 8, bet: 4, model: 'river-lp-1' },
    choice: 1, freq: 0.75, loss, at: new Date(2026, 11, 13 - days).getTime(), ...extra,
  })
  const rows = [row(0, 1), row(6, 0), row(7, 2), row(13, 4), row(14, 8),
    row(0, 99, {retry:true}), row(0, 10, {at:now + 1}),
    row(1, 3, {q: {role:'bet', pot:8, bet:8, model:'river-lp-1'}, choice:0})]
  const t = D.trend(rows, 7, now, .5)
  assert.equal(t.current.n, 2)
  assert.equal(t.current.loss, .5)
  assert.equal(t.previous.loss, 3)
  assert.equal(t.current.call.delta, 25)
  assert.equal(t.current.bet.delta, null)
  assert.deepEqual(t.days.map(d=>d.loss), [0,null,null,null,null,null,1])
  assert.equal(D.trend(rows, 7, now).current.bet.delta, -75)
  assert.equal(D.trend(rows, 30, now).current.n, 6)
  assert.equal(D.trend(rows, 30, now).previous.loss, null)
  assert.equal(D.trend(rows, 7, now, 1.5).current.n, 0)
})

test('delayed review observes 1/3/7 days, ignores ordinary retries and resets on a miss', () => {
  const day = 86400000
  const first = {...D.grade(D.deal('bet'), 0), at:day, loss:1}
  const rows = [{...first, retry:true, at:day+1, loss:0}, first]
  assert.equal(D.reviews(rows, 2*day-1).due.length, 0)
  const {key} = D.reviews(rows, 2*day).due[0]
  const record = (n,loss) => rows.unshift({...first, at:n*day, retry:true, reviewKey:key, loss})
  record(2,0)
  assert.equal(D.reviews(rows, 4*day).next, 5*day)
  record(5,1)
  assert.equal(D.reviews(rows, 6*day).due[0].stage,0)
  record(6,0)
  record(9,0)
  assert.equal(D.reviews(rows, 15*day).next, 16*day)
  record(16,0)
  const result = D.reviews(JSON.parse(JSON.stringify(rows)),17*day)
  assert.equal(result.pending,0)
  assert.equal(result.passed,4)
  assert.equal(result.attempts,5)
  assert.equal(result.next,null)
  // Completing the queue preserves the first result in its original calendar window.
  const [completed] = D.scenarios(rows, 30, 17 * day)
  assert.equal(completed.reviewed, 1)
  assert.equal(completed.passed, 1)
  assert.equal(completed.due, 0)
  assert.deepEqual(D.scenarios(rows, 7, 17 * day), [])
})

test('delayed quiz permutes suits without changing blockers, EV or frequency', () => {
  for(let i=0;i<60;i++){
    const q=D.deal(), copy=JSON.stringify(q)
    const changed=D.remix(q,i%3)
    assert.equal(JSON.stringify(q),copy)
    assert.notDeepEqual(q.board,changed.board)
    assert.deepEqual(D.analyze(q),D.analyze(changed))
    assert.ok(D.valid(D.grade(changed,0)))
  }
})

test('calendar windows use civil dates across the spring daylight-saving transition', () => {
  const previous = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    const at = new Date(2026, 2, 8, 0, 30).getTime()
    const now = new Date(2026, 2, 9, 0, 15).getTime()
    assert.ok(now - at < 86400000)
    const r = { ...D.grade(D.deal('call'), 0), at }
    const t = D.trend([r], 7, now)
    assert.equal(t.days.at(-1).n, 0)
    assert.equal(t.days.at(-2).n, 1)
    assert.equal(t.current.n, 1)
    const nextWeek = new Date(2026, 2, 15, 0, 15).getTime()
    assert.ok(nextWeek - at < 7 * 86400000)
    const [group] = D.scenarios([r], 7, nextWeek)
    assert.equal(group.current.n, 0)
    assert.equal(group.previous.n, 1)
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

test('scenario trends group first attempts by role and relative bet, with comparable calendar periods', () => {
  const now = new Date(2026, 11, 13, 18).getTime()
  const row = (days, role, pot, bet, choice, freq, loss) => ({
    q: { model: 'river-lp-1', role, pot, bet, board: ['As','Kh','Qc','Jd','Ts'], index: 1 },
    at: new Date(2026, 11, 13 - days).getTime(), choice, freq, loss,
  })
  const first = row(0, 'bet', 8, 4, 1, .25, 0)
  const rows = [
    { ...first, at: now + 1, loss: 99 },
    { ...first, retry: true, loss: 99 },
    first,
    row(1, 'call', 16, 8, 0, .75, 0),
    row(6, 'bet', 16, 8, 0, .25, 2),
    row(7, 'bet', 8, 4, 0, .5, 2),
    row(8, 'bet', 8, 12, 1, 1, 0),
    row(13, 'bet', 8, 4, 0, 1, 4),
    row(14, 'bet', 8, 4, 1, 1, 0),
    { ...first, at: now - 8640000000, q: { ...first.q, model: 'demo' }, loss: 99 },
  ]
  const empty = { n: 0, loss: null, delta: null }
  const result = D.scenarios(rows, 7, now)
  assert.deepEqual(result, [
    { role: 'bet', ratio: .5, current: { n: 2, loss: 1, delta: 25 },
      previous: { n: 2, loss: 3, delta: -75 }, reviewed: 0, passed: 0, due: 3 },
    { role: 'bet', ratio: 1.5, current: empty,
      previous: { n: 1, loss: 0, delta: 0 }, reviewed: 0, passed: 0, due: 0 },
    { role: 'call', ratio: .5, current: { n: 1, loss: 0, delta: -75 },
      previous: empty, reviewed: 0, passed: 0, due: 0 },
  ])
  assert.deepEqual(D.scenarios(rows, 7, now, .5), [result[0], result[2]])
  assert.deepEqual(D.scenarios(rows, 7, now, .75), [])
  assert.equal(D.scenarios(rows, 30, now)[0].current.n, 5)
  assert.throws(() => D.scenarios([], 8, now), /Invalid trend period/)
})

test('scenario retention counts the first eligible review once per missed hand, independently of due dates', () => {
  const day = 86400000
  const now = new Date(2026, 11, 13, 18).getTime()
  const quiz = D.deal('call', Math.random, .75)
  const miss = (days, q = quiz) => ({ ...D.grade(q, 0), at: now - days * day, loss: 1 })
  const review = (r, at, loss) => ({
    ...r, q: D.remix(r.q, 0), at, retry: true, loss,
    reviewKey: D.reviews([r], now).due[0].key,
  })
  const a = miss(7), b = miss(20), c = miss(21), d = miss(80, D.deal('bet', Math.random, 1))
  const failed = review(a, a.at + day, 2)
  const rows = [
    a, b, c, d,
    review(a, a.at + day - 1, 0), // too early
    { ...failed, loss: 0 }, failed, // duplicate cannot turn the first miss into a pass
    review(a, a.at + 2 * day, 0),
    { ...b, retry: true, at: now - 5 * day, loss: 1 },
    { ...review(b, now - 4 * day, 1), reviewKey: 'unknown' },
    review(b, now - 2 * day, 0),
    review(c, now - 7 * day, 1), // first valid review was in the previous week
    review(c, now - day, 0),
    review(d, now + 1, 0),
  ].sort((x, y) => y.at - x.at)
  const before = JSON.stringify(rows)
  const [old, recent] = D.scenarios(rows, 7, now)
  assert.equal(old.due, 1)
  assert.equal(old.reviewed, 0)
  assert.equal(old.current.n + old.previous.n, 0)
  assert.deepEqual(recent, {
    role: 'call', ratio: .75,
    current: { n: 0, loss: null, delta: null },
    previous: { n: 1, loss: 1, delta: 100 * (a.choice - a.freq) },
    reviewed: 2, passed: 1, due: 1,
  })
  assert.deepEqual(D.scenarios(rows, 7, now, .75), [recent])
  assert.equal(D.scenarios(rows, 30, now, .75)[0].reviewed, 3)
  assert.equal(JSON.stringify(rows), before)
})
