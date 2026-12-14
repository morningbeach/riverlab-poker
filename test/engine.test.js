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

test('six-2 levels use opening chips, ante before blinds, live short calls and postflop minimum',()=>{
  const {sixHand,limits,act,pot}=require('../engine')
  const start=(stacks,num=7,every=6)=>sixHand(112,num,stacks,5,undefined,{every,ante:0.5})
  const t=start([20,20,20,0,0,0])
  assert.deepEqual(t.level,{big:2,small:1,next:13,ante:0.5})
  assert.equal(pot(t),4.5)
  assert.equal(limits(t).call,2)
  assert.equal(limits(t).min,4)
  act(t,'call')
  act(t,'call')
  act(t,'call')
  assert.equal(t.street,1)
  assert.equal(limits(t).min,2)
  assert.throws(()=>act(t,'raise',1))
  const short=start([20,1,1.5,0,0,0])
  assert.deepEqual(short.p.slice(0,3).map(p=>p.bet),[0,0.5,1])
  assert.equal(limits(short).call,1)
  assert.equal(limits(short).raise,false)
  act(short,'call')
  assert.ok(short.done)
  assert.deepEqual(short.pots.map(p=>p.chips),[3,1])
  assert.equal(short.p.reduce((n,p)=>n+p.stack,0),22.5)
  const empty=start([0.5,0.5,0.5,0,0,0])
  assert.ok(empty.done && !empty.log.length)
  assert.equal(empty.pots[0].chips,1.5)
  assert.equal(start([10,10,10,0,0,0],12,12).level.big,1)
  assert.equal(start([10,10,10,0,0,0],13,12).level.big,2)
  assert.equal(start([10,10,10,0,0,0],50,0).level.big,1)
  assert.deepEqual(start([10,10,10,0,0,0],50).level,{small:16,big:32,next:null,ante:0.5})
})

test('six-2 resume before and after level transitions reproduces all public actions and chip balances',()=>{
  const {sixHand,sixRestore,sixNext,act}=require('../engine')
  for (const every of [6,12]) for (const ante of [0,0.5]) {
    const settings={every,ante}, data={model:'six-2',settings,seed:33,depth:100,hands:[]}
    let t=sixHand(data.seed,1,Array(6).fill(100),5,undefined,settings)
    for(let i=1;i<=14;i++) {
      while(!t.done) act(t,'fold')
      data.hands.push(t.log.map(a=>[a.i,a.action,a.amount]))
      assert.deepEqual(sixRestore(data),t)
      assert.equal(t.p.reduce((n,p)=>n+p.stack,0),600)
      t=sixNext(t)
      assert.deepEqual(sixNext(sixRestore(data)),t)
    }
    for (const bad of [null,{}, {every:5,ante}, {every,ante:1}])
      assert.throws(()=>sixRestore({...data,settings:bad}))
    assert.throws(()=>sixRestore({...data,model:'six-1'}))
  }
})

test('six-2 stress: 500 staggered starts with blinds, antes, short stacks and side pots conserve all chips',()=>{
  const {sixHand,act,limits}=require('../engine')
  for(let seed=1;seed<=500;seed++) {
    const settings={every:seed%2?6:12,ante:seed%3?0.5:0}
    let stacks=Array.from({length:6},(_,j)=>0.5+((seed*(j+3)+j)%59)/2)
    const total=stacks.reduce((n,v)=>n+v)
    let btn=5, bb
    for(let n=1;stacks.filter(Boolean).length>1;n++) {
      assert.ok(n<100,'seed '+seed)
      const t=sixHand(seed,n+seed%40,stacks,btn,bb,settings)
      btn=t.btn
      bb=t.bb
      while(!t.done) {
        const l=limits(t)
        assert.ok(l.call>=0)
        assert.ok(t.p[t.turn].stack>0)
        act(t,l.raise && (seed+n+t.turn)%3 ? 'raise':'call',l.max)
      }
      stacks=t.p.map(p=>p.stack)
      assert.ok(stacks.every(x=>x>=0))
      assert.equal(stacks.reduce((a,b)=>a+b),total)
    }
  }
})

