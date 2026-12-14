const test = require('node:test'),
  assert = require('node:assert/strict')
const S = require('../study'),
  E = require('../engine')
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b)
const ranges = Object.fromEntries(S.spots.map((p) => [p, S.preset(p)]))
test('169 unique classes partition all 1326 holdings and five RFI charts', () => {
  assert.equal(new Set(S.grid).size, 169)
  const all = new Set()
  for (let k of S.grid) {
    assert.equal(S.combos[k].length, k.length === 2 ? 6 : k[2] === 's' ? 4 : 12)
    for (let h of S.combos[k]) {
      all.add(h.join(''))
      assert.equal(S.key(h), k)
      assert.equal(S.key([...h].reverse()), k)
    }
  }
  assert.equal(all.size, 1326)
  for (let p of S.spots) {
    assert.ok(ranges[p].includes('AA'))
    assert.ok(!ranges[p].includes('72o'))
  }
  assert.equal(S.count(ranges.BTN), 586)
  assert.equal(S.key(['6s', '4s']), '64s')
})
test('RFI questions follow custom ranges. Answers can only be submitted once', () => {
  const t = { history: [], misses: [], q: S.opening('UTG', 'AA', []) }
  assert.equal(t.q.correct, 0)
  assert.ok(S.grade(t, 1, 'day'))
  assert.ok(!S.grade(t, 0, 'day'))
  assert.equal(t.history.length, 1)
  for (let n of [1, 0]) {
    t.q = S.question('misses', ranges, t.misses, t.history)
    assert.equal(t.q.id, 'UTG-AA')
    assert.equal(t.q.correct, 1)
    S.grade(t, 1, 'day')
    assert.equal(t.misses.length, n)
  }
})
test('every math question has three distinct options including the correct price', () => {
  for (let k of ['price', 'bluff'])
    for (let i = 0; i < 200; i++) {
      const q = S.question(k, ranges, [], [])
      assert.equal(new Set(q.choices).size, 3)
      assert.equal(q.choices[q.correct], S.pct(q.bet / (q.pot + (k === 'price' ? 2 : 1) * q.bet)))
    }
  let q = S.numbers('price', 20, 12)
  assert.equal(q.choices[q.correct], '27.3%')
})
test('range enumeration accounts for blockers, board ties, nuts, empty and invalid input', () => {
  const royal = ['Ah', 'Kh', 'Qh', 'Jh', 'Th']
  const a = S.river(['2d', '2c'], royal, S.grid, E.evaluate)
  assert.equal(a.n, 990)
  assert.equal(a.ties, 990)
  assert.equal(a.equity, 0.5)
  assert.equal(S.river(['Ac', 'Ad'], royal, ['AA'], E.evaluate).equity, null)
  let b = S.river(['Ah', 'Kh'], ['Qh', 'Jh', 'Th', '3s', '4s'], S.grid, E.evaluate)
  assert.equal(b.wins, 990)
  assert.throws(() => S.river(['Ah', 'Ad'], royal, S.grid, E.evaluate))
})
test('statistics separate scripted and replay decisions and identify 100BB discrepancies', () => {
  const utg = E.deal(0, 1, 100, 3)
  utg.p[0].hole = ['As', 'Ac']
  E.act(utg, 'fold')
  let d = S.diagnose(
    [utg, { ...utg, replay: true }, { ...utg, exercise: true }, { ...utg, depth: 40 }],
    ranges,
  )
  assert.equal(d.report.UTG.opp, 1)
  assert.equal(d.report.UTG.diff[0].k, 'AA')
  d = S.diagnose(
    [
      {
        ...utg,
        log: [
          { i: 3, s: 0, action: 'raise' },
          { i: 0, s: 0, action: 'raise', call: 3 },
          { i: 3, s: 0, action: 'call' },
          { i: 3, s: 1, action: 'call' },
          { i: 0, s: 1, action: 'raise' },
        ],
      },
    ],
    ranges,
  )
  assert.deepEqual([d.three, d.threeOpp, d.cbet, d.cbetOpp], [1, 1, 1, 1])
})
test('ICM placement and prize conservation for two through nine players', () => {
  for (let n = 2; n <= 9; n++) {
    let stacks = Array.from({ length: n }, (_, i) => 10 * (i + 1)),
      prizes = [55, 28, 17].slice(0, n)
    let { ev, place } = S.icm(stacks, prizes),
      sum = (a) => a.reduce((a, b) => a + b, 0)
    close(sum(ev), sum(prizes))
    for (let j = 0; j < n; j++) {
      close(sum(place[j]), 1)
      close(sum(place.map((a) => a[j])), 1)
      close(place[j][0], stacks[j] / sum(stacks))
    }
  }
  for (let v of S.icm([25, 25, 25, 25], [50, 30, 20]).ev) close(v, 25)
  assert.throws(() => S.icm([10, 0], [100]))
  assert.throws(() => S.icm([10, 30], [30, 70]))
  assert.throws(() => S.icm([10, 30], [30, 20, 10]))
})
test('ICM duel handles winner-take-all, paid eliminations, and equal payouts', () => {
  close(S.bubble([40, 30, 20, 10], [100]).need, 0.5)
  close(S.bubble([10, 10], [60, 40]).need, 0.5)
  assert.equal(S.bubble([10, 10], [50, 50]).need, null)
  assert.ok(S.bubble([40, 30, 20, 10], [50, 30, 20]).need > 0.5)
})

