// Explain the heads-up drills only. Values are incremental BB from the
// current decision, so posted blinds never count as a second expense.
const DecisionCoach = (() => {
  const browser = typeof module === 'undefined'
  const river = browser ? Drill : require('./drill')
  const turn = browser ? Turn : require('./turn')
  const models = {
    'push-lp-1': browser ? Push : require('./push'),
    'flop-lp-1': browser ? Flop : turn.Flop,
    'turn-lp-1': turn,
    'river-lp-1': river,
  }
  const score = browser ? evaluate : require('./engine').evaluate
  const eps = 1e-7
  const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < eps
  const chance = v => Number.isFinite(v) && v >= 0 && v <= 1

  // Keep close comparisons legible even when rounding to two places would
  // turn both sides into the same number. Use extra precision in equations.
  function digits(a, b, places = 2) {
    while (places < 9 && +a.toFixed(places) === +b.toFixed(places)) places++
    return places
  }
  function number(n, places = 2) {
    if (Math.abs(n) < 1e-9) return '0'
    return n.toFixed(digits(n, 0, places)).replace(/0+$/, '').replace(/\.$/, '').replace('-', '−')
  }
  function pct(n, places = 2) {
    const value = n * 100
    return number(value, value === 100 ? places : digits(value, 100, places)) + '%'
  }

  // Vary a single probability while keeping the other payoffs fixed.
  // In particular, more folds can *reduce* value when being called is better.
  function simulate(experiment, x) {
    if (!experiment || typeof experiment !== 'object' || Array.isArray(experiment) || !chance(x)) return null
    const { axis, base, passive, intercept, slope } = experiment
    if (!['equity', 'fold'].includes(axis) || !chance(base) ||
        ![passive, intercept, slope].every(Number.isFinite) || passive < 0 ||
        (axis === 'equity' && (passive !== 0 || intercept >= 0 || slope <= 0))) return null
    const endpoint = intercept + slope
    if (!Number.isFinite(endpoint) || endpoint <= 0 || endpoint + eps < passive) return null
    const active = intercept + slope * x
    const diff = active - passive
    return Number.isFinite(active) && Number.isFinite(diff) ? { active, diff } : null
  }

  // River rows omit equity. Use the range table's solution when
  // available, or keep the latest solution for repeated reads of one deal.
  let last
  function riverFacts(row, solution) {
    const { q, freq, ev } = row
    const { board, btn, bb, index, pot, bet } = q
    if (!solution) {
      const key = JSON.stringify([board, btn, bb, bet / pot])
      if (last?.key !== key) last = { key, solution: river.analyze(q) }
      solution = last.solution
    }
    const attack = q.role === 'bet'
    const values = (attack ? solution.attack : solution.defend)[index]
    if (!values || !ev.every((v, k) => near(v, values[k] * pot)) ||
        !near(freq, (attack ? solution.x : solution.y)[index])) return null
    const hero = (attack ? btn : bb)[index]
    const ours = score([...board, ...hero])
    const weights = attack ? solution.y : solution.x
    let legal = 0, mass = 0, share = 0
    for (const [i, hand] of (attack ? bb : btn).entries()) {
      if (hand.some(c => hero.includes(c))) continue
      if (!chance(weights[i])) return null
      const theirs = score([...board, ...hand])
      legal++
      mass += weights[i]
      share += weights[i] * (ours === theirs ? 0.5 : +(ours > theirs))
    }
    return {
      checkEquity: attack ? values[0] : null,
      foldEquity: attack ? 1 - mass / legal : null,
      showdownEquity: mass > 1e-9 ? share / mass : null,
    }
  }

  function defense(row, equity, pre, total, tied, mixed) {
    const { q, ev } = row
    const cost = pre ? q.depth - 1 : q.bet
    if (!chance(equity) || !near(ev[0], 0) || !near(ev[1], equity * total - cost)) return null
    const threshold = cost / total
    const places = tied ? 2 : digits(equity * 100, threshold * 100)
    const call = ev[1] > 0
    const difference = tied ? '剛好打平' :
      (call ? '高出 ' : '還差 ') + number(100 * Math.abs(equity - threshold)) + ' 個百分點'
    const range = pre ? '對推牌範圍權益' : '對全下範圍權益'
    const cue = mixed ? `這題可混合。多練幾次相同局面，再看跟注頻率是否接近 ${pct(row.freq)}。` :
      pre ? '先扣掉已下的大盲，再用要補的籌碼除以雙方全下後的總池。' :
      '先算跟注門檻，再挑出對手會全下的牌，估算你能分到多少底池。'
    return {
      title: tied ? '跟注與棄牌等值' : call ? '權益足夠，跟注較好' : '權益不足，棄牌較好',
      reason: `再補 ${cost} BB，跟注後總池 ${total} BB，跟注門檻 ${pct(threshold, places)}。` +
        `${range} ${pct(equity, places)}，${difference}。`,
      cue,
      experiment: { axis: 'equity', base: equity, passive: ev[0], intercept: -cost, slope: total },
      steps: [
        pre ? `已下大盲 1 BB，還要補 ${q.depth} − 1 = ${cost} BB。總池為 2 × ${q.depth} = ${total} BB。` :
          `原底池加上對手全下和你的跟注，總池為 ${q.pot} + ${q.bet} + ${cost} = ${total} BB。`,
        `跟注門檻為 ${cost} ÷ ${total} ≈ ${pct(threshold, 5)}。只計入對手會全下的組合，平手各分一半。`,
        `跟注 EV ≈ ${pct(equity, 5)} × ${total} − ${cost} ≈ ${number(tied ? 0 : ev[1])} BB。棄牌 EV 為 0 BB。`,
      ],
    }
  }

  function offense(row, facts, pre, total, tied, mixed) {
    const { q, ev } = row
    const { checkEquity: check, foldEquity, showdownEquity: equity } = facts
    if (!chance(foldEquity) || (!pre && !chance(check)) || !near(ev[0], pre ? 0 : check * q.pot)) return null
    const noCalls = equity === null
    if (noCalls ? 1 - foldEquity > 1e-9 : !chance(equity) || foldEquity === 1) return null
    const fold = noCalls ? 1 : foldEquity
    const called = noCalls ? 0 : equity * total - q.bet
    if (!near(ev[1], fold * q.pot + (1 - fold) * called)) return null
    const passive = pre ? '棄牌' : '過牌'
    const shove = ev[1] > ev[0]
    const places = tied ? 2 : digits(...ev)
    const value = number(tied ? ev[0] : ev[1], places)
    // Break-even against the passive choice with the called equity held
    // fixed. The usual pure-bluff shortcut omits check-back value.
    const needsFolds = !noCalls && called < ev[0] - eps
    const target = needsFolds ? (ev[0] - called) / (q.pot - called) : null
    const precision = needsFolds && !tied ? digits(fold * 100, target * 100) : 2
    const reaction = noCalls ? '沒有跟注組合' : `被跟注時權益 ${pct(equity)}`
    const cue = mixed ? `這題可混合。多練幾次相同局面，再看全下頻率是否接近 ${pct(row.freq)}。` :
      noCalls ? `先看有沒有牌會跟注，再把原底池和${passive}的 EV 比一比。` :
      needsFolds ? `假設被跟注時權益不變，對手棄牌率達 ${pct(target, precision)} 時，全下和${passive}就能打平。` :
      tied ? '比較兩個動作的 EV，也留意平手時雙方各分一半底池。' :
      pre ? '先算大盲棄牌能贏多少，再看被跟注時還能拿回多少。' :
      '找出哪些較弱的牌願意跟注，再比較全下和過牌的收益。'
    const steps = [
      pre ? `已下小盲 0.5 BB，棄牌 EV 為 0 BB。全下還要補 ${q.depth} − 0.5 = ${q.bet} BB。` :
        `過牌到底權益 ${pct(check, 5)}，過牌 EV ≈ ${pct(check, 5)} × ${q.pot} ≈ ${number(ev[0], places)} BB。`,
      `對手棄牌時贏得原底池 ${q.pot} BB，這部分貢獻 ${pct(fold, 5)} × ${q.pot} ≈ ${number(fold * q.pot, 5)} BB。`,
    ]
    if (noCalls) steps.push(`對手全部棄牌，全下 EV 就是 ${q.pot} BB，無須估算攤牌權益。`)
    else {
      const pool = pre ? `2 × ${q.depth}` : `${q.pot} + 2 × ${q.bet}`
      const detail = needsFolds ? digits(called, ev[0], 5) : 5
      const branch = number(called, detail)
      const minusBranch = (called < 0 ? ' + ' : ' − ') + number(Math.abs(called), detail)
      const threshold = needsFolds && !mixed ?
        `打平所需的棄牌率 ≈ (${number(ev[0], detail)}${minusBranch}) ÷ (${q.pot}${minusBranch}) ≈ ${pct(target, precision)}。` : ''
      steps.push(
        `被跟注後總池為 ${pool} = ${total} BB，此時 EV ≈ ${pct(equity, 5)} × ${total} − ${q.bet} ≈ ${branch} BB。`,
        `全下 EV ≈ ${number(fold * q.pot, 5)} + ${pct(1 - fold, 5)} × (${branch}) ≈ ${value} BB。` + threshold,
      )
    }
    return {
      title: tied ? `全下與${passive}等值` : noCalls ? '全下能直接拿下底池' :
        !shove ? (pre ? '全下會虧損，棄牌較好' : '對手棄牌率不夠，過牌較好') :
        needsFolds ? '對手棄牌率夠高，全下較好' : '被跟注也划算，全下較好',
      reason: `對手棄牌率 ${pct(fold, precision)}，${reaction}。全下 EV 為 ${value} BB，` +
        `${passive} EV 為 ${number(ev[0], places)} BB。`,
      cue,
      experiment: noCalls ? null :
        { axis: 'fold', base: fold, passive: ev[0], intercept: called, slope: q.pot - called },
      steps,
    }
  }

  function explain(row, solution) {
    try {
      const { q, status, choice, freq, frequency, ev, loss, gap } = row
      const model = models[q.model]
      if (!model || !Number.isFinite(q.bet) || (status !== 'scored' && !(model === river && status === undefined)) ||
          !model.valid(row) || !Array.isArray(ev) || ev.length !== 2 ||
          !chance(freq) || !chance(frequency) || !near(frequency, choice ? freq : 1 - freq) ||
          loss < 0 || !near(loss, Math.max(...ev) - ev[choice]) || gap < 0 || gap > q.pot * 1e-8) return null
      const pre = q.model === 'push-lp-1'
      const total = pre ? 2 * q.depth : q.pot + 2 * q.bet
      const facts = model === river ? riverFacts(row, solution) : row
      if (!facts) return null
      const tied = near(...ev)
      const mixed = tied && freq > eps && freq < 1 - eps
      return q.role === 'bet' ? offense(row, facts, pre, total, tied, mixed) :
        defense(row, facts.showdownEquity, pre, total, tied, mixed)
    } catch {
      // Never show guessed coaching for an invalid or unreachable record.
      return null
    }
  }
  return { explain, simulate }
})()
if (typeof module !== 'undefined') module.exports = DecisionCoach