test('six standings share only occupied prize slots on same-hand busts',()=>{
  const {sixStandings}=require('../engine')
  function rank(initial) {
    return sixStandings({done:true,num:3,p:initial.map((v,id)=>({id,initial:v,stack:id?0:100}))})
  }
  const tie=rank([30,15,10,15,15,15])
  assert.deepEqual(tie.map(r=>[r.place,r.points]),[[1,65],[2,8.75],[2,8.75],[2,8.75],[2,8.75],[6,0]])
  const different=rank([30,15,10,20,15,10])
  assert.deepEqual(different.map(r=>r.place),[1,2,3,3,5,5])
  assert.equal(different[1].seat,3)
  assert.equal(different[1].points,35)
})

for (const capacity of [6,9]) test('500 seeded '+capacity+'-seat tournaments: complete placements, unique champion, conserved prizes and exact recovery',()=>{
  const {sixHand,sixNext,sixRestore,sixStandings,limits,act}=require('../engine')
  for(let seed=1;seed<=500;seed++) {
    const settings={every:[0,6,12][seed%3],ante:seed%2?0.5:0}
    const depth=[20,50,100][seed%3]
    const data={seed,depth,model:capacity===6?'six-2':'nine-1',settings,hands:[]}
    let t=sixHand(seed,1,Array(capacity).fill(depth),capacity-1,undefined,settings)
    for(;;) {
      assert.ok(t.num<120,'seed '+seed)
      while (!t.done) {
        const l=limits(t)
        const move=t.num<=seed%14 ? 'fold' : l.raise?'raise': (t.num+t.turn+seed)%4===0?'fold':'call'
        act(t,move,l.max)
      }
      data.hands.push(t.log.map(a=>[a.i,a.action,a.amount]))
      assert.equal(t.p.reduce((n,p)=>n+p.stack,0),depth*capacity)
      if(t.p.filter(p=>p.stack).length===1) break
      const next=sixNext(t)
      if (t.num===6) assert.deepEqual(sixNext(sixRestore(data)),next)
      t=next
    }
    const result=sixStandings(t)
    assert.equal(new Set(result.map(r=>r.seat)).size,capacity)
    assert.equal(result.length,capacity)
    assert.deepEqual(result.map(r=>r.slot),Array.from({length:capacity},(_,i)=>i+1))
    assert.equal(result.filter(r=>r.place===1).length,1)
    assert.equal(t.p[result[0].seat].stack,depth*capacity)
    assert.ok(Math.abs(result.reduce((n,r)=>n+r.points,0)-100)<1e-9)
    assert.deepEqual(sixStandings(sixRestore(data)),result)
  }
})

test('tournament lesson logs only the eligible amount at the instant of a short call',()=>{
  const E=require('../engine')
  const t=E.sixHand(41,1,[4,100,100,100,0,0],5)
  E.act(t,'raise',20)
  E.act(t,'call')
  const r=t.log.at(-1)
  assert.equal(r.before,21.5)
  assert.equal(r.call,4)
  assert.equal(r.eligible,5.5)
  assert.equal(r.odds,4/9.5)
  E.act(t,'raise',60)
  assert.equal(r.eligible,5.5)
})

test('nine seats rotate past empty chairs, short blinds and antes through heads-up',()=>{
  const {sixHand}=require('../engine')
  const schedule={every:6,ante:0.5}
  const t=sixHand(11,1,Array(9).fill(20),8,undefined,schedule)
  assert.deepEqual(t.p.map(p=>p.role),['BTN','SB','BB','UTG','UTG+1','UTG+2','LJ','HJ','CO'])
  assert.equal(new Set(t.p.flatMap(p=>p.hole)).size,18)
  for(const seat of [3,4,5,6,7,8,0,1,2]) {
    assert.equal(t.turn,seat)
    act(t,'call')
  }
  assert.equal(t.street,1)
  assert.equal(t.turn,1)
  assert.equal(pot(t),13.5)
  for(let players=3;players<=9;players++) {
    const stacks=Array.from({length:9},(_,i)=>i<players?20:0)
    const hand=sixHand(7,1,stacks,players-1,undefined,schedule)
    assert.equal(new Set(hand.p.filter(p=>p.initial).map(p=>p.role)).size,players)
    assert.equal(hand.turn,3%players)
  }
  const short=sixHand(11,7,[0,1,0,0,1.5,0.5,0,20,30],7,undefined,schedule)
  assert.deepEqual([short.btn,short.sb,short.bb,short.turn],[8,1,4,7])
  assert.equal(short.p[1].bet,0.5)
  assert.equal(short.p[4].bet,1)
  assert.equal(short.p[5].bet,0)
  assert.equal(limits(short).call,2)
  assert.deepEqual(short.p[6].hole,[])
  const hu=sixHand(11,13,[0,0,0,20,0,0,0,0,30],7,3,schedule)
  assert.deepEqual([hu.btn,hu.sb,hu.bb,hu.turn],[3,3,8,3])
  act(hu,'call')
  act(hu,'call')
  assert.equal(hu.turn,8)
})