test('river-weight-1 crosses exactly at 3/8 and agrees with enumeration for equal weights', () => {
  const sample = range => S.river(['Ts', 'Th'], ['2h','4d','6c','8s','9d'], range, E.evaluate)
  const pairs = sample(['AA','KK','QQ']), ak = sample(['AKo','AKs'])
  const calc = w => S.riverWeight(pairs, ak, w, 6, 2)
  assert.equal(calc(0).ev, -2)
  assert.equal(calc(0).crossing, 3/8)
  assert.equal(calc(0).opposite, 200)
  assert.equal(calc(100).opposite, 0)
  close(calc(100).equity, sample(['AA','KK','QQ','AKo','AKs']).equity)
  for (let i = 0; i <= 200; i++) close(calc(i).ev, 8 * 16*i / (1800 + 16*i) - 2)
  assert.equal(S.riverWeight(pairs, ak, 75, 6, 4).ev, 0)
  for (const w of [-1, 201, 0.5, NaN]) assert.throws(() => calc(w))
})

test('weighted river accounts for dead AK combinations and board ties', () => {
  const sample = (hole, board, range) => S.river(hole, board, range, E.evaluate)
  const r = cards => [sample(cards.slice(0,2), cards.slice(2), ['AA','KK','QQ']),
    sample(cards.slice(0,2), cards.slice(2), ['AKo','AKs'])]
  const blocked = r('As Ah Ac Ad 7s 9d 3h'.split(' '))
  assert.equal(blocked[1].n, 0)
  assert.deepEqual(S.riverWeight(...blocked, 0, 6, 2), S.riverWeight(...blocked, 200, 6, 2))
  const tied = r('Ac Kd Ts Js Qs Ks As'.split(' '))
  assert.equal(tied[1].n, 4)
  assert.equal(S.riverWeight(...tied, 37, 6, 2).equity, 0.5)
  assert.equal(S.riverWeight(...tied, 37, 6, 2).opposite, undefined)
})

test('river range comparison normalizes legal combinations and attributes EV differences', () => {
  const spot = { hole:['Ts','Th'], board:['2h','4d','6c','8s','9d'], before:6, call:2 }
  const a = [100,100,100,0,0], b = [100,100,100,100,100]
  const r = S.compareRiver(spot,a,b,E.evaluate)
  assert.equal(r.left.ev,-2)
  close(r.right.ev,8*16/34-2)
  close(r.delta,r.rows.reduce((s,g)=>s+g.delta,0))
  assert.equal(r.rows.at(-1).n,12)
  const scaled = S.compareRiver(spot,b,b.map(()=>25),E.evaluate)
  assert.ok(scaled.rows.every(g=>g.delta===0))
  const empty = S.compareRiver(spot,a,b.map(()=>0),E.evaluate)
  assert.equal(empty.right,null)
  assert.equal(empty.delta,null)
  assert.throws(()=>S.compareRiver(spot,a,[1,2,3,-1,5],E.evaluate))
})
test('river comparison excludes blocked hands and splits ties', () => {
  const a = [100,100,100,0,0], b = [0,0,0,50,200]
  const spot = { hole:['Ac','Kd'],board:['Ts','Js','Qs','Ks','As'],before:6,call:2 }
  const result = S.compareRiver(spot,a,b,E.evaluate)
  assert.deepEqual(result.rows.map(g=>g.n),[1,1,3,1,3])
  assert.equal(result.right.equity,0.5)
  assert.equal(result.delta,0)
  close(result.rows.reduce((s,g)=>s+g.delta,0),0)
  const empty = S.compareRiver({...spot,hole:['Ac','Ah'],board:['As','Ad','Qs','Ks','2c']},a,b,E.evaluate)
  assert.equal(empty.right,null)
})

