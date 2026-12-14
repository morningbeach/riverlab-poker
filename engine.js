// Monetary units are BB. Every chip is worth 0.5 BB.
const RANKS = '23456789TJQKA',
  SUITS = 'shdc',
  DECK = [...RANKS].flatMap((r) => [...SUITS].map((s) => r + s))
const rank = (c) => RANKS.indexOf(c[0]) + 2
const streets = ['翻牌前', '翻牌', '轉牌', '河牌']
const hands = ['高牌', '一對', '兩對', '三條', '順子', '同花', '葫蘆', '四條', '同花順']
const seats = ['你', 'Milo', 'Kira', 'Atlas', 'Nova', 'Rio']
const positions = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
// Compare the best five directly. Each kicker takes one base-15 digit.
function evaluate(cards) {
  let counts = Array(15).fill(0),
    suits = { s: [], h: [], d: [], c: [] }
  for (let c of cards) {
    counts[rank(c)]++
    suits[c[1]].push(rank(c))
  }
  let values = [],
    pairs = [],
    sets = [],
    quads = []
  for (let v = 14; v >= 2; v--) {
    if (counts[v]) values.push(v)
    if (counts[v] >= 2) pairs.push(v)
    if (counts[v] >= 3) sets.push(v)
    if (counts[v] === 4) quads.push(v)
  }
  function straight(vs) {
    let run = 0
    for (let n = 14; n >= 1; n--) {
      run = vs.includes(n === 1 ? 14 : n) ? run + 1 : 0
      if (run === 5) return n + 4
    }
    return 0
  }
  function score(type, ...k) {
    let value = type
    for (let n = 0; n < 5; n++) value = value * 15 + (k[n] || 0)
    return value
  }
  let flush = Object.values(suits).find((s) => s.length >= 5)
  if (flush && straight(flush)) return score(8, straight(flush))
  if (quads.length)
    return score(
      7,
      quads[0],
      values.find((v) => v !== quads[0]),
    )
  if (sets.length && pairs.length > 1)
    return score(
      6,
      sets[0],
      pairs.find((v) => v !== sets[0]),
    )
  if (flush) return score(5, ...flush.sort((a, b) => b - a))
  if (straight(values)) return score(4, straight(values))
  if (sets.length) return score(3, sets[0], ...values.filter((v) => v !== sets[0]).slice(0, 2))
  if (pairs.length >= 2)
    return score(
      2,
      pairs[0],
      pairs[1],
      values.find((v) => v !== pairs[0] && v !== pairs[1]),
    )
  if (pairs.length) return score(1, pairs[0], ...values.filter((v) => v !== pairs[0]).slice(0, 3))
  return score(0, ...values)
}
const category = (cards) => Math.floor(evaluate(cards) / 15 ** 5)
function equity(hole, board, opponents = 1, trials = 700, random = Math.random) {
  const deck = DECK.filter((c) => !hole.includes(c) && !board.includes(c))
  let wins = 0
  for (let n = 0; n < trials; n++) {
    let count = 5 - board.length
    for (let i = 0; i < count + opponents * 2; i++) {
      const j = i + Math.floor(random() * (deck.length - i))
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
    }
    const run = board.concat(deck.slice(0, count)),
      hero = evaluate(run.concat(hole))
    let split = 1
    for (let i = 0; i < opponents; i++) {
      let k = count + 2 * i,
        opp = evaluate(run.concat(deck[k], deck[k + 1]))
      if (opp > hero) {
        split = 0
        break
      }
      if (opp === hero) split++
    }
    if (split) wins += 1 / split
  }
  return wins / trials
}
const live = (t) => t.p.filter((p) => !p.fold)
const pot = (t) => t.p.reduce((sum, p) => sum + p.total, 0)
const pos = (t, i) => positions[(i - t.btn + 6) % 6]
const half = (n) => Math.round(n * 2) / 2
function limits(t) {
  let p = t.p[t.turn],
    max = p.bet + p.stack,
    call = Math.min(p.stack, t.price - p.bet)
  let eligible = t.p.reduce((v, q) => v + Math.min(p.total + call, q.total), 0)
  return {
    call,
    max,
    min: Math.min(max, t.price + t.increment),
    ...(t.tournament && {eligible}),
    odds: call ? call / (eligible + call) : 0,
    raise:
      max > t.price &&
      (p.at == null || t.price - p.at >= t.increment) &&
      live(t).some((q) => q !== p && q.stack > 0),
  }
}
// Preserve the original ledger. Re-price showdown pots on a copy to flag
// past extra-kicker results without changing historical stacks or decisions.
function showdownAudit(t) {
  if (!t.show || t.board.length !== 5 || t.evaluator === 'best5-v2') return
  if (!t.p.every(p => [p.initial, p.total, p.win].every(Number.isFinite))) return
  const copy = { ...t, p: t.p.map(p => ({ ...p, stack: p.stack - p.win })) }
  settle(copy)
  if (copy.p.every((p,i) => p.win === t.p[i].win)) return
  return { evaluator: 'best5-v2', netBB: copy.net, winners: copy.winners, pots: copy.pots }
}
function settle(t) {
  let alive = live(t),
    levels = [...new Set(t.p.map((p) => p.total))].sort((a, b) => a - b),
    last = 0
  t.p.forEach((p) => (p.win = 0))
  t.pots = []
  const order = p => (p.id - t.btn + t.p.length - 1) % t.p.length
  for (let level of levels) {
    let contributors = t.p.filter((p) => p.total >= level),
      chips = (level - last) * contributors.length
    last = level
    if (!chips) continue
    let eligible = contributors.filter((p) => !p.fold)
    if (!eligible.length) eligible = alive
    let best = Math.max(...eligible.map((p) => evaluate([...p.hole, ...t.board])))
    let winners = eligible
      .filter((p) => evaluate([...p.hole, ...t.board]) === best)
      .sort((a, b) => order(a) - order(b))
    let units = chips * 2
    winners.forEach(
      (w, i) =>
        (w.win += (Math.floor(units / winners.length) + (i < units % winners.length ? 1 : 0)) / 2),
    )
    t.pots.push({ chips, winners: winners.map((w) => w.id), refund: contributors.length === 1 })
  }
  t.done = true
  t.show = alive.length > 1
  t.p.forEach((p) => (p.stack += p.win))
  t.net = t.p[0].stack - t.p[0].initial
  t.winners = [...new Set(t.pots.filter((x) => !x.refund).flatMap((x) => x.winners))]
}
// Advance only to a legal decision. A short all-in need not reopen raising.
function advance(t) {
  while (!t.done) {
    let active = live(t),
      able = active.filter((p) => p.stack > 0)
    if (active.length === 1) return settle(t)
    // Once no further betting is possible, only a live wager can be called.
    if (t.level && !t.street && able.length===1) t.price=Math.max(...active.map(p=>p.bet))
    for (let n = 0; n < t.p.length; n++) {
      t.turn = (t.turn + 1) % t.p.length
      let p = t.p[t.turn]
      if (!p.fold && p.stack && (p.bet < t.price || (p.at == null && able.length > 1))) return
    }
    if (t.street === 3) return settle(t)
    t.street++
    t.turn = t.btn
    t.price = 0
    t.increment = t.level?.big || 1
    t.board.push(...t.deck.splice(0, t.street === 1 ? 3 : 1))
    t.p.forEach((p) => {
      p.bet = 0
      p.at = null
      p.action = p.fold ? '棄牌' : p.stack ? '' : '全下'
    })
  }
}
function pay(p, n) {
  p.bet += n
  p.total += n
  p.stack -= n
}
function act(t, action, to) {
  if (t.done) throw Error('Hand complete')
  let i = t.turn,
    p = t.p[i],
    l = limits(t),
    before = pot(t),
    amount = 0,
    label
  if (action === 'fold') {
    p.fold = true
    label = '棄牌'
  } else if (action === 'call') {
    amount = l.call
    pay(p, amount)
    label = amount ? '跟注' : '過牌'
  } else if (action === 'raise' && l.raise && to >= l.min && to <= l.max && half(to) === to) {
    label = t.price ? '加注至' : '下注'
    amount = to
    pay(p, to - p.bet)
    t.increment = Math.max(t.increment, to - t.price)
    t.price = to
  } else throw Error('Illegal action')
  if (!p.stack) label = action === 'call' ? '跟注全下' : '全下至'
  p.at = t.price
  p.action = label + (amount ? ' ' + amount : '')
  t.log.push({
    i,
    s: t.street,
    action,
    label,
    amount,
    before,
    call: l.call,
    ...(t.tournament && i===0 && l.call>0 && {eligible:l.eligible}),
    odds: l.odds,
    canRaise: l.raise,
  })
  advance(t)
}
function deal(id, num = 1, depth = 100, btn = 0, preset) {
  const deck = shuffle(DECK.filter((c) => !preset?.includes(c)))
  let t = {
    id,
    num,
    depth,
    btn,
    price: 1,
    increment: 1,
    street: 0,
    board: [],
    deck,
    turn: (btn + 2) % 6,
    log: [],
    done: false,
    p: seats.map((_, i) => {
      const stack = preset || !i ? depth : half(depth * (0.5 + Math.random()))
      return {
        id: i,
        hole: i === 0 && preset ? preset.slice(0, 2) : deck.splice(0, 2),
        stack,
        initial: stack,
        bet: 0,
        total: 0,
        action: '',
        at: null,
        fold: false,
      }
    }),
  }
  if (preset) deck.unshift(...preset.slice(2))
  for (let n = 1; n <= 2; n++) {
    let p = t.p[(btn + n) % 6]
    pay(p, n / 2)
    p.action = n === 1 ? '小盲' : '大盲'
  }
  advance(t)
  return t
}
// Each first hand is a playable exercise. Undealt cards and opponents remain random.
function exercise(id) {
  let hole = ['As Qs Js 7d 2s', 'Kh Kd', '9h 8h Th 7c 3d 2h', 'Ac Jd', '6c 6d Qc 6h 4s'][id].split(' ')
  let t = deal(id, 1, 100, 0, hole)
  const lines = [
    ['f', 'r', 'c', 'c', 'f', 'c', 'x', 'b', 'f'],
    ['f', 'f', 'r'],
    ['f', 'f', 'r', 'c', 'f', 'c', 'x', 'b', 'c', 'c', 'x', 'b'],
    ['r', 'f', 'c'],
    ['f', 'r', 'f', 'c', 'f', 'c', 'x', 'b'],
  ]
  for (let step of lines[id]) {
    if (step === 'f') act(t, 'fold')
    else if (step === 'r' || step === 'b') act(t, 'raise', step === 'r' ? 2.5 : t.street === 1 ? 4 : 12)
    else act(t, 'call')
  }
  t.scriptedCount = t.log.length
  t.exercise = true
  return t
}
function bot(t, random = Math.random) {
  let p = t.p[t.turn],
    { call, odds, raise, min, max } = limits(t),
    [a, b] = p.hole.map(rank).sort((a, b) => b - a)
  let style = [0, -0.05, 0.06, 0.01, -0.09, 0.09, -0.03, 0.04, -0.07][p.id]
  const noise = random(),
    potSize = pot(t)
  let attack = false,
    defend = true,
    target
  if (!t.street) {
    let value =
      a === b
        ? 0.58 + a * 0.03
        : (a + b) / 32 + (p.hole[0][1] === p.hole[1][1] ? 0.075 : 0) + (a - b <= 2 ? 0.05 : 0)
    const big = t.level?.big || 1
    const price = t.price/big
    let threshold = (price === 1 ? 0.57 : price <= 4 ? 0.63 : price <= 12 ? 0.77 : 0.89) + style
    if (['BTN', 'CO', 'BB', 'BTN/SB'].includes(t.tournament ? p.role : pos(t, p.id))) threshold -= 0.07
    defend = value + noise * 0.16 > threshold
    attack = value + noise * 0.14 > threshold + (price === 1 ? 0.09 : 0.18) && noise < 0.94
    target = price === 1 ? 2.5*big + Math.max(0, potSize - 1.5*big) : t.price * 3
  } else {
    let e = equity(p.hole, t.board, live(t).length - 1, 96, random) - style
    defend = e > odds + 0.07 + Math.min(0.2, (call / potSize) * 0.26) || noise < 0.045
    attack = (e > (call ? 0.81 : 0.58) && noise < 0.73) || (noise < 0.085 && e < 0.38)
    target = t.price + (potSize + call) * [0.33, 0.55, 0.75, 1][Math.floor(random() * 4)]
  }
  if (raise && attack) act(t, 'raise', Math.max(min, Math.min(max, half(target))))
  else act(t, call && !defend ? 'fold' : 'call')
  t.log.at(-1).at = Date.now()
}
function untilHero(t) {
  while (!t.done && (t.turn !== 0 || t.p[0].fold)) bot(t)
  return t
}
if (typeof module !== 'undefined')
  module.exports = {
    evaluate,
    category,
    equity,
    deal,
    act,
    exercise,
    limits,
    untilHero,
    settle,
    advance,
    pot,
    DECK,
  }