test('nine-seat side pot odd chip starts left of button even past seat six',()=>{
  const t={btn:6,board:split('As Ks Qs Js Ts'),p:[0,0.5,0,0,0,1,0,1,1].map((total,id)=>({
    id,total,stack:0,hole:[],initial:total,fold:!total || id===8
  }))}
  settle(t)
  assert.deepEqual(t.pots.map(p=>p.winners),[[7,1,5],[7,5]])
  assert.deepEqual([t.p[7].win,t.p[1].win,t.p[5].win],[2,0.5,1])
})

test('500 seeds per final start: every hand conserves chips, payouts and ICM, including replay to the last seat',()=>{
  const E=require('../engine'),S=require('../study')
  for (const [model,stacks] of Object.entries(E.finalStarts)) {
    const settings={every:6,ante:0}, total=stacks.reduce((a,b)=>a+b)
    for(let seed=1;seed<=500;seed++) {
      const data={model,depth:stacks[0],seed,settings,hands:[]}
      let t=E.sixHand(seed,1,stacks,stacks.length-1,undefined,settings)
      for(;;) {
        assert.ok(t.num<120)
        while (!t.done) {
          const l=E.limits(t)
          const move=t.num<=seed%12?'fold':l.raise?'raise':(seed+t.num+t.turn)%5===0?'fold':'call'
          E.act(t,move,l.max)
        }
        data.hands.push(t.log.map(a=>[a.i,a.action,a.amount]))
        assert.equal(t.p.reduce((n,p)=>n+p.stack,0),total)
        if (t.p[0].initial) {
          const lesson=S.sixLesson(t)
          assert.ok(Number.isFinite(lesson.delta))
          if(!t.p[0].stack || t.p[0].stack===total)
            assert.equal(lesson.after.value,E.sixStandings(t).find(r=>!r.seat).points)
        }
        if (t.p.filter(p=>p.stack).length===1) break
        t=E.sixNext(t)
      }
      const ranks=E.sixStandings(t)
      assert.deepEqual(ranks,E.sixStandings(E.sixRestore(data)))
      assert.equal(ranks.length,stacks.length)
      assert.equal(ranks.filter(r=>r.place===1).length,1)
      assert.ok(Math.abs(ranks.reduce((n,r)=>n+r.points,0)-100)<1e-9)
    }
  }
})

test('four-way bubble shares second and third when co-eliminated, keeps 20 for third after bubble',()=>{
  const E=require('../engine'),S=require('../study')
  const t={tournament:true,done:true,num:1,awards:[50,30,20],p:[12,12,20,6].map((initial,id)=>({initial,id,stack:id===2?50:0}))}
  assert.deepEqual(E.sixStandings(t).map(x=>x.points),[50,25,25,0])
  assert.equal(S.sixLesson(t).after.value,25)
  const before=[{total:5,stack:5},{total:10,stack:0},{total:0,stack:10,fold:true},{total:0,stack:0,fold:true}]
  const q=S.allInPrice(before,5,t.awards)
  assert.equal(q.lose.points,20)
  assert.ok(q.need>q.chips)
  assert.throws(()=>E.sixRestore({model:'final-4',depth:99,seed:1,hands:[[]],settings:{every:6,ante:0}}))
})
