// Heads-up river after BB checks. Both ranges are uniform over compatible pairs.
// BTN can check back or shove; BB can fold or call. Payoffs exclude sunk chips.
const Drill = (() => {
  const { evaluate: score, DECK: deck } =
    typeof module === 'undefined' ? { evaluate, DECK } : require('./engine')
  const eps = 1e-9
  const sum = (a) => a.reduce((x, y) => x + y, 0)
  const clip = (x) => Math.max(0, Math.min(1, x))
  // Maximize c·x subject to Ax <= b, x >= 0. All b >= 0, so slacks give
  // an initial feasible basis. Bland's rule handles degenerate zero RHS rows.
  function linear(A, b, c) {
    const n = c.length,
      m = b.length
    const basis = A.map((_, i) => n + i)
    const rows = A.map((a, i) => [...a, ...A.map((_, j) => +(i === j)), b[i]])
    const obj = [...c.map((v) => -v), ...Array(m + 1).fill(0)]
    for (let step = 0; step < 5000; step++) {
      const col = obj.findIndex((v, j) => j < n + m && v < -eps)
      if (col < 0) {
        const primal = Array(n + m).fill(0)
        rows.forEach((row, i) => (primal[basis[i]] = row.at(-1)))
        return { primal, dual: obj.slice(n, -1) }
      }
      let best = -1,
        ratio = Infinity
      rows.forEach((row, i) => {
        if (row[col] <= eps) return
        const r = row.at(-1) / row[col]
        if (r < ratio - eps || (Math.abs(r - ratio) < eps && basis[i] < basis[best])) {
          best = i
          ratio = r
        }
      })
      if (best < 0) throw Error('Unbounded river game')
      const pivot = rows[best],
        divisor = pivot[col]
      basis[best] = col
      for (let k = 0; k < pivot.length; k++) pivot[k] /= divisor
      for (const row of [...rows, obj])
        if (row !== pivot) {
          const z = row[col]
          for (let k = 0; k < row.length; k++) row[k] -= z * pivot[k]
        }
    }
    throw Error('Solver did not converge')
  }
  // W[i][j] is BTN showdown equity (null for a card conflict). Pot = 1.
  // Each call column has a nonnegative cost z_j >= sum_i x_i (1 - called_ij).
  // Its dual multiplier is BB's call frequency. Check both best-response gains.
  function solve(W, b, depth) {
    // River uses units of the current pot. In preflop push/fold use BB:
    // SB folds for 0 incremental EV, wins 1.5 if BB folds, otherwise
    // risks depth - 0.5 for a share of 2 * depth. BB's call gain relative
    // to folding is the difference between SB's uncontested and called EV.
    const pre = depth !== undefined
    const uncontested = pre ? 1.5 : 1
    const passive = (w) => pre ? 0 : w
    const n = W.length,
      m = W[0].length
    const eye = (len, i) => Array.from({ length: len }, (_, j) => +(i === j))
    const zero = (k) => Array(k).fill(0)
    const called = (w) => pre ? 2 * depth * w - (depth - 0.5) : w * (1 + 2 * b) - b
    const A = W.map((_, i) => [...eye(n, i), ...zero(m)])
    for (let j = 0; j < m; j++)
      A.push([
        ...W.map((row) => (row[j] == null ? 0 : uncontested - called(row[j]))),
        ...eye(m, j).map((v) => -v),
      ])
    const c = [
      ...W.map((row) => sum(row.map((w) => (w == null ? 0 : uncontested - passive(w))))),
      ...Array(m).fill(-1),
    ]
    const { primal, dual } = linear(A, [...Array(n).fill(1), ...zero(m)], c)
    const x = primal.slice(0, n).map(clip),
      y = dual.slice(n).map(clip)
    let regret = 0,
      pairs = 0
    const attack = W.map((row, i) => {
      const count = row.filter((w) => w != null).length
      const check = sum(row.map(passive)),
        bet = sum(row.map((w, j) => (w == null ? 0 : uncontested + y[j] * (called(w) - uncontested))))
      pairs += count
      regret += Math.max(check, bet) - check - x[i] * (bet - check)
      return [check / count, bet / count]
    })
    const defend = y.map((p, j) => {
      let mass = 0,
        gain = 0
      W.forEach((row, i) => {
        if (row[j] != null) {
          mass += x[i]
          gain += x[i] * (uncontested - called(row[j]))
        }
      })
      regret += Math.max(0, gain) - p * gain
      return mass > eps ? [0, gain / mass] : null
    })
    const gap = regret / pairs
    if (!Number.isFinite(gap) || Math.abs(gap) > 1e-8) throw Error('未通過均衡檢查')
    return { x, y, attack, defend, gap: Math.max(0, gap) }
  }
  function analyze(q) {
    const values = (range) => range.map((h) => score([...q.board, ...h]))
    const a = values(q.btn),
      d = values(q.bb)
    return solve(
      a.map((u, i) =>
        d.map((v, j) =>
          q.btn[i].some((c) => q.bb[j].includes(c)) ? null : u === v ? 0.5 : +(u > v),
        ),
      ),
      q.bet / q.pot,
    )
  }
  // Use only fresh decisions. Rank by total lost pot fractions so one large pot
  // cannot dominate solely because its chip value is high.
  const sizeOf = (q) => q.model === 'push-lp-1' ? q.depth : q.bet / q.pot
  function weakness(rows) {
    const groups = new Map()
    let count = 0
    for (const r of rows) {
      if (r.retry || r.status === 'unscored') continue
      if (++count > 100) break
      const { role, pot } = r.q,
        ratio = sizeOf(r.q),
        key = role + ratio
      if (!groups.has(key)) groups.set(key, { role, ratio, n: 0, cost: 0, loss: 0 })
      const g = groups.get(key)
      g.n++
      g.cost += r.loss / pot
      g.loss += r.loss
    }
    return [...groups.values()].filter((g) => g.cost > 0).sort((a, b) => b.cost - a.cost)[0] || null
  }
  function deal(mode = 'mix', rng = Math.random, ratio) {
    if (ratio !== undefined && ![0.5, 0.75, 1, 1.5].includes(ratio)) throw Error('不支援的下注尺度')
    const pick = (a) => a[Math.floor(rng() * a.length)]
    const role = mode === 'mix' ? pick(['bet', 'call']) : mode
    for (let attempt = 0; attempt < 50; attempt++) {
      const cards = deck.slice()
      const draw = () => cards.splice(Math.floor(rng() * cards.length), 1)[0]
      const board = Array.from({ length: 5 }, draw)
      const btn = Array.from({ length: 6 }, () => [draw(), draw()])
      const bb = Array.from({ length: 6 }, (_, i) => [i < 2 ? btn[i][0] : draw(), draw()])
      const pot = pick([8, 12, 16, 20, 24, 32]),
        bet = pot * (ratio ?? pick([0.5, 0.75, 1, 1.5]))
      const q = { model: 'river-lp-1', board, btn, bb, role, pot, bet }
      const r = analyze(q)
      const ids = btn.map((_, i) => i).filter((i) => role === 'bet' || r.defend[i])
      if (ids.length) return { ...q, index: pick(ids) }
    }
    throw Error('無法產生練習，請再試一次')
  }
  function grade(q, choice) {
    const attack = q.role === 'bet'
    let r
    try {
      r = analyze(q)
      if (!attack && !r.defend[q.index]) throw Error('unreachable')
    } catch {
      return unscored({
        q, choice, at: Date.now(), evaluator: 'best5-v2',
        action: (attack ? ['check', 'shove'] : ['fold', 'call'])[choice],
        hero: (attack ? q.btn : q.bb)[q.index],
      })
    }
    const freq = (attack ? r.x : r.y)[q.index]
    const ev = (attack ? r.attack : r.defend)[q.index].map((v) => v * q.pot)
    const loss = Math.max(...ev) - ev[choice]
    return {
      q,
      choice,
      evaluator: 'best5-v2',
      at: Date.now(),
      freq,
      frequency: choice ? freq : 1 - freq,
      action: (attack ? ['check', 'shove'] : ['fold', 'call'])[choice],
      deviationPP: (choice - freq) * 100,
      hero: (attack ? q.btn : q.bb)[q.index],
      ev,
      loss: loss < 1e-7 ? 0 : loss,
      gap: r.gap * q.pot,
    }
  }
  function unscored(row) {
    return {
      ...row, status: 'unscored', freq: null, frequency: null, ev: null,
      loss: null, gap: null, deviationPP: null,
    }
  }
  // Re-evaluate old decisions without replacing the original IndexedDB row.
  // A BB node can become unreachable when corrected split pots change shoves.
  function restore(row) {
    if (row.evaluator === 'best5-v2') return row
    const { freq, frequency, ev, loss, gap, deviationPP } = row
    const originalGrade = { freq, frequency, ev, loss, gap, deviationPP }
    try {
      return { ...row, ...grade(row.q, row.choice), at: row.at, originalGrade }
    } catch {
      return unscored({ ...row, evaluator: 'best5-v2', originalGrade })
    }
  }
  function valid(row) {
    const q = row?.q
    if (
      !q ||
      q.model !== 'river-lp-1' ||
      !['bet', 'call'].includes(q.role) ||
      ![0, 1].includes(row.choice) ||
      !Number.isInteger(q.index) ||
      q.index < 0 ||
      q.index > 5 ||
      !Number.isFinite(row.at) ||
      ![8, 12, 16, 20, 24, 32].includes(q.pot) ||
      ![0.5, 0.75, 1, 1.5].includes(q.bet / q.pot) ||
      !Array.isArray(q.board) ||
      q.board.length !== 5 ||
      ![q.btn, q.bb].every(
        (range) =>
          Array.isArray(range) &&
          range.length === 6 &&
          range.every((h) => Array.isArray(h) && h.length === 2) &&
          new Set([...q.board, ...range.flat()]).size === 17 &&
          [...q.board, ...range.flat()].every((c) => deck.includes(c)),
      )
    )
      return false
    if (row.status === 'unscored') return row.loss === null && row.ev === null
    return [row.loss, row.freq, row.frequency, row.gap, row.ev?.[0], row.ev?.[1]].every(
      Number.isFinite,
    )
  }
  const day = 86400000
  // Convert the device's calendar date to an ordinal. DST changes must not shift day buckets.
  function ordinal(at) {
    const d = new Date(at)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / day
  }
  function metrics(rows) {
    const n = rows.length
    function side(role) {
      const group = rows.filter((r) => r.q.role === role)
      const count = group.length
      if (!count) return { n: 0, actual: null, expected: null, delta: null }
      const actual = sum(group.map((r) => r.choice)) / count
      const expected = sum(group.map((r) => r.freq)) / count
      return { n: count, actual, expected, delta: 100 * (actual - expected) }
    }
    return {
      n,
      loss: n ? sum(rows.map((r) => r.loss)) / n : null,
      bet: side('bet'),
      call: side('call'),
    }
  }
  function firstAttemptsByDay(rows, span, now, ratio, model) {
    if (![7, 30].includes(span)) throw Error('Invalid trend period')
    const today = ordinal(now)
    const bins = Array.from({ length: span * 2 }, () => [])
    for (const r of rows) {
      if (r.status === 'unscored' || r.retry || r.at > now || r.q.model !== model) continue
      if (ratio && sizeOf(r.q) !== ratio) continue
      const age = today - ordinal(r.at)
      if (bins[age]) bins[age].push(r)
    }
    return { bins, today }
  }
  function trend(rows, span = 7, now = Date.now(), ratio = 0, model = 'river-lp-1') {
    const { bins, today } = firstAttemptsByDay(rows, span, now, ratio, model)
    const days = bins.slice(0, span).map((bin, age) => ({
      ...metrics(bin), date: (today - age) * day,
    })).reverse()
    return {
      current: metrics(bins.slice(0, span).flat()),
      previous: metrics(bins.slice(span).flat()),
      days,
    }
  }

  function reviewKey(r) {
    return r.q.model === 'push-lp-1'
      ? [r.at, r.q.role, r.q.depth, r.q.btn.flat().join(''), r.q.bb.flat().join(''), r.q.index].join('-')
      : [r.at, r.q.role, r.q.board.join(''), r.q.index].join('-')
  }
  // Rebuild from the append-only journal so no migration or second timer store is needed.
  function reviewState(rows, now, onFirst) {
    const waiting = new Map()
    let attempts = 0, passed = 0
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i]
      if (r.status === 'unscored' || r.at > now) continue
      if (!r.retry && r.loss > 0) {
        const key = reviewKey(r)
        waiting.set(key, { key, q: r.q, stage: 0, count: 0, at: r.at + day })
      } else if (r.retry && r.reviewKey) {
        const item = waiting.get(r.reviewKey)
        if (!item || item.at > r.at) continue
        if (!item.count) onFirst?.(item.q, r)
        attempts++
        item.count++
        if (r.loss === 0) {
          passed++
          item.stage++
        } else item.stage = 0
        if (item.stage === 3) waiting.delete(item.key)
        else item.at = r.at + [1, 3, 7][item.stage] * day
      }
    }
    const queue = [...waiting.values()].sort((a, b) => a.at - b.at)
    return {
      due: queue.filter((x) => x.at <= now), pending: queue.length,
      next: queue[0]?.at ?? null, passed, attempts,
    }
  }
  function reviews(rows, now = Date.now()) {
    return reviewState(rows, now)
  }
  function scenarios(rows, span = 7, now = Date.now(), ratio = 0, model = 'river-lp-1') {
    const { bins, today } = firstAttemptsByDay(rows, span, now, ratio, model)
    const groups = new Map()
    function group(q) {
      const role = q.role, size = sizeOf(q), key = role + size
      if (!groups.has(key)) groups.set(key, {
        role, ratio: size, current: [], previous: [], reviewed: 0, passed: 0, due: 0,
      })
      return groups.get(key)
    }
    for (const [age, bin] of bins.entries()) {
      const period = age < span ? 'current' : 'previous'
      for (const r of bin) group(r.q)[period].push(r)
    }
    // Replay all history before filtering. A later pass cannot replace an earlier miss.
    const journal = rows.filter(({ q }) =>
      q.model === model && Array.isArray(q.board) && (!ratio || sizeOf(q) === ratio),
    )
    const queue = reviewState(journal, now, (q, r) => {
      if (today - ordinal(r.at) >= span) return
      const g = group(q)
      g.reviewed++
      if (r.loss === 0) g.passed++
    })
    for (const { q } of queue.due) group(q).due++
    for (const g of groups.values()) {
      for (const period of ['current', 'previous']) {
        const m = metrics(g[period])
        g[period] = { n: m.n, loss: m.loss, delta: m[g.role].delta }
      }
    }
    return [...groups.values()].sort((a, b) =>
      a.role === b.role ? a.ratio - b.ratio : a.role === 'bet' ? -1 : 1,
    )
  }
  function remix(q, count) {
    // A single global suit permutation preserves collisions, ties and the LP matrix.
    const suits = 'shdc'
    const swap = (c) => c[0] + suits[(suits.indexOf(c[1]) + 1 + count % 3) % 4]
    const pair = (h) => h.map(swap)
    return { ...q, board: q.board.map(swap), btn: q.btn.map(pair), bb: q.bb.map(pair) }
  }
  return { restore, unscored, reviewKey, sizeOf, deal, solve, analyze, grade, valid, weakness, trend, reviews, scenarios, remix }
})()
if (typeof module !== 'undefined') module.exports = Drill
