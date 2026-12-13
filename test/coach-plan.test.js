const test = require('node:test')
const assert = require('node:assert/strict')
const { suggest, baseline, score, timeline } = require('../coach-plan')
const now = new Date(2026, 2, 11, 13, 37).getTime()
const empty = { n: 0, loss: null, relative: null, delta: null, clean: 0 }

function answer(street, loss, role = 'call', ratio = 0.5, pot = 8) {
  const q = { model: street + '-lp-1', role, pot, bet: pot * ratio }
  if (street === 'push') Object.assign(q, { depth: ratio, pot: 1.5, bet: ratio - 0.5 })
  const row = { at: now, q, choice: 1, freq: 0.75, loss }
  if (street !== 'river') row.status = 'scored'
  return row
}

test('coach: an empty journal starts with river pot odds and no fabricated baseline', () => {
  const plan = suggest({ river: null, turn: {}, push: [null] }, now)
  assert.equal(plan.street, 'river')
  assert.equal(plan.role, 'call')
  assert.equal(plan.ratio, 0.5)
  assert.match(plan.reason, /底池賠率/)
  assert.match(plan.focus, /跟注成本/)
  assert.deepEqual(plan.baseline, empty)
  assert.deepEqual(score([]), empty)
  assert.throws(() => suggest({}, NaN), /Invalid date/)
})

test('coach: session and baseline use the same spot, each starting pot and signed percentage points', () => {
  const rows = [
    answer('turn', 2, 'bet', 0.75, 8),
    { ...answer('turn', 0, 'bet', 0.75, 32), choice: 0, freq: 0.5 },
    answer('turn', 4, 'bet', 0.75, 32),
    answer('turn', 5, 'call', 0.75), answer('turn', 5, 'bet', 1), answer('flop', 5, 'bet', 0.75),
  ]
  const journals = { turn: rows }, before = structuredClone(journals)
  const spot = { street: 'turn', role: 'bet', ratio: 0.75 }
  const expected = { n: 3, loss: 2, relative: 12.5, delta: 0, clean: 1 }
  assert.deepEqual(baseline(journals, spot, now), expected)
  assert.deepEqual(score(rows, now), expected)
  assert.deepEqual(suggest(journals, now).baseline, expected)
  assert.deepEqual(journals, before)
  const bb = { ...answer('push', 3, 'call', 20), choice: 0 }
  assert.deepEqual(score([bb], now), { n: 1, loss: 3, relative: 200, delta: -75, clean: 0 })
})

test('coach: exclude retries, reviews, future, invalid and ungraded rows before selecting a spot', () => {
  const good = answer('turn', 1)
  const invalid = [
    ...[{ retry: true }, { retryOf: 0 }, { mode: 'manual' }, { mode: 'delayed' }, { reviewKey: 'x' },
      { status: 'unscored' }, { status: undefined }, { at: now + 1 }, { loss: NaN }, { freq: 1.1 },
      { q: { ...good.q, model: 'turn-lp-2' } }].map(patch => ({ ...good, ...patch })), null,
  ]
  assert.deepEqual(score(invalid, now), empty)
  assert.deepEqual(suggest({ turn: [...invalid, answer('flop', 3)] }, now), suggest({}, now))
  const plan = suggest({ turn: [...invalid, good] }, now)
  assert.equal(plan.street, 'turn')
  assert.equal(plan.baseline.n, 1)
  assert.match(plan.reason, /只有 1 手首答/)
})

test('coach: 30 local calendar days, at most 20 valid first attempts per spot, newest first', () => {
  for (const end of [new Date(2026, 2, 11), new Date(2026, 10, 4)]) {
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 29).getTime()
    const row = { ...answer('river', 1), at: +end }
    const spot = { street: 'river', role: 'call', ratio: 0.5 }
    const river = [{ ...row, at: start }, { ...row, at: start - 1 }]
    assert.equal(baseline({ river }, spot, +end).n, 1)
    const full = [{ ...row, retry: true }, ...Array(20).fill(row), { ...row, at: start, loss: 8 }]
    assert.deepEqual(baseline({ river: full }, spot, +end), { n: 20, loss: 1, relative: 12.5, delta: 25, clean: 0 })
    assert.equal(score(full, +end).n, 21)
  }
})