// Reconstruct a hero decision without keeping duplicate snapshots of every street.
function handFrame(source, index, num = source.num) {
  const t = structuredClone(source)
  if (!Number.isInteger(index) || index < 0 || index > source.log.length) throw Error('Invalid frame')
  for (let key of [
    'net',
    'pots',
    'winners',
    'show',
    'star',
    'completedAt',
    'draft',
    'hinted',
    'sourceStep',
  ])
    delete t[key]
  t.num = num
  t.log = []
  t.done = false
  t.street = 0
  t.price = 1
  t.increment = 1
  t.deck = t.board.concat(t.deck)
  t.board = []
  t.turn = (t.btn + 2) % 6
  t.replay = true
  t.p = t.p.map(({ id, hole, initial }) => ({
    id,
    hole,
    initial,
    stack: initial,
    total: 0,
    bet: 0,
    at: null,
    fold: false,
    action: '',
  }))
  for (let n = 1; n <= 2; n++) {
    let p = t.p[(t.btn + n) % 6]
    pay(p, n / 2)
    p.action = n === 1 ? '小盲' : '大盲'
  }
  advance(t)
  for (let a of source.log.slice(0, index)) {
    if (a.i !== t.turn || a.s !== t.street) throw Error('Replay diverged')
    act(t, a.action, a.amount)
  }
  return t
}
function replayDecision(source, index, num) {
  if (source.log[index]?.i !== 0) throw Error('Not a hero decision')
  const t = handFrame(source, index, num)
  if (t.done || t.turn !== 0) throw Error('Replay diverged')
  t.sourceStep = index
  return t
}
if (typeof module !== 'undefined') Object.assign(module.exports, { handFrame, replayDecision, showdownAudit })

