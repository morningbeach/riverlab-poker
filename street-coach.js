// A street snapshot deliberately omits later cards, outcomes, seat names,
// session identifiers and every opponent holding.
function createStreetCoach({button,check,exact,board,amount,equityResult,due,updatePlan,refresh}) {
  const db='riverlab-street-quiz',model='street-equity-1'
  const act=(op,label,style='secondary')=>button('quiz-'+op,label,style)
  const name=q=>q.board.length===3?'翻牌':'轉牌'
  const labels=['A 較高','等值','B 較高']
  const key=q=>JSON.stringify([[...q.hole].sort(),[...q.board].sort()])
  const pairs=[['AA','AKs'],['TT','AQo'],['KQs','99'],['AJs','KK'],['QQ','AKo'],['JJ:50 AQo','TT AKo:50']]
  const demos=[
    ['8s 9s 6s 7s Kh 2d','AJs','KK'],
    ['9d Th 7c 8s Qh 3c','AA','AKs'],
    ['Ah 4h Jh 2h 9d 6s','TT','AQo'],
    ['As Ks Qs Js Ts 2d','TT','AQo'],
    ['Ac Qd Jh Ts 2h','KQs','99'],
    ['6s 6c 2s 7h 8h','QQ','AKo']
  ].map(([cards,a,b])=>{
    const c=cards.split(' ')
    return {hole:c.slice(0,2),board:c.slice(2),a,b,source:'example'}
  })
  const monoDemos=['As Qd','Ah Qd','Ah Qh'].map(cards=>({
    hole:cards.split(' '),board:['2h','7h','Jh'],a:'KK',b:'AKs',source:'example'
  }))
  const mono=q=>q.board.length===3 && q.board.every(c=>c[1]===q.board[0][1])
  function monoProof(q) {
    const a=Study.monotoneFlop(q.hole,q.board,q.a),b=Study.monotoneFlop(q.hole,q.board,q.b)
    const {held,left,unconditional}=a
    const formula=(n,k)=>[`C(${k},2)`,`C(${n},2) − C(${n-k},2)`,`C(${n},2)`][held]
    const explain=['兩張都要同花色，才能在公牌湊出同花。你沒有這個花色的底牌，無法靠它提高同花點數。',
      '還差一張。用全部發法扣掉兩張都沒中的發法。','已成同花，仍可能輸給更高的同花或葫蘆等牌型。'][held]
    const proof=(label,x)=>`<details><summary>${label} · ${x.n} 組 · 約 ${amount(100*x.hits/x.total)}%</summary>
      <p>每組再扣兩張對手牌，剩 C(45,2) = 990 種。按組合權重加總，${x.hits} ÷ ${x.total}。</p>
      ${x.cases.map(c=>`<p>${c.pair.join(' ')} · 權重 ${c.weight} · 剩 ${c.remaining} 張<br>${formula(45,c.remaining)} = ${c.ways} 種</p>`).join('')}</details>`
    return `<section><b>單色翻牌 · ${['公牌後門同花','同花聽牌','已成同花'][held]}</b>
      <p>底牌有 ${held} 張與翻牌同花色。${explain}</p>
      <p>先不限定對手，剩 ${left} 張同花色。轉河不分順序，共 47 × 46 ÷ 2 = 1081 種。${formula(47,left)} = ${unconditional} 種，約 ${amount(100*unconditional/1081)}%。</p>
      <small>C(n,2) = n × (n − 1) ÷ 2。只數湊齊五張該花色的機率，含公牌同花。勝平負另看攤牌權益。</small>
      ${proof('A',a)}${proof('B',b)}</section>`
  }
  const boardKey=q=>[...q.board].sort().join('')
  const legal=(text,cards)=>[...Study.riverWeights(text).keys()].some(k=>
    Study.combos[k].some(pair=>pair.every(c=>!cards.includes(c))))
  function question(hand,street) {
    if (!hand.done || hand.replay || hand.exercise || hand.tournament || !Array.isArray(hand.log)) return
    for (const [i,x] of hand.log.entries()) {
      if (x.s!==street || journalActionSource(hand,x,i)!=='player') continue
      try {
        const t=replayDecision(hand,i,hand.num)
        if (t.street!==street || live(t).length!==2 || t.p.length!==6 || pot(t)!==x.before ||
            limits(t).call!==x.call || t.log.some((a,j)=>a.amount!==hand.log[j].amount)) continue
        const hole=t.p[0].hole,publicCards=t.board
        const cards=[...hole,...publicCards]
        if (hole.length!==2 || publicCards.length!==street+2 || new Set(cards).size!==cards.length ||
            !cards.every(c=>Study.deck.includes(c))) return
        const options=pairs.filter(([a,b])=>legal(a,cards)&&legal(b,cards))
        const seed=cards.reduce((s,c)=>s*53+Study.deck.indexOf(c),1)
        const [a,b]=options[seed%options.length]
        return {hole,board:publicCards,a,b,source:'archive'}
      } catch {return}
    }
  }
  function scan(rows) {
    const groups=new Map(),ids=new Map(),seen=new Set()
    for (const r of rows) {
      check(exact(r,'id uid model status at day offset retry review choice correct hole board a b source origin'+(Object.hasOwn(r,'shift')?' shift':'')))
      check(r.model===model && r.status==='unscored' && Number.isSafeInteger(r.at) && r.at>0 &&
        r.at<=Date.now() && blindDateValid(r) && typeof r.uid==='string' && /^[a-z0-9-]{6,64}$/.test(r.uid) &&
        !ids.has(r.uid) && [0,1,2].includes(r.choice) && [0,1,2].includes(r.correct))
      const origin=r.origin===null?null:ids.get(r.origin)
      if (r.origin!==null) check(origin && !groups.get(origin.id).origin && !r.retry && miss(origin) &&
        r.source==='archive' && r.at>=origin.at && r.a===origin.a && r.b===origin.b &&
        Array.isArray(r.board) && r.board.length===origin.board.length && !seen.has(boardKey(r)))
      ids.set(r.uid,r)
      check(Array.isArray(r.hole)&&r.hole.length===2&&Array.isArray(r.board)&&[3,4].includes(r.board.length))
      const cards=r.hole.concat(r.board)
      check(new Set(cards).size===cards.length && cards.every(c=>Study.deck.includes(c)) && r.id===key(r))
      seen.add(boardKey(r))
      const g=groups.get(r.id)
      check(r.retry===!!g && (r.review===null || !!g && typeof r.review==='string' && !!r.review))
      if (g) check(['a','b','source','correct'].every(k=>g.first[k]===r[k]) &&
        g.first.board.join('')===r.board.join('') && g.first.hole.join('')===r.hole.join(''))
      else check(r.source==='example'?demos.concat(monoDemos).some(q=>key(q)===r.id && r.a===q.a && r.b===q.b):
        r.source==='archive' && (origin || pairs.some(([a,b])=>a===r.a && b===r.b)))
      if (Object.hasOwn(r,'shift')) check(g && r.review && r.shift===1+g.reviews%3)
      const plan=updatePlan(g?.plan,r)
      if (g) {g.rows.push(r);g.plan=plan;if (r.review) g.reviews++}
      else groups.set(r.id,{first:r,rows:[r],plan,origin,reviews:0})
    }
    const all=[...groups.values()].sort((x,y)=>y.rows.at(-1).at-x.rows.at(-1).at)
    const ready=all.filter(g=>due(g.plan)).sort((a,b)=>a.plan.day.localeCompare(b.plan.day)||a.plan.at-b.plan.at)
    return {groups,all,ready}
  }
  // Compare exact rational equities before rounding. A blocked range has
  // no conditional equity, which is different from zero equity.
  function answer(a,b) {
    if (!a.mass || !b.mass) return 3
    const units=x=>BigInt(2*x.wins+x.ties)
    const diff=units(b)*BigInt(a.mass)-units(a)*BigInt(b.mass)
    return diff>0?2:diff<0?0:1
  }
  function rivers({a,b,correct}) {
    const groups=[[],[],[],[]]
    for (const [i,x] of a.rivers.entries()) {
      const y=b.rivers[i]
      groups[answer(x,y)].push({card:x.card,x,y})
    }
    const show=(name,r,all)=>r.mass?
      `${name} 權益 ≈ ${amount(100*r.equity)}%，該牌機率 ${r.mass} ÷ ${all.mass} ≈ ${amount(100*r.mass/all.mass)}%`:
      name+' 沒有合法組合'
    const opposite=correct===1?[...groups[0],...groups[2]]:groups[2-correct]
    const sample=opposite.sort((m,n)=>Math.abs(n.x.equity-n.y.equity)-Math.abs(m.x.equity-m.y.equity))[0]
    return `<details class="riverBreakdown"><summary>換哪張河牌會改變比較？</summary>
      <p>在 46 張未知牌中，先假設河牌，再扣掉與它重疊的對手組合。張數不等於機率，各範圍的阻擋可能不同。</p>
      ${sample?`<section><b>反例 · 假設發出 ${sample.card}</b>
        <p>${show('A',sample.x,a)}。<br>${show('B',sample.y,b)}。</p>
        <small>挑選${correct===1?'打破等值':'方向反轉'}且權益差最大的一張。這不是原牌譜的河牌提示。</small></section>`:
        '<p>在兩個範圍都合法的河牌中，沒有'+(correct===1?'打破等值':'方向反轉')+'的情況。</p>'}
      ${groups.map((group,i)=>group.length?`<details><summary>${labels[i]||'有範圍被完全阻擋'} · ${group.length} 張</summary>
        ${group.map(({card,x,y})=>`<p><b>${card}</b> · ${show('A',x,a)}。<br>${show('B',y,b)}。</p>`).join('')}</details>`:'').join('')}
      <small>同一範圍內，按各河牌發生機率加權的權益總和，就是轉牌權益。完全阻擋不當成零權益。</small></details>`
  }
  const results=new Map()
  const resultKey=q=>JSON.stringify([key(q),q.a,q.b])
  async function solve(q,current=()=>true) {
    const id=resultKey(q)
    if (results.has(id)) return results.get(id)
    const iter=Study.streetEquities(q.hole,q.board,q.a,q.b,evaluate,true)
    while (current()) {
      const start=Date.now()
      for (let i=0;i<100;i++) {
        const step=iter.next()
        if (step.done) {
          const [a,b]=step.value
          const solved={a,b,correct:answer(a,b)}
          if (results.size>=128) results.delete(results.keys().next().value)
          results.set(id,solved)
          return solved
        }
        if (Date.now()-start>=15) break
      }
      await new Promise(resolve=>setTimeout(resolve,0))
    }
    throw Error('題目已切換')
  }
  async function audit(rows,current) {
    for (const {first} of scan(rows).all) {
      check(current())
      check((await solve(first,current)).correct===first.correct)
    }
  }
  const miss=r=>r.choice!==r.correct
  const rate=rows=>rows.length?rows.filter(r=>!miss(r)).length+' / '+rows.length:'無樣本'
  function reason(r) {
    if (r.correct===1) return '等值誤判'
    if (r.choice===1) return '漏看差異'
    return r.choice===0?'高估 A':'高估 B'
  }
  function focus(all) {
    const buckets=new Map()
    for (const g of all) {
      const last=g.rows.at(-1)
      if (!miss(last)) continue
      const label=name(last)+' · '+reason(last)
      if (!buckets.has(label)) buckets.set(label,[])
      buckets.get(label).push(g)
    }
    return [...buckets].sort((a,b)=>b[1].length-a[1].length)[0]||['',[]]
  }
  // Civil-day window on the first answer only. A retry never changes
  // which category was missed, or counts as an additional observation.
  function recent(all,days) {
    const end=localDay(new Date(Date.now()))
    const start=new Date(Date.parse(end)-(days-1)*86400000).toISOString().slice(0,10)
    const pool=all.filter(({first:r})=>r.source==='archive' && r.day>=start && r.day<=end)
    const groups=new Map()
    for (const g of pool) {
      const r=g.first
      if (!miss(r)) continue
      const k=(mono(r)?'單色翻牌':name(r))+' · '+reason(r)
      if (!groups.has(k)) groups.set(k,[])
      groups.get(k).push(g)
    }
    const latest=list=>list.reduce((at,g)=>Math.max(at,g.first.at),0)
    const [label,most]=[...groups].sort((a,b)=>b[1].length-a[1].length||
      latest(b[1])-latest(a[1]))[0]||['',[]]
    const missed=pool.filter(g=>miss(g.first)).length
    return {start,end,pool,missed,label,most}
  }
  function recentReport(all,days) {
    const {start,end,pool,missed,label,most}=recent(all,days)
    const block=(label,list)=>`<section><b>${label} · ${list.length} 題</b>
      <p>首答吻合 ${rate(list.map(g=>g.first))}</p></section>`
    show('五桌首答 · 近 '+days+' 天',`<div class="riverWorkshop riverRecall streetQuiz">
      <div class="coachActions">${act('window-7','近 7 天',days===7?'primary':'secondary')}${act('window-30','近 30 天',days===30?'primary':'secondary')}</div>
      <small>${start} 至 ${end} · 以首次作答當地日計，排除教學範例、重試和複習。</small>
      ${most.length?`<b>先練${label}</b>
        <p>${pool.length} 題中首答錯 ${missed} 題，這類占 ${most.length} 題，數量最多。並列時先選最近出錯的一類。</p>
        ${act('target-'+days,'重練這類 · '+Math.min(10,most.length)+' 題','primary')}`:
        `<p>${pool.length?'這段期間沒有首答錯題。':'尚無五桌首答樣本。'}</p>`}
      <div class="streetBuckets">${block('單色翻牌',pool.filter(g=>mono(g.first)))}${block('其他翻牌',pool.filter(g=>g.first.board.length===3&&!mono(g.first)))}${block('轉牌',pool.filter(g=>g.first.board.length===4))}</div>
      <small>題目由你選練，數量和難度不一。只用來安排練習，不能推論進步。重練不影響到期日期。</small>${menuButton()}</div>`)
  }
  function shifted(q,shift) {
    if (!shift) return q
    const suits='shdc'
    const rotate=c=>c[0]+suits[(suits.indexOf(c[1])+shift)%4]
    return {...q,hole:q.hole.map(rotate),board:q.board.map(rotate)}
  }
  function samples(all,n) {
    const list=all.filter(g=>g.first.board.length===n)
    const rows=list.flatMap(g=>g.rows)
    return `<p>${n===3?'翻牌':'轉牌'} · ${list.length} 個決策<br>首次 ${rate(list.map(g=>g.first))} · 重試 ${rate(rows.filter(r=>r.retry&&!r.review))} · 複習 ${rate(rows.filter(r=>r.review))}</p>`
  }
  const menuButton=()=>act('menu','當街權益盲測')
  async function home() {
    try {
      const {all,ready}=scan(await answerJournal(db,undefined,true))
      const {pool,label,most}=recent(all,7)
      return `<div class="riverTransfer"><b>翻牌與轉牌 · 到期 ${ready.length} 題</b>
        <p>${all.length?'已練 '+all.length+' 個不同決策，重試與複習分開計算。':'從五桌單挑牌譜練權益比較，也可先學轉牌補牌。'}</p>
        ${most.length?`<p>近 7 天五桌首答 ${pool.length} 題，最多錯在${label}（${most.length} 題）。</p>`:''}
        <div class="coachActions streetHome">${ready.length?act('due','當街複習 · '+ready.length,'primary'):''}${most.length?act('target-7','重練這類'):''}${act('window-7','五桌首答分析')}${menuButton()}${act('mono','單色翻牌短課')}${act('lesson','轉牌聽牌短課')}</div></div>`
    } catch {return '<p>當街盲測讀取失敗，請檢查本機儲存。</p>'+menuButton()}
  }
  let queue=[],state,history=[],reportPage,sourcePage
  function pairedReport(all) {
    const linked=all.filter(g=>g.origin)
    if (!linked.length) return ''
    const later=linked.filter(g=>g.first.day>g.origin.day)
    const same=linked.filter(g=>g.first.day===g.origin.day)
    const sources=new Set(linked.map(g=>g.origin.id))
    const retried=all.filter(g=>sources.has(g.first.id)).flatMap(g=>g.rows.filter(r=>r.retry&&!r.review))
    return `<details><summary>同街換題 · ${linked.length} 個新牌面</summary>
      <p>新題首次 ${rate(linked.map(g=>g.first))} · 其中異日首次 ${rate(later.map(g=>g.first))}</p>
      <p>同日 ${same.length} 題 · 日期倒序 ${linked.length-same.length-later.length} 題 · 來源原題重試 ${rate(retried)}</p>
      <small>異日指作答當地日晚於來源錯答日。底牌、位置和下注可能不同，僅固定街次與 A/B 假設。新題首次和原題重試的分母不同，不能直接判斷進步。</small></details>`
  }
  function byMistake(all,start) {
    history=all
    reportPage=start
    sourcePage=null
    const groups=new Map()
    for (const g of all) {
      if (!g.origin) continue
      for (const r of g.rows) {
        const key=r.day+' · '+name(g.origin)+' · '+reason(g.origin)
        if (!groups.has(key)) groups.set(key,{sources:new Set(),rows:[]})
        const bucket=groups.get(key)
        bucket.sources.add(g.origin.id)
        bucket.rows.push(r)
      }
    }
    const list=[...groups].sort(([x],[y])=>y.localeCompare(x))
    const sections=list.slice(start,start+6).map(([label,{sources,rows}])=>`<section>
      <b>${label}</b><p>不同來源 ${sources.size} 題 · 新題首次 ${rate(rows.filter(r=>!r.retry))}<br>
      一般重試 ${rate(rows.filter(r=>r.retry&&!r.review))} · 到期複習 ${rate(rows.filter(r=>r.review))}</p>
      <details><summary>依來源回看</summary>${[...sources].map(id=>{
        const i=history.findIndex(g=>g.first.id===id),r=history[i].first
        return act('source-'+i,r.hole.join(' ')+' · '+r.board.join(' '))
      }).join('')}</details></section>`).join('')
    show('換題錯因回查',`<div class="riverWorkshop riverRecall streetQuiz">
      <p>按新題作答當地日、原題街次與當時的錯因分組。分數為吻合次數 / 作答次數。同一原題在各組各算一次，少量練習不能推論趨勢。</p>
      ${sections||'尚無同街換題紀錄。'}
      <div class="coachActions">${start?act('dates-'+(start-6),'上一頁'):''}${start+6<list.length?act('dates-'+(start+6),'下一頁'):''}${menuButton()}</div></div>`)
  }
  function siblings(i,start=0) {
    const src=history[i].first
    sourcePage=i+'x'+start
    const list=history.map((g,n)=>({g,n})).filter(x=>x.g.origin?.id===src.id)
    show('同一來源 · 全部日期',`<div class="riverWorkshop riverRecall streetQuiz">
      ${board(src)}<p>A　${esc(src.a)} · B　${esc(src.b)} · 共 ${list.length} 個新牌面</p>
      ${act('read-'+i,'回看原題')}
      ${list.slice(start,start+6).map(({g,n})=>act('read-'+n,g.first.day+' · '+reason(g.origin)+' · '+g.first.board.join(' '))).join('')}
      <div class="coachActions">${start?act('source-'+i+'x'+(start-6),'上一頁'):''}${start+6<list.length?act('source-'+i+'x'+(start+6),'下一頁'):''}${act('dates-'+reportPage,'回錯因回查')}</div></div>`)
  }
  function comparison(g,solved) {
    const src=g.origin
    if (!src) return ''
    const prior=results.get(resultKey(src))
    if (!prior) return ''
    const eq=x=>amount(x.equity*100)+'%'
    return `<details><summary>回看來源 · ${reason(src)}</summary>
      <p>${src.day} 選${labels[src.choice]}，原題為${labels[src.correct]}。</p>${board(src)}
      <p>從原題換到本題，假設不變。A 的合法組合 ${prior.a.n} → ${solved.a.n}，權益 ${eq(prior.a)} → ${eq(solved.a)}。B 的合法組合 ${prior.b.n} → ${solved.b.n}，權益 ${eq(prior.b)} → ${eq(solved.b)}。</p>
      <small>換牌會改變阻擋與勝平負。請用下方逐類貢獻核對本題。</small></details>`
  }
  function menu(data,start=0) {
    const {all,ready}=data,[label,redo]=focus(all)
    history=all
    sourcePage=null
    show('當街權益盲測',`<section class="riverWorkshop riverRecall streetQuiz">
      <b>五桌封存 · 從最近未答的單挑決策開始</b>
      <div class="coachActions">${act('flop','翻牌盲測','primary')}${act('turn','轉牌盲測','primary')}</div>
      ${ready.length?act('due','最早到期 · '+ready.length,'primary wide'):''}
      ${act('mono','單色翻牌短課')}${act('lesson','轉牌聽牌短課 · 先數補牌')}${act('examples','六道教學範例')}
      ${redo.length?`<section><b>推薦 · ${label}</b><p>各題最近一次仍答錯，以這類最多（${redo.length} 題）。並列時先練最近答過的一類。</p>${act('focus','重練這類 · '+Math.min(10,redo.length),'primary wide')}</section>`:''}
      <small>每批最多 10 題。每街相同底牌與公牌合併計一次，含教學範例。不同範圍的單挑試算，沒有推斷對手打法。GTO 未評分。</small>
      <details><summary>作答統計 · 吻合次數 / 作答次數</summary>${samples(all,3)}${samples(all,4)}
        <small>首答錯誤隔日複習，答對再隔 3、7 日，複習答錯回隔日。一般重試不改日期。樣本少，不能證明進步。</small></details>
      ${act('window-7','五桌首答分析 · 7 / 30 天')}
      ${pairedReport(all)}${all.some(g=>g.origin)?act('dates','換題錯因回查'):''}
      ${all.slice(start,start+6).map(({first:r,rows},i)=>act('read-'+(start+i),r.day+' · '+name(r)+' · '+(r.origin?'換題':r.source==='archive'?'五桌':'範例')+' · '+rows.length+' 次')).join('')}
      <div class="coachActions">${start?act('page-'+(start-6),'上一頁'):''}${start+6<all.length?act('page-'+(start+6),'下一頁'):''}${button('backup','備份與還原')}</div>
    </section>`)
  }
  function drawProof(q) {
    const d=Study.turnDraws(q.hole,q.board)
    if (!d.candidates.length) return '<p>沒有四張同花或兩頭順聽牌。這裡不計單頭順及其他改善牌。</p>'
    const list=xs=>xs.join('、')||'無'
    const outcomes=(text,label)=>{
      const r=Study.drawOutcomes(q.hole,q.board,text,evaluate)
      return `<section><b>假設 ${label} · ${esc(text)}</b>
        <p>扣除對手可能拿走的牌，加權命中 ${r.hits} / ${r.total} ≈ ${amount(100*r.hits/r.total)}%。命中後 ${r.wins} 勝、${r.ties} 平、${r.losses} 負（加權次數）。</p>
        ${r.example?`<p>反例：假設對手拿 ${list(r.example.pair)}，河牌 ${r.example.card} 雖然命中，你仍輸。這是列舉例子。</p>`:''}</section>`
    }
    return `<p>同花 ${d.flush.length} 張 · ${list(d.flush)}<br>兩頭順 ${d.straight.length} 張 · ${list(d.straight)}<br>重疊 ${d.overlap.length} 張 · ${list(d.overlap)}</p>
      <b>${d.flush.length} ＋ ${d.straight.length} − ${d.overlap.length} ＝ ${d.candidates.length} 張</b>
      <p>未知對手範圍時，假設剩餘 46 張等可能，命中率 ${d.candidates.length} ÷ 46 ≈ ${amount(100*d.candidates.length/46)}%。指定對手兩張牌後，每組只剩 44 張。命中也可能輸，沒命中也可能贏，攤牌權益還要計入平局的一半。</p>
      ${outcomes(q.a,'A')}${outcomes(q.b,'B')}`
  }
  function lesson(answer) {
    const q=demos[0],n=Study.turnDraws(q.hole,q.board).candidates.length
    show('轉牌短課 · 數一次就好',`<section class="riverWorkshop riverRecall streetQuiz">
      <b>教學範例 · 還有一張河牌</b>${board(q)}
      <p>只數能完成同花或兩頭順的牌。同一張能同時完成兩種牌型，該算幾次？</p>
      ${answer===undefined?`<div class="coachActions">${[9,15,17].map(k=>act('count-'+k,k+' 張')).join('')}</div>`:
        `<b>${answer===n?'答對了':'你選 '+answer+' 張，請再核對'}</b>
        <p>同花看同一花色還缺哪張。6、7、8、9 可由 5 或 T 接成順子。s 是黑桃，h 是紅心，d 是方塊，c 是梅花。</p>
        ${drawProof(q)}
        <div class="coachActions">${act('draws','練五桌聽牌','primary')}${act('lesson','再算一次')}${act('examples','練範例')}</div>`}
      <small>只計教學假設，不存這次數牌答案，GTO 未評分。</small>${menuButton()}</section>`)
  }
  function ask(index,retry=false) {
    const item=queue[index]
    if (!item) return
    const shift=retry?0:item.shift
    const q=shifted(item.q,shift)
    state={q:item.q,shift,index,ref:retry?null:item.ref,fresh:!retry && item.fresh,origin:retry?null:item.origin,prior:item.prior}
    show(name(q)+'盲測 · '+(index+1)+' / '+queue.length,`<section class="riverWorkshop riverRecall streetQuiz">
      <b>${q.source==='archive'?'五桌封存':'教學範例'} · 哪個範圍讓你的攤牌權益更高？</b>
      ${board(q)}
      ${mono(q)?'<p>三張翻牌同花色。先數你有幾張這個花色，再想對手可能拿走哪些牌。</p>':''}
      <div class="streetChoices">${act('pick-0','A　'+esc(q.a))}${act('pick-2','B　'+esc(q.b))}</div>
      ${act('pick-1','兩者等值')}
      <small>street-equity-1 · 單挑，不再下注。未標權重為 100，每個合法組合依權重計算。假設範圍不代表真實對手。只在本機記錄，GTO 未評分。</small>
      <div id="quizStatus" role="status"></div></section>`)
  }
  function feedback(g,solved,index) {
    const {a,b}=solved,r=g.rows.at(-1),q=shifted(g.first,state.shift)
    const retries=g.rows.filter(x=>x.retry&&!x.review),reviews=g.rows.filter(x=>x.review)
    const diff=amount(100*(b.equity-a.equity))
    const title=miss(r)?reason(r):'答對了'
    state.source=g.origin || g.rows.findLast(miss)
    const more=queue[index]?.more
    const next=queue[index+1]?act('next','下一題','primary'):more?act(more,'下一批','primary'):act('menu','回盲測','primary')
    show(name(q)+' · 逐組核對',`<section class="riverWorkshop riverRecall streetQuiz">
      <b>${title} · ${labels[r.correct]}</b>
      <p>你選${labels[r.choice]}。A 約 ${amount(100*a.equity)}%，B 約 ${amount(100*b.equity)}%。權益差 B − A ≈ ${diff} 個百分點。</p>
      <div class="coachActions">${next}${act('retry','重試')}</div>
      ${queue[index]?.back?act('source-'+queue[index].back,'回同一來源'):''}
      ${state.source?act('fresh',g.origin?'同街再一手':'沿用 A/B 換新牌面'):''}
      ${board(q)}
      ${state.shift?'<p>到期盲測已統一換花色。相同花色關係與範圍權益不變，沿用原題排程。</p>':''}
      ${mono(q)?monoProof(q):''}
      ${comparison(g,solved)}
      ${q.board.length===4?rivers(solved):''}
      <small>首次 ${rate([q])} · 重試 ${rate(retries)} · 複習 ${rate(reviews)}${g.plan?' · 下次 '+g.plan.day:''}</small>
      ${q.board.length===4?'<details><summary>這手有哪些同花或兩頭順補牌？</summary>'+drawProof(q)+'</details>':''}
      ${equityResult('A　'+esc(q.a),a)}${equityResult('B　'+esc(q.b),b)}
      <details><summary>作答時間線 · ${g.rows.length} 次</summary>${g.rows.map(x=>`<p>${x.day} · ${x.review?'間隔複習':x.retry?'重試':'首次'} · ${labels[x.choice]} · ${miss(x)?reason(x):'吻合'}</p>${x.shift?`<details><summary>當時的換色牌面</summary>${board(shifted(x,x.shift))}</details>`:''}`).join('')}</details>
      <small>street-equity-1 · 固定範圍單挑到底，所有合法組合及後續公牌逐一列舉。顯示約至小數三位，依未取整值判定。沒有下注策略評分，GTO 未評分。</small>${more||queue[index+1]?menuButton():''}</section>`)
  }
  async function submit(choice) {
    const s=state,out=$('#quizStatus')
    if (!s||s.done||s.busy||!out||!modal.open) return
    const current=()=>state===s && modal.open && out===$('#quizStatus')
    s.busy=true
    out.textContent='正在列舉，完成後才保存…'
    try {
      const {q,ref,index}=s
      const solved=await solve(shifted(q,s.shift),current)
      if (s.prior) await solve(s.prior,current)
      if (!current()) return
      const at=Date.now(),id=key(q)
      const r={id,model,status:'unscored',at,day:localDay(new Date(at)),offset:new Date(at).getTimezoneOffset(),
        uid:crypto.randomUUID?.()||at.toString(36)+'-'+Math.random().toString(36).slice(2),choice,correct:solved.correct,
        review:ref??null,origin:s.origin??null,hole:q.hole,board:q.board,a:q.a,b:q.b,source:q.source}
      if (s.shift) r.shift=s.shift
      let g
      await changeAnswers(db,(rows,keys,store)=>{
        const old=rows.filter(x=>x.id===id)
        check(!s.fresh||!old.length)
        r.retry=!!old.length
        g=scan([...rows,r]).groups.get(id)
        store.add(r)
      })
      s.done=true
      refresh()
      if (current()) feedback(g,solved,index)
    } catch {
      if (current()) out.textContent='題目或排程已變更，或本機無法保存。請重開盲測，原紀錄保留。'
      refreshBlindHome()
    } finally {s.busy=false}
  }
  async function command(op,n) {
    if (op==='pick') return submit(+n)
    if (op==='retry'||op==='next') {
      if (state?.done) ask(state.index+(op==='next'?1:0),op==='retry')
      return
    }
    const source=op==='fresh'?state?.source:null
    state=null
    if (op==='lesson'||op==='count') return lesson(op==='count'?+n:undefined)
    show('當街權益盲測','正在讀取本機紀錄…')
    const anchor=$('#modal .content'),current=()=>modal.open && anchor===$('#modal .content')
    try {
      const data=scan(await answerJournal(db))
      if (!current()) return
      const {all,groups,ready}=data
      if (op==='menu'||op==='page') return menu(data,+n||0)
      if (op==='window') return recentReport(all,n==='30'?30:7)
      if (op==='dates') return byMistake(all,+n||0)
      if (op==='source') return siblings(...String(n).split('x').map(Number))
      if (op==='read') {
        const g=groups.get(history[+n].first.id),solved=await solve(g.first,current)
        if (g.origin) check((await solve(g.origin,current)).correct===g.origin.correct)
        if (!current()) return
        check(solved.correct===g.first.correct)
        state={done:true,index:0}
        queue=[{q:g.first,prior:g.origin,back:sourcePage}]
        return feedback(g,solved,0)
      }
      const batch=[]
      if (op==='due') {
        refreshBlindHome()
        for (const g of ready) batch.push({q:g.first,ref:g.plan.ref,prior:g.origin,shift:1+g.reviews%3})
      } else if (op==='target') {
        const days=n==='30'?30:7
        for (const g of recent(all,days).most.slice(0,10)) batch.push({q:g.first,prior:g.origin})
        if (!batch.length) return recentReport(all,days)
      } else if (op==='focus') {
        for (const g of focus(all)[1].slice(0,10)) batch.push({q:g.first,prior:g.origin})
      } else if (op==='fresh') {
        check(source && groups.get(source.id)?.rows.some(r=>r.uid===source.uid && miss(r)))
        const street=source.board.length-2,seen=new Set(all.map(g=>boardKey(g.first)))
        let known=0,blocked=0
        await queryArchive({source:'random',street},0,undefined,false,t=>{
          if (!current()) return false
          const q=question(t,street)
          if (!q || (mono(source)&&!mono(q))) return
          if (seen.has(boardKey(q))) {known++;return}
          const cards=q.hole.concat(q.board)
          if (!legal(source.a,cards)||!legal(source.b,cards)) {blocked++;return}
          batch.push({q:{...q,a:source.a,b:source.b},fresh:true,origin:source.uid,prior:source})
          return false
        })
        if (current()&&!batch.length) return show('尚無同街新題',`<div class="riverWorkshop">
          <p>五桌可重建的${mono(source)?'單色翻牌':name(source)}單挑決策，公牌已練 ${known} 手，原範圍缺合法組合 ${blocked} 手。請先累積更多隨機局。</p>${menuButton()}</div>`)
      } else if (op==='examples'||op==='monodemo') {
        for (const q of op==='examples'?demos:monoDemos) batch.push({q:groups.get(key(q))?.first||q,prior:groups.get(key(q))?.origin})
      } else if (['draws','flop','turn','mono'].includes(op)) {
        const street=op==='flop'||op==='mono'?1:2,seen=new Set(groups.keys())
        await queryArchive({source:'random',street},0,undefined,false,t=>{
          if (!current()) return false
          const q=question(t,street)
          if (!q || (op==='mono'&&!mono(q)) || seen.has(key(q))) return
          if (op==='draws'&&!Study.turnDraws(q.hole,q.board).candidates.length) return
          seen.add(key(q))
          if (batch.length===10) {
            batch[9].more=op
            return false
          }
          batch.push({q,fresh:true})
        })
      }
      if (!current()) return
      if (!batch.length && op==='mono') return show('單色翻牌短課',`<div class="riverWorkshop">
        <p>目前沒有未答的五桌單挑單色翻牌。三張公牌同花色時，先數底牌有幾張相同花色，再比較對手阻擋的牌。</p>
        ${act('monodemo','三題教學範例','primary')}${menuButton()}</div>`)
      if (!batch.length) return show('當街權益盲測',`<div class="riverWorkshop">${op==='due'?'尚無到期題。':op==='focus'?'沒有待重練的錯題。':'尚無未答且可重建的五桌隨機單挑決策。只取玩家實際行動，排除重打。'+(op==='draws'?'這組另需同花或兩頭順聽牌。':'')}${act('examples','先練教學範例')}${menuButton()}</div>`)
      queue=batch
      ask(0)
    } catch {if (current()) show('當街權益盲測','無法讀取或核對紀錄，未顯示部分結果。'+menuButton())}
  }
  return {db,home,scan,audit,command,menuButton}
}
