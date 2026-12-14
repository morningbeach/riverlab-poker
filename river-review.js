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
  function verify(row,group) {
    const {id,spot:s,a,b,k,from,to,at,choice,correct,retry,uid}=row
    check(exact(row,'model id spot a b k from to at choice correct status retry'+(uid===undefined?'':' uid day offset review')))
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
  function rankOf(r) {
    const rank=Study.riverChanges(r.spot,r.a,evaluate).findIndex(x=>x.a===r.a && x.b===r.b)
    check(rank>=0,'無法重建選題')
    return rank
  }
  function scan(rows,strict=false) {
    const groups=new Map(),ids=new Set(),invalid=new Map()
    for (const r of rows) {
      try {
        const g=groups.get(r?.id)
        verify(r,g)
        const plan=updatePlan(g?.plan,r)
        if (r.uid) { check(!ids.has(r.uid),'作答識別碼重複');ids.add(r.uid) }
        if (!g && strict) rankOf(r)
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
  async function home() {
    try {
      const {all,invalid,pending,ready}=scan(await answerJournal(db))
      const wrong=all.filter(missed)
      return `<div class="riverTransfer"><b>河牌反例 · 首答錯 ${wrong.length} / ${all.length} 題</b>
        <p>${all.length?summary(all)+'。同牌面、底牌和金額合併計數。':'五桌河牌答後，從自訂範圍 A 練習只改一類權重。'}</p>
        ${invalid.size?'<small>部分紀錄無法重建，請開啟回看。</small>':''}
        ${pending.length?`<p>隔 1、3、7 日重測，錯答回隔日。一般重試不改日期。${ready.length?'先練最早到期的題目。':'下次 '+pending[0].plan.day}${pending.some(x=>x.plan.legacy)?' 舊題首次需滿 24 小時。':''}</p>`:''}
        <div class="coachActions">${ready.length?button('due','到期複習 · '+ready.length,'primary'):''}
        ${wrong.length?button('practice','連練首答錯題',ready.length?'secondary':'primary'):''}
        ${button('all','反例回看')}${transfer()}</div></div>`
    } catch {return '<p>河牌反例讀取失敗，請檢查瀏覽器儲存空間。</p>'}
  }
  let items=[],mode='all',pageStart=0,days=0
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
        ${board(s)}<p>底池 ${s.before} BB · 跟注 ${s.call} BB</p>
        <p>A　${esc(r.a)}<br>B　${esc(r.b)}<br>只改 ${r.k}，${r.from} → ${r.to}。B 為${labels[r.correct]}。</p>
        <div class="coachActions">${button('play-'+n,'重新作答')}${actions}</div>
        <details><summary>作答時間線 · 共 ${rows.length} 次</summary>${rows.map(x=>`<p>${when(x.at)} · ${x.review?'間隔複習':x.retry?'重試':'首答'} · ${labels[x.choice]} · ${x.choice===r.correct?'吻合':'未吻合'}</p>`).join('')}</details>
        ${customProof(s,left,right,'calc')}<small>river-custom-1 · 假設單挑、無抽水、無加注，合法組合逐一列舉，顯示約至小數三位。GTO 未評分。</small></div>`)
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
  function backup() {
    show('河牌備份',`<div class="riverWorkshop riverRecall">
      <p>兩份檔案分開保存和合併。設定含名稱和範圍。作答含自己的牌、公牌、金額、出題快照與答案，不含對手暗牌。請自行保管。</p>
      <div class="coachActions">${button('save-presets','下載設定')}${button('save-counter','下載反例作答')}</div>
      <div id="riverSave" role="status"></div>
      <label>預覽一份備份<input id="riverFile" type="file" accept=".json,application/json"></label>
      <div id="riverPlan" role="status"></div>
      <small>SHA-256 核對完整性，無法證明來源。同名不同內容會跳過。同一題若兩邊各自新增不同作答，整份作答不合併，請保留兩份原檔。</small>
      ${button('all','反例回看')}</div>`)
  }
  async function save(kind) {
    const out=$('#riverSave')
    try {
      const format=kind==='presets'?presets:db
      const rows=await answerJournal(format)
      if (!rows.length) return out.textContent='尚無可下載的紀錄。'
      if (format===db) scan(rows,true)
      else names(rows)
      const header={format,schema:1,total:rows.length}
      const sha256=await digest({...header,rows})
      if (!modal.open || out!==$('#riverSave')) return
      downloadHands(format+'.json',rows.map(x=>JSON.stringify(x)),{...header,sha256})
      out.textContent='已建立 '+rows.length+' 筆'+(format===db?'作答':'設定')+'備份。'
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
      const existing=scan(local,true).groups
      scan(rows,true)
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
      check(exact(data,'format schema total sha256 rows') && [db,presets].includes(format) &&
        schema===1 && Array.isArray(rows) && rows.length && total===rows.length &&
        await digest({format,schema,total,rows})===sha256)
      const plan=planMerge(format,await answerJournal(format),rows)
      if (!modal.open || out!==$('#riverPlan') || out.token!==token) return
      const {conflicts,additions}=plan
      out.plan=additions.length?plan:null
      out.innerHTML=`<p>${format===db?'反例作答':'河牌設定'} · 新增 ${additions.length} 筆 · 重複 ${total-additions.length-conflicts.length} 筆 · 衝突略過 ${conflicts.length} 筆</p>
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
      refreshBlindHome()
    } catch {if (out.token===token) out.textContent='資料已變更或寫入失敗。未合併，請重新預覽。'}
  }
  async function command(arg) {
    const [op,n]=arg.split('-')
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
    } catch {if (modal.open && anchor===$('#modal .content')) show('河牌反例','無法讀取，請檢查本機空間。')}
  }
  function append(rows,row,review) {
    const prior=scan(rows).all[0]
    if (review && !prior) throw Error('Missing original')
    row.retry=!!prior
    row.review=review?.ref??null
    const plan=updatePlan(prior?.plan,row)
    const attempts=(prior?.rows||[]).concat(row)
    return {first:attempts[0],retries:attempts.filter(x=>x.retry&&!x.review),reviews:attempts.filter(x=>x.review),plan}
  }
  return {command,home,board,preview,append}
})()