test('six-1 ICM compares settled balances only and splits equal-stack busts for second', () => {
  const hand = (before,after) => ({tournament:true,done:true,p:before.map((initial,i)=>({initial,stack:after[i]}))})
  const t = hand([10,10,10],[15,10,5])
  const r = S.sixLesson(t)
  close(r.before.value,100/3)
  close(r.after.first,0.5)
  close(r.after.second,(10/30)*(15/20)+(5/30)*(15/25))
  close(r.delta,r.after.value-r.before.value)
  assert.equal(S.sixLesson({...t,done:false}),null)
  for (const [initial,stacks,value] of [
    [[10,10,10],[0,0,30],17.5], [[10,10,10],[0,15,15],0],
    [[8,10,12],[0,0,30],0], [[10,8,12],[0,0,30],35],
    [[10,0,20],[0,0,30],35], [[10,20],[30,0],65],
  ]) close(S.sixLesson(hand(initial,stacks)).after.value,value)
})

test('six-1 stress: 500 seeded push/call simulations end with one stack and conserve hypothetical awards', () => {
  for (let seed=1;seed<=500;seed++) {
    const depth=[20,50,100][seed%3]
    let balances=Array(6).fill(depth), btn=5, bb
    for (let n=1;balances.filter(Boolean).length>1;n++) {
      assert.ok(n<=100,'non-terminating seed '+seed)
      const t = E.sixHand(seed,n,balances,btn,bb)
      btn=t.btn
      bb=t.bb
      while (!t.done) {
        const l=E.limits(t)
        E.act(t,l.raise?'raise':'call',l.max)
      }
      balances=t.p.map(p=>p.stack)
      assert.equal(balances.reduce((a,b)=>a+b),depth*6)
      let value=0
      for (const p of t.p.filter(p=>p.initial)) {
        const view={...t,p:[p,...t.p.filter(q=>q!==p)]}
        value+=S.sixLesson(view).after.value
      }
      close(value,100)
    }
    assert.equal(balances.filter(Boolean).length,1)
  }
})

test('all-in ICM uses dead chips, refunds excess and preserves second place heads-up',()=>{
  const hand=[{total:5,stack:5},{total:10,stack:0},{total:1,stack:9,fold:true}]
  const copy=structuredClone(hand)
  const r=S.allInPrice(hand,5)
  assert.deepEqual(hand,copy)
  assert.deepEqual(r.fold.stacks,[5,16,9])
  assert.deepEqual(r.win.stacks,[21,0,9])
  assert.deepEqual(r.lose.stacks,[0,21,9])
  close(r.chips,5/21)
  close(r.fold.points,65*5/30+35*(16/30*5/14+9/30*5/21))
  close(r.win.points,35+30*21/30)
  close(r.lose.points,0)
  close(r.need,r.fold.points/r.win.points)
  assert.ok(r.need>r.chips)
  const hu=S.allInPrice([{total:5,stack:5},{total:15,stack:0}],5)
  assert.equal(hu.refund,5)
  assert.deepEqual(hu.win.stacks,[20,5])
  close(hu.lose.points,35)
  close(hu.need,0.25)
  close(hu.chips,hu.need)
  const covered=S.allInPrice([{total:5,stack:12},{total:10,stack:0}],5)
  close(covered.win.points,65)
  close(covered.need,0.25)
  assert.equal(S.allInPrice([...hand,{total:1,stack:2}],5),null)
  assert.equal(S.allInPrice([hand[0],hand[1],{total:11,stack:5,fold:true}],5),null)
  assert.equal(S.allInPrice([{total:5,stack:10},{total:10,stack:9}],5),null)
})

