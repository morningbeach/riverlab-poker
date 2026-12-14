// A descriptive comparison with the player's chart, never a strategy grade.
const MixCoach=(()=>{
  const db='riverlab-mix-quiz'
  const context=id=>Academy.mixSpots[id.split('-')[0]][0]+' · '+id.split('-')[1]+' BB'
  const labels=id=>Academy.mixActions(id.split('-')[0])
  const frequencies=(id,list)=>labels(id).map((name,i)=>name+' '+list[i]+'%').join(' · ')
  const reject=reason=>({reason})
  function inspect(t,index) {
    const a=t.log[index], prior=t.log.slice(0,index)
    const line=prior.map(x=>x.action==='raise'?'r':x.action==='fold'?'f':'c').join('')
    let spot,opponent
    if (t.btn===0 && line==='fff') spot='BTN'
    else if (t.btn===0 && line==='ffr') { spot='vsOpen'; opponent=5 }
    else if (t.btn===4 && line==='fffrf') { spot='BB'; opponent=4 }
    else if (t.btn===0 && line==='fffrfr') {
      if (![7.5,9].includes(prior[5].amount)) return reject('再加注尺度不同')
      spot=prior[5].amount===9?'vsThree':'vsSmall'
      opponent=2
    } else return reject('多人、跛入或其他行動順序')
    if (prior.some((x,i)=>x.action==='raise' && i!==5 && x.amount!==2.5)) return reject('開池尺度不同')
    // Reconstruct from public stacks and actions only. Do not read hole cards
    // of other seats or use a later result to classify a decision.
    const publicHand={btn:t.btn,p:t.p.map(({id,initial})=>({id,initial})),log:t.log.slice(0,index+1),board:[],deck:[]}
    const frame=replayDecision(publicHand,index,1)
    if (frame.street!==0 || frame.log.some((x,i)=>['before','call','amount'].some(k=>x[k]!==prior[i][k])))
      return reject('投入或行動不符')
    const l=limits(frame)
    if (a.before!==pot(frame) || a.call!==l.call || !l.raise || !['fold','call','raise'].includes(a.action) ||
        (a.action==='raise'? !(Number.isSafeInteger(a.amount*2)&&a.amount>=l.min&&a.amount<=l.max):
          a.amount!==(a.action==='call'?l.call:0))) return reject('投入或行動不符')
    if (spot==='BTN' && (a.action==='call' || a.action==='raise' && a.amount!==2.5))
      return reject('開池表外動作或尺度')
    const depth=Math.min(t.p[0].initial,opponent===undefined?Math.max(t.p[1].initial,t.p[2].initial):t.p[opponent].initial)
    if (![20,50,100].includes(depth)) return reject('有效深度不符')
    const id=spot+'-'+depth, k=Study.key(t.p[0].hole)
    const action=a.action==='raise'?0:a.action==='call'?1:labels(id).length-1
    return {id,k,action,amount:a.amount,step:index+1,table:t.id+1,num:t.num,at:t.completedAt}
  }
  function scan(t) {
    if (t?.exercise || t?.replay || t?.tournament) return []
    if (!t?.done || !Array.isArray(t.log) || !Number.isInteger(t.btn)||t.btn<0||t.btn>5 ||
        !Number.isInteger(t.id)||t.id<0||t.id>4||!Number.isSafeInteger(t.num)||t.num<1 ||
        !Number.isSafeInteger(t.completedAt)||t.completedAt<=0||t.completedAt>8640000000000000 ||
        !Array.isArray(t.p)||t.p.length!==6 || !t.p.every((p,i)=>p?.id===i && Number.isSafeInteger(p.initial*2)&&p.initial>=1) ||
        !Array.isArray(t.p[0].hole)||t.p[0].hole.length!==2||new Set(t.p[0].hole).size!==2||
        !t.p[0].hole.every(c=>DECK.includes(c))) return [reject('缺少有效快照（手）')]
    const rows=[]
    t.log.forEach((a,i)=>{
      if (a?.i!==0 || a.s!==0) return
      if (t.btn!==0 && t.btn!==4) return rows.push(reject('其他位置'))
      try {rows.push(inspect(t,i))} catch {rows.push(reject('投入或行動不符'))}
    })
    return rows
  }
  function summarize(hands,charts) {
    const excluded={},groups=new Map(),rows=[],missing=[]
    for (const list of hands) for (const r of list) {
      const target=charts[r.id]?.[r.k]
      if (!target) {
        const reason=r.reason||'未設定此格'
        excluded[reason]=(excluded[reason]||0)+1
        if (!r.reason) missing.push(r)
        continue
      }
      const row={...r,target}
      rows.push(row)
      const key=r.id+'/'+r.k
      if (!groups.has(key)) groups.set(key,{...row,n:0,counts:target.map(()=>0)})
      const g=groups.get(key)
      g.counts[r.action]++
      g.n++
    }
    const cells=[...groups.values()]
    for (const g of cells) {
      const gaps=g.counts.map((x,i)=>Math.abs(x/g.n*100-g.target[i]))
      g.gap=Math.max(...gaps)
      g.ask=gaps.indexOf(g.gap)
    }
    cells.sort((a,b)=>b.gap-a.gap||b.n-a.n||b.at-a.at)
    return {excluded,cells,rows,missing,hands:hands.length}
  }
  const pageSize=8
  let report
  function windowDates(days) {
    const end=new Date(Date.now()),start=new Date(end)
    start.setDate(end.getDate()-days+1)
    return days?{from:localDay(start),to:localDay(end)}:{}
  }
  // Weight by observed opportunities, not by the number of card classes.
  function breakdown(cells) {
    const groups=new Map()
    for (const g of cells) {
      if (!groups.has(g.id)) groups.set(g.id,{id:g.id,n:0,counts:g.target.map(()=>0),target:g.target.map(()=>0)})
      const item=groups.get(g.id)
      item.n+=g.n
      g.counts.forEach((x,i)=>{
        item.counts[i]+=x
        item.target[i]+=g.n*g.target[i]
      })
    }
    for (const item of groups.values()) item.target=item.target.map(x=>x/item.n)
    return [...groups.values()].sort((a,b)=>b.n-a.n)
  }
  function detail(g) {
    return labels(g.id).map((name,i)=>{
      const actual=100*g.counts[i]/g.n, diff=actual-g.target[i]
      return `<p>${name}　${g.counts[i]} / ${g.n} ＝ ${actual.toFixed(1)}%<br>設定 ${+g.target[i].toFixed(2)}% · 差 ${diff>0?'+':''}${diff.toFixed(1)} 個百分點</p>`
    }).join('')
  }
  function reportView(offset=0) {
    const {cells,rows,missing,excluded,hands}=report
    const candidates=report.candidates=[...new Map(missing.map(r=>[r.id+'/'+r.k,r])).values()]
    const list=cells.concat(candidates)
    show('五桌翻前對照',`<section class="riverWorkshop mixReport">
      <div class="segments">${[7,30,0].map(d=>btn('mixCoach:report-'+d,d?'近 '+d+' 天':'全部',report.days===d?'chosen':'')).join('')}</div>
      ${report.days?'<small>'+report.period.from+' 至 '+report.period.to+' · 本機日期</small>':''}
      <b>隨機封存 ${hands} 手 · 可比 ${rows.length} 次決策 · ${cells.length} 格</b>
      <small>只看已封存的隨機牌局，排除情境與重打。同手開池與面對再加注分列。有效深度取手前自己與對手較短者，未開池時對手取兩盲中較深者。不四捨五入。</small>
      <div class="coachActions">${cells.length?btn('mixCoach:start','依差距盲練','primary'):''}${btn('lab.mix:open','編輯頻率','secondary')}
        ${rows.length?btn('mixCoach:export','匯出可比決策','secondary'):''}</div>
      ${cells.length?`<details><summary>依情境和深度查看</summary>
        <small>每個動作的設定值 ＝ 各格設定乘該格可比次數，加總後除以可比次數。只代表這批牌。</small>
        ${breakdown(cells).map(g=>`<section><b>${context(g.id)} · ${g.n} 次</b>${detail(g)}
          ${btn('mixCoach:group-'+g.id,'只練此情境','secondary wide')}</section>`).join('')}</details>`:''}
      <details ${cells.length?'':'open'}><summary>未對照原因</summary><p>${Object.entries(excluded).map(([k,n])=>k+' '+n).join(' · ')||'沒有排除項目'}</p>
      <small>除缺快照按手計，其餘按決策計。未設定格不算棄牌。開池限 2.5 BB，後續加注按動作類別統計。</small></details>
      <small>按各格最大絕對百分點差排序，並列先看樣本多者。小樣本只供選題。對照目前設定，不推算 EV，GTO 未評分。</small>
      ${list.slice(offset,offset+pageSize).map((g,i)=>`<section><b>${context(g.id)} · ${g.k}</b>
        ${g.n?detail(g)+btn('mixCoach:cell-'+(offset+i),'逐手查看 · '+g.n+' 次','secondary wide'):
          '<p>未設定</p>'+btn('mixCoach:edit-'+(offset+i),'填寫這格','secondary wide')}</section>`).join('')}
      ${!list.length?'<p>尚無符合情境。可先在編輯器設定一格，再練這格的頻率。</p>':''}
      ${pages('page',offset,list.length)}
    </section>`)
  }
  function pages(cmd,offset,n) {
    return '<div class="coachActions">'+(offset?btn('mixCoach:'+cmd+'-'+(offset-pageSize),'上一頁','secondary'):'')+
      (offset+pageSize<n?btn('mixCoach:'+cmd+'-'+(offset+pageSize),'下一頁','secondary'):'')+'</div>'
  }
  function cellView(i,offset=0) {
    const g=report.cells[i], list=report.rows.filter(x=>x.id===g.id && x.k===g.k)
    show(g.k+' · '+context(g.id),`<section class="riverWorkshop"><p>${Academy.mixSpots[g.id.split('-')[0]][1]}</p>
      <b>${frequencies(g.id,g.target)}</b>
      ${list.slice(offset,offset+pageSize).map(x=>`<p>${localDay(new Date(x.at))} · 桌 ${x.table} #${x.num} · 第 ${x.step} 步<br>${labels(g.id)[x.action]}${x.amount?(x.action===0?'至 ':' ')+x.amount+' BB':''}</p>`).join('')}
      ${pages('cell-'+i,offset,list.length)}
      ${btn('mixCoach:single-'+i,'盲練這格','primary wide')}${btn('mixCoach:page-'+(i-i%pageSize),'回到對照','secondary wide')}</section>`)
  }
  // Snapshot the entire cell and its evidence before asking. Historical
  // retries must not inherit the current chart or later hands.
  let queue=[],index=0,question,answers=[],result,repeat=false
  function start(list=report.cells) {
    if (!list.length) {
      const choices=Object.entries(Academy.mixCharts()).flatMap(([id,chart])=>Object.keys(chart).map(k=>
        btn('mixCoach:manual-'+id+'-'+k,context(id)+' · '+k,'secondary wide')))
      return show('手選頻率盲練',`<section class="riverWorkshop">
        <p>沒有可比的封存決策。${choices.length?'選一格回想自訂頻率，與原牌分開記錄。':'先在編輯器設定一格。'}</p>
        ${report.missing.length?btn('mixCoach:page-0','從未設定的牌譜選一格','primary wide'):''}
        ${btn('lab.mix:open','編輯頻率','secondary wide')}${choices.join('')}</section>`)
    }
    queue=list.map(({id,k,target,counts,ask})=>({id,k,target,counts,ask,period:sum(counts)?report.period:null}))
    index=0
    ask(queue[index])
  }
  function manual(id,k) {
    const target=Academy.mixCharts()[id]?.[k]
    if (Study.grid.includes(k) && target) start([{id,k,target,counts:target.map(()=>0),ask:0}])
  }
  const sum=list=>list.reduce((n,x)=>n+x,0)
  const score=list=>list.filter(x=>x.match).length+' / '+list.length
  function ask(q,again=false) {
    question=q
    result=null
    repeat=again
    const {id,k,ask:action,counts}=q,n=sum(counts)
    const spot=id.split('-')[0]
    show((again?'重試':q.review?'異日頻率複習':'頻率盲練')+' · '+(index+1)+' / '+queue.length,`<section class="riverWorkshop priceTest">
      ${q.review?'<b>第 '+(q.stage+1)+' 次間隔 · 依舊設定作答'+(changed(q)?'（已改表或移除）':'')+'</b>':''}
      <small>${n?'這格有 '+n+' 次可比決策，選取與設定相差最多的動作。':'未引用原牌，先練加注頻率。'}${again?'沿用原題快照。':''}</small>
      <b>${context(id)} · ${k}</b><p>${Academy.mixSpots[spot][1]}</p>
      <label>你設定的${labels(id)[action]}頻率是幾 %？
        <input id="mixGuess" inputmode="numeric" autocomplete="off" placeholder="0 至 100 的整數"></label>
      ${btn('mixCoach:submit','核對頻率','primary wide')}<p id="mixError" role="alert"></p>
      <small>mix-1 · 只驗收個人設定的記憶，GTO 未評分。</small></section>`)
  }
  function proof(x) {
    const {id,k,ask:i,target,counts,value}=x,n=sum(counts)
    const diff=value-target[i]
    const live=Academy.mixCharts()[id]?.[k]
    return `<b>${context(id)} · ${k} · ${labels(id)[i]}</b>
      <p>作答 ${value}% · 設定 ${target[i]}% · ${diff?'偏'+(diff>0?'高':'低')+' '+Math.abs(diff)+' 個百分點':'吻合'}</p>
      <p>出題快照　${frequencies(id,target)}</p>
      ${live?.join()!==target.join()?'<small>目前設定不同或已移除，保留舊題答案。</small>':''}
      ${x.period?.from?'<small>'+x.period.from+' 至 '+x.period.to+'</small>':''}
      ${n?'<p>原牌 '+counts[i]+' ÷ '+n+' ≈ '+(counts[i]/n*100).toFixed(1)+'%。與設定相差 '+Math.abs(counts[i]/n*100-target[i]).toFixed(1)+' 個百分點。</p>':''}
      <small>設定 ${target[i]}% 表示每 100 次相同情境平均選 ${target[i]} 次。單手不能證明動作對錯。</small>`
  }
  async function submit() {
    const input=$('#mixGuess'),out=$('#mixError')
    if (!question || result || !input || !out) return
    const raw=input.value.trim()
    if (!/^\d{1,3}$/.test(raw) || +raw>100) return out.textContent='請輸入 0 至 100 的整數。'
    const at=Date.now(), value=+raw
    const row={...snapshot(question),model:'mix-1',version:riverlabVersion,status:'unscored',
      value,match:value===question.target[question.ask],retry:repeat||!!question.review,at,day:localDay(new Date(at)),
      uid:at.toString(36)+'-'+Math.random().toString(36).slice(2,12)+'0',offset:new Date(at).getTimezoneOffset(),
      review:repeat?null:question.review??null,stage:repeat?0:question.stage??0}
    let stale=false
    try {
      if (row.review) await changeAnswers(db,(rows,keys,store)=>{
        const item=schedule(rows).ready.find(x=>topic(x.first)===topic(row))
        if (!item || item.stage!==row.stage || item.last.at!==row.review || row.at<item.last.at ||
            !identical(item.first,row)) {
          stale=true
          throw Error('Review changed')
        }
        store.add(row)
      })
      else await answerJournal(db,row)
    } catch {
      out.textContent=stale?'進度或日期已變動，未重複計分。請重開到期題。':'尚未儲存。請檢查本機空間，再按核對頻率。'
      return
    }
    refreshBlindHome()
    result=row
    if (!modal.open || input!==$('#mixGuess')) return
    show(row.match?'頻率吻合':'核對設定',`<section class="riverWorkshop">
      ${proof(row)}
      ${row.review?'<b>'+(row.match && row.stage===2?'完成三次間隔複習':'下次複習 '+nextDay(row.day,row.match?row.stage+1:0))+'</b>':''}
      ${changed(row)&&current(row)?btn('mixCoach:manual-'+row.id+'-'+row.k,'依新設定另開一題','secondary wide'):''}
      ${index+1<queue.length?btn('mixCoach:next','下一題 →','primary wide'):btn('mixCoach:history','查看作答紀錄','primary wide')}
      ${btn('mixCoach:retry','重試本題','secondary wide')}
      <small>已存本機 · ${row.review?'異日複習':row.retry?'重試':'首答'}，與五桌原牌分開計算。</small></section>`)
  }
  function next() {
    if (result && index+1<queue.length) ask(queue[++index])
  }
  function retry(i) {
    if (i===undefined) {
      if (result) ask(question,true)
    } else if (answers[i]) {
      const {id,k,ask:action,target,counts,period}=answers[i]
      queue=[{id,k,ask:action,target,counts,period}]
      index=0
      ask(queue[0],true)
    }
  }
  const dayOK=s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
  const keyOf=x=>[x.id,x.k,x.target.join(',')].join('/')
  const topic=x=>keyOf(x)+'/'+x.ask
  const current=x=>Academy.mixCharts()[x.id]?.[x.k]
  const changed=x=>current(x)?.join()!==x.target.join()
  const snapshot=({id,k,ask,target,counts,period})=>({id,k,ask,target,counts,period})
  const nextDay=(day,stage)=>new Date(Date.parse(day)+[1,3,7][stage]*86400000).toISOString().slice(0,10)
  function identical(a,b) {
    return topic(a)===topic(b) && a.counts.join()===b.counts.join() &&
      a.period?.from===b.period?.from && a.period?.to===b.period?.to
  }
  function validAnswer(x) {
    if (typeof x?.day!=='string' || !['1.3.22','1.3.23','1.3.24','1.3.25','1.3.26','1.3.27','1.3.28','1.3.29','1.3.30'].includes(x.version) ||
        x.model!=='mix-1' || x.status!=='unscored' || typeof x.id!=='string' ||
        !/^(BTN|BB|vsOpen|vsThree|vsSmall)-(20|50|100)$/.test(x.id) || !Study.grid.includes(x.k) ||
        !Array.isArray(x.counts) || x.counts.length!==labels(x.id).length ||
        x.counts.some(n=>!Number.isSafeInteger(n)||n<0) || !Number.isSafeInteger(sum(x.counts)) ||
        !Number.isInteger(x.ask) || x.ask<0 || x.ask>=x.counts.length ||
        !Number.isInteger(x.value) || x.value<0 || x.value>100 ||
        typeof x.retry!=='boolean' || !Number.isSafeInteger(x.at) || x.at<=0 || x.at>Date.now() || !dayOK(x.day)) return false
    const legacy=x.version==='1.3.22'
    if (Object.keys(x).length!==(legacy?14:18)) return false
    if (legacy) {
      // The old schema recorded local dates without offsets.
      const ms=x.at-Date.parse(x.day)
      if (ms< -14*3600000 || ms>=36*3600000 || 'review' in x) return false
    } else if (typeof x.uid!=='string' || !/^[a-z0-9]{1,12}-[a-z0-9]{1,24}$/.test(x.uid) ||
      !blindDateValid(x) || !Number.isInteger(x.stage) || x.stage<0 || x.stage>2 ||
      (x.review===null?x.stage!==0:(!x.retry||!Number.isSafeInteger(x.review)||x.review<=0))) return false
    const fields='id k ask target counts period model version status value match retry at day'+(legacy?'':' uid offset review stage')
    if (!fields.split(' ').every(k=>Object.hasOwn(x,k))) return false
    const n=sum(x.counts), p=x.period
    if (!n) {
      if (p!==null || x.ask!==0) return false
    } else {
      if (!p || typeof p!=='object' || Array.isArray(p)) return false
      if (Object.keys(p).length && (Object.keys(p).length!==2 || !dayOK(p.from) || !dayOK(p.to) ||
          ![6,29].includes((Date.parse(p.to)-Date.parse(p.from))/86400000))) return false
    }
    try { Study.mixSummary(x.id.split('-')[0],{[x.k]:x.target}) } catch {return false}
    if (n) {
      const gaps=x.counts.map((count,i)=>Math.abs(count/n*100-x.target[i]))
      if (x.ask!==gaps.indexOf(Math.max(...gaps))) return false
    }
    return x.match===(x.value===x.target[x.ask])
  }
  // One outstanding schedule per setting, class and action. Manual repeats
  // never displace the originating sample or move its next date.
  function schedule(rows,strict=false) {
    const pending=new Map(),tried=new Set(),ids=new Set()
    const valid=[]
    function invalid() { if (strict) throw Error('Invalid frequency history') }
    for (const x of rows) {
      if (!validAnswer(x) || (x.uid && ids.has(x.uid))) {invalid();continue}
      const key=topic(x),prior=pending.get(key)
      if (x.review) {
        if (!prior || prior.last.at!==x.review || x.stage!==prior.stage || x.day<prior.due ||
            x.at<prior.last.at || !identical(x,prior.first)) {invalid();continue}
        const stage=x.match?prior.stage+1:0
        if (stage===3) pending.delete(key)
        else pending.set(key,{first:prior.first,last:x,stage,due:nextDay(x.day,stage)})
      } else if (!x.retry) {
        tried.add(keyOf(x))
        if (!x.match && !prior) pending.set(key,{first:x,last:x,stage:0,due:nextDay(x.day,0)})
      }
      if (x.uid) ids.add(x.uid)
      valid.push(x)
    }
    const today=localDay(new Date(Date.now()))
    const all=[...pending.values()].sort((a,b)=>a.due.localeCompare(b.due)||a.first.at-b.first.at)
    const unused=[]
    for (const [id,chart] of Object.entries(Academy.mixCharts())) for (const [k,target] of Object.entries(chart)) {
      if (!tried.has(keyOf({id,k,target}))) unused.push({id,k,target,ask:0,counts:target.map(()=>0),period:null})
    }
    return {valid,all,ready:all.filter(x=>x.due<=today),unused,altered:all.filter(x=>changed(x.first))}
  }
  async function home() {
    try {
      const rows=await answerJournal(db)
      const {all,ready,unused,altered,valid}=schedule(rows)
      if (!rows.length && !unused.length) return ''
      return `<div class="riverTransfer"><b>翻前頻率 · 到期 ${ready.length} 題</b>
        <p>目前設定未練 ${unused.length} 格 · 待複習中已改表或移除 ${altered.length} 題</p>
        ${ready.length?'<p>先練最早到期的錯題，依當時設定核對。</p>':all.length?'<p>下次複習 '+all[0].due+'</p>':''}
        ${!Academy.mixCurrent()?'<p>設定已變動，請重新整理。</p>':''}
        ${rows.length!==valid.length?'<p>略過無法核對的作答 '+(rows.length-valid.length)+' 筆。</p>':''}
        <div class="coachActions">
          ${ready.length?btn('mixCoach:due','連練到期頻率','primary'):''}
          ${unused.length?btn('mixCoach:fresh','練未答格','secondary'):''}
          ${altered.some(x=>current(x.first))?btn('mixCoach:changed','改用新設定出題','secondary'):''}
          ${btn('mixCoach:backup','頻率作答備份','secondary')}</div>
        <small>首答有誤才排程。隔 1、3、7 日重測，答錯回隔日。一般重試不改日期。</small></div>`
    } catch {return '<p>頻率作答讀取失敗，請檢查本機儲存空間。</p>'}
  }
  async function beginPractice(mode) {
    show('頻率複習','正在核對本機作答…')
    const anchor=$('#modal .content')
    const {ready,unused,altered}=schedule(await answerJournal(db))
    if (!modal.open || anchor!==$('#modal .content')) return
    if (mode==='due') queue=ready.map(x=>({...snapshot(x.first),review:x.last.at,stage:x.stage}))
    if (mode==='fresh') queue=unused
    if (mode==='changed') {
      const cells=new Map()
      for (const {first:x} of altered) {
        const target=current(x)
        if (target) cells.set(x.id+'/'+x.k,{id:x.id,k:x.k,target,counts:target.map(()=>0),ask:0,period:null})
      }
      queue=[...cells.values()]
    }
    if (!queue.length) return show('翻前頻率','目前沒有符合的題目。')
    index=0
    ask(queue[0])
  }
  async function history(offset) {
    show('頻率作答紀錄','正在讀取…')
    const anchor=$('#modal .content')
    const rows=await answerJournal(db)
    if (!modal.open || anchor!==$('#modal .content')) return
    answers=schedule(rows).valid.reverse()
    show('頻率作答紀錄',`<section class="riverWorkshop">
      ${rows.length===answers.length?'':'<p>略過無法核對的作答 '+(rows.length-answers.length)+' 筆，原檔保留。</p>'}
      <b>吻合 · 每輪首答 ${score(answers.filter(x=>!x.retry))} · 重試 ${score(answers.filter(x=>x.retry&&!x.review))} · 異日 ${score(answers.filter(x=>x.review))}</b>
      <small>每次開新一輪重新計首答，可能重複相同牌格。只比較出題快照，不代表策略進步。</small>
      ${btn('mixCoach:blind','從目前設定盲練','primary wide')}
      ${btn('mixCoach:backup','頻率作答備份','secondary wide')}
      ${answers.length?btn('mixCoach:exportQuiz','匯出全部作答','secondary wide'):''}
      ${answers.slice(offset,offset+pageSize).map((x,i)=>`<details><summary>${x.day} · ${x.k} · ${x.review?'異日複習':x.retry?'重試':'首答'} · ${x.match?'吻合':'有差距'}</summary>
        ${proof(x)}${btn('mixCoach:retry-'+(i+offset),'依舊設定重試','secondary wide')}</details>`).join('')}
      ${pages('history',offset,answers.length)}</section>`)
  }
  function exportQuiz() {
    if (answers.length) downloadHands('riverlab-mix-quiz.json',answers.map(x=>JSON.stringify(x)),
      {model:'mix-1',status:'unscored',total:answers.length})
  }
  // Backups contain only quiz results. Keep the local chart independent.
  const canonical=x=>JSON.stringify(x,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  async function digest(rows) {
    const bytes=await new Blob([canonical(rows)]).arrayBuffer()
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  }
  function backup() {
    show('頻率作答備份',`<section class="riverWorkshop mixBackup">
      <p>保存頻率首答、重試、異日複習與當時的設定和樣本。檔案只在本機處理，不含原牌或帳戶，不會變更現在的自訂表。</p>
      ${btn('mixCoach:save','下載作答備份','secondary wide')}
      <p id="mixSave" role="status"></p>
      <label>預覽作答備份<input id="mixRestore" type="file" accept=".json,application/json"></label>
      <div id="mixPlan" role="status"></div>
      <small>請使用「下載作答備份」的檔案。一般查閱匯出與自訂表備份用途不同。雜湊用於檢查檔案完整性，不能證明來源。</small></section>`)
  }
  async function saveBackup() {
    const out=$('#mixSave')
    if (!out) return
    try {
      const rows=await answerJournal(db)
      if (!rows.length) return out.textContent='尚無作答。'
      schedule(rows,true)
      const sha256=await digest(rows)
      if (!modal.open || out!==$('#mixSave')) return
      downloadHands('riverlab-mix-progress.json',rows.map(x=>JSON.stringify(x)),
        {format:'riverlab-mix-progress',schema:1,total:rows.length,sha256})
      out.textContent='已建立 '+rows.length+' 筆作答的備份。'
    } catch { out.textContent='無法核對作答或建立雜湊，原紀錄保留。' }
  }
  // Old rows have no unique ID. Match the nth identical legacy row with
  // its nth counterpart so repeated same-millisecond answers survive.
  function rowKeys(rows) {
    const seen=new Map()
    return rows.map(x=>{
      if (x.uid) return x.uid
      const key=canonical(x)
      seen.set(key,(seen.get(key)||0)+1)
      return key+'/'+seen.get(key)
    })
  }
  async function preview(file) {
    const out=$('#mixPlan')
    if (!out || !file || busy) return
    const token={}
    out.token=token
    out.plan=null
    out.textContent='正在核對作答與排程…'
    try {
      const data=JSON.parse(await file.text())
      const rows=data.rows
      if (data.format!=='riverlab-mix-progress' || data.schema!==1 || Object.keys(data).length!==5 ||
          !Array.isArray(rows) || !rows.length || data.total!==rows.length ||
          await digest(rows)!==data.sha256) throw Error('Invalid backup')
      schedule(rows,true)
      const local=await answerJournal(db)
      schedule(local,true)
      const known=new Map(rowKeys(local).map((key,i)=>[key,local[i]]))
      const additions=[]
      rowKeys(rows).forEach((key,i)=>{
        if (!known.has(key)) additions.push(rows[i])
        else if (canonical(known.get(key))!==canonical(rows[i])) throw Error('Conflicting ID')
      })
      const {all,ready}=schedule([...local,...additions],true)
      if (out.token!==token || out!==$('#mixPlan')) return
      out.plan=additions.length?{prior:JSON.stringify(local),additions}:null
      out.innerHTML=`新增 ${additions.length} 筆 · 重複 ${rows.length-additions.length} 筆。合併後待複習 ${all.length} 題，已到期 ${ready.length} 題。
        ${additions.length?btn('mixCoach:apply','確認合併作答','primary wide'):''}`
    } catch {
      if (out.token===token) out.textContent='無法核對格式、雜湊或作答順序，可能有分歧的複習紀錄。未變更資料。'
    }
  }
  async function merge() {
    const out=$('#mixPlan'),plan=out?.plan
    if (!plan) return
    out.plan=null
    try {
      await changeAnswers(db,(rows,keys,store)=>{
        if (JSON.stringify(rows)!==plan.prior) throw Error('Stale preview')
        for (const row of plan.additions) store.add(row)
      })
      out.textContent='已合併 '+plan.additions.length+' 筆。原有設定保留。'
      refreshBlindHome()
    } catch {out.textContent='進度已變動或寫入失敗。未合併，請重新預覽。'}
  }
  document.addEventListener('change',e=>{
    if (e.target.id==='mixRestore') preview(e.target.files[0])
  })
  let busy=false
  async function command(arg) {
    if (busy) return
    busy=true
    try {
      const [cmd,a,b,c]=arg.split('-')
      if (['report','blind','manual','fresh','changed'].includes(cmd) && !Academy.mixCurrent())
        return show('五桌翻前','自訂頻率已在其他分頁變更或無法讀取。請重新整理，再核對最新設定。')
      const i=Number(a)||0
      if (cmd==='report'||cmd==='blind') {
        show('五桌翻前','正在核對本機封存…')
        const anchor=$('#modal .content')
        const days=[7,30].includes(i)?i:0, period=windowDates(days)
        const result=await queryArchive({source:'random',...period},0,scan)
        if (!modal.open || anchor!==$('#modal .content')) return
        report={...summarize(result.rows,Academy.mixCharts()),days,period}
        if (cmd==='blind') return start()
        return reportView()
      }
      if (['due','fresh','changed'].includes(cmd)) return await beginPractice(cmd)
      if (cmd==='backup') return backup()
      if (cmd==='history') return await history(i)
      if (!modal.open) return
      if (cmd==='save') return await saveBackup()
      if (cmd==='apply') return await merge()
      if (cmd==='manual') return manual(a+'-'+b,c)
      if (cmd==='submit') return await submit()
      if (cmd==='retry') return retry(a===undefined?undefined:i)
      if (cmd==='next') return next()
      if (cmd==='exportQuiz') return exportQuiz()
      if (!report) return
      if (cmd==='page') return reportView(i)
      if (cmd==='start') return start()
      if (cmd==='group') return start(report.cells.filter(g=>g.id===a+'-'+b))
      if (cmd==='single') return start([report.cells[i]])
      if (cmd==='cell') return cellView(i,Number(b)||0)
      if (cmd==='edit') {
        const x=report.candidates[i-report.cells.length]
        if (x) Academy.mixEdit(x.id,x.k)
      }
      if (cmd==='export') return downloadHands('riverlab-mix-comparison.json',
        report.rows.map(x=>JSON.stringify({...x,action:labels(x.id)[x.action],actions:labels(x.id)})),
        {model:'mix-1',status:'unscored',basis:'current',period:report.period,total:report.rows.length})
    } catch {
      if (modal.open) show('五桌翻前','無法讀取本機紀錄。請檢查儲存空間，原有資料保留。'+btn('lab.mix:open','編輯頻率','secondary wide'))
    } finally {busy=false}
  }
  return {command,scan,home,preview}
})()