test('coach: recurrence outranks one outsized pot and the preflop blind denominator', () => {
  const journals = {
    river: [answer('river', 30, 'bet', 1, 32)],
    push: [answer('push', 10, 'call', 20), answer('push', 10, 'call', 20)],
    flop: [0.05, 0, 0.1, 0.05].map(loss => answer('flop', loss, 'bet', 1.5)),
  }
  const plan = suggest(journals, now)
  assert.equal(plan.street, 'flop')
  assert.equal(plan.role, 'bet')
  assert.equal(plan.ratio, 1.5)
  assert.match(plan.reason, /4 手首答中有 3 手/)
  assert.deepEqual(plan.baseline, baseline(journals, plan, now))
})

test('coach: rest after five clean hands, fill small samples, then try an unseen spot', () => {
  const river = [0, 0, 0, 0, 0, 1, 1, 1].map(loss => answer('river', loss))
  const push = [answer('push', 0, 'bet', 12)]
  const plan = suggest({ river, push }, now)
  assert.equal(plan.street, 'push')
  assert.equal(plan.ratio, 12)
  assert.equal(plan.role, 'bet')
  const next = suggest({ river }, now)
  assert.deepEqual(next.baseline, empty)
  assert.equal(next.role, 'bet')
  assert.deepEqual(suggest({ river: river.slice(0, 5) }, now), next)
})

test('coach: clean practice explores all 32 distinct spots, then returns to the least practiced', () => {
  const journals = { push: [], flop: [], turn: [], river: [] }
  for (let i = 0; i < 32; i++) {
    const { street, role, ratio, baseline: base, focus } = suggest(journals, now)
    assert.deepEqual(base, empty)
    assert.ok(focus.length)
    const row = answer(street, 0, role, ratio)
    journals[street].unshift(...Array(i === 13 ? 5 : 6).fill(row))
  }
  const plan = suggest(journals, now)
  assert.match(plan.reason, /全部 32 種情境/)
  assert.equal(plan.baseline.n, 5)
  assert.equal(plan.baseline.clean, 5)
})

function lesson(id, end, blind = false, street = 'river', role = 'call', ratio = 0.5) {
  return [0, 1, 2, 3, 4].map(coachIndex => ({
    ...answer(street, 0, role, ratio), coachId: id, coachIndex, blind,
    retry: false, mode: 'coach', at: end - 4 + coachIndex,
  }))
}

test('timeline: keep session IDs, per-choice misses and normalized results in newest-first order', () => {
  const guided = lesson('guided', now - 100)
  Object.assign(guided[0], { choice: 0, loss: 2 })
  Object.assign(guided[1], answer('river', 4, 'call', 0.5, 32), { at: now - 103 })
  guided[2].loss = 1
  const journals = {
    river: [...guided, ...lesson('old', now - 200), ...lesson('test', now, true)].reverse(),
    push: lesson('short', now - 50, true, 'push', 'bet', 8),
  }
  const before = structuredClone(journals)
  const { groups, due } = timeline(journals, now)
  assert.deepEqual(groups.map(g => [g.street, g.role, g.ratio, g.lastAt]), [
    ['river', 'call', 0.5, now], ['push', 'bet', 8, now - 50],
  ])
  assert.deepEqual(groups[0].guided.map(s => s.id), ['guided', 'old'])
  assert.deepEqual(groups[0].guided[0], {
    id: 'guided', at: now - 100, n: 5, loss: 1.4, relative: 10, delta: 5, clean: 2, missed: [1, 2],
  })
  assert.deepEqual(groups[0].blind[0], { id: 'test', at: now, ...score(lesson('test', now), now), missed: [0, 0] })
  assert.deepEqual(groups[1].guided, [])
  assert.deepEqual(due, [])
  assert.deepEqual(journals, before)
})