test('spaced price review crosses year boundaries, resets after misses and rejects early or extra reviews',()=>{
  const rows=[{num:1,i:0,at:Date.parse('2026-12-31T23:30Z'),retry:false,match:false}]
  const due=()=>S.variantSchedule(rows)[0].due
  function add(day,match=true) {
    rows.push({num:1,i:0,day,at:Date.parse(day),retry:true,delayed:true,match})
    return due()
  }
  assert.equal(due(),'2027-01-01')
  assert.equal(add('2027-01-01'),'2027-01-04')
  assert.throws(()=>add('2027-01-03'))
  rows.pop()
  assert.equal(add('2027-01-04',false),'2027-01-05')
  assert.equal(add('2027-01-05'),'2027-01-08')
  assert.equal(add('2027-01-08'),'2027-01-15')
  assert.equal(add('2027-01-15'),null)
  assert.throws(()=>add('2027-01-16'))
})

test('ICM trial reconciles both thresholds, endpoints and opposite chip and prize incentives',()=>{
  const r=S.allInPrice([{total:5,stack:5},{total:10,stack:0},{total:1,stack:9,fold:true}],5)
  const delta=p=>S.callDifference(r,p)
  close(delta(0).chips,-5)
  close(delta(0).points,r.lose.points-r.fold.points)
  close(delta(1).chips,16)
  close(delta(1).points,r.win.points-r.fold.points)
  close(delta(r.chips).chips,0)
  close(delta(r.need).points,0)
  const mid=delta((r.chips+r.need)/2)
  assert.ok(mid.chips>0 && mid.points<0)
  for (const p of [-1,1.1,NaN,null]) assert.throws(()=>delta(p))
})

test('mixed chart weights 6/4/12 suits only over configured classes',()=>{
  const r=S.mixSummary('BB',{AA:[100,0,0],AKs:[25,75,0],AKo:[0,0,100]})
  assert.equal(r.covered,22)
  assert.deepEqual(r.frequencies,[700/22,300/22,1200/22])
  assert.deepEqual(S.mixSummary('BTN',{}),{covered:0,frequencies:[]})
  assert.equal(S.mixSummary('BTN',Object.fromEntries(S.grid.map(k=>[k,[40,60]]))).covered,1326)
  for (const chart of [{AA:[101,-1]},{AA:[50,51]},{AA:[33.5,66.5]},{AX:[0,100]},{AA:[0,100,0]}])
    assert.throws(()=>S.mixSummary('BTN',chart))
})

test('spaced price schedule uses recorded civil dates across zones and rejects a fabricated review on a correct answer',()=>{
  const row={num:1,i:0,at:Date.parse('2026-12-31T20:30Z'),day:'2027-01-01',retry:false,match:false}
  assert.equal(S.variantSchedule([row])[0].due,'2027-01-02')
  const fake={...row,retry:true,delayed:true,day:'2027-01-02'}
  assert.throws(()=>S.variantSchedule([{...row,match:true},fake]))
})

test('custom river enumerates all legal combos, removes blocked and zero weights and reconciles contributions',()=>{
  const spot={hole:['Ts','Th'],board:['2h','4d','6c','8s','9d'],before:4.5,call:2}
  const calc=s=>S.customRiver(spot,s,E.evaluate)
  const r=calc('AA AKs:50 AKo:25 TT:100 QQ:0')
  assert.deepEqual([r.raw,r.n,r.mass,r.wins,r.ties,r.losses],[28,23,1200,500,100,600])
  close(r.ev,5.5/12*6.5-2)
  close(r.ev,r.classes.reduce((n,x)=>n+x.contribution,0))
  close(r.ev,calc('AA:80 AKs:40 AKo:20 TT:80').ev)
  for (const bad of ['','AA:0','AK','AA AA:20','KAs','KK:-4','JJ:101','<img>','QJo:2.3']) assert.throws(()=>calc(bad))
  assert.throws(()=>S.customRiver({...spot,board:['Tc','Td','2s','3d','Js']},'TT',E.evaluate))
  const full=calc(S.grid.join(' '))
  assert.equal(full.raw,1326)
  assert.equal(full.n,990)
  close(full.equity,S.river(spot.hole,spot.board,S.grid,E.evaluate).equity)
})

