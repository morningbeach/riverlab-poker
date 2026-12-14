// Pure training functions shared by the web UI, offline build and tests.
const Study = (() => {
  const ranks = 'AKQJT98765432',
    suits = 'shdc',
    spots = ['UTG', 'HJ', 'CO', 'BTN', 'SB']
  const deck = [...ranks].flatMap((r) => [...suits].map((s) => r + s))
  function key([a, b]) {
    if (a[0] === b[0]) return a[0] + b[0]
    if (ranks.indexOf(a[0]) > ranks.indexOf(b[0])) [a, b] = [b, a]
    return a[0] + b[0] + (a[1] === b[1] ? 's' : 'o')
  }
  const grid = [...ranks].flatMap((r, i) =>
    [...ranks].map((q, j) => (i === j ? r + r : i < j ? r + q + 's' : q + r + 'o')),
  )
  const combos = Object.fromEntries(grid.map((k) => [k, []]))
  for (let i = 0; i < deck.length; i++)
    for (let j = i + 1; j < deck.length; j++) {
      let pair = [deck[i], deck[j]]
      combos[key(pair)].push(pair)
    }
  // One illustrative open/fold chart. Every row is a minimum kicker for the high rank.
  // Big blind cannot open a folded pot.
  const charts = {
    UTG: ['6', 'A2 K9 Q9 J9 T9 98', 'AJ KQ'],
    HJ: ['5', 'A2 K8 Q9 J9 T8 98 87 76', 'AT KJ QJ'],
    CO: ['3', 'A2 K5 Q8 J8 T8 97 87 76 65 54', 'A9 KT QT JT'],
    BTN: ['2', 'A2 K2 Q3 J5 T6 96 85 75 64 53 43', 'A2 K8 Q9 J9 T9 98'],
    SB: ['2', 'A2 K2 Q5 J7 T7 96 86 75 65 54', 'A2 K9 Q9 J9 T9'],
  }
  // Missing classes have no assigned strategy. Never treat them as folds.
  function mixSummary(position,cells) {
    if (!['BTN','BB','vsOpen','vsThree','vsSmall'].includes(position) || !cells || typeof cells!=='object' || Array.isArray(cells))
      throw Error('Invalid range')
    const totals=position==='BTN'?[0,0]:[0,0,0]
    let covered=0
    for (const [k,values] of Object.entries(cells)) {
      if (!grid.includes(k) || !Array.isArray(values) || values.length!==totals.length ||
          values.some(x=>!Number.isInteger(x) || x<0 || x>100) ||
          values.reduce((n,x)=>n+x,0)!==100) throw Error('Invalid frequency')
      const n=combos[k].length
      covered+=n
      values.forEach((x,i)=>{ totals[i]+=x*n })
    }
    return {covered,frequencies:covered?totals.map(n=>n/covered):[]}
  }
  function preset(spot) {
    let [pair, s, o] = charts[spot]
    return grid.filter((k) => {
      if (k.length === 2) return ranks.indexOf(k[0]) <= ranks.indexOf(pair)
      return (k[2] === 's' ? s : o)
        .split(' ')
        .some((row) => row[0] === k[0] && ranks.indexOf(k[1]) <= ranks.indexOf(row[1]))
    })
  }
  function count(range) {
    return range.reduce((s, k) => s + combos[k].length, 0)
  }
  function randomItem(a) {
    return a[Math.floor(Math.random() * a.length)]
  }
  function shuffled(a) {
    let copy = a.slice()
    for (let i = copy.length - 1; i > 0; i--) {
      let j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
  }
  function opening(spot, k, range) {
    let raise = range.includes(k),
      size = spot === 'SB' ? 3 : 2.5
    let n = 5 - spots.indexOf(spot)
    return {
      kind: 'open',
      group: spot,
      id: spot + '-' + k,
      spot,
      k,
      hole: randomItem(combos[k]),
      title: spot + ' · ' + (n === 5 ? '輪到你率先行動' : '前面皆棄牌'),
      prompt: '六人桌，100 BB，無前注。依目前開池表，這手要怎麼打？',
      choices: ['棄牌', '加注至 ' + size + ' BB'],
      correct: Number(raise),
      why:
        k +
        (raise ? ' 在' : ' 不在') +
        ' ' +
        spot +
        ' 的開池範圍內。身後還有 ' +
        n +
        ' 位玩家。此處只練習加注或棄牌，略去混合頻率與平跟。',
    }
  }
  const pct = (n) => (100 * n).toFixed(1) + '%'
  function numbers(kind, pot, bet) {
    let call = kind === 'price',
      denom = pot + (call ? 2 : 1) * bet,
      rate = bet / denom
    let candidates = [
      ...new Set([
        pct(rate),
        pct(bet / (pot + (call ? 1 : 2) * bet)),
        pct(bet / pot),
        pct(rate * 0.8),
        pct(rate * 1.25),
      ]),
    ]
    let choices = shuffled(candidates.filter((v) => parseFloat(v) < 100).slice(0, 3))
    return {
      kind,
      group: call ? '跟注門檻' : '詐唬門檻',
      id: kind + '-' + pot + '-' + bet,
      pot,
      bet,
      title: call ? '河牌 · 跟注門檻' : '河牌 · 純詐唬',
      prompt: call
        ? '單挑，對手已下注。若跟注便攤牌，至少需要多少權益才能打平？'
        : '單挑，你打算下注，被跟時一定輸。對手至少要棄牌多少次才能打平？',
      choices,
      correct: choices.indexOf(pct(rate)),
      why:
        (call ? '跟注成本 ÷ 跟注後總底池' : '下注風險 ÷（原底池 ＋ 下注風險）') +
        ' ＝ ' +
        bet +
        ' ÷ ' +
        denom +
        ' ＝ ' +
        pct(rate) +
        '。假設無抽水且沒有其他玩家。',
    }
  }
  function question(mode, ranges, errors, history, focus) {
    if (focus) return opening(focus.spot, focus.k, ranges[focus.spot])
    const candidates = errors.filter(
      (e) => mode === 'misses' || mode === 'mix' || e.group === mode || e.kind === mode,
    )
    const eligible = candidates.filter((e) => !history.slice(-3).some((h) => h.id === e.id))
    if (candidates.length && (mode === 'misses' || (eligible.length && Math.random() < 0.32))) {
      const q = randomItem(eligible.length ? eligible : candidates)
      return q.kind === 'open' ? opening(q.spot, q.k, ranges[q.spot]) : numbers(q.kind, q.pot, q.bet)
    }
    let kind =
      mode === 'mix' || mode === 'misses'
        ? randomItem(['open', 'open', 'open', 'price', 'bluff'])
        : mode
    if (kind === 'price' || kind === 'bluff') {
      let p = randomItem([6, 12, 18, 24, 30, 36, 48, 60])
      return numbers(kind, p, randomItem([p / 3, p / 2, (2 * p) / 3, p * 0.75, p, p * 1.5]))
    }
    let spot = spots.includes(kind) ? kind : randomItem(spots),
      range = ranges[spot]
    let options = Math.random() < 0.5 ? range : grid.filter((k) => !range.includes(k))
    let pool = options.filter((k) => !history.slice(-8).some((h) => h.id === spot + '-' + k))
    return opening(spot, randomItem(pool.length ? pool : options.length ? options : grid), range)
  }
  function grade(state, index, date) {
    let q = state.q
    if (!q || q.answer != null || !Number.isInteger(index) || index < 0 || index >= q.choices.length)
      return false
    q.answer = index
    let ok = q.correct === index,
      prior = state.misses.find((e) => e.id === q.id)
    state.misses = state.misses.filter((e) => e.id !== q.id)
    if (!ok || prior?.streak === 0)
      state.misses.push({
        kind: q.kind,
        id: q.id,
        spot: q.spot,
        k: q.k,
        group: q.group,
        pot: q.pot,
        bet: q.bet,
        streak: ok ? 1 : 0,
      })
    state.history.push({ id: q.id, group: q.group, ok, date })
    state.history = state.history.slice(-3000)
    return true
  }
  // Rebuild the public ledger just before a decision. Never read hole cards
  // or use the stacks/fold flags after the hand was settled.
  function opponentContext(t,step) {
    if (t?.tournament || !Array.isArray(t?.log) || !Number.isInteger(step) || step<1 ||
        step>t.log.length || !Array.isArray(t.p) || t.p.length!==6 ||
        !Number.isInteger(t.btn) || t.btn<0 || t.btn>5) return null
    const initial=t.p.map(p=>p?.initial)
    if (!initial.every(x=>Number.isFinite(x)&&x>=1&&Number.isSafeInteger(x*2))) return null
    const paid=Array(6).fill(0)
    paid[(t.btn+1)%6]=.5
    paid[(t.btn+2)%6]=1
    const bets=paid.slice(),folded=new Set()
    let street=0,price=1
    for(let j=0;j<step;j++) {
      const {i,s,action,amount,before,call}=t.log[j]||{}
      if (!Number.isInteger(i)||i<0||i>5||folded.has(i)||paid[i]>=initial[i]||
          !Number.isInteger(s)||s>3||s<street||s>street+1||(!j&&s!==0)) return null
      if (s!==street) {street=s;price=0;bets.fill(0)}
      const left=initial[i]-paid[i]
      if (before!==paid.reduce((a,b)=>a+b,0)||call!==Math.min(left,price-bets[i])) return null
      const increment=action==='raise'?amount-bets[i]:amount
      if (!Number.isFinite(amount)||!Number.isInteger(amount*2)||increment>left||
          !(action==='raise'&&amount>price||action==='call'&&amount===call||action==='fold'&&amount===0)) return null
      if (j===step-1) {
        const others=initial.filter((_,k)=>k!==i&&!folded.has(k))
        if (!others.length) return null
        return {depth:Math.min(initial[i],Math.max(...others)),players:others.length+1,
          allIn:paid.filter((x,k)=>x===initial[k]&&!folded.has(k)).length,paid:paid[i],left,before,call}
      }
      if (action==='fold') folded.add(i)
      if (action==='raise') price=amount
      bets[i]+=increment
      paid[i]+=increment
    }
    return null
  }
  // One opportunity per opponent, metric and hand. Blinds are not log
  // actions. A missing raise flag is not evidence of a legal raise.
  function opponentReport(records) {
    const result=Array.from({length:5},()=>[[],[],[],[]])
    records.forEach((t,index)=>{
      if (t.replay || t.exercise || t.tournament || !Array.isArray(t.log)) return
      const pre=t.log.filter(a=>a.s===0)
      const last=pre.findLast(a=>a.action==='raise')
      const flop=t.log.filter(a=>a.s===1)
      for (let i=1;i<=5;i++) {
        const mine=pre.filter(a=>a.i===i)
        if (!mine.length) continue
        const record=(metric,action,hit,start=action)=>result[i-1][metric].push({
          index,step:t.log.indexOf(action)+1,hit,start:t.log.indexOf(start)+1})
        const paid=mine.find(a=>a.action==='raise'||(a.action==='call'&&a.amount>0))
        const entered=mine.find(a=>a.call>0||a.canRaise===true)
        if (entered) record(0,paid||entered,!!paid,entered)
        const raise=mine.find(a=>a.action==='raise')
        const opportunity=mine.find(a=>a.canRaise===true)
        if (opportunity) record(1,raise||opportunity,!!raise,opportunity)
        let raises=0
        for (const a of pre) {
          if (raises===1 && a.i===i && a.canRaise===true) {
            record(2,a,a.action==='raise')
            break
          }
          if (a.action==='raise') raises++
          if (raises>=2) break
        }
        if (last?.i===i) {
          const first=flop.find(a=>a.i===i)
          if (first?.canRaise===true && first.call===0 &&
              !flop.slice(0,flop.indexOf(first)).some(a=>a.action==='raise'))
            record(3,first,first.action==='raise')
        }
      }
    })
    return result
  }
  function diagnose(records, ranges) {
    const report = Object.fromEntries(spots.map((p) => [p, { opp: 0, raised: 0, diff: [] }]))
    let three = 0,
      threeOpp = 0,
      cbet = 0,
      cbetOpp = 0
    for (let t of records) {
      if (t.replay || t.exercise || t.tournament) continue
      const spot = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'][(6 - t.btn) % 6]
      let pre = t.log.filter((a) => a.s === 0),
        i = pre.findIndex((a) => !a.i)
      if (i < 0) continue
      let before = pre.slice(0, i),
        action = pre[i],
        raised = action.action === 'raise'
      if (
        before.filter((a) => a.action === 'raise').length === 1 &&
        action.canRaise !== false &&
        action.call < t.p[0].initial - (spot === 'SB' ? 0.5 : spot === 'BB' ? 1 : 0)
      ) {
        threeOpp++
        if (raised) three++
      }
      let flop = t.log.filter((a) => a.s === 1),
        j = flop.findIndex((a) => !a.i)
      if (
        pre.filter((a) => a.action === 'raise').at(-1)?.i === 0 &&
        j >= 0 &&
        !flop.slice(0, j).some((a) => a.action === 'raise')
      ) {
        cbetOpp++
        if (flop[j].action === 'raise') cbet++
      }
      if (!report[spot] || before.some((a) => a.action !== 'fold') || t.depth !== 100) continue
      let row = report[spot],
        k = key(t.p[0].hole),
        expected = ranges[spot].includes(k)
      row.opp++
      if (raised) row.raised++
      if (expected !== raised || action.action === 'call')
        row.diff.push({ k, spot, t, expected, label: action.label })
    }
    return { report, three, threeOpp, cbet, cbetOpp }
  }
  function river(hole, board, range, score) {
    const known = new Set([...hole, ...board])
    if (
      hole.length !== 2 ||
      board.length !== 5 ||
      known.size !== 7 ||
      ![...known].every((c) => deck.includes(c))
    )
      throw Error('請選擇七張不重複的牌。')
    let wins = 0,
      ties = 0,
      losses = 0,
      hero = score([...hole, ...board]),
      groups = []
    for (let k of new Set(range)) {
      let win = 0,
        tie = 0,
        loss = 0
      for (let pair of combos[k]) {
        if (pair.some((c) => known.has(c))) continue
        let opp = score(pair.concat(board))
        if (opp > hero) loss++
        else if (opp === hero) tie++
        else win++
      }
      wins += win
      ties += tie
      losses += loss
      if (win + tie + loss) groups.push({ k, win, tie, loss })
    }
    let n = wins + ties + losses
    return { n, wins, ties, losses, groups, equity: n ? (wins + 0.5 * ties) / n : null }
  }
  // Enumerate each final board once. Every compatible opponent holding has
  // C(45,2) flop or 44 turn runouts. Weight the outcomes, not board averages.
  function* streetEquities(hole,board,left,right,score,trace=false) {
    const known=new Set([...hole,...board])
    if (hole.length!==2 || ![3,4].includes(board.length) || known.size!==hole.length+board.length ||
        ![...known].every(c=>deck.includes(c))) throw Error('請核對當街可見牌。')
    const ranges=[riverWeights(left),riverWeights(right)]
    const remaining=deck.filter(c=>!known.has(c)),flop=board.length===3
    const total=flop?remaining.length*(remaining.length-1)/2:remaining.length
    const runs=flop?990:44
    const keys=grid.filter(k=>ranges.some(r=>r.get(k)))
    const groups=new Map(keys.map(k=>[k,{k,initial:combos[k].length,
      n:combos[k].filter(pair=>pair.every(c=>!known.has(c))).length,win:0,tie:0,loss:0}]))
    for (const range of ranges) {
      if (!keys.some(k=>range.get(k)&&groups.get(k).n)) throw Error('有一組範圍沒有合法組合。')
    }
    const rivers=trace&&!flop?[[],[]]:null
    let done=0
    for (let i=0;i<remaining.length;i++) {
      for (let j=flop?i+1:i;j<(flop?remaining.length:i+1);j++) {
        const final=board.concat(flop?[remaining[i],remaining[j]]:[remaining[i]])
        const observed=river(hole,final,keys,score).groups
        if (rivers) ranges.forEach((range,k)=>{
          const sum=key=>observed.reduce((v,g)=>v+(range.get(g.k)||0)*g[key],0)
          const wins=sum('win'),ties=sum('tie'),mass=wins+ties+sum('loss')
          rivers[k].push({card:remaining[i],mass,wins,ties,equity:mass?(wins+ties/2)/mass:null})
        })
        for (const x of observed) {
          const g=groups.get(x.k)
          g.win+=x.win
          g.tie+=x.tie
          g.loss+=x.loss
        }
        yield {done:++done,total}
      }
    }
    return ranges.map((range,index)=>{
      const classes=[...groups.values()].filter(g=>range.get(g.k)).map(g=>{
        if (g.win+g.tie+g.loss!==g.n*runs) throw Error('組合核對失敗。')
        return {...g,weight:range.get(g.k)}
      })
      const sum=key=>classes.reduce((v,g)=>v+g.weight*g[key],0)
      const n=classes.reduce((v,g)=>v+g.n,0),mass=sum('n')*runs
      const wins=sum('win'),ties=sum('tie'),losses=sum('loss')
      for (const g of classes) g.contribution=g.weight*(g.win+g.tie/2)/mass
      return {...(rivers && {rivers:rivers[index]}),model:'street-equity-1',runs,n,mass,wins,ties,losses,equity:(wins+ties/2)/mass,classes}
    })
  }
  // Public turn only. Count distinct rivers before conditioning on a range.
  function turnDraws(hole,board) {
    const known=new Set([...hole,...board])
    if (hole.length!==2 || board.length!==4 || known.size!==6 || ![...known].every(c=>deck.includes(c)))
      throw Error('請核對轉牌與底牌。')
    const unseen=deck.filter(c=>!known.has(c))
    const suit=suits.split('').find(s=>[...known].filter(c=>c[1]===s).length===4)
    const flush=suit?unseen.filter(c=>c[1]===suit):[]
    const seq='A23456789TJQKA',have=new Set([...known].map(c=>c[0]))
    const has=run=>[...run].every(r=>have.has(r))
    const made=Array.from({length:10},(_,i)=>seq.slice(i,i+5)).some(has)
    const ends=new Set()
    if (!made) for (let i=1;i<=9;i++) {
      if (!has(seq.slice(i,i+4))) continue
      ends.add(seq[i-1])
      ends.add(seq[i+4])
    }
    const straight=unseen.filter(c=>ends.has(c[0]))
    const overlap=straight.filter(c=>flush.includes(c))
    const candidates=[...new Set([...flush,...straight])]
    return {flush,straight,overlap,candidates,unseen:unseen.length}
  }
  // Given a specific range, count compatible (holding, river) pairs. A card
  // that completes a draw can still lose. Keep only a hypothetical example.
  function drawOutcomes(hole,board,text,score) {
    const {candidates}=turnDraws(hole,board),known=new Set([...hole,...board])
    let total=0,hits=0,wins=0,ties=0,losses=0,example
    for (const [k,w] of riverWeights(text)) {
      if (!w) continue
      for (const pair of combos[k]) {
        if (pair.some(c=>known.has(c))) continue
        total+=44*w
        for (const card of candidates) {
          if (pair.includes(card)) continue
          const final=board.concat(card)
          const diff=score(hole.concat(final))-score(pair.concat(final))
          hits+=w
          if (diff>0) wins+=w
          else if (!diff) ties+=w
          else {losses+=w;example??={pair:[...pair],card}}
        }
      }
    }
    if (!total) throw Error('沒有合法組合。')
    return {total,hits,wins,ties,losses,example}
  }
  // Count five cards in the flop suit, including a flush on the board.
  // These frequencies do not measure showdown equity.
  function monotoneFlop(hole,board,text) {
    const known=new Set(hole.concat(board)),suit=board[0]?.[1]
    const matches=c=>c[1]===suit
    if (hole.length!==2 || board.length!==3 || known.size!==5 ||
        ![...known].every(c=>deck.includes(c)) || !board.every(matches)) throw Error('請核對單色翻牌。')
    const held=hole.filter(matches).length,left=10-held
    const choose2=n=>n*(n-1)/2
    const count=(n,k)=>held===0?choose2(k):held===1?choose2(n)-choose2(n-k):choose2(n)
    let hits=0,total=0,n=0
    const cases=[]
    for (const [k,weight] of riverWeights(text)) {
      if (!weight) continue
      for (const pair of combos[k]) {
        if (pair.some(c=>known.has(c))) continue
        const remaining=left-pair.filter(matches).length
        const ways=count(45,remaining)
        cases.push({pair,weight,remaining,ways})
        n++
        hits+=ways*weight
        total+=990*weight
      }
    }
    if (!total) throw Error('沒有合法組合。')
    return {held,left,n,cases,hits,total,unconditional:count(47,left)}
  }
  function riverWeights(text) {
    if (typeof text!=='string'||text.length>3000) throw Error('請輸入最多 169 個牌類。')
    const weights=new Map()
    for (const token of text.trim().split(/[\s,，、]+/).filter(Boolean)) {
      const parts=/^([2-9TJQKA]{2}[so]?)(?:[:：](\d{1,3})%?)?$/.exec(token)
      if (!parts||!grid.includes(parts[1])||Number(parts[2])>100)
        throw Error('請用 AA、AKs:50 或 AKo:25 等格式，權重限 0 至 100 的整數。')
      if (weights.has(parts[1])) throw Error('牌類重複，請合併成一個權重。')
      if (parts[2]===undefined || +parts[2]>0) weights.set(parts[1],Number(parts[2]??100))
      else weights.set(parts[1],0)
    }
    if (![...weights.values()].some(Boolean)) throw Error('沒有正權重的合法組合。請檢查阻擋牌與權重。')
    return weights
  }
  // Relative weights are integer units per legal suit combination. Keep
  // the numerator in half-pot units until the final division.
  function customRiver({hole,board,before,call},text,score) {
    if (!Number.isSafeInteger(before*2)||!Number.isSafeInteger(call*2)||!(before>call&&call>0))
      throw Error('底池或跟注額無效。')
    const weights=riverWeights(text)
    const keys=[...weights.keys()].filter(k=>weights.get(k)>0)
    const legal=river(hole,board,keys,score)
    if (!legal.n) throw Error('沒有正權重的合法組合。請檢查阻擋牌與權重。')
    const byKey=new Map(legal.groups.map(x=>[x.k,x]))
    const total=before+call
    let wins=0,ties=0,losses=0,raw=0
    const classes=keys.map(k=>{
      const {win=0,tie=0,loss=0}=byKey.get(k)||{}
      const weight=weights.get(k),n=win+tie+loss,initial=combos[k].length
      raw+=initial
      wins+=weight*win
      ties+=weight*tie
      losses+=weight*loss
      return {k,weight,initial,n,win,tie,loss,
        edge:weight*((2*win+tie)*total-2*n*call)}
    })
    const mass=wins+ties+losses
    for (const x of classes) x.contribution=x.edge/(2*mass)
    return {raw,n:legal.n,wins,ties,losses,mass,classes,
      equity:(2*wins+ties)/(2*mass),ev:((2*wins+ties)*total-2*mass*call)/(2*mass)}
  }
  // Existing class.edge is twice the weighted incremental call value.
  // No EV interpolation: both numerator and denominator vary with weight.
  function riverBoundary(a,b,k) {
    const x=a.classes.find(c=>c.k===k)||b.classes.find(c=>c.k===k)
    const rest=a.classes.filter(c=>c.k!==k)
    if (!x?.n) return null
    const fixed=rest.reduce((v,c)=>v+c.edge,0)/2
    const base=rest.reduce((v,c)=>v+c.n*c.weight,0)
    if (!base) return null
    const slope=x.edge/(2*x.weight)
    const root=slope===0?null:-fixed/slope
    return {fixed,base,slope,n:x.n,root:root!==null && root>=0 && root<=100?root:null}
  }
  function boundaryAnswer({fixed,slope}) {
    if (!slope) return fixed===0?'all':'none'
    const root=-fixed/slope
    if (root<0 || root>100) return 'none'
    return Number.isInteger(root)?'='+root:'~'+Math.floor(root)
  }
  function boundaryValue({fixed,base,slope,n},weight) {
    if (!Number.isInteger(weight)||weight<0||weight>100) throw RangeError('權重限 0 至 100 整數')
    return (fixed+slope*weight)/(base+n*weight)
  }
  // A teaching range, derived only from visible cards and the price.
  // Require pure value and pure losing classes and a genuine reversal.
  function bluffCatch(spot,score) {
    const {hole,board,before,call}=spot
    const groups=river(hole,board,grid,score).groups
    const value=groups.filter(g=>!g.win&&!g.tie).sort((a,b)=>b.loss-a.loss)[0]
    const split=groups.find(g=>!g.win&&!g.loss)
    if (!value) return null
    const fixed=value.loss*100*call
    const ties=split && split.tie*5*(before-call)<fixed/2?split:null
    const cost=fixed-(ties?ties.tie*5*(before-call):0)
    const candidates=[]
    for (const {k,win,tie,loss} of groups) {
      if (tie||loss||win*100*before<=cost) continue
      for (const to of [25,50,100]) {
        const edge=win*to*before-cost
        if (!edge) continue
        candidates.push({k,to,edge})
      }
    }
    if (!candidates.length) return null
    const seed=hole.concat(board).reduce((n,c)=>n+deck.indexOf(c),0)
    const side=candidates.filter(c=>Number(c.edge>0)===seed%2)
    const {k,to,edge}=(side.length?side:candidates).sort((a,b)=>Math.abs(a.edge)-Math.abs(b.edge))[0]
    const from=edge>0?0:100
    const range=w=>[value.k+':100%',ties&&ties.k+':10%',w&&k+':'+w+'%'].filter(Boolean).sort().join(' ')
    return {a:range(from),b:range(to),k,from,to}
  }
  // Change one class at a time. Evaluate all 990 holdings just once, then
  // adjust the integer equity numerator and denominator for each candidate.
  function riverChanges(spot,text,score) {
    const base=customRiver(spot,text,score)
    const weights=new Map(base.classes.map(x=>[x.k,x.weight]))
    const render=map=>grid.filter(k=>map.get(k)).map(k=>k+':'+map.get(k)).join(' ')
    const a=render(weights)
    const {hole,board,before,call}=spot
    const variants=[]
    const numerator=base.classes.reduce((s,x)=>s+x.edge,0)
    for (const {k,win,tie,loss} of river(hole,board,grid,score).groups) {
      const from=weights.get(k)||0,n=win+tie+loss
      for (const to of [0,25,50,100]) {
        if (to===from) continue
        const mass=base.mass+n*(to-from)
        if (!mass) continue
        const edge=numerator+(to-from)*((2*win+tie)*(before+call)-2*n*call)
        const ev=edge/(2*mass)
        if (ev!==base.ev) variants.push({k,from,to,ev})
      }
    }
    if (!variants.length) throw Error('這個牌面調整權重不改變跟注 EV。請換一手。')
    const swing=variants.sort((x,y)=>Math.abs(y.ev-base.ev)-Math.abs(x.ev-base.ev))[0]
    const near=variants.filter(x=>x.k!==swing.k || x.to!==swing.to)
      .sort((x,y)=>Math.abs(x.ev)-Math.abs(y.ev))[0]
    return [swing,near].filter(Boolean).map(({k,from,to})=>{
      const b=render(new Map(weights).set(k,to))
      return {a,b,k,from,to}
    })
  }
  // river-compare-1. Each contribution uses the CHANGE in the normalized
  // share of a class times its call EV. Rescaling a whole range cancels out.
  const riverClasses = ['AA','KK','QQ','AKs','AKo']
  function compareRiver({hole,board,before,call}, a, b, score) {
    const total = before + call
    if (!Number.isFinite(total) || !(before > call && call > 0)) throw Error('底池金額無效')
    const { groups } = river(hole, board, riverClasses, score)
    const rows = riverClasses.map(k => {
      const {win,tie,loss} = groups.find(g => g.k === k) || {win:0,tie:0,loss:0}
      const n = win + tie + loss
      return { k, win, tie, loss, n, original:combos[k].length,
        net:(win + tie/2)*total - n*call }
    })
    function calculate(weights) {
      if (!Array.isArray(weights) || weights.length !== rows.length ||
          !weights.every(w => Number.isInteger(w) && w >= 0 && w <= 200))
        throw Error('權重超出範圍')
      const sum = field => rows.reduce((v,g,i) => v + weights[i]*g[field],0)
      const units = sum('n')
      if (!units) return null
      return { units, equity:(sum('win') + sum('tie')/2)/units, ev:sum('net')/units }
    }
    const left = calculate(a), right = calculate(b)
    for (const [i,g] of rows.entries())
      g.delta = left && right ? g.net * (b[i]/right.units - a[i]/left.units) : null
    return { left, right, rows, delta:left && right ? right.ev - left.ev : null }
  }
  // river-weight-1. Integer hundredths keep comparisons exact for half-BB amounts.
  function riverWeight(pairs, ak, weight, before, call) {
    if (!Number.isInteger(weight) || weight < 0 || weight > 200 ||
        !Number.isFinite(before) || !Number.isFinite(call) || !(before > call && call > 0))
      throw Error('河牌試算參數無效')
    const total = before + call
    const points = r => 2 * r.wins + r.ties
    const edge = r => points(r) * total - 2 * r.n * call
    const base = edge(pairs), slope = edge(ak)
    const units = 100 * pairs.n + weight * ak.n
    if (!units) throw Error('沒有可用組合')
    const delta = 100 * base + weight * slope
    const equity = (100 * points(pairs) + weight * points(ak)) / (2 * units)
    const crossing = slope ? -base / slope : null
    return { equity, ev: delta / (2 * units), threshold: call / total,
      crossing: crossing !== null && crossing >= 0 && crossing <= 2 ? crossing : null,
      opposite: [0, 200].find(w => (base * 100 + slope * w) * delta < 0) }
  }
  // Compute exact placement probabilities via a subset dynamic program.
  function icm(stacks, prizes) {
    let n = stacks.length
    if (
      n < 2 ||
      n > 9 ||
      !prizes.length ||
      prizes.length > n ||
      stacks.some((x) => !Number.isFinite(x) || x <= 0 || x > 1e8) ||
      prizes.some((x, i) => !Number.isFinite(x) || x < 0 || x > 1e8 || (i > 0 && x > prizes[i - 1])) ||
      prizes[0] <= 0
    )
      throw Error('請輸入 2–9 組正籌碼，獎金由高到低排列，名次不可超過人數。')
    let states = Array(1 << n).fill(0),
      ev = Array(n).fill(0),
      place = stacks.map(() => Array(n).fill(0))
    states[0] = 1
    for (let mask = 0; mask < states.length - 1; mask++) {
      let total = 0,
        rank = 0
      for (let i = 0; i < n; i++)
        if (mask & (1 << i)) rank++
        else total += stacks[i]
      for (let i = 0; i < n; i++)
        if (!(mask & (1 << i))) {
          let prob = (states[mask] * stacks[i]) / total
          states[mask | (1 << i)] += prob
          place[i][rank] += prob
          ev[i] += prob * (prizes[rank] || 0)
        }
    }
    return { place, ev }
  }
  // Only for settled hands. The two-place exercise is independent of the
  // user's ICM calculator, and never uses unawarded chips mid-hand.
  function sixLesson(t) {
    if (!t.tournament || !t.done || !t.p[0].initial) return null
    const active = t.p.filter(p=>p.stack>0)
    const awards=t.awards||[65,35]
    function estimate(stacks) {
      const {place,ev}=icm(stacks,awards.slice(0,stacks.length))
      return {stacks,first:place[0][0],second:place[0][1],third:place[0][2]||0,value:ev[0]}
    }
    const before=estimate(t.p.filter(p=>p.initial).map(p=>p.initial))
    let after
    if (active.length>1 && t.p[0].stack) after=estimate(active.map(p=>p.stack))
    else {
      // Eliminations with equal starting stacks share the occupied ranks.
      const hero=t.p[0],out=t.p.filter(p=>!p.stack && p.initial)
      const start=active.length+out.filter(p=>p.initial>hero.initial).length
      const tied=out.filter(p=>p.initial===hero.initial).length
      const prob=i=>hero.stack?Number(i===0):i>=start && i<start+tied?1/tied:0
      after={first:prob(0),second:prob(1),third:prob(2),value:awards.reduce((n,x,i)=>n+x*prob(i),0)}
    }
    return {before,after,delta:after.value-before.value}
  }
  // Synthetic arithmetic, not a replay or a strategy recommendation.
  // Replay the append-only log. A manual retry never advances a due date.
  function variantSchedule(rows) {
    const items=new Map()
    for (const a of rows) {
      const key=a.num+'/'+a.i
      const day=a.day || new Date(a.at).toISOString().slice(0,10)
      const prev=items.get(key)
      if (!a.retry) {
        if (prev || a.delayed) throw Error('Duplicate first answer')
        if (a.match) continue
      } else if (!a.delayed) continue
      else if (!prev?.due || day<prev.due || a.at<prev.last.at) throw Error('Invalid review date')
      const stage=a.match?prev.stage+1:0
      const due=stage<3?new Date(Date.parse(day)+[1,3,7][stage]*86400000).toISOString().slice(0,10):null
      items.set(key,{first:prev?.first||a,last:a,stage,due})
    }
    return [...items.values()]
  }
  function priceVariant(a,i) {
    if (![0,1,2].includes(i)) throw Error('Invalid variant')
    const call=a.call*[2,3,4][i]
    const dead=Math.max(0.5,a.eligible-a.call)
    const eligible=call+dead*[1,5,3][i]
    return {call,eligible,before:eligible+(a.before-a.eligible),exact:100*call/(eligible+call)}
  }
  // Decision-time stacks only. With two live hands, one player all in
  // and no contested side pot, fold/win/loss uniquely determine balances.
  function allInPrice(players,call,awards=[65,35]) {
    const hero=players[0]
    if (hero.fold || !(call>0 && call<=hero.stack)) return null
    const live=players.filter(p=>!p.fold)
    if (live.length!==2) return null
    const villain=live[1], seat=players.indexOf(villain)
    if (villain.stack && call<hero.stack) return null
    const cap=hero.total+call, refund=villain.total-cap
    if (refund<0 || (refund && call<hero.stack) || players.some(p=>p.fold && p.total>cap)) return null
    const pot=players.reduce((n,p)=>n+p.total,0)
    const dead=pot-hero.total-villain.total
    const eligible=pot-refund
    function branch(called,won) {
      const stacks=players.map(p=>p.stack)
      if (called) stacks[0]-=call
      if (won) {
        stacks[0]+=eligible+call
        stacks[seat]+=refund
      } else stacks[seat]+=pot+(called?call:0)
      const active=stacks.filter(x=>x>0)
      // Only one seat can bust. A heads-up bust still earns second place.
      const points=!stacks[0]?(awards[active.length]||0):
        active.length===1?awards[0]:icm(active,awards.slice(0,active.length)).ev[0]
      return {stacks,points}
    }
    const fold=branch(false,false),win=branch(true,true),lose=branch(true,false)
    return {fold,win,lose,cap,seat,dead,call,refund,eligible,pot,stacks:players.map(p=>p.stack),
      chips:call/(eligible+call),need:(fold.points-lose.points)/(win.points-lose.points)}
  }
  function callDifference(r,p) {
    if (!Number.isFinite(p) || p<0 || p>1) throw RangeError('Invalid win probability')
    return {chips:p*r.eligible-(1-p)*r.call,
      points:p*r.win.points+(1-p)*r.lose.points-r.fold.points}
  }
  function bubble(stacks, prizes) {
    let risk = Math.min(stacks[0], stacks[1]),
      base = icm(stacks, prizes).ev[0]
    function outcome(change) {
      let next = stacks.slice()
      next[0] += change
      next[1] -= change
      if (next[0] === 0) return prizes[stacks.length - 1] || 0
      if (next[1] === 0) next.splice(1, 1)
      if (next.length === 1) return prizes[0]
      return icm(next, prizes.slice(0, next.length)).ev[0]
    }
    const win = outcome(risk),
      lose = outcome(-risk)
    return { risk, base, win, lose, need: win - lose > 1e-9 ? (base - lose) / (win - lose) : null }
  }
  return {
    grid,
    deck,
    key,
    combos,
    spots,
    preset,
    count,
    opening,
    numbers,
    question,
    grade,
    diagnose, opponentReport, opponentContext,
    river,
    riverWeight, streetEquities, monotoneFlop, turnDraws, drawOutcomes, customRiver, bluffCatch, riverChanges, riverWeights, riverBoundary, boundaryValue, boundaryAnswer,
    compareRiver,
    icm,
    sixLesson,
    priceVariant, variantSchedule, callDifference, mixSummary,
    allInPrice,
    bubble,
    pct,
  }
})()
if (typeof module !== 'undefined') module.exports = Study