// Six- and nine-seat simulation. A hand and each bot decision have independent
// streams so restoring public actions never consumes the next deal's RNG.
function sixRandom(seed) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
// All balances remain in opening BB, including after a level change.
function sixLevel(num,settings) {
  const {every,ante} = settings
  if (![0,6,12].includes(every) || ![0,0.5].includes(ante)) throw Error('Invalid blind schedule')
  const step = every ? Math.min(5,Math.floor((num-1)/every)) : 0
  const big = 2**step
  return {big,small:big/2,ante,next:every && step<5 ? (step+1)*every+1 : null}
}
// Fixed stack distributions. The first seat is the player on the button.
const finalStarts={
  'final-4':[12,36,26,6],
  'final-3':[20,20,20],
  'final-2':[10,30],
}
function sixHand(seed,num,stacks,previousButton,previousBig,settings) {
  const occupied = stacks.filter(x=>x>0).length
  if (![2,3,4,6,9].includes(stacks.length) || stacks.some(x=>x<0 || !Number.isSafeInteger(2*x)) || occupied<2)
    throw Error('Invalid stacks')
  function next(i) {
    do { i = (i+1)%stacks.length } while (!stacks[i])
    return i
  }
  // When going heads-up the previous big blind must not post twice.
  let btn = next(previousButton)
  if (occupied===2 && next(btn)===previousBig) btn=previousBig
  const sb = occupied===2 ? btn : next(btn), bb = next(sb)
  const random = sixRandom(seed ^ Math.imul(num,0x9e3779b9))
  const deck = [...DECK]
  for (let i=deck.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1))
    ;[deck[i],deck[j]]=[deck[j],deck[i]]
  }
  const t = {tournament:true,seed,num,btn,sb,bb,deck,board:[],street:0,turn:bb,
    price:1,increment:1,log:[],done:false,p:stacks.map((stack,id)=>({
      id,stack,initial:stack,hole:stack ? deck.splice(0,2) : [],fold:!stack,
      bet:0,total:0,at:null,action:'',role:'',
    }))}
  if (stacks.length===4) t.awards=[50,30,20]
  if (settings) {
    t.settings = settings
    t.level = sixLevel(num,settings)
    t.price = t.increment = t.level.big
    for (const p of t.p) {
      // Antes contribute to pots but never reduce a player's live call.
      p.ante = Math.min(p.stack,t.level.ante)
      p.stack -= p.ante
      p.total = p.ante
      if (p.initial && !p.stack) p.action='前注全下'
    }
  }
  let seat = btn
  const positions = occupied<=6 ? ['UTG','HJ','CO'].slice(6-occupied) :
    ['UTG',...['UTG+1','UTG+2'].slice(0,occupied-7),'LJ','HJ','CO']
  for (const role of occupied===2 ? ['BTN/SB','BB'] : ['BTN','SB','BB',...positions]) {
    t.p[seat].role=role
    seat=next(seat)
  }
  for (const i of [sb,bb]) {
    const p = t.p[i]
    const owed = i===sb ? t.price/2 : t.price
    pay(p,Math.min(p.stack,owed))
    if (p.bet) p.action=(i===sb ? '小盲' : '大盲')+(p.stack?'':'全下')
  }
  if (!settings && occupied===2 && t.p[bb].bet<1) t.price=t.p[bb].bet
  advance(t)
  return t
}
// Standings are derived from settled balances. Players eliminated on the
// same deal share their occupied payout slots only when initial stacks tie.
function sixStandings(t) {
  const prior=t.exits || []
  if (!t.done) return prior
  const live=t.p.filter(p=>p.stack>0)
  const out=t.p.filter(p=>p.initial && !p.stack).sort((a,b)=>b.initial-a.initial || a.id-b.id)
  const results=[], awards=t.awards||[65,35]
  if (live.length===1) results.push({seat:live[0].id,hand:t.num,place:1,slot:1,tied:1,points:awards[0]})
  for (let i=0;i<out.length;) {
    let j=i+1
    while (j<out.length && out[j].initial===out[i].initial) j++
    const place=live.length+i+1, tied=j-i
    const points=awards.slice(place-1,place-1+tied).reduce((n,x)=>n+x,0)/tied
    for (let k=i;k<j;k++)
      results.push({seat:out[k].id,hand:t.num,place,slot:live.length+k+1,tied,points})
    i=j
  }
  return results.concat(prior)
}
function sixNext(t) {
  if (!t.done || !t.tournament || t.p.filter(p=>p.stack).length<2) throw Error('Cannot continue')
  const next=sixHand(t.seed,t.num+1,t.p.map(p=>p.stack),t.btn,t.bb,t.settings)
  next.exits=sixStandings(t)
  return next
}
function sixBots(t) {
  while (!t.done && t.turn!==0) {
    const rng = sixRandom(t.seed ^ Math.imul(t.num,0x85ebca6b) ^ Math.imul(t.log.length+1,0xc2b2ae35))
    bot(t,rng)
    delete t.log.at(-1).at
  }
  return t
}
// Rebuild only from the seed and legal moves. Do not accept saved balances,
// hole cards, winner names or positions as inputs.
function sixRestore(data,visit,beforeHero) {
  const {model,seed,depth,hands} = data
  const preset=typeof model==='string' && Object.hasOwn(finalStarts,model) && finalStarts[model]
  const capacity=preset?preset.length:model==='nine-1'?9:6
  const invalid=preset ? depth!==preset[0] || data.settings?.every!==6 || data.settings?.ante!==0 :
    ![20,50,100].includes(depth) || (model==='six-2' || model==='nine-1' ? !data.settings :
      model!=='six-1' || data.settings!==undefined)
  if (invalid || seed!==(seed>>>0) || !Array.isArray(hands) || !hands.length) throw Error('Invalid competition')
  let t
  for (const log of hands) {
    t = t ? sixNext(t) : sixHand(seed,1,preset||Array(capacity).fill(depth),capacity-1,undefined,data.settings)
    if (!Array.isArray(log)) throw Error('Invalid log')
    for (const [seat,action,amount] of log) {
      if (t.turn!==seat) throw Error('Wrong seat')
      if (beforeHero && seat===0) beforeHero(t)
      act(t,action,amount)
      if (t.log.at(-1).amount!==amount) throw Error('Wrong amount')
    }
    if (visit) visit(t)
  }
  if (!t.done && t.turn!==0) throw Error('Incomplete decision')
  return t
}
if (typeof module!=='undefined') Object.assign(module.exports,{sixHand,sixNext,sixBots,sixRestore,sixStandings,finalStarts})