test('river changes modify exactly one weight, prefer an EV swing then a boundary and skip a locked split',()=>{
  const spot={hole:['Ts','Th'],board:['2h','4d','6c','8s','9d'],before:4.5,call:2}
  const variants=S.riverChanges(spot,'AA',E.evaluate)
  assert.deepEqual(variants,S.riverChanges(spot,'QQ:0 AA:100',E.evaluate))
  const ev=variants.map(x=>{
    const weights=str=>new Map(str.split(' ').map(t=>t.split(':')))
    const a=weights(x.a),b=weights(x.b)
    assert.deepEqual(S.grid.filter(k=>a.get(k)!==b.get(k)),[x.k])
    assert.equal(Number(b.get(x.k)||0),x.to)
    return S.customRiver(spot,x.b,E.evaluate).ev
  })
  close(ev[0],12/18*6.5-2)
  assert.ok(ev[1]<0 && Math.abs(ev[1])<0.1)
  assert.throws(()=>S.riverChanges({...spot,board:['Ad','Kd','Qd','Jd','Td']},'AA',E.evaluate),/不改變/)
})

test('opponent opportunities exclude blinds, closed raises, donk bets and replayed hands',()=>{
  const move=(i,s,action,amount,call,canRaise=true)=>({i,s,action,amount,call,canRaise})
  const t={log:[move(1,0,'call',1,1),move(2,0,'raise',3,1),move(3,0,'call',2,2,false),
    move(1,0,'raise',9,2),move(2,0,'call',6,6),move(2,1,'call',0,0),move(1,1,'raise',3,0)]}
  const copies=['tournament','exercise','replay'].map(k=>({...t,[k]:true}))
  const result=S.opponentReport([t,...copies])
  assert.deepEqual(result[0].map(xs=>xs.map(x=>x.hit)),[[true],[true],[true],[true]])
  assert.deepEqual(result[0].map(xs=>xs[0].step),[1,4,4,7])
  assert.deepEqual(result[1].map(xs=>xs.length),[1,1,0,0])
  assert.deepEqual(result[2].map(xs=>xs.length),[1,0,0,0])
  assert.deepEqual(result[3].map(xs=>xs.length),[0,0,0,0])
  assert.deepEqual(result,S.opponentReport([{...t,p:[{hole:['As','Ad']}]}]))
  const lead=t.log.slice(0,5).concat(move(2,1,'raise',2,0),move(1,1,'call',2,2))
  assert.equal(S.opponentReport([{log:lead}])[0][3].length,0)
  const bb=S.opponentReport([{log:[move(1,0,'call',0,0)]}])[0]
  assert.deepEqual(bb.map(xs=>xs.map(x=>x.hit)),[[false],[false],[],[]])
})

test('counter threshold matches exact re-enumeration at every allowed weight, with either slope and no crossing',()=>{
  const spot={hole:['Ts','Th'],board:['2h','4d','6c','8s','9d'],before:4.5,call:2}
  const calc=text=>S.customRiver(spot,text,E.evaluate)
  for(const [base,key] of [['AA','AKo'],['AKo:10','AA'],['AA KK QQ','AKs'],['AA','KK']]) {
    const d=S.riverBoundary(calc(base),calc(base+' '+key),key)
    for(let w=0;w<=100;w++) close(S.boundaryValue(d,w),calc(base+' '+key+':'+w).ev)
    if(base==='AA' && key==='AKo') close(d.root,1200/54)
    if(base==='AKo:10') assert.ok(d.slope<0 && d.root>0)
    if(key==='AKs') assert.equal(d.root,null)
    assert.throws(()=>S.boundaryValue(d,-1))
  }
})

test('boundary classification keeps endpoints, decreasing lines, parallel and identically zero cases distinct',()=>{
  for(const [fixed,slope,expected] of [
    [-1200,54,'~22'],[54,-12,'~4'],[0,-1,'=0'],[-250,2.5,'=100'],
    [99,-1,'=99'],[-101,1,'none'],[1,2,'none'],[1,0,'none'],[0,0,'all']
  ]) assert.equal(S.boundaryAnswer({fixed,slope}),expected)
})

