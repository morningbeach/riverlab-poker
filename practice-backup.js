// Separate transactions: a backup contains one journal, never the live
// tournament, its seed, the linked table archive or the original route ID.
const PracticeBackup=(()=>{
  const sources={route:'riverlab-route-practice',price:'riverlab-prices'}
  const versions=['1.3.18','1.3.19','1.3.20','1.3.21','1.3.22','1.3.23','1.3.24','1.3.25','1.3.26','1.3.27','1.3.28','1.3.29','1.3.30']
  const choices=['call','fold']
  const check=ok=>{if (!ok) throw Error('Invalid practice record')}
  function shape(x,fields) {
    const keys=fields.split(' ')
    check(x && typeof x==='object' && !Array.isArray(x) &&
      Object.keys(x).length===keys.length && keys.every(k=>Object.hasOwn(x,k)))
  }
  const day=s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
  const instant=at=>Number.isSafeInteger(at) && at>0 && at<=Date.now()
  const chip=v=>Number.isSafeInteger(2*v) && v>0
  function route(r) {
    shape(r,'started model version status step size choice range call before questions')
    check(day(r.started) && r.model==='river-range-1' && versions.includes(r.version) &&
      r.status==='unscored' && [1,2,3,4,5].includes(r.size) &&
      Number.isInteger(r.step) && r.step>=0 && r.step<r.size && choices.includes(r.choice) &&
      [0,1].includes(r.range) && chip(r.call) && chip(r.before) && r.before>r.call &&
      Array.isArray(r.questions) && r.questions.length===5)
    const seen=new Set()
    let gap=false
    for (const q of r.questions) {
      shape(q,'hole board attempts')
      check(Array.isArray(q.hole) && Array.isArray(q.board) && Array.isArray(q.attempts))
      const key=[...q.hole].sort().join('')+'/'+[...q.board].sort().join('')
      check(!seen.has(key))
      seen.add(key)
      const result=RoutePractice.compute(q,r)
      if (!q.attempts.length) gap=true
      else check(!gap)
      const attempts=[]
      for (const a of q.attempts) {
        shape(a,'choice at day delayed retry n wins ties ev expected match')
        check(choices.includes(a.choice) && instant(a.at) && day(a.day) &&
          Math.abs(Date.parse(a.day)+43200000-a.at)<=26*3600000 &&
          a.retry===(attempts.length>0) && typeof a.delayed==='boolean' &&
          (!a.delayed || Date.parse(a.day)>=RoutePractice.schedule({attempts})) &&
          a.n===result.n && a.wins===result.wins && a.ties===result.ties &&
          a.ev===result.ev && a.expected===result.expected &&
          a.match===(result.expected==='tie'||result.expected===a.choice))
        if (!attempts.length || a.delayed) attempts.push(a)
      }
    }
    return 'route/'+[...seen][0]
  }
  function price(r) {
    shape(r,'model size spots answers'+(r.variants?' variants':''))
    check(r.model==='price-1' && [2,3,4,6,9].includes(r.size) && Array.isArray(r.answers) &&
      r.answers.length && r.spots && typeof r.spots==='object' && !Array.isArray(r.spots))
    const seen=new Set()
    for (const a of r.answers) {
      shape(a,'num step call eligible before value exact match retry at version')
      const spot=r.spots[a.num]
      shape(spot,'num step role hole board totals s call')
      const q=Academy.rebuild(spot,a,r.size)
      check(q && Number.isSafeInteger(a.step) && a.step>=0 && instant(a.at) &&
        versions.includes(a.version) && typeof a.value==='number' && a.value>=0 && a.value<=100 &&
        a.retry===seen.has(a.num) && q.a.odds*100===a.exact &&
        a.match===(Academy.classify(a.value,a.exact)==='吻合'))
      seen.add(a.num)
    }
    check(seen.size===Object.keys(r.spots).length)
    const variants=new Map()
    check(Array.isArray(r.variants??[]))
    for (const a of r.variants||[]) {
      const legacy=a.version==='1.3.20'
      const evidence=['1.3.22','1.3.23','1.3.24','1.3.25','1.3.26','1.3.27','1.3.28','1.3.29','1.3.30'].includes(a.version) && a.delayed
      shape(a,'model num i call eligible before exact value retry match at version'+(legacy?'':' day offset delayed')+(evidence?' exposure':''))
      if (evidence) check(['seen','unknown','unrecorded'].includes(a.exposure))
      check(legacy || (['1.3.21','1.3.22','1.3.23','1.3.24','1.3.25','1.3.26','1.3.27','1.3.28','1.3.29','1.3.30'].includes(a.version) && blindDateValid(a) && typeof a.delayed==='boolean'))
      const first=r.answers.find(x=>x.num===a.num && !x.retry)
      const n=variants.get(a.num)||0
      check(first && !first.match && a.model==='price-variant-1' &&
        instant(a.at) && typeof a.value==='number' && a.value>=0 && a.value<=100 &&
        a.i<=n && a.retry===(a.i<n) && a.match===(Academy.classify(a.value,a.exact)==='吻合'))
      const example=Study.priceVariant(first,a.i)
      check(Object.keys(example).every(k=>a[k]===example[k]))
      if (!a.retry) variants.set(a.num,n+1)
    }
    Study.variantSchedule(r.variants||[])
    return (r.size<=4?'final-'+r.size:r.size===9?'nine-1':'six-2')+'/restored/'+r.answers[0].at
  }
  const validate=(kind,row)=>kind==='route'?route(row):price(row)
  function portable(kind,row) {
    const {id,...data}=row
    if (kind==='route') return data
    const size=/^final-[234]\//.test(id)?Number(id[6]):id.startsWith('nine-1/')?9:6
    const spots={...data.spots}
    let fallback
    for (const a of data.answers) {
      if (!spots[a.num]) spots[a.num]=(fallback ||= Academy.priorSpots(row,size))[a.num]
      if (!spots[a.num]) return null
    }
    return {model:'price-1',size,spots,answers:data.answers,...(data.variants && {variants:data.variants})}
  }
  // Key order in a JSON object has no bearing on whether answers match.
  const canonical=x=>JSON.stringify(x,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  // Every existing decision must be identical and in order. A newer
  // timestamp by itself is never evidence that a branch supersedes another.
  const prefix=(a,b)=>a.length<=b.length && a.every((x,i)=>canonical(x)===canonical(b[i]))
  function extendsGroup(kind,a,b) {
    if (kind==='price') return a.size===b.size &&
      prefix(a.answers,b.answers) && prefix(a.variants||[],b.variants||[]) &&
      Object.keys(a.spots).every(n=>canonical(a.spots[n])===canonical(b.spots[n]))
    const {questions:left,...meta}=a, {questions:right,...other}=b
    return canonical(meta)===canonical(other) && left.every((q,i)=>
      canonical(q.hole)===canonical(right[i].hole) && canonical(q.board)===canonical(right[i].board) &&
      prefix(q.attempts,right[i].attempts))
  }
  const attempts=row=>row.questions?row.questions.reduce((n,q)=>n+q.attempts.length,0):
    row.answers.length+(row.variants?.length||0)
  let kind,revision=0,busy=false
  async function preview(file) {
    const out=$('#practicePreview'), request=++revision
    if (!out || !file || busy) return
    out.plan=null
    out.textContent='正在核對題目與算式…'
    try {
      const input=JSON.parse(await file.text())
      shape(input,'format schema kind total rows')
      check(input.format==='riverlab-practice' && input.schema===1 && input.kind===kind &&
        Array.isArray(input.rows) && input.rows.length===input.total && input.total>0)
      const current=await answerJournal(sources[kind])
      const known=new Map(),seen=new Map(),changes=[]
      current.forEach((local,index)=>{
        const row=portable(kind,local)
        const id=row?validate(kind,row):null
        if (id) known.set(id,known.has(id)?null:{row,index})
      })
      let count=0,fresh=0,duplicate=0,older=0,conflict=0,extra=0
      for (const row of input.rows) {
        const id=validate(kind,row)
        count+=attempts(row)
        if (seen.has(id)) {
          check(canonical(seen.get(id))===canonical(row))
          duplicate++
          continue
        }
        seen.set(id,row)
        if (!known.has(id)) {
          changes.push({row:{...row,id}})
          fresh++
          continue
        }
        const local=known.get(id)
        if (!local) { conflict++; continue }
        const {row:prior,index}=local
        if (canonical(prior)===canonical(row)) duplicate++
        else if (extendsGroup(kind,prior,row)) {
          extra+=attempts(row)-attempts(prior)
          changes.push({index,row:{...row,id:current[index].id}})
        } else if (extendsGroup(kind,row,prior)) older++
        else conflict++
      }
      if (request!==revision || out!==$('#practicePreview')) return
      out.plan={current:JSON.stringify(current),changes}
      out.innerHTML=`共 ${input.total} 組 · ${count} 次作答 · 新增 ${fresh} 組 · 重複 ${duplicate} 組。
        <p>可接續 ${changes.length-fresh} 組，補入 ${extra} 次作答。</p>
        <p>略過較舊 ${older} 組、分歧 ${conflict} 組。尚未寫入。</p>
        ${changes.length?btn('practice:apply','確認合併 '+changes.length+' 組','primary wide'):''}`
    } catch {
      if (request===revision) out.textContent='無法核對格式、算式或本機紀錄。請確認備份類型。未寫入資料。'
    }
  }
  async function command(arg) {
    if (!modal.open || busy) return
    if (arg==='route'||arg==='price') {
      kind=arg
      revision++
      const label=kind==='route'?'路線加練':'門檻盲測'
      return show(label+'備份',`<section class="riverWorkshop">
        <p>${kind==='route'?'保存五手題面、未答進度、首答、重試和到期紀錄。還原後從加練紀錄接續，不連回原牌。':'保存已答決策、公開投入、你的底牌與當時公牌。缺少完整快照的舊賽會另列。還原後從跨賽紀錄查看，不還原比賽。'}</p>
        <p>檔案只在本機處理。請妥善保管個人練習資料。只新增完整組或接續前段完全相同的紀錄。較舊與分歧組會略過。</p>
        ${btn('practice:save','下載'+label+'備份','secondary wide')}
        <p id="practiceSave" role="status"></p>
        <label>預覽備份<input id="practiceFile" type="file" accept=".json,application/json"></label>
        <div id="practicePreview" role="status"></div></section>`)
    }
    if (!sources[kind]) return
    const out=$(arg==='apply'?'#practicePreview':'#practiceSave')
    if (!out) return
    busy=true
    try {
      if (arg==='save') {
        const all=await answerJournal(sources[kind])
        const rows=all.map(r=>portable(kind,r)).filter(Boolean)
        for (const row of rows) validate(kind,row)
        if (out!==$('#practiceSave') || !modal.open) return
        out.textContent='可備份 '+rows.length+' 組，缺快照略過 '+(all.length-rows.length)+' 組。'
        if (rows.length) downloadHands('riverlab-'+kind+'-backup.json',rows.map(r=>JSON.stringify(r)),
          {format:'riverlab-practice',schema:1,kind,total:rows.length})
      } else if (arg==='apply' && out.plan?.changes.length) {
        const plan=out.plan
        out.plan=null
        await changeAnswers(sources[kind],(current,keys,store)=>{
          check(JSON.stringify(current)===plan.current)
          for (const {index,row} of plan.changes) {
            if (index!==undefined) store.delete(keys[index])
            store.add(row)
          }
        })
        out.textContent='已合併 '+plan.changes.length+' 組，原有紀錄保留。'
        refreshBlindHome()
      }
    } catch {
      out.textContent='讀寫失敗或紀錄已變動，未覆蓋原檔。請檢查空間並重新預覽。'
    } finally { busy=false }
  }
  return {command,preview}
})()
