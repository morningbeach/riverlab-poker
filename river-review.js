// Only hero cards and the public decision state are part of a counterexample.
const RiverReview=(()=>{
  const db='riverlab-river-counter', presets='riverlab-river-presets', model='river-custom-1'
  const labels=['棄牌','等值','跟注']
  const button=(action,text,style='secondary')=>btn('recall:'+action,text,style)
  const check=(ok,reason='紀錄欄位不符')=>{ if (!ok) throw Error(reason) }
  const exact=(obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).sort().join(' ')===keys.split(' ').sort().join(' ') &&
    keys.split(' ').every(k=>Object.hasOwn(obj,k))
  const keyOf=s=>JSON.stringify([[...s.hole].sort(),s.board,s.before,s.call])
  function board(s) {
    return `<div class="recallBoard"><div class="cards" aria-label="手牌">${cards(s.hole)}</div><div class="cards" aria-label="公牌">${cards(s.board)}</div></div>`
  }
  function next(row,stage) {
    if (stage>=3) return null
    // v1.3.24 has no time zone. Wait a full day for that first retest.
    const legacy=!row.uid
    const date=new Date(legacy?row.at+86400000:Date.parse(row.day)+[1,3,7][stage]*86400000)
    return {stage,ref:row.uid||row.at,at:row.at,legacy,
      day:legacy?localDay(date):date.toISOString().slice(0,10)}
  }
  function due(plan,at=Date.now(),day=localDay(new Date(at))) {
    return plan && at>=plan.at && (plan.legacy?at>=plan.at+86400000:day>=plan.day)
  }
  function updatePlan(plan,r) {
    if (!r.retry) return r.correct===r.choice?null:next(r,0)
    if (!r.review) return plan
    check(plan && r.review===plan.ref && due(plan,r.at,r.day),'間隔複習順序不符')
    return next(r,r.choice===r.correct?plan.stage+1:0)
  }
  // Match the price and both assumptions, never the sign of the answer.
  // A different ordering of the same public cards is not a new board.
  const boardKey=s=>[...s.board].sort().join('')
  function comparable(source,s) {
    if (source.spot.call*s.before!==s.call*source.spot.before) return false
    try {
      const a=Study.customRiver(s,source.a,evaluate),b=Study.customRiver(s,source.b,evaluate)
      return a.ev!==b.ev
    } catch {return false}
  }
  function checkLink(row,groups,seen) {
    const source=groups.get(row.origin)?.first
    check(source && !source.origin && source.choice!==source.correct && row.at>=source.at &&
      row.uid && !row.retry && !seen.has(boardKey(row.spot)) &&
      ['a','b','k','from','to'].every(f=>source[f]===row[f]) &&
      comparable(source,row.spot),'新題與來源不符')
  }
  const direction=r=>r.choice>r.correct?'高估':'低估'
  const amount=n=>n!==0 && Math.abs(n)<0.0005?n.toPrecision(3):String(+n.toFixed(3))
  function readout(data,w) {
    const value=Study.boundaryValue(data,w)
    return `權重 ${w} · 跟注 EV ≈ ${amount(value)} BB · ${value>0?'跟注較高':value<0?'棄牌較高':'跟棄等值'}`
  }
  function slider(r) {
    const a=Study.customRiver(r.spot,r.a,evaluate),b=Study.customRiver(r.spot,r.b,evaluate)
    const d=Study.riverBoundary(a,b,r.k)
    if (!d) return ''
    const {fixed,slope,n,base,root}=d
    const tip=!fixed&&!slope?'每個權重都打平。':root===null?'權重從 0 到 100 都不會打平。':`打平權重 ≈ ${amount(root)}。這是連續值，請用附近整數核對。`
    return `<details class="riverBoundary"><summary>改變 ${r.k} 權重，跟棄會翻轉嗎？</summary>
      <label>只改 ${r.k} · 0 到 100
        <input type="range" min="0" max="100" step="1" value="${r.to}" data-boundary="${esc(JSON.stringify(d))}">
      </label>
      <output aria-live="polite">${readout(d,r.to)}</output>
      <p>固定其他牌類，${r.k} 有 ${n} 個合法組合。令權重為 w，每個組合按 w 單位計。</p>
      <p>跟注 EV ＝ (${fixed} ${slope<0?'−':'＋'} ${Math.abs(slope)} × w) ÷ (${base} ＋ ${n} × w)。${tip}</p>
      <small>分子是加權跟注損益的總和，分母是總權重。試算不改作答或設定。</small></details>`
  }
  function slide(el) {
    const value=readout(JSON.parse(el.dataset.boundary),+el.value)
    el.closest('.riverBoundary').querySelector('output').textContent=value
    el.setAttribute('aria-valuetext',value)
  }
  let lastSource
  function follow(first) {
    if (first.origin || first.choice===first.correct) return ''
    lastSource=first.id
    return button('direct','同門檻換牌面盲測','secondary wide')
  }
  function why(r) {
    const {before,call}=r.spot
    const b=Study.customRiver(r.spot,r.b,evaluate)
    const gap=100*b.ev/(before+call)
    return `<p>你選${labels[r.choice]}，B 為${labels[r.correct]}。跟注門檻 ＝ ${call} ÷ (${before} ＋ ${call}) ≈ ${amount(100*call/(before+call))}%。</p>
      <p>加權權益 ＝ (${amount(b.wins/100)} ＋ ${amount(b.ties/100)} ÷ 2) ÷ ${amount(b.mass/100)} ≈ ${amount(b.equity*100)}%，${gap===0?'等於門檻':(gap>0?'高於':'低於')+'門檻約 '+amount(Math.abs(gap))+' 個百分點'}。跟注 EV ≈ ${amount(b.ev)} BB。</p>`
  }
  function pair(r,source) {
    return `<details><summary>對照來源錯題與新題</summary>
      <b>來源 · ${direction(source)}跟注價值</b>${board(source.spot)}${why(source)}
      <b>同門檻新題 · 首次作答</b>${board(r.spot)}${why(r)}
      <p>沿用 A、B 與相同跟注門檻，重新扣除已知牌。兩題籌碼金額可能不同，不直接比較 BB 差額。</p></details>`
  }
  let lessons=[]
  function lesson(data,filter='auto',index=0) {
    const roots=data.all.filter(g=>!g.first.origin && missed(g)).sort((a,b)=>b.first.at-a.first.at)
    const count=groups=>new Set(groups.map(g=>keyOf(g.first.spot))).size
    const high=roots.filter(g=>direction(g.first)==='高估'),low=roots.filter(g=>direction(g.first)==='低估')
    if (!roots.length) return show('反例錯因短課','目前沒有符合的首答錯題。')
    if (filter==='auto') filter=count(high)>count(low) || (count(high)===count(low) && direction(roots[0].first)==='高估')?'high':'low'
    lessons=filter==='high'?high:low
    const r=lessons[index]?.first
    if (!r) return
    const sign=direction(r)
    const switches=(groups,op,title)=>groups.length?button('lesson-'+op,title+' '+count(groups)+' 決策 · '+groups.length+' 題',filter===op?'primary':'secondary'):''
    show('反例錯因短課',`<section class="riverWorkshop riverRecall">
      <div class="coachActions">${switches(high,'high','高估')}${switches(low,'low','低估')}</div>
      <details><summary>為何選這題？</summary>原題首答錯誤共 ${count(roots)} 個不同決策。先選涉及決策較多的方向，同數看最新首答。每組按首答由新到舊。兩組可能包含同一手。</details>
      <b>${sign}跟注價值 · ${index+1} / ${lessons.length}</b>
      ${board(r.spot)}
      <p>${filter==='high'?'先檢查贏的組合有沒有被自己的牌擋住。不要把平手當成贏整池。':'跟注後你也能贏回這次跟注額。算門檻時，分母要加上跟注額，平手算半池。'}</p>
      <p>${r.k} 權重 ${r.from} → ${r.to}。範圍 B　${esc(r.b)}</p>${why(r)}
      ${button('fresh-'+index,'同門檻換牌面盲測','primary wide')}
      ${slider(r)}
      <div class="coachActions">${index?button('lesson-'+filter+'-'+(index-1),'上一手'):''}${index+1<lessons.length?button('lesson-'+filter+'-'+(index+1),'下一手'):''}${button('pairs','新題回查')}</div>
      <small>river-custom-1 · 單挑無抽水，只比跟棄。逐組列舉，約至小數三位。只說明自訂假設，GTO 未評分。</small></section>`)
  }
  async function fresh(data,index,anchor) {
    const original=lessons[index]?.first
    const source=data.groups.get(original?.id)?.first
    check(source && !source.origin && missed({first:source}))
    rankOf(source)
    const seen=new Set(data.all.map(g=>boardKey(g.first.spot)))
    let spot,known=0,price=0
    const result=await queryArchive({source:'random',street:'blind'},0,undefined,false,t=>{
      if (spot || t.replay || t.exercise || t.tournament) return
      const s=riverSpot(t,riverIndex(t))
      if (!s) return
      if (seen.has(boardKey(s))) {known++;return}
      if (source.spot.call*s.before!==s.call*source.spot.before) {price++;return}
      if (comparable(source,s)) {
        const {hole,board,before,call}=s
        spot={hole,board,before,call}
        return false
      }
    })
    if (!modal.open || anchor!==$('#modal .content')) return
    if (!spot) return show('尚無同門檻新題',`<div class="riverWorkshop"><p>可重建的隨機局河牌 ${result.total} 手，已做過反例的牌面 ${known} 手，門檻不同 ${price} 手。其他牌面無法有效比較原範圍。</p>
      <p>再累積五桌單挑河牌，或選另一個錯題。</p>${button('lesson','回錯因短課')}</div>`)
    const {a,b,k,from,to}=source
    RiverCounter.review({spot,a,b,k,from,to},{fresh:source.id,progress:'同門檻新牌面',
      actions:button('fresh-'+index,'再換牌面','primary')+button('pairs','新題回查')})
  }
  // The date on each observation is the civil date recorded by its device.
  // A source with no recorded offset cannot establish a later-day first try.
  function dayReport(data,offset=0) {
    const groups=new Map()
    const counts=()=>({first:[],later:[],same:[],unknown:[],retry:[],review:[]})
    const total={高估:counts(),低估:counts()}
    for (const g of data.all) {
      if (!g.first.origin) continue
      const source=data.groups.get(g.first.origin).first
      const sign=direction(source)
      for (const r of g.rows) {
        const date=r.day||'日期未知',key=date+sign
        if (!groups.has(key)) groups.set(key,{date,sign,...counts()})
        const group=groups.get(key)
        const kind=r.retry?(r.review?'review':'retry'):'first'
        for (const bucket of [group,total[sign]]) {
          bucket[kind].push(r)
          if (kind==='first') {
            const label=!source.day||!r.day||r.day<source.day?'unknown':r.day===source.day?'same':'later'
            bucket[label].push(r)
          }
        }
      }
    }
    const rows=[...groups.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.sign.localeCompare(b.sign))
    const rate=xs=>xs.length?xs.filter(x=>x.choice===x.correct).length+' / '+xs.length:'無樣本'
    const line=b=>`<p>首次 ${rate(b.first)} · 其中異日首次 ${rate(b.later)}</p>
      <small>同日 ${b.same.length} 題 · 日期未知或倒序 ${b.unknown.length} 題</small>
      <p>一般重試 ${rate(b.retry)} · 間隔複習 ${rate(b.review)}</p>`
    show('異日新題回查',`<div class="riverWorkshop riverRecall">
      <p>吻合次數 / 作答次數。按來源首答錯因與作答時的當地日期分組。每個新牌面只計一次首次。</p>
      ${Object.entries(total).map(([key,b])=>`<section><b>來源${key} · ${b.first.length} 個新牌面</b>${line(b)}</section>`).join('')}
      <small>異日首次限來源作答日之後。缺少日期、跨區倒序或同日的題目不列入異日分母。原題及無法核對的紀錄未計入。不同日題目可能不同，少量樣本不能證明進步。</small>
      ${rows.slice(offset,offset+7).map(b=>`<section><b>${b.date} · ${b.sign}</b>${line(b)}</section>`).join('')}
      <div class="coachActions">${offset?button('dates-'+(offset-7),'上一頁'):''}${offset+7<rows.length?button('dates-'+(offset+7),'下一頁'):''}${button('pairs','回新題清單')}</div></div>`)
  }
  function pairs(data,offset=0) {
    items=data.all.filter(g=>g.first.origin)
    const correct=xs=>xs.filter(x=>x.choice===x.correct).length+' / '+xs.length
    const attempts=items.flatMap(g=>g.rows)
    const first=items.map(g=>g.first)
    const retries=attempts.filter(x=>x.retry&&!x.review),scheduled=attempts.filter(x=>x.review)
    show('同門檻新題回查',`<div class="riverWorkshop riverRecall">
      <b>新題首次 ${correct(first)} · 重試 ${correct(retries)} · 間隔複習 ${correct(scheduled)}</b>
      <p>${new Set(first.map(r=>r.origin)).size} 道來源題，${first.length} 個新牌面。新題指本機反例紀錄未見的公牌，可能曾在牌桌或其他課程看過。分數只代表假設下的作答，不代表長期進步。</p>
      ${button('dates','按錯因看異日首次','secondary wide')}
      ${items.slice(offset,offset+6).map(({first:r,rows},i)=>`<section><b>${when(r.at)} · ${r.k} ${r.from} → ${r.to}</b>
        <p>首次 ${r.choice===r.correct?'吻合':'未吻合'} · 重試 ${rows.filter(x=>x.retry&&!x.review).length} · 間隔 ${rows.filter(x=>x.review).length}</p>
        ${pair(r,data.groups.get(r.origin).first)}${button('proof-'+(offset+i),'看全部算式與歷程')}</section>`).join('')}
      <div class="coachActions">${offset?button('pairs-'+(offset-6),'上一頁'):''}${offset+6<items.length?button('pairs-'+(offset+6),'下一頁'):''}${button('lesson','錯因短課')}</div></div>`)
  }
  function verify(row,group) {
    const {id,spot:s,a,b,k,from,to,at,choice,correct,retry,uid}=row
    check(exact(row,'model id spot a b k from to at choice correct status retry'+(Object.hasOwn(row,'origin')?' origin':'')+(uid===undefined?'':' uid day offset review')))
    check(row.model===model && row.status==='unscored' && exact(s,'hole board before call'))
    check(Array.isArray(s.hole) && Array.isArray(s.board) && s.hole.length===2 && s.board.length===5 &&
      [...s.hole,...s.board].every(c=>typeof c==='string') && typeof s.before==='number' && typeof s.call==='number' &&
      s.before<=1e7 && typeof a==='string' && typeof b==='string' && Number.isSafeInteger(at) && at>0 && at<=Date.now())
    check(uid===undefined || (typeof uid==='string' && /^[a-z0-9-]{6,64}$/.test(uid)))
    if (uid!==undefined) check(blindDateValid(row) && (row.review===null||!!group && !!row.review),'日期或複習紀錄不符')
    check([0,1,2].includes(choice) && retry===!!group,'缺首答或首答重複')
    check(id===JSON.stringify([model,[...s.hole].sort(),s.board,s.before,s.call,a,b]),'牌面與題目不符')
    if (group) {
      const r=group.first
      check(k===r.k && from===r.from && to===r.to && correct===r.correct,'重試快照不符')
      return
    }
    const left=Study.customRiver(s,a,evaluate),right=Study.customRiver(s,b,evaluate)
    const weight=(r,key)=>r.classes.find(x=>x.k===key)?.weight||0
    check(Study.grid.includes(k) && weight(left,k)===from && weight(right,k)===to && from!==to &&
      [0,25,50,100].includes(to) && left.ev!==right.ev && correct===1+Math.sign(right.ev) &&
      Study.grid.every(x=>x===k || weight(left,x)===weight(right,x)),'權重或 EV 不符')
  }
  async function catchLesson(data,anchor) {
    const current=()=>modal.open && anchor===$('#modal .content')
    const seen=new Set(data.all.filter(g=>!g.first.origin && g.first.a.includes('%')).map(g=>keyOf(g.first.spot)))
    let question,used=0,skipped=0
    await queryArchive({source:'random',street:'blind'},0,undefined,false,t=>{
      if (!current()) return false
      if (t.replay || t.exercise || t.tournament) return
      const s=riverSpot(t,riverIndex(t))
      if (!s || !['fold','call'].includes(t.log[s.index].action)) return
      if (seen.has(keyOf(s))) {used++;return}
      const {hole,board,before,call}=s,spot={hole,board,before,call}
      const change=Study.bluffCatch(spot,evaluate)
      if (!change) {skipped++;return}
      question={spot,...change}
      return false
    })
    if (!current()) return
    if (!question) return show('河牌抓詐唬短課',`<div class="riverWorkshop">
      <p>五桌單挑跟棄決策中，已練 ${used} 手，無法用一類權重翻轉跟棄 ${skipped} 手。請再累積隨機局。</p>
      <p>先算跟注額 ÷ 跟注後底池，再比較你能贏的加權組合加上一半平手，占全部組合的比例。</p>
      ${button('all','反例回看')}${boundButton('examples','先練門檻範例')}</div>`)
    RiverCounter.review(question,{rank:2,newCatch:true,progress:'五桌 · 河牌抓詐唬',
      actions:button('catch','下一手抓詐唬','primary')+button('all','反例回看')})
  }
  function catchProof(spot,left,right) {
    const {hole,board,before,call}=spot
    const known=hole.concat(board)
    const list=right.classes.map(x=>{
      const combos=Study.combos[x.k].filter(pair=>pair.every(c=>!known.includes(c)))
      return `<p>${x.win?'能贏':x.tie?'平分':'落敗'} · ${x.k} × ${x.weight}% · ${x.n} 組<br>${combos.map(pair=>pair.join(' ')).join('、')}</p>`
    }).join('')
    return `<section><b>抓詐唬 · 還差多少權益？</b>
      <p>跟注要付 ${call} BB。打平需 ${call} ÷ (${before} ＋ ${call}) ≈ ${amount(100*call/(before+call))}%。B 加權後，(${right.wins} ＋ ${right.ties} ÷ 2) ÷ ${right.mass} ≈ ${amount(100*right.equity)}%。</p>
      <details><summary>B · 攤牌逐組核對</summary>${list}${right.ties?'':'<p>平分 0 組</p>'}</details>
      <p>反例 A 只改你能贏的牌類，跟注 EV 從 B 的 ${amount(right.ev)} 變成 ${amount(left.ev)} BB，改選${left.ev>0?'跟注':'棄牌'}。</p>
      <small>刻意挑選可翻轉的教學範圍。你能贏的牌未必是詐唬，無法從一手推論對手頻率。river-custom-1 · 約至小數三位，GTO 未評分。</small></section>`
  }
  function rankOf(r) {
    if (r.origin) return -1
    if (r.a.includes('%')) {
      const change=Study.bluffCatch(r.spot,evaluate)
      check(change && change.a===r.a && change.b===r.b,'無法重建抓詐唬選題')
      return 2
    }
    const rank=Study.riverChanges(r.spot,r.a,evaluate).findIndex(x=>x.a===r.a && x.b===r.b)
    check(rank>=0,'無法重建選題')
    return rank
  }
  function scan(rows,strict=false) {
    const groups=new Map(),ids=new Set(),invalid=new Map(),seen=new Set()
    for (const r of rows) {
      try {
        const g=groups.get(r?.id)
        verify(r,g)
        if (Object.hasOwn(r,'origin')) checkLink(r,groups,seen)
        const plan=updatePlan(g?.plan,r)
        if (r.uid) { check(!ids.has(r.uid),'作答識別碼重複');ids.add(r.uid) }
        if (!g && strict) rankOf(r)
        if (!g) seen.add(boardKey(r.spot))
        if (g) {g.plan=plan;g.rows.push(r);g.at=Math.max(g.at,r.at)}
        else groups.set(r.id,{first:r,rows:[r],at:r.at,plan})
      } catch(e) {
        if (strict) throw e
        const reason=/[一-龥]/.test(e.message)?e.message:'紀錄欄位不符'
        invalid.set(reason,1+(invalid.get(reason)||0))
      }
    }
    const all=[...groups.values()].sort((a,b)=>b.at-a.at)
    const pending=all.filter(g=>g.plan).sort((a,b)=>a.plan.day.localeCompare(b.plan.day)||a.first.at-b.first.at)
    return {groups,all,invalid,pending,ready:pending.filter(g=>due(g.plan))}
  }
  const missed=g=>g.first.choice!==g.first.correct
  function summary(items) {
    const spots=new Set(items.map(g=>keyOf(g.first.spot))).size
    const reviews=items.reduce((n,g)=>n+g.rows.filter(r=>r.review).length,0)
    return `${spots} 個不同決策 · ${items.length} 題 · 重試 ${items.reduce((n,g)=>n+g.rows.length-1,0)-reviews} 次 · 間隔複習 ${reviews} 次`
  }
  const transfer=()=>button('backup','河牌備份')
  let notice
  try {
    notice=new BroadcastChannel('riverlab-boundary-updated')
    notice.onmessage=()=>refreshBlindHome()
  } catch {} // Focus and local midnight also refresh the home card.
  function refreshBounds() {
    refreshBlindHome()
    notice?.postMessage('refresh')
  }
  const streetCoach=createStreetCoach({button,check,exact,board,amount,equityResult,due,updatePlan,refresh:refreshBounds})
  async function home() {
    return (await Promise.all([streetCoach.home(),boundHome(),counterHome()])).join('')
  }
  async function boundHome() {
    const menu=boundButton('menu','打平權重盲練')
    try {
      const {all,ready}=boundaryScan(await answerJournal(bounds,undefined,true))
      const next=all.filter(g=>g.plan).map(g=>g.plan.day).sort()[0]
      return `<div class="riverTransfer"><b>打平權重 · 到期 ${ready.length} 題</b>
        <p>${ready.length?'先練最早到期的題目。':next?'下次複習 '+next:'用八道範例或五桌牌譜，找跟注與棄牌等值的權重。'}</p>
        <div class="coachActions">${ready.length?boundButton('due','開始到期題 · '+ready.length,'primary'):''}${menu}</div></div>`
    } catch {return `<div class="riverTransfer"><p>打平權重讀取失敗，未更新到期數。</p>${menu}</div>`}
  }
  async function counterHome() {
    try {
      const {all,invalid,pending,ready}=scan(await answerJournal(db))
      const wrong=all.filter(missed)
      return `<div class="riverTransfer"><b>河牌反例 · 首答錯 ${wrong.length} / ${all.length} 題</b>
        <p>${all.length?summary(all)+'。同牌面、底牌和金額合併計數。':'五桌河牌答後，從自訂範圍 A 練習只改一類權重。'}</p>
        ${invalid.size?'<small>部分紀錄無法重建，請開啟回看。</small>':''}
        ${pending.length?`<p>隔 1、3、7 日重測，錯答回隔日。一般重試不改日期。${ready.length?'先練最早到期的題目。':'下次 '+pending[0].plan.day}${pending.some(x=>x.plan.legacy)?' 舊題首次需滿 24 小時。':''}</p>`:''}
        <div class="coachActions">${ready.length?button('due','到期複習 · '+ready.length,'primary'):''}
        ${wrong.length?button('practice','連練首答錯題',ready.length?'secondary':'primary'):''}
        ${wrong.some(g=>!g.first.origin)?button('lesson','錯因短課'):''}
        ${all.some(g=>g.first.origin)?button('pairs','新題回查'):''}
        ${button('catch','河牌抓詐唬短課')}${button('all','反例回看')}${transfer()}</div></div>`
    } catch {return '<p>河牌反例讀取失敗，請檢查瀏覽器儲存空間。</p>'}
  }
  let currentGroups=new Map(),items=[],mode='all',pageStart=0,days=0
  const when=at=>new Date(at).toLocaleString('zh-TW',{hour12:false})
  function list(data) {
    const {all,invalid}=data
    const cutoff=new Date(Date.now())
    cutoff.setHours(0,0,0,0)
    cutoff.setDate(cutoff.getDate()+1-days)
    items=all.filter(g=>(mode==='all'||missed(g)) && (!days || g.at>=cutoff.getTime()))
    const wrong=items.filter(missed)
    const high=wrong.filter(g=>g.first.choice>g.first.correct).length
    if (pageStart>=items.length) pageStart=0
    const rows=items.slice(pageStart,pageStart+8).map(({first:r,rows,at,plan},i)=>{
      const n=i+pageStart
      return `<section><b>${when(at)} · ${r.k} ${r.from} → ${r.to}</b>
        <p>底池 ${r.spot.before} BB · 跟注 ${r.spot.call} BB · 重試 ${rows.filter(x=>x.retry&&!x.review).length} 次 · 間隔 ${rows.filter(x=>x.review).length} 次</p>
        ${plan?'<small>排定 '+plan.day+(plan.legacy?'（舊題滿 24 小時）':'')+'</small>':''}
        <div class="coachActions">${button('play-'+n,'盲練','primary')}${button('proof-'+n,'看作答與算式')}</div></section>`
    }).join('')
    show('河牌反例回看',`<div class="riverWorkshop riverRecall">
      <div class="coachActions">${button('all','全部',mode==='all'?'primary':'secondary')}${button('wrong','首答錯誤',mode==='wrong'?'primary':'secondary')}${transfer()}</div>
      <div class="coachActions">${[7,30,0].map(d=>button('days-'+d,d?'近 '+d+' 天':'不限日期',days===d?'primary':'secondary')).join('')}</div>
      <p>${summary(items)}。依本機最近一次作答日篩題，計入所選題的全部重試。</p>
      ${wrong.length?`<p>首答錯的 ${wrong.length} 題中，${high} 題把 B 的跟注價值估得偏高，${wrong.length-high} 題偏低。按最近作答排序，先重算跟注門檻。這只反映本次選題。</p>`:''}
      ${[...invalid].map(([reason,n])=>`<small>保留 ${n} 筆未列入 · ${esc(reason)}</small>`).join('')}
      ${rows||'<p>目前沒有符合條件的作答。</p>'}
      <div class="coachActions">${pageStart?button('prev','上一頁'):''}${pageStart+8<items.length?button('next','下一頁'):''}</div></div>`)
  }
  function open(n,proof,spaced=false) {
    if (!items[n]) return
    const {first:r,rows}=items[n],s=r.spot
    const actions=(items[n+1]?button((spaced?'duePlay-':'play-')+(n+1),'下一題','primary'):'')+button('back','回清單')
    try {
      const rank=rankOf(r)
      if (!proof) return RiverCounter.review(r,{rank,ref:spaced?items[n].plan.ref:null,progress:(spaced?'到期 · ':'')+(n+1)+' / '+items.length,actions})
      const left=Study.customRiver(s,r.a,evaluate),right=Study.customRiver(s,r.b,evaluate)
      show('反例作答與算式',`<div class="riverWorkshop riverRecall">
        ${r.origin?pair(r,currentGroups.get(r.origin).first):''}
        ${board(s)}<p>底池 ${s.before} BB · 跟注 ${s.call} BB</p>
        <p>A　${esc(r.a)}<br>B　${esc(r.b)}<br>只改 ${r.k}，${r.from} → ${r.to}。B 為${labels[r.correct]}。</p>
        <div class="coachActions">${button('play-'+n,'重新作答')}${actions}</div>
        <details><summary>作答時間線 · 共 ${rows.length} 次</summary>${rows.map(x=>`<p>${when(x.at)} · ${x.review?'間隔複習':x.retry?'重試':'首答'} · ${labels[x.choice]} · ${x.choice===r.correct?'吻合':'未吻合'}</p>`).join('')}</details>
        ${rank===2?catchProof(s,left,right):''}${slider(r)}${customProof(s,left,right,'calc')}<small>river-custom-1 · 假設單挑、無抽水、無加注，合法組合逐一列舉，顯示約至小數三位。GTO 未評分。</small></div>`)
    } catch {show('無法重建選題',`<p>舊題與目前的模型不符，紀錄已保留。</p>${actions}`)}
  }
  const canonical=x=>JSON.stringify(x,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  async function digest(data) {
    const hash=await crypto.subtle.digest('SHA-256',await new Blob([canonical(data)]).arrayBuffer())
    return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')
  }
  function names(rows) {
    const map=new Map()
    for (const r of rows) {
      check(exact(r,'model a b name') && r.model===model && typeof r.name==='string' && r.name.trim() &&
        r.name.length<=36 && !map.has(r.name) && typeof r.b==='string')
      Study.riverWeights(r.a)
      if (r.b) Study.riverWeights(r.b)
      map.set(r.name,r)
    }
    return map
  }
  // One independent journal for threshold questions. Never turn the
  // underlying hand or a memory test into a strategy grade.
  const bounds='riverlab-river-boundary'
  const boundKey=q=>JSON.stringify([keyOf(q.spot),q.a,q.k])
  const boundButton=(cmd,text,style)=>button('bound-'+cmd,text,style)
  const boundText=x=>x==='none'?'沒有交點':x==='all'?'全程等值':
    x[0]==='='?'剛好 '+x.slice(1):x.slice(1)+' 與 '+(+x.slice(1)+1)+' 之間'
  function solve(q) {
    const a=Study.customRiver(q.spot,q.a,evaluate)
    check(Study.grid.includes(q.k) && !Study.riverWeights(q.a).has(q.k))
    const b=Study.customRiver(q.spot,q.a+' '+q.k,evaluate)
    const d=Study.riverBoundary(a,b,q.k)
    check(d,'可變牌類全被阻擋')
    return {d,a,b,correct:Study.boundaryAnswer(d)}
  }
  // Cache only the answer, keyed by the complete public problem and assumptions.
  const solutions=new Map()
  function verifiedAnswer(row) {
    if (!solutions.has(row.id)) {
      if (solutions.size>=1024) solutions.delete(solutions.keys().next().value)
      solutions.set(row.id,solve(row).correct)
    }
    return solutions.get(row.id)
  }
  function boundaryScan(rows) {
    const groups=new Map(),ids=new Map(),seen=new Set()
    for (const r of rows) {
      const linked=Object.hasOwn(r,'origin')
      check(exact(r,'id uid model status at day offset retry review choice correct spot k a source'+(linked?' origin':'')))
      check(exact(r.spot,'hole board before call') && Array.isArray(r.spot.hole) && Array.isArray(r.spot.board) &&
        r.spot.hole.length===2 && r.spot.board.length===5 && [...r.spot.hole,...r.spot.board].every(x=>typeof x==='string') &&
        typeof r.a==='string' && typeof r.k==='string' && typeof r.spot.before==='number' && r.spot.before<=1e7 && typeof r.spot.call==='number' &&
        ['archive','example','counter'].includes(r.source) && r.model===model && r.status==='unscored' &&
        typeof r.uid==='string' && /^[a-z0-9-]{6,64}$/.test(r.uid) && !ids.has(r.uid) &&
        Number.isSafeInteger(r.at) && r.at>0 && r.at<=Date.now() && blindDateValid(r) &&
        r.id===boundKey(r) && typeof r.choice==='string' && /^(none|all|[=~]([0-9]|[1-9][0-9])|=100)$/.test(r.choice))
      const origin=linked?ids.get(r.origin):null
      if (linked) {
        check(!r.retry && r.source==='archive' && origin && origin.correct!==origin.choice &&
          r.at>=origin.at && !groups.get(origin.id).origin && origin.a===r.a && origin.k===r.k &&
          origin.spot.call*r.spot.before===r.spot.call*origin.spot.before &&
          !seen.has(boardKey(r.spot)),'來源、門檻或新牌面不符')
      }
      seen.add(boardKey(r.spot))
      ids.set(r.uid,r)
      const g=groups.get(r.id)
      check(r.retry===!!g && (r.review===null||g && !!r.review) &&
        r.correct===(g?g.first.correct:verifiedAnswer(r)))
      const plan=updatePlan(g?.plan,r)
      if (g) {g.rows.push(r);g.plan=plan}
      else groups.set(r.id,{first:r,rows:[r],plan,origin})
    }
    const all=[...groups.values()].sort((x,y)=>y.rows.at(-1).at-x.rows.at(-1).at)
    const ready=all.filter(x=>due(x.plan)).sort((x,y)=>x.plan.day.localeCompare(y.plan.day))
    return {groups,all,ready}
  }
  const examples=()=>[
    ['AA','AKo',4.5,2],['AKo:10','AA',4.5,2],['AA KK QQ','AKs',4.5,2],
    ['AA:90','AKo',4.5,2],['AA KK QQ JJ','AKo',4,2],
    ['AA:9 AKo:2','KK',4.5,2],
    ['T6o','T4o',6,4,'Ts Td 2h 4h 6h 8s Kh'],
    ['AA','T4o',6,4,'Ts Td 2h 4h 6h 8s Kh']
  ].map(([a,k,before,call,cards='Ts Th 2h 4d 6c 8s 9d'])=>{
    const deck=cards.split(' ')
    return {source:'example',a,k,spot:{hole:deck.slice(0,2),board:deck.slice(2),before,call}}
  })
  function asBound(first) {
    const {spot,k}=first
    const weights=Study.riverWeights(first.a)
    const a=Study.grid.filter(x=>x!==k && weights.get(x)).map(x=>x+(weights.get(x)===100?'':':'+weights.get(x))).join(' ')
    return {spot,k,a,source:'counter'}
  }
  let comparisonRun=0
  function equityResult(name,r) {
    const pct=x=>amount(x*100)
    return `<section><b>${name} · 攤牌權益 ≈ ${pct(r.equity)}%</b>
      <p>${r.n} 個合法組合 × ${r.runs} 種後續公牌 ＝ ${r.n*r.runs} 種結果。加權後 (${r.wins} 勝 ＋ ${r.ties} 平 ÷ 2) ÷ ${r.mass}。</p>
      <details><summary>各類權益貢獻 · 共 ${r.classes.length} 類</summary>
        <small>貢獻 ＝ 權重 × (勝 ＋ 平 ÷ 2) ÷ 全範圍加權結果數。各類加總即為攤牌權益。</small>
        ${r.classes.map(g=>`<p><b>${g.k} · 權重 ${g.weight}</b> · ${g.initial} 組扣除阻擋後剩 ${g.n} 組。逐一列舉 ${g.win} 勝、${g.tie} 平、${g.loss} 負，貢獻約 ${pct(g.contribution)} 個百分點。</p>`).join('')}
      </details></section>`
  }
  async function compareStreet(n) {
    const out=$('#streetResult'),run=++comparisonRun
    if (!out || !active?.done || !modal.open) return
    if (n==='edit') {out.textContent='';return}
    if (n==='stop') {out.textContent='已停止，未寫入紀錄。';return}
    const current=()=>run===comparisonRun && modal.open && out===$('#streetResult')
    const {spot}=active.result
    const a=$('#streetA').value,b=$('#streetB').value
    const visible=spot.board.slice(0,n==='flop'?3:4),name=n==='flop'?'翻牌':'轉牌'
    const progress=`<p role="status" id="streetProgress">準備列舉…</p>${boundButton('street-stop','停止計算')}`
    out.innerHTML=progress
    try {
      const iter=Study.streetEquities(spot.hole,visible,a,b,evaluate)
      while (current()) {
        const start=Date.now()
        for (let i=0;i<50;i++) {
          const step=iter.next()
          if (step.done) {
            const [l,r]=step.value
            out.innerHTML=`<b>${name} · ${visible.length} 張公牌</b>${board({hole:spot.hole,board:visible})}
              <p>A　${esc(a)}<br>B　${esc(b)}</p>
              <p>權益差 B − A ≈ ${amount(100*(r.equity-l.equity))} 個百分點。</p>
              ${equityResult('A',l)}${equityResult('B',r)}
              <small>street-equity-1 · 單挑，不再下注，固定範圍至攤牌。全部列舉，顯示約至小數三位。沒有推算當街下注策略或 EV，GTO 未評分。</small>`
            return
          }
          if (i===49 || Date.now()-start>=14) {
            const {done,total}=step.value
            $('#streetProgress').textContent=name+' · 已列舉公牌 '+done+' / '+total
            break
          }
        }
        await new Promise(resolve=>setTimeout(resolve,0))
      }
    } catch {if (current()) out.textContent='無法完成列舉。請核對範圍格式、重複牌類和阻擋牌，每組至少要有一個合法組合。'}
  }
  function streetLab(r) {
    return `<details class="streetLab"><summary>回到翻牌或轉牌 · 比較兩組範圍</summary>
      <p>只保留當街已知的牌。先用本題可變權重 0 與 100，或改填自己的假設，例如 AA AKs:50。這是事後試算，無法還原當時對手的真實範圍。</p>
      <label>A<input id="streetA" maxlength="3000" value="${esc(r.a)}"></label>
      <label>B<input id="streetB" maxlength="3000" value="${esc(r.a+' '+r.k)}"></label>
      <div class="coachActions">${boundButton('street-flop','算翻牌')}${boundButton('street-turn','算轉牌')}</div>
      <div id="streetResult"></div></details>`
  }
  function boundaryMath(r,d,a,b) {
    const {before,call}=r.spot,total=before+call
    const x=b.classes.find(c=>c.k===r.k)
    return `<details><summary>逐步算給我看 · 門檻和權重有何不同？</summary>
      <p>① 跟注需要的權益為 ${call} ÷ (${before} ＋ ${call}) ≈ ${amount(100*call/total)}%。這是你的權益門檻。w 是對手每個 ${r.k} 組合的相對權重，不能直接填入這個百分比。</p>
      <p>② 先不放入 ${r.k}。固定部分有 ${a.n} 個合法組合，依權重合計 ${a.mass} 單位。損益總和 ＝ (${a.wins} ＋ ${a.ties} ÷ 2) × ${total} − ${a.mass} × ${call} ＝ ${d.fixed}。</p>
      <p>③ ${r.k} 原有 ${x.initial} 組，扣除阻擋後剩 ${x.n} 組。你贏 ${x.win}、平 ${x.tie}、輸 ${x.loss}。w 每加 1，損益總和的變化 ＝ (${x.win} ＋ ${x.tie} ÷ 2) × ${total} − ${x.n} × ${call} ＝ ${d.slope}。</p>
      <p>④ 跟注 EV ＝ 損益總和 ÷ (${d.base} ＋ ${d.n} × w)。分母大於零，所以只要解 ${d.fixed} ${d.slope<0?'−':'＋'} ${Math.abs(d.slope)} × w ＝ 0，並檢查 w 是否在 0 到 100。</p></details>`
  }
  function changedClasses(src,r,current) {
    const prior=solve(src).b
    const old=new Map(prior.classes.map(c=>[c.k,c]))
    const changed=current.classes.filter(c=>['win','tie','loss'].some(k=>old.get(c.k)[k]!==c[k]))
    if (!changed.length) return '<p>這次換牌後，每一類的合法組合數與勝平負都相同。跟注門檻也相同，所以打平權重不變。</p>'
    const counts=c=>c.n+' 組（'+c.win+' 勝、'+c.tie+' 平、'+c.loss+' 負）'
    return `<p>以下 ${changed.length} 類的合法組合數或勝平負有變。由原題到新題，以你的牌計算。</p>
      ${changed.map(c=>`<p><b>${c.k}${c.k===r.k?' · 可變權重':''}</b><br>${counts(old.get(c.k))} → ${counts(c)}</p>`).join('')}`
  }
  function boundPair(g,b) {
    const src=g.origin,r=g.first
    const price=s=>amount(100*s.call/(s.before+s.call))+'%'
    return `<details><summary>對照來源錯題 · ${errorType(src)}</summary>
      <p>${src.day} · 固定 ${esc(src.a)}，調整 ${src.k}。當時選${boundText(src.choice)}，正解為${boundText(src.correct)}。</p>
      ${board(src.spot)}
      <p>原題 ${src.spot.call} ÷ (${src.spot.before} ＋ ${src.spot.call}) ≈ ${price(src.spot)}。
        新題 ${r.spot.call} ÷ (${r.spot.before} ＋ ${r.spot.call}) ≈ ${price(r.spot)}。</p>
      <p>跟注門檻相同。底牌或公牌改變，合法組合及勝負要重新計算。新題正解為${boundText(r.correct)}。</p>
      ${changedClasses(src,r,b)}
      ${slider({...src,b:src.a+' '+src.k,to:100})}</details>`
  }
  function boundReport(all,start) {
    const linked=all.filter(g=>g.origin)
    const sources=new Set(linked.map(g=>g.origin.id))
    const original=all.filter(g=>sources.has(g.first.id)).flatMap(g=>g.rows)
    const later=linked.filter(g=>g.first.day>g.origin.day)
    const same=linked.filter(g=>g.first.day===g.origin.day)
    const score=xs=>xs.length?xs.filter(r=>r.choice===r.correct).length+' / '+xs.length:'無樣本'
    const attempts=linked.flatMap(g=>g.rows)
    const line=rows=>`重試 ${score(rows.filter(r=>r.retry&&!r.review))} · 間隔複習 ${score(rows.filter(r=>r.review))}`
    boundHistory=linked
    show('同門檻權重新題回查',`<section class="riverWorkshop riverRecall">
      <b>異日首次 ${score(later.map(g=>g.first))}</b>
      <p>新題首次 ${score(linked.map(g=>g.first))} · 同日 ${same.length} 題 · 日期倒序 ${linked.length-later.length-same.length} 題</p>
      <p>新題${line(attempts)}<br>來源 ${sources.size} 題 · 原題${line(original)}</p>
      <small>吻合次數 / 作答次數。異日限首次作答的當地日晚於來源錯答日。未見指權重紀錄中尚無相同公牌，可能曾在別處練過。題目不同，短期結果不能證明進步。GTO 未評分。</small>
      ${linked.slice(start,start+6).map((g,i)=>boundButton('read-'+(start+i),g.first.day+' · '+errorType(g.origin)+' · '+(g.first.choice===g.first.correct?'吻合':'未吻合'),'secondary wide')).join('')}
      <div class="coachActions">${start?boundButton('pairs-'+(start-6),'上一頁'):''}${start+6<linked.length?boundButton('pairs-'+(start+6),'下一頁'):''}${boundButton('menu','回練習')}</div></section>`)
  }
  let batch=[],active=null,boundHistory=[],boundSource
  function askBound(index,repeat=false) {
    const q=batch[index]
    if (!q) return
    active={q,index,ref:repeat?null:q.ref,fresh:repeat?null:q.fresh}
    show((active.fresh?'同門檻新牌面 · ':'打平權重 · ')+(index+1)+' / '+batch.length,`<section class="riverWorkshop riverRecall thresholdQuiz">
      ${board(q.spot)}
      <b>底池 ${q.spot.before} BB · 跟注 ${q.spot.call} BB</b>
      <p>固定 ${esc(q.a)}。只改 ${q.k} 的相對權重 w，何時跟注與棄牌等值？未標權重為 100。</p>
      <label>0 到 100，兩個相鄰整數間填較小值<input id="boundNumber" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="輸入整數"></label>
      <div class="coachActions">${boundButton('between','落在兩數之間','primary')}${boundButton('exact','正好此數')}</div>
      <div class="coachActions">${boundButton('none','沒有交點')}${boundButton('all','全程等值')}</div>
      <p id="boundError" role="alert"></p>
      <small>river-custom-1 · 單挑無抽水，只跟棄。本機保存，GTO 未評分。</small></section>`)
  }
  // Integer points and open intervals alternate on the number line.
  function errorType(r) {
    if (r.choice===r.correct) return ''
    if ([r.choice,r.correct].includes('all')) return '全程等值判斷'
    if ([r.choice,r.correct].includes('none')) return '交點存在判斷'
    const order=x=>2*Number(x.slice(1))+(x[0]==='~'?1:0)
    return order(r.choice)<order(r.correct)?'打平點估低':'打平點估高'
  }
  function boundaryTip(r,d) {
    const error=errorType(r)
    if (!error) return ''
    const ends=`分子在 0 時為 ${d.fixed}，在 100 時為 ${d.fixed+100*d.slope}。`
    if (error==='全程等值判斷') return `<p><b>${error}</b> · ${ends}只有兩端都為 0，整段才會等值。</p>`
    if (error==='交點存在判斷') return `<p><b>${error}</b> · ${ends}兩端異號或有一端為 0 才有交點。</p>`
    const lower=Number(r.choice.slice(1)),w=lower+(r.choice[0]==='~'&&error==='打平點估低'?1:0)
    const value=d.fixed+d.slope*w
    return `<p><b>${error}</b> · 代入 ${w}，分子為 ${value}。${!value?'端點正好等值，請選「正好此數」。':
      '每增加 1 單位，分子'+(d.slope>0?'增加 ':'減少 ')+Math.abs(d.slope)+'，往'+(error==='打平點估低'?'較大':'較小')+'的權重找零點。'}</p>`
  }
  function boundaryFocus(all) {
    const categories=new Map()
    for (const {rows,first} of all) {
      const error=errorType(rows.at(-1))
      if (!error) continue
      if (!categories.has(error)) categories.set(error,[])
      categories.get(error).push(first)
    }
    return [...categories].sort((a,b)=>b[1].length-a[1].length)[0]||['',[]]
  }
  function showBound(r,g,index) {
    const {d,correct,a,b}=solve(r)
    active.result=r
    boundSource=g.origin?.uid || g.rows.findLast(x=>x.choice!==x.correct)?.uid
    const score=xs=>xs.filter(x=>x.choice===x.correct).length+' / '+xs.length
    const sample=d.root===null?[0,100]:[...new Set([Math.max(0,Math.ceil(d.root)-1),Math.floor(d.root),Math.min(100,Math.floor(d.root)+1)])]
    const reason=d.slope===0?d.fixed===0?'分子恆為零。':'分子為非零常數。':
      `令分子為零，w ＝ ${-d.fixed} ÷ ${d.slope} ≈ ${amount(-d.fixed/d.slope)}。${d.root===null?'解在 0 到 100 以外。':''}`
    show('打平權重 · 核對',`<section class="riverWorkshop riverRecall thresholdQuiz">
      <b>${r.choice===correct?'答對了':'再核對'} · ${boundText(correct)}</b>
      <p>你選${boundText(r.choice)}。固定 ${esc(r.a)}，調整 ${r.k}。</p>
      ${boundaryTip(r,d)}
      <p>${reason}分母始終為正，${d.slope>0?'權重增加時分子上升':d.slope<0?'權重增加時分子下降':'分子不變'}。</p>
      <p>${sample.map(w=>readout(d,w)).join('<br>')}</p>
      <div class="coachActions">${batch[index+1]?boundButton('next','下一題','primary'):boundButton('menu','回練習','primary')}${boundButton('retry','重試')}</div>
      ${boundSource?boundButton('fresh',g.origin?'同門檻再一手':'同門檻換新牌面','secondary wide'):''}
      ${boundaryMath(r,d,a,b)}
      ${streetLab(r)}
      ${g.origin?boundPair(g,b)+boundButton('pairs','新題回查','secondary wide'):''}
      <small>首答 ${score([g.first])} · 重試 ${score(g.rows.filter(x=>x.retry&&!x.review))} · 間隔複習 ${score(g.rows.filter(x=>x.review))}${g.plan?' · 下次 '+g.plan.day:''}</small>
      ${board(r.spot)}<p>底池 ${r.spot.before} BB · 跟注 ${r.spot.call} BB</p>
      <details><summary>歷次作答 · ${g.rows.length} 次</summary>${g.rows.map(x=>`<p>${x.day} · ${x.review?'間隔複習':x.retry?'重試':'首答'} · ${boundText(x.choice)} · ${x.choice===correct?'吻合':'未吻合'}</p>`).join('')}</details>
      ${slider({...r,b:r.a+' '+r.k,to:100})}
      <details><summary>核對權重 0 與 100 的組合</summary>${customProof(r.spot,a,b,'calc')}</details>
      <small>river-custom-1 · 合法組合逐一列舉，顯示約至小數三位。試算不改成績。</small></section>`)
  }
  async function submitBound(op) {
    const state=active,out=$('#boundError')
    if (!state || state.busy || state.done || !out || !modal.open) return
    const {q,index,ref}=state
    let choice=op
    if (op==='between'||op==='exact') {
      const v=$('#boundNumber').value.trim()
      if (!/^\d{1,3}$/.test(v)||+v>(op==='exact'?100:99))
        return out.textContent=op==='exact'?'請填 0 到 100 的整數。':'區間下限請填 0 到 99。'
      choice=(op==='between'?'~':'=')+(+v)
    }
    state.busy=true
    try {
      const at=Date.now()
      const row={id:boundKey(q),uid:crypto.randomUUID?.()||at.toString(36)+'-'+Math.random().toString(36).slice(2),
        model,status:'unscored',at,day:localDay(new Date(at)),offset:new Date(at).getTimezoneOffset(),
        review:ref??null,choice,correct:solve(q).correct,spot:q.spot,k:q.k,a:q.a,source:q.source}
      let group
      await changeAnswers(bounds,(rows,keys,store)=>{
        if (state.fresh) row.origin=state.fresh
        row.retry=rows.some(x=>x.id===row.id)
        group=boundaryScan([...rows,row]).groups.get(row.id)
        store.add(row)
      })
      refreshBounds()
      if (active!==state || !modal.open || out!==$('#boundError')) return
      state.done=true
      showBound(row,group,index)
    } catch {
      refreshBlindHome()
      out.textContent=state.fresh?'牌面已作答或寫入失敗。請重新選題，原紀錄保留。':'排程已變更或寫入失敗。請重開題目，原紀錄保留。'
    }
    finally {state.busy=false}
  }
  async function boundCommand(op,n) {
    if (op==='street') return compareStreet(n)
    if (['exact','between','none','all'].includes(op)) return submitBound(op)
    if (op==='next'||op==='retry') {
      if (active?.done) askBound(active.index+(op==='next'?1:0),op==='retry')
      return
    }
    active=null
    if (op==='read') {
      const g=boundHistory[+n]
      if (g) {batch=[g.first];active={done:true,index:0};showBound(g.rows.at(-1),g,0)}
      return
    }
    show('打平權重盲練','讀取本機題目…')
    const anchor=$('#modal .content'),live=()=>modal.open && anchor===$('#modal .content')
    try {
      const {all,ready,groups}=boundaryScan(await answerJournal(bounds))
      if (!live()) return
      if (op==='pairs') return boundReport(all,+n||0)
      const [focus,redo]=boundaryFocus(all)
      if (op==='menu'||op==='page') {
        boundHistory=all
        const start=+n||0
        const attempts=all.flatMap(g=>g.rows)
        return show('打平權重盲練',`<section class="riverWorkshop riverRecall">
          <b>首答吻合 ${all.filter(g=>!missed(g)).length} / ${all.length} 題 · ${new Set(all.map(g=>keyOf(g.first.spot))).size} 個決策</b>
          <p>一般重試 ${attempts.filter(x=>x.retry&&!x.review).length} 次 · 間隔複習 ${attempts.filter(x=>x.review).length} 次。首答錯誤相隔 1、3、7 日重測，複習錯答回隔日。一般重練不改到期日。</p>
          ${ready.length?boundButton('due','到期複習 · '+ready.length,'primary wide'):''}
          ${redo.length?`<section><b>優先練習 · ${focus}</b>
            <p>共 ${all.length} 題，${redo.length} 題最近一次有這種誤判，涉及 ${new Set(redo.map(q=>keyOf(q.spot))).size} 個決策。按錯題數選最多的一類，同數選最近作答。樣本少，僅供選題。</p>
            ${boundButton('focus','重練這類錯題 · '+Math.min(10,redo.length),'primary wide')}</section>`:''}
          ${all.some(g=>g.origin)?boundButton('pairs','同門檻權重新題回查','secondary wide'):''}
          ${boundButton('archive','五桌封存 · 練未答牌面','primary wide')}
          ${boundButton('personal','用我的反例練權重','secondary wide')}
          ${boundButton('examples','從八題算術範例開始','secondary wide')}
          <small>封存按新到舊取最多 10 個未做權重題的牌面，固定 AA、調整 AKo。個人反例優先選首答錯題。相同題面和假設只算一題。只驗算假設，GTO 未評分。</small>
          ${all.slice(start,start+6).map(({first:r,rows},i)=>boundButton('read-'+(start+i),r.day+' · '+r.k+' · '+rows.length+' 次','secondary wide')).join('')}
          <div class="coachActions">${start?boundButton('page-'+(start-6),'上一頁'):''}${start+6<all.length?boundButton('page-'+(start+6),'下一頁'):''}${transfer()}</div></section>`)
      }
      let queue=[]
      if (op==='focus') queue=redo.slice(0,10)
      if (op==='examples') queue=examples()
      if (op==='due') {
        refreshBlindHome()
        queue=ready.map(g=>({...g.first,ref:g.plan.ref}))
      }
      if (op==='personal') {
        const data=scan(await answerJournal(db)),used=new Set()
        for (const g of data.all.sort((x,y)=>Number(missed(y))-Number(missed(x)))) {
          const q=asBound(g.first),id=boundKey(q)
          try {solve(q)} catch {continue}
          if (!used.has(id)) {used.add(id);queue.push(q)}
          if (queue.length===10) break
        }
      }
      if (op==='archive'||op==='fresh') {
        const src=op==='fresh'?all.flatMap(g=>g.rows).find(r=>r.uid===boundSource):null
        if (op==='fresh') check(src && src.choice!==src.correct && !groups.get(src.id).origin)
        let known=0,other=0,blocked=0
        const seen=new Set(all.map(g=>boardKey(g.first.spot)))
        await queryArchive({source:'random',street:'blind'},0,undefined,false,t=>{
          if (!live()) return false
          if (t.replay || t.exercise || t.tournament) return
          const s=riverSpot(t,riverIndex(t))
          if (!s) return
          if (seen.has(boardKey(s))) {known++;return}
          if (src && src.spot.call*s.before!==s.call*src.spot.before) {other++;return}
          const {hole,board,before,call}=s
          const q={spot:{hole,board,before,call},k:src?.k||'AKo',a:src?.a||'AA',source:'archive',fresh:src?.uid}
          try {solve(q)} catch {blocked++;return}
          queue.push(q)
          seen.add(boardKey(s))
          if (src || queue.length===10) return false
        })
        if (live() && src && !queue.length) return show('尚無同門檻權重新題',`<div class="riverWorkshop">
          <p>五桌可重建的隨機單挑河牌 ${known+other+blocked} 手。公牌已練 ${known} 手，門檻不同 ${other} 手，缺合法組合 ${blocked} 手。</p>
          <p>多練幾手五桌隨機局，遇到相同跟注門檻後再試。未寫入作答。</p>${boundButton('menu','回練習')}</div>`)
      }
      if (!live()) return
      batch=queue
      if (batch.length) return askBound(0)
      show('打平權重盲練',`<p>${op==='archive'?'沒有未答且可重建、AA 與 AKo 都有合法組合的單挑河牌。':op==='personal'?'需要至少一道扣除可變牌類後，仍有固定合法組合的河牌反例。':op==='focus'?'目前沒有待重練的錯題。':'尚無到期題。'}</p>${boundButton('menu','回練習')}`)
    } catch {if (live()) show('打平權重盲練','讀取失敗，沒有變更紀錄。請檢查本機儲存。')}
  }
  function backup() {
    show('河牌備份',`<div class="riverWorkshop riverRecall">
      <p>四份檔案分開保存和合併。設定含名稱和範圍。作答含自己的牌、公牌、金額、出題快照與答案，不含對手暗牌。請自行保管。</p>
      <div class="coachActions">${button('save-presets','下載設定')}${button('save-counter','下載反例作答')}${button('save-bounds','下載打平權重')}${button('save-street','下載當街盲測')}</div>
      <div id="riverSave" role="status"></div>
      <label>預覽一份備份<input id="riverFile" type="file" accept=".json,application/json"></label>
      <div id="riverPlan" role="status"></div>
      <small>SHA-256 核對完整性，無法證明來源。同名不同內容會跳過。同一題若兩邊各自新增不同作答，整份作答不合併，請保留兩份原檔。</small>
      ${streetCoach.menuButton()}${boundButton('menu','打平權重盲練')}${button('all','反例回看')}</div>`)
  }
  async function save(kind) {
    const out=$('#riverSave')
    try {
      const format=kind==='street'?streetCoach.db:kind==='presets'?presets:kind==='bounds'?bounds:db
      const rows=await answerJournal(format)
      if (!rows.length) return out.textContent='尚無可下載的紀錄。'
      if (format===streetCoach.db) {
        out.textContent='正在重算每題的權益…'
        await streetCoach.audit(rows,()=>modal.open && out===$('#riverSave'))
      } else if (format===bounds) boundaryScan(rows)
      else if (format===db) scan(rows,true)
      else names(rows)
      const header={format,schema:1,total:rows.length}
      const sha256=await digest({...header,rows})
      if (!modal.open || out!==$('#riverSave')) return
      downloadHands(format+'.json',rows.map(x=>JSON.stringify(x)),{...header,sha256})
      out.textContent='已建立 '+rows.length+' 筆'+(format===presets?'設定':'作答')+'備份。'
    } catch {out.textContent='無法核對所有紀錄或建立雜湊，原資料保留。'}
  }
  // Each question is an ordered log, including legacy rows without UUIDs.
  // Only append a shared prefix's suffix. Never invent a combined first try.
  function planMerge(format,local,rows) {
    const additions=[],conflicts=[]
    if (format===presets) {
      const existing=names(local)
      for (const [name,r] of names(rows)) {
        if (!existing.has(name)) additions.push(r)
        else if (canonical(existing.get(name))!==canonical(r)) conflicts.push(name)
      }
    } else {
      const validate=format===streetCoach.db?streetCoach.scan:format===bounds?boundaryScan:scan
      const existing=validate(local,true).groups
      validate(rows,true)
      const counts=new Map(),ids=new Set(local.map(r=>r.uid).filter(Boolean))
      for (const r of rows) {
        const i=counts.get(r.id)||0
        counts.set(r.id,i+1)
        const prior=existing.get(r.id)?.rows[i]
        if (prior) check(canonical(r)===canonical(prior),'同題作答分歧')
        else {
          check(!r.uid || !ids.has(r.uid))
          additions.push(r)
        }
      }
    }
    if (format===db && additions.some(r=>r.origin)) scan(local.concat(additions),true)
    if (format===bounds) boundaryScan(local.concat(additions))
    if (format===streetCoach.db) streetCoach.scan(local.concat(additions))
    return {format,prior:canonical(local),additions,conflicts}
  }
  async function preview(file) {
    const out=$('#riverPlan')
    if (!out || !file) return
    const token={}
    out.token=token
    out.plan=null
    out.textContent='正在核對…'
    try {
      const data=JSON.parse(await file.text())
      const {format,schema,total,sha256,rows}=data
      check(exact(data,'format schema total sha256 rows') && [db,presets,bounds,streetCoach.db].includes(format) &&
        schema===1 && Array.isArray(rows) && rows.length && total===rows.length &&
        await digest({format,schema,total,rows})===sha256)
      if (format===streetCoach.db) await streetCoach.audit(rows,()=>modal.open && out===$('#riverPlan') && out.token===token)
      const plan=planMerge(format,await answerJournal(format),rows)
      if (!modal.open || out!==$('#riverPlan') || out.token!==token) return
      const {conflicts,additions}=plan
      out.plan=additions.length?plan:null
      out.innerHTML=`<p>${format===streetCoach.db?'當街盲測':format===db?'反例作答':format===bounds?'打平權重':'河牌設定'} · 新增 ${additions.length} 筆 · 重複 ${total-additions.length-conflicts.length} 筆 · 衝突略過 ${conflicts.length} 筆</p>
        ${conflicts.length?'<details><summary>同名設定</summary>'+conflicts.map(esc).join('、')+'</details>':''}
        ${additions.length?button('merge','確認合併這份備份','primary wide'):''}`
    } catch(e) {
      if (out.token===token) out.textContent=(e.message==='同題作答分歧'?e.message:'無法核對檔案、雜湊或本機紀錄')+'。未合併。'
    }
  }
  async function merge() {
    const out=$('#riverPlan'),plan=out?.plan
    if (!plan) return
    out.plan=null
    const token=out.token
    try {
      await changeAnswers(plan.format,(rows,keys,store)=>{
        check(out.token===token && canonical(rows)===plan.prior)
        for (const r of plan.additions) store.add(r)
      })
      if (out.token===token) out.textContent='已合併 '+plan.additions.length+' 筆。'
      if (plan.format===bounds || plan.format===streetCoach.db) refreshBounds()
      else refreshBlindHome()
    } catch {if (out.token===token) out.textContent='資料已變更或寫入失敗。未合併，請重新預覽。'}
  }
  async function command(arg) {
    const [op,n,page]=arg.split('-')
    if (op==='quiz') return streetCoach.command(n,page)
    if (op==='bound') return boundCommand(n,page)
    if (op==='duePlay') return open(Number(n),false,true)
    if (op==='play'||op==='proof') return open(Number(n),op==='proof')
    if (op==='save') return save(n)
    if (op==='merge') return merge()
    if (op==='backup') return backup()
    show('河牌反例','讀取本機紀錄…')
    const anchor=$('#modal .content')
    try {
      const data=scan(await answerJournal(db))
      if (!modal.open || anchor!==$('#modal .content')) return
      currentGroups=data.groups
      if (op==='catch') return await catchLesson(data,anchor)
      if (op==='direct') {
        lessons=[data.groups.get(lastSource)]
        return await fresh(data,0,anchor)
      }
      if (op==='lesson') return lesson(data,n,Number(page||0))
      if (op==='dates') return dayReport(data,+n||0)
      if (op==='pairs') return pairs(data,Number(n||0))
      if (op==='fresh') return await fresh(data,Number(n),anchor)
      if (op==='due') {
        mode='wrong';pageStart=0;days=0
        items=data.ready
        if (items.length) return open(0,false,true)
      }
      if (['wrong','all','practice'].includes(op)) { mode=op==='all'?'all':'wrong';pageStart=0;days=0 }
      if (op==='days') {days=Number(n);pageStart=0}
      if (op==='next') pageStart+=8
      if (op==='prev') pageStart=Math.max(0,pageStart-8)
      list(data)
      if (op==='practice' && items.length) open(0,false)
    } catch {if (modal.open && anchor===$('#modal .content')) show('河牌反例',op==='fresh'?'無法核對來源或讀取五桌封存，請重開短課。':'無法讀取，請檢查本機空間。')}
  }
  function append(rows,row,review) {
    const origin=rows.find(r=>r?.id===row.id)?.origin
    const data=scan(review?.fresh?rows:rows.filter(r=>r?.id===row.id || (origin && r?.id===origin)))
    const prior=data.groups.get(row.id)
    if (review?.fresh) {
      row.origin=review.fresh
      checkLink(row,data.groups,new Set(data.all.map(g=>boardKey(g.first.spot))))
    }
    if (review?.newCatch) check(!prior,'這手已作答')
    else if (review && !review.fresh && !prior) throw Error('Missing original')
    row.retry=!!prior
    row.review=review?.ref??null
    const plan=updatePlan(prior?.plan,row)
    const attempts=(prior?.rows||[]).concat(row)
    return {first:attempts[0],retries:attempts.filter(x=>x.retry&&!x.review),reviews:attempts.filter(x=>x.review),plan}
  }
  return {command,home,board,preview,append,slider,slide,follow,catchProof}
})()