test('opponent context rebuilds all-in, raise-to, folded deep seat and street reset from public actions',()=>{
  const t={btn:0,p:[45,100,50,20,200,30].map(initial=>({initial})),log:[]}
  const add=(i,s,action,amount,before,call)=>t.log.push({i,s,action,amount,before,call})
  add(3,0,'raise',20,1.5,1)
  add(4,0,'fold',0,21.5,20)
  add(5,0,'fold',0,21.5,20)
  add(0,0,'fold',0,21.5,20)
  add(1,0,'raise',40,21.5,19.5)
  add(2,0,'call',39,61,39)
  add(1,1,'raise',15,100,0)
  add(2,1,'call',10,115,10)
  assert.deepEqual(S.opponentContext(t,5),{depth:50,players:3,allIn:1,paid:.5,left:99.5,before:21.5,call:19.5})
  assert.deepEqual(S.opponentContext(t,8),{depth:50,players:3,allIn:1,paid:40,left:10,before:115,call:10})
  t.log[6].before=60
  assert.equal(S.opponentContext(t,8),null)
  assert.equal(S.opponentContext(t,1).players,6)
  delete t.p[0].initial
  assert.equal(S.opponentContext(t,1),null)
})

test('street equity checks both ranges against an independent holding-first enumeration with blockers and split pots',()=>{
  const hole=['As','Ks']
  for(const board of [['Ah','Kd','Qs'],['Ah','Kd','Qs','Jc']]) {
    const text='AA:30 AKs:70 AKo:10'
    const it=S.streetEquities(hole,board,text,'AA',E.evaluate)
    let step,count=0
    do {step=it.next();if (!step.done) count++} while(!step.done)
    const [r,right]=step.value
    assert.equal(count,board.length===3?1081:46)
    assert.equal(r.runs,board.length===3?990:44)
    assert.equal(right.n,1)
    let wins=0,ties=0,losses=0,n=0
    const known=[...hole,...board]
    for(const [k,w] of S.riverWeights(text)) {
      for(const pair of S.combos[k]) {
        if (pair.some(c=>known.includes(c))) continue
        n++
        const deck=E.DECK.filter(c=>!known.includes(c)&&!pair.includes(c))
        for(const [i,card] of deck.entries()) {
          const end=board.length===4?[[]]:deck.slice(i+1).map(c=>[c])
          for(const extra of end) {
            const final=board.concat(card,extra)
            const diff=E.evaluate(hole.concat(final))-E.evaluate(pair.concat(final))
            if (diff>0) wins+=w
            else if (!diff) ties+=w
            else losses+=w
          }
        }
      }
    }
    assert.ok(ties>0)
    assert.deepEqual([r.n,r.wins,r.ties,r.losses,r.mass],[n,wins,ties,losses,wins+ties+losses])
    close(r.equity,(wins+ties/2)/r.mass)
    close(r.classes.reduce((s,c)=>s+c.contribution,0),r.equity)
    assert.equal(r.classes[0].n,1)
  }
  for(const board of [['Ad','Ac','2s'],['As','Kd','2s'],['Ah','Kd','Qs','Js','Th']])
    assert.throws(()=>S.streetEquities(hole,board,'AA','22',E.evaluate).next())
})

test('turn draw union deduplicates two ends and flush, excludes made straights and handles both ace ends',()=>{
  const draw=s=>{const cards=s.split(' ');return S.turnDraws(cards.slice(0,2),cards.slice(2))}
  const d=draw('8s 9s 6s 7s Kh 2d')
  assert.deepEqual([d.flush.length,d.straight.length,d.overlap.length,d.candidates.length,d.unseen],[9,8,2,15,46])
  assert.deepEqual(new Set(d.overlap),new Set(['Ts','5s']))
  for(const s of ['2c 3h 4d 5s 9d Kd','Ts Jd Qd Kc 5h 2s']) {
    const x=draw(s)
    assert.equal(x.straight.length,8)
    assert.equal(x.straight.filter(c=>c[0]==='A').length,4)
  }
  for(const s of ['As 2c 3h 4d 8h 9s','Jh Qd Ks As 2c 3d','Ah 2c 3s 4d 5h 8s','6h 7h 8c 9d Ts Ks'])
    assert.equal(draw(s).straight.length,0)
  assert.throws(()=>draw('Ah Ah As Kd Qs 3s'))
})