test('timeline: reject incomplete or conflicting sessions, including duplicated and cross-street IDs', () => {
  const none = { groups: [], due: [] }
  const rows = lesson('test', now)
  assert.deepEqual(timeline({ river: rows.slice(1) }, now), none)
  assert.deepEqual(timeline({ river: [...rows, rows[0]] }, now), none)
  assert.deepEqual(timeline({ river: rows, turn: lesson('test', now, false, 'turn') }, now), none)
  assert.deepEqual(timeline({ river: [null, {}], push: {} }, now), none)
  assert.throws(() => timeline({}, Infinity), /Invalid date/)
  for (const change of [
    { coachIndex: 1 }, { coachIndex: 5 }, { coachIndex: 0.5 }, { coachIndex: '0' }, { coachId: '' },
    { blind: true }, { blind: 0 }, { mode: 'mix' }, { retry: true }, { retryOf: 0 }, { reviewKey: 'x' },
    { at: now + 1 }, { at: NaN }, { at: -1e99 }, { status: 'unscored' }, { status: 'unknown' }, { loss: -1 },
    ...[{ role: 'bet' }, { bet: 8 }, { model: 'turn-lp-1' }].map(q => ({ q: { ...rows[0].q, ...q } })),
  ]) {
    const river = [{ ...rows[0], ...change }, ...rows.slice(1)]
    assert.deepEqual(timeline({ river }, now), none, JSON.stringify(change))
  }
})

test('timeline: unscored decisions count toward completion without diluting the graded metrics', () => {
  const guided = lesson('practice', now - 86400000, false, 'turn')
  const blind = lesson('exam', now, true, 'turn')
  const unscored = { status: 'unscored', loss: null, ev: null, freq: null }
  guided[0].loss = 2
  Object.assign(guided[4], unscored)
  for (const row of blind) Object.assign(row, unscored)
  const { groups, due } = timeline({ turn: [...guided, ...blind] }, now)
  assert.deepEqual(groups[0].guided[0], {
    id: 'practice', at: now - 86400000, ...score(guided, now), missed: [0, 1],
  })
  assert.equal(groups[0].guided[0].n, 4)
  assert.deepEqual(groups[0].blind[0], { id: 'exam', at: now, ...empty, missed: [0, 0] })
  assert.deepEqual(due, groups)
  const invalid = blind.map(r => ({ ...r, q: { ...r.q, bet: 11 } }))
  assert.deepEqual(timeline({ turn: invalid }, now).groups, [])
})

test('timeline: only a blind lesson finished on a later local date satisfies the recall check', () => {
  // In New York these midnights follow the 23-hour and 25-hour days.
  for (const midnight of [+new Date(2026, 2, 9), +new Date(2026, 10, 2)]) {
    const start = new Date(midnight - 1).setHours(0, 0, 0, 0)
    const river = [...lesson('guided', start + 5), ...lesson('early', midnight - 1, true)]
    assert.equal(timeline({ river }, midnight - 1).due.length, 0)
    assert.equal(timeline({ river }, midnight).due.length, 1)
    const next = lesson('next', midnight + 5, true)
    assert.equal(timeline({ river: [...river, ...next.slice(0, 4)] }, midnight + 5).due.length, 1)
    const result = timeline({ river: [...river, ...next] }, midnight + 5)
    assert.deepEqual(result.due, [])
    assert.deepEqual(result.groups[0].blind.map(s => s.id), ['next', 'early'])
  }
})

test('timeline: a new guided lesson resets the clock, oldest outstanding spot comes first', () => {
  const day = 86400000
  const river = [
    ...lesson('old', now - 42 * day), ...lesson('tested', now - 41 * day, true),
    ...lesson('new', now - day), ...lesson('other', now - 40 * day, false, 'river', 'bet'),
    ...lesson('size', now - 5 * day, false, 'river', 'call', 1),
  ]
  const { groups, due } = timeline({ river }, now)
  assert.deepEqual(groups.map(g => g.guided[0].id), ['new', 'size', 'other'])
  assert.deepEqual(due.map(g => g.guided[0].id), ['other', 'size', 'new'])
  assert.ok(due.every(g => groups.includes(g)))
  assert.equal(timeline({ river: [...river, ...lesson('today', now)] }, now).due.length, 2)
})