test('turn draw range discounts blockers and provides an actual losing counterexample for a completed draw',()=>{
  const hole=['8s','9s'],board=['6s','7s','Kh','2d']
  const x=S.drawOutcomes(hole,board,'AJs:50',E.evaluate)
  assert.equal(x.total,4*50*44)
  assert.equal(x.hits,50*(3*15+13))
  assert.equal(x.hits,x.wins+x.ties+x.losses)
  assert.ok(x.losses>0)
  const {card,pair}=x.example
  assert.ok(S.turnDraws(hole,board).candidates.includes(card))
  assert.equal(new Set([...hole,...board,...pair,card]).size,9)
  assert.ok(E.evaluate([...hole,...board,card])<E.evaluate([...pair,...board,card]))
})

test('turn trace matches each conditional river and sums to the original equity even when a range is completely blocked',()=>{
  const hole=['As','Ks'],board=['Ah','Kd','Qs','5s']
  const it=S.streetEquities(hole,board,'AA','AKo:20 QJs',E.evaluate,true)
  let step
  do step=it.next();while(!step.done)
  const [a,b]=step.value
  assert.equal(a.rivers.filter(x=>x.equity===null).length,2)
  for(const [r,text] of [[a,'AA'],[b,'AKo:20 QJs']]) {
    assert.equal(r.rivers.length,46)
    assert.equal(new Set(r.rivers.map(x=>x.card)).size,46)
    assert.equal(r.rivers.reduce((v,x)=>v+x.mass,0),r.mass)
    close(r.rivers.reduce((v,x)=>v+x.mass*(x.equity??0),0)/r.mass,r.equity)
    for(const {card,equity} of r.rivers) {
      const q={hole,board:board.concat(card),before:4,call:2}
      if (equity===null) assert.throws(()=>S.customRiver(q,text,E.evaluate))
      else close(equity,S.customRiver(q,text,E.evaluate).equity)
    }
  }
})

test('monotone flop counts both future cards and each weighted opponent blocker independently',()=>{
  const board=['2h','7h','Jh']
  for (const [held,hole] of [['As','Qd'],['Ah','Qd'],['Ah','Qh']].entries()) {
    const d=S.monotoneFlop(hole,board,'AKs:25 KK:70 QQ:0')
    assert.equal(d.held,held)
    assert.equal(d.unconditional,[45,378,1081][held])
    let hits=0,total=0
    for (const [k,w] of [['AKs',25],['KK',70]]) for (const pair of S.combos[k]) {
      const seen=new Set([...hole,...board,...pair])
      if (seen.size!==7) continue
      const deck=S.deck.filter(c=>!seen.has(c))
      for (const [i,c] of deck.entries()) for (const b of deck.slice(i+1)) {
        if ([...hole,...board,c,b].filter(x=>x.endsWith('h')).length>=5) hits+=w
        total+=w
      }
    }
    assert.deepEqual([d.hits,d.total],[hits,total])
  }
  assert.throws(()=>S.monotoneFlop(['Ah','2h'],board,'AA'))
  assert.throws(()=>S.monotoneFlop(['Ah','Ad'],['4h','2h','6d'],'KK'))
  assert.throws(()=>S.monotoneFlop(['As','Ad'],['Ah','2h','6h'],'AA'))
})

test('bluff catching reverses the call edge at the same price, counting wins, splits and losses independently',()=>{
  const signs=new Set()
  for (const last of ['9d','9c','9s','9h']) {
    const spot={hole:['Ts','Th'],board:['2h','4d','6c','8s',last],before:4.5,call:2}
    const q=S.bluffCatch(spot,E.evaluate)
    assert.deepEqual(q,S.bluffCatch({...spot,hole:['Th','Ts']},E.evaluate))
    const [a,b]=[q.a,q.b].map(text=>S.customRiver(spot,text,E.evaluate))
    assert.ok(a.ev*b.ev<0)
    signs.add(Math.sign(b.ev))
    assert.ok(b.wins && b.losses && b.ties)
    assert.equal(b.ties,10)
    for (const r of [a,b]) {
      close(r.ev,(4.5*r.wins+1.25*r.ties-2*r.losses)/r.mass)
      assert.ok(r.classes.every(x=>[x.win,x.tie,x.loss].filter(Boolean).length===1))
    }
  }
  assert.equal(signs.size,2)
  assert.equal(S.bluffCatch({hole:['2h','3h'],board:['As','Ks','Qs','Js','Ts'],before:5,call:2},E.evaluate),null)
})
