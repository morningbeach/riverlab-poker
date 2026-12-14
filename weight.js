// A conditional exercise. Only the seven visible cards and the two amounts
// can transfer from a real decision. No hidden cards or solver grades.
const WeightLesson = (() => {
  let spot, current, queue = [], writing = null
  const fields = ['id','parent','quiz','step','basis','started','day','offset','at','model','status','version','hole','board','before','call','weight','choice','retry','source','ev','equity','threshold','crossing','expected']
  const rangeFields = fields.filter(k => !['weight','ev','equity','threshold','crossing'].includes(k))
    .concat(['a','b','evA','evB','delta','interval'])
  const isRange = r => r?.model === RangeLesson.model
  const fieldsFor = r => isRange(r) ? rangeFields : fields
  const dbName = 'riverlab-weight'
  const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  const dayOf = r => r.day || localDay(new Date(r.at))
  const boardKey = r => JSON.stringify([r.hole.slice().sort(), r.board.slice().sort()])
  const spotKey = r => JSON.stringify([boardKey(r), r.before, r.call])
  const inFlight = r => r?.kind === 'weight-quiz'
  const matches = r => r.choice === r.expected
  const choices = ['call','fold','tie']
  const labels = { call: '跟注', fold: '棄牌', tie: '等值' }
  const dateFields = at => ({ at, day: localDay(new Date(at)), offset: new Date(at).getTimezoneOffset() })
  const expected = ev => ev === 0 ? 'tie' : ev > 0 ? 'call' : 'fold'
  const usable = r => r?.model === 'river-weight-1' && Number.isSafeInteger(r.at) &&
    Number.isInteger(r.weight) && r.weight >= 0 && r.weight <= 200 &&
    Number.isFinite(r.before) && Number.isFinite(r.call) && r.before > r.call && r.call > 0 &&
    choices.includes(r.choice) && choices.includes(r.expected) &&
    Array.isArray(r.hole) && Array.isArray(r.board) && r.hole.length === 2 && r.board.length === 5 &&
    new Set([...r.hole,...r.board]).size === 7 && [...r.hole,...r.board].every(c => Study.deck.includes(c))
  function summary(raw) {
    const all = raw.filter(usable).sort((a,b) => a.at - b.at).reverse()
    const first = all.filter(r => !r.retry && !r.quiz)
    const unique = new Map()
    for (const r of first) unique.set(spotKey(r), r)
    const distinct = [...unique.values()].sort((a,b) => b.at - a.at)
    const picks = recommend(distinct)
    const sessions = raw.filter(inFlight)
    const exams = all.filter(r => r.quiz)
    return { all, first, distinct, sessions, picks, pick:picks[0], exams }
  }
  const sizeOf = r => r.call / (r.before - r.call)
  const sizeLabel = ratio => +(ratio*100).toFixed(2) + '% 底池'
  function invitation({ sessions, picks, exams }) {
    const today = localDay(new Date(Date.now()))
    const groups = new Map(picks.map(p => [p.ratio, {pick:p}]))
    for (const session of sessions) {
      const ratio = sizeOf(session.questions[0])
      groups.set(ratio, { ...groups.get(ratio), session })
    }
    if (!groups.size) return ''
    const entries = [...groups].map(([ratio,{pick,session}]) => {
      const day = pick?.day || session.basis
      const passed = exams.some(r => r.basis === day && r.started > day && sizeOf(r) === ratio)
      const due = today > day && !passed
      const left = session ? 5 - session.answers.length : 5
      const remaining = passed ? 0 : session?.basis === day && session.started > day ? left : 5
      const label = session ? '續答權重盲測 · 已答 ' + session.answers.length + ' / 5' :
        due ? '隔日驗收 · 盲測 5 手' : '同尺度盲測 5 手'
      return `<div class="lessonSize"><b>${sizeLabel(ratio)}</b>
        <p>${pick ? pick.n+' 手有 '+pick.misses+' 手判斷不符，最近失誤 '+esc(day) : '續答先前選題，依據 '+esc(day)}。</p>
        <small>${remaining ? (today > day ? '' : '明日起')+'待跨日驗收 '+remaining+' 手' : '已完成跨日驗收'}${session ? ' · 本組尚餘 '+left+' 手' : ''}</small>
        ${btn('weight:blind'+(groups.size > 1 ? '-'+ratio : ''),label,'primary wide')}</div>`
    })
    return `<b>個人複習 · ${groups.size} 種尺度</b><p>最近最多 30 手不同題面的首答，同尺度至少錯兩手且最近五手仍有失誤。跨日以開始日計。</p>
      ${entries[0]}${entries.length > 1 ? '<details><summary>其他尺度 · '+(entries.length-1)+'</summary>'+entries.slice(1).join('')+'</details>' : ''}`
  }
  const intervals = [1,3,7]
  function rotateRange({hole,board,before,call}, step) {
    const suits = 'shdc'
    const rotate = c => c[0]+suits[(suits.indexOf(c[1])+1+step%3)%4]
    return {hole:hole.map(rotate),board:board.map(rotate),before,call}
  }
  function nextDate(day, gap) {
    return new Date(Date.parse(day)+gap*86400000).toISOString().slice(0,10)
  }
  // Rebuild from the original local calendar day, never a rolling 24-hour timer.
  function scheduleRanges(distinct, ranges) {
    const states = new Map(), links = new Map()
    for (const root of distinct) if (!matches(root)) {
      states.set(root.id,{ root, last:root, stage:0, step:0, date:nextDate(root.day,1) })
    }
    for (const row of ranges) if (row.interval) {
      const state = states.get(row.parent)
      if (!state || state.stage >= intervals.length || state.date > row.day ||
          state.last.at > row.at || intervals[state.stage] !== row.interval ||
          spotKey(row) !== spotKey(rotateRange(state.root,state.step)) ||
          JSON.stringify([row.a,row.b]) !== JSON.stringify([state.root.a,state.root.b]))
        return { issue:'間隔複習的日期、題面、來源或進度衝突。', due:[], pending:[] }
      links.set(row.id,{root:state.root,last:state.last})
      state.last = row
      state.stage = matches(row) ? state.stage+1 : 0
      state.step++
      if (state.stage < intervals.length) state.date = nextDate(row.day,intervals[state.stage])
    }
    const pending = [...states.values()].filter(s=>s.stage<intervals.length)
      .sort((a,b)=>a.date.localeCompare(b.date)||a.root.at-b.root.at)
    const today = localDay(new Date(Date.now()))
    return { issue:'', links, pending, due:pending.filter(s=>s.date<=today) }
  }
  function reviewPrompt({issue,due,pending}) {
    if (issue) return '<p>'+issue+'</p>'
    if (!pending.length) return ''
    return due.length ? btn('weight:rangeDue','換花色複習 · 到期 '+due.length+' 手','primary wide') :
      '<p>下次範圍複習 '+esc(pending[0].date)+' · 待複習 '+pending.length+' 手</p>'
  }
  async function openDue() {
    if (busy || writing || queue.length) return toast('請先等候作答儲存或補存。')
    busy = true
    try {
      const {due,issue} = rangePlan(await answerJournal(dbName))
      if (!due.length) return toast(issue || '現在沒有到期題目。')
      const state = due[0]
      const q = RangeLesson.make(rotateRange(state.root,state.step),state.root)
      const original = RangeLesson.make(state.root,state.root)
      if (JSON.stringify(q.result)!==JSON.stringify(original.result)) throw Error('Mismatch')
      q.state = state
      current = q
      show('範圍複習 · 換花色','<div id="weightRound"></div>')
      render()
    } catch { toast('未能核對題面，請重開短課紀錄。') }
    finally { busy = false }
  }
  async function answerDue(q, result) {
    if (busy) return
    busy = true
    const target = $('#weightRound')
    const interval = intervals[q.state.stage]
    const row = { ...result, interval, id:uid(), ...dateFields(Date.now()) }
    let summary
    try {
      await changeAnswers(dbName,(rows,keys,store)=>{
        const state = rangePlan(rows).due.find(s=>s.root.id===row.parent)
        if (!state || state.last.id!==q.state.last.id || state.step!==q.state.step ||
            serialize(state.root)!==serialize(q.state.root)) throw Error('Stale')
        summary = rangePlan([...rows,row])
        if (summary.issue) throw Error('Invalid')
        store.add(row)
      })
      notice()
      if (current !== q || !modal.open || target !== $('#weightRound')) return
      q.row = row
      const next = summary.pending.find(s=>s.root.id === row.parent)
      q.feedback = next ? '下次複習 '+next.date : '這題已完成三次間隔複習'
      q.remaining = summary.due.length
      render()
    } catch {
      if (current === q && target === $('#weightRound') && modal.open) {
        q.error = '未寫入。請檢查空間再作答，若其他分頁已完成，請重開紀錄。'
        render()
      }
    } finally { busy = false }
  }
  function rangePlan(raw) {
    const ranges = raw.filter(RangeLesson.usable).sort((a,b)=>a.at-b.at)
    const first = new Map()
    for (const r of ranges) {
      if (r.retry) continue
      const key = spotKey(r)
      if (!first.has(key)) first.set(key,r)
    }
    const distinct = [...first.values()].reverse()
    const groups = new Map()
    for (const r of distinct.slice(0,30)) {
      const size = sizeOf(r)
      if (!groups.has(size)) groups.set(size,{size,n:0,tie:[],direction:[],miss:[]})
      const group = groups.get(size)
      group.n++
      if (matches(r)) continue
      group.miss.push(r)
      group[r.expected === 'tie' || r.choice === 'tie' ? 'tie' : 'direction'].push(r)
    }
    const topics = [...groups.values()].filter(g=>g.miss.length)
      .sort((a,b)=>b.miss.length-a.miss.length || b.miss[0].at-a.miss[0].at)
    return { ...scheduleRanges(distinct,ranges), ranges:ranges.reverse(), topics, count:Math.min(30,distinct.length) }
  }
  function rangePanel(plan, compact = false) {
    const { topics, count } = plan
    if (!count) return btn('weight:starter','入門題 · 加入 AK 後有何不同？','primary wide')
    const card = g => `<div class="lessonSize">
      <b>${sizeLabel(g.size)} · ${g.miss.length} / ${g.n} 手不符</b>
      <p>等值誤判 ${g.tie.length} 手 · 方向相反 ${g.direction.length} 手</p>
      <div class="coachActions">${btn('weight:focus-'+g.size,'同尺度新牌','primary')}
        ${btn('weight:examples_'+g.size,'看錯題','secondary')}</div></div>`
    return `<b>範圍複習 · 最近 ${count} 個題面</b>
      ${reviewPrompt(plan)}
      <p>每題只看首次作答，按錯題數排序。樣本只用來選題。</p>
      ${compact?'':'<small>首次錯題隔天換花色。答對後隔 3、7 天再練，答錯回到隔天。原題重試不改排程。</small>'}
      ${topics.length ? card(topics[0]) : '<small>這批首答均吻合，可繼續換題。</small>'}
      ${topics.length > 1 ? (compact ? btn('weight:rangeLog','其他尺度與紀錄','secondary wide') :
        '<details><summary>其他尺度 · '+(topics.length-1)+'</summary>'+topics.slice(1).map(card).join('')+'</details>') : ''}`
  }
  async function focusRange(size) {
    try {
      const plan = rangePlan(await answerJournal(dbName))
      const group = plan.topics.find(g=>g.size===size)
      if (!group) return toast('選題資料已變更，請重開紀錄。')
      const q = newComparison(group.miss[0],new Set(plan.ranges.map(boardKey)))
      if (!q) return toast('找不到新題，請再試一次。')
      show('短課 · 同尺度新牌','<div id="weightRound"></div>')
      current = q
      render()
    } catch { toast('無法讀取範圍紀錄，請重試。') }
  }
  async function notice() {
    const node = $('#weightNotice')
    if (!node) return
    try {
      const raw = await answerJournal(dbName, null, true)
      if (node === $('#weightNotice')) node.innerHTML = invitation(summary(raw)) + rangePanel(rangePlan(raw),true)
    } catch { /* Ordinary practice stays available if IndexedDB is unavailable. */ }
  }
  function startQuiz(info) {
    const { pick, all } = info
    const shown = new Set(all.map(boardKey)), questions = []
    for (const session of info.sessions) for (const q of session.questions) shown.add(boardKey(q))
    for (let i=0; i<50 && questions.length<5; i++) {
      const { hand, weight } = newDeal(pick)
      const key = boardKey(hand)
      if (shown.has(key)) continue
      shown.add(key)
      questions.push({ ...hand, weight })
    }
    if (questions.length !== 5) throw Error('No fresh boards')
    return { kind:'weight-quiz', id:uid(), basis:pick.day, started:localDay(new Date(Date.now())),
      questions, answers:[] }
  }
  let quiz, busy = false
  function drawQuiz(message = '') {
    const target = $('#weightRound')
    if (!target || !modal.open) return
    const index = quiz.answers.length
    const { hole, board, before, call, weight } = quiz.questions[index]
    target.innerHTML = `<section class="riverWorkshop weightClass">
      <b>權重盲測 · ${index + 1} / 5</b><progress value="${index}" max="5" aria-label="已存作答"></progress>
      <div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div>
      <p>下注前 ${before-call} BB，對手下注 ${call} BB。每組 QQ+ 權重為 1，每組 AK 為 ${(weight/100).toFixed(2)}。只考慮跟棄，無抽水。</p>
      <div class="coachActions">${['fold','call','tie'].map(k => btn('weight:q-' + index + '-' + k, labels[k], 'secondary')).join('')}</div>
      <small role="status">${message || '已存 ' + index + ' 手，關閉後可續答。完成五手才揭示解析。假設練習，GTO 未評分。'}</small>
      ${btn('close','稍後繼續','secondary wide')}</section>`
    modal.scrollTop = 0
  }
  async function openQuiz(ratio) {
    if (busy || writing || queue.length) return toast('請先等候作答儲存或補存。')
    busy = true
    try {
      const raw = await answerJournal(dbName)
      const info = summary(raw)
      const active = info.sessions.find(q => !ratio || sizeOf(q.questions[0]) === ratio)
      const pick = info.picks.find(p => !ratio || p.ratio === ratio)
      if (!active && !pick) return toast('目前沒有需要驗收的尺度。')
      const session = active || startQuiz({ ...info, pick })
      if (!active) await changeAnswers(dbName, (rows,keys,store) => {
        if (JSON.stringify(rows) !== JSON.stringify(raw)) throw Error('Stale')
        store.add(session)
      })
      quiz = session
      current = null
      show('短課 · 五手盲測','<div id="weightRound"></div>')
      drawQuiz()
      notice()
    } catch { toast('無法開啟盲測，請確認儲存空間與其他分頁。') }
    finally { busy = false }
  }
  function examRows(session) {
    return session.questions.map(({ weight, ...hand }, i) => {
      const { equity, ev, threshold, crossing } = question(hand,'blind',false,weight).result
      return { ...hand, weight, ...session.answers[i], id:session.id + '-' + i,
        quiz:session.id, step:i, basis:session.basis, started:session.started,
        source:'blind', retry:false, model:'river-weight-1', status:'unscored', version:riverlabVersion,
        equity, ev, threshold, crossing, expected:expected(ev) }
    })
  }
  function showReport(rows, raw) {
    const { first, all, exams } = summary(raw)
    const r = rows[0]
    const same = x => x.call/(x.before-x.call) === r.call/(r.before-r.call)
    const score = list => list.filter(matches).length + ' / ' + list.length
    const breakdown = (name, list) => {
      const subset = list.filter(same)
      return `<div><small>${name}</small><b>${subset.length ? score(subset) : '尚無樣本'}</b></div>`
    }
    current = null
    journal = rows
    $('#weightRound').innerHTML = `<section class="riverWorkshop weightClass">
      <b>${r.started > r.basis ? '跨日盲測' : '同日盲測'} · 本組吻合 ${score(rows)}</b>
      <p>盲測開始於 ${esc(r.started)}，選題依據為 ${esc(r.basis)} 的失誤。面對約 ${+(r.call/(r.before-r.call)*100).toFixed(2)}% 底池。</p>
      <p>同尺度累積吻合手數 / 作答數。以盲測開始日和最近失誤日比較，包含本組。不同題面與樣本量不能直接推論進步。</p>
      <div class="weightStats">${breakdown('一般初答',first)}${breakdown('重練',all.filter(x=>x.retry))}
        ${breakdown('同日盲測',exams.filter(x=>x.started===x.basis))}${breakdown('跨日盲測',exams.filter(x=>x.started>x.basis))}</div>
      ${rows.map((item,i) => btn('weight:open-'+i, '第 '+(i+1)+' 手 · '+labels[item.choice]+'　'+(matches(item)?'吻合':'看解析')+' ›','weightEntry')).join('')}
      <small>river-weight-1 · 假設範圍，GTO 未評分。</small>
      ${btn('weight:all','全部短課紀錄','secondary wide')}</section>`
    modal.scrollTop = 0
  }
  async function answerQuiz(index, choice) {
    if (!quiz || busy || !modal.open || !choices.includes(choice) || quiz.answers.length !== index) return
    busy = true
    const target = $('#weightRound')
    const next = { ...quiz, answers: [...quiz.answers, { choice, ...dateFields(Date.now()) }] }
    const finished = next.answers.length === 5
    let raw, completed
    try {
      await changeAnswers(dbName, (rows, keys, store) => {
        const pos = rows.findIndex(r => inFlight(r) && r.id === quiz.id)
        if (pos < 0 || JSON.stringify(rows[pos]) !== JSON.stringify(quiz)) throw Error('Stale')
        store.delete(keys[pos])
        if (finished) {
          completed = examRows(next)
          for (const row of completed) store.add(row)
          raw = rows.filter(r => !inFlight(r)).concat(completed)
        } else store.add(next)
      })
    } catch {
      if (target === $('#weightRound')) drawQuiz('未寫入。請檢查空間或其他分頁，關閉後重開盲測再試。')
      return
    } finally { busy = false }
    quiz = finished ? null : next
    notice()
    if (!modal.open || target !== $('#weightRound')) return
    if (finished) showReport(completed,raw)
    else drawQuiz()
  }

  const serialize = r => JSON.stringify(r, fieldsFor(r))
  const identity = r => r.id || JSON.stringify([r.at,spotKey(r),r.weight,r.retry])
  const ref = r => r.id || 'legacy-' + r.at
  const validDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s
  function verify(r) {
    const range = isRange(r)
    if ((!range && !usable(r)) || r.status !== 'unscored' || !['1.3.10','1.3.11','1.3.12','1.3.13'].includes(r.version) ||
        (!range && !['practice','table','target','blind'].includes(r.source)) || typeof r.retry !== 'boolean' ||
        r.at < 0 || r.at > Date.now() || Object.keys(r).some(k => !fieldsFor(r).includes(k)) ||
        !Number.isSafeInteger(2*r.before) || !Number.isSafeInteger(2*r.call)) return null
    if (r.version === '1.3.10') {
      if (r.source === 'blind' || fields.slice(0,8).some(k => k in r)) return null
    } else {
      if (typeof r.id !== 'string' || !/^[a-z0-9-]{3,80}$/.test(r.id) ||
          !blindDateValid(r) || (r.retry ? typeof r.parent !== 'string' : 'parent' in r)) return null
      if (!r.retry && r.source === 'blind') {
        if (!Number.isInteger(r.step) || r.step < 0 || r.step > 4 || typeof r.quiz !== 'string' ||
            r.id !== r.quiz + '-' + r.step || !validDay(r.basis) || !validDay(r.started) ||
            r.started < r.basis) return null
      } else if (['quiz','step','basis','started'].some(k => k in r)) return null
    }
    if ('interval' in r && (!range || !r.retry || r.version!=='1.3.13' || !intervals.includes(r.interval))) return null
    if (range) return RangeLesson.verify(r)
    const { equity, ev, threshold, crossing } = question(r, r.source, r.retry, r.weight).result
    const same = (x,y) => x === y || (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x-y) <= 1e-7)
    if (!same(r.ev,ev) || !same(r.equity,equity) || !same(r.threshold,threshold) ||
        !same(r.crossing,crossing) || expected(ev) !== r.expected) return null
    return { ...r, equity, ev, threshold, crossing }
  }
  function linkIssue(rows) {
    const parents = new Map(), quizzes = new Map(), origins = new Map()
    for (const r of rows) {
      if (r.retry && !r.interval) continue
      const k = r.source + '/' + spotKey(r)
      if (r.quiz) {
        if (!quizzes.has(r.quiz)) quizzes.set(r.quiz, [])
        quizzes.get(r.quiz).push(r)
      } else if (!isRange(r) && r.choice !== r.expected) {
        const group = r.call/(r.before-r.call)
        if (!origins.has(group)) origins.set(group, [])
        origins.get(group).push(r)
      }
      if (!parents.has(k)) parents.set(k, new Map())
      parents.get(k).set(ref(r),r)
    }
    for (const r of rows) if (r.retry && !r.interval) {
      const group = parents.get(r.source + '/' + spotKey(r))
      const p = r.parent ? group?.get(r.parent) : group?.size === 1 ? group.values().next().value : null
      if (p && isRange(r) && (!isRange(p) || JSON.stringify([r.a,r.b]) !== JSON.stringify([p.a,p.b])))
        return '範圍重試的兩組權重與原題不符。'
      if (!p || p.at > r.at) return '重練缺少唯一來源，或作答時間不符。'
    }
    for (const group of quizzes.values()) {
      group.sort((a,b) => a.step-b.step)
      const r = group[0]
      if (group.length !== 5 || new Set(group.map(boardKey)).size !== 5 ||
          group.some((q,i) => q.step !== i || q.started !== r.started || q.basis !== r.basis ||
            q.before !== r.before || q.call !== r.call || (i && q.at < group[i-1].at)))
        return '盲測未滿五手，或題面、順序及尺度不符。'
      const evidence = (origins.get(r.call/(r.before-r.call)) || []).filter(x => x.at <= r.at)
      if (new Set(evidence.map(spotKey)).size < 2 || !evidence.some(x => dayOf(x) === r.basis))
        return '缺少盲測選題的初答紀錄，舊檔跨時區時請先核對日期。'
    }
    return rows.some(r=>r.interval) ? rangePlan(rows).issue : ''
  }
  function latest(raw) {
    return raw.reduce((n,r) => Math.max(n,r.importBatch || 0),0)
  }
  // The portable format numbers every question and answer. Export only
  // public cards, amounts, progress and dates; never serialize store metadata.
  function portable(s) {
    return {id:s.id,basis:s.basis,started:s.started,answered:s.answers.length,
      questions:s.questions.map(({hole,board,before,call,weight},step)=>({step,hole,board,before,call,weight})),
      answers:s.answers.map(({at,day,offset,choice},step)=>({step,at,day,offset,choice}))}
  }
  function checkSessions(sessions, local, provided, known, plan) {
    const seen = new Set(), sizes = new Set(), ids = new Set()
    const closed = new Set()
    const evidence = new Map()
    for (const r of known.values()) {
      if (r.quiz) closed.add(r.quiz)
      if (!isRange(r)) seen.add(boardKey(r))
    }
    for (const r of provided.values()) {
      if (isRange(r) || r.retry || r.quiz || matches(r)) continue
      const size = sizeOf(r)
      if (!evidence.has(size)) evidence.set(size,[])
      evidence.get(size).push(r)
    }
    const only = (obj, keys) => obj && Object.keys(obj).every(k=>keys.includes(k))
    for (const s of sessions) {
      if (!only(s,['id','basis','started','answered','questions','answers']) ||
          typeof s.id !== 'string' || !/^[a-z0-9-]{3,76}$/.test(s.id) || ids.has(s.id) ||
          !validDay(s.basis) || !validDay(s.started) || s.started < s.basis ||
          !Array.isArray(s.questions) || s.questions.length!==5 ||
          !Array.isArray(s.answers) || s.answered!==s.answers.length || s.answered>=5)
        return '未完成盲測的編號、日期或筆數異常。'
      if (closed.has(s.id) || known.has(s.id)) return '盲測已完成或編號衝突。'
      ids.add(s.id)
      const entry = {kind:'weight-quiz',id:s.id,basis:s.basis,started:s.started,questions:[],answers:[]}
      for (const [i,q] of s.questions.entries()) {
        if (!only(q,['step','hole','board','before','call','weight']) || q.step!==i ||
            !Number.isSafeInteger(q.before*2) || !Number.isSafeInteger(q.call*2) ||
            !usable({...q,at:0,model:'river-weight-1',choice:'call',expected:'call'}) ||
            q.before!==s.questions[0].before || q.call!==s.questions[0].call ||
            seen.has(boardKey(q)) || known.has(s.id+'-'+i))
          return '盲測題面重複、順序、金額或權重異常。'
        seen.add(boardKey(q))
        const {hole,board,before,call,weight} = q
        entry.questions.push({hole,board,before,call,weight})
      }
      for (const [i,a] of s.answers.entries()) {
        if (!only(a,['step','at','day','offset','choice']) || a.step!==i ||
            !Number.isSafeInteger(a.at) || a.at<0 || a.at>Date.now() ||
            (i && a.at<s.answers[i-1].at) || !choices.includes(a.choice) ||
            !blindDateValid({...a,version:riverlabVersion})) return '盲測作答日期或順序異常。'
        const {choice,at,day,offset} = a
        entry.answers.push({choice,at,day,offset})
      }
      const size = sizeOf(entry.questions[0])
      if (sizes.has(size)) return '檔案有兩組相同尺度的盲測。'
      sizes.add(size)
      const origin = (evidence.get(size)||[]).filter(r=>r.at<=(s.answers[0]?.at ?? Date.now()))
      if (new Set(origin.map(spotKey)).size<2 || !origin.some(r=>dayOf(r)===s.basis))
        return '缺少未完成盲測的初答來源。'
      const conflict = local.find(x=>x.id===s.id || sizeOf(x.questions[0])===size)
      if (conflict) {
        if (JSON.stringify(portable(conflict))!==JSON.stringify(portable(entry)))
          return '本機已有同尺度或同編號的不同進度，請先完成原組。'
        plan.duplicate++
      } else plan.additions.push(entry)
      plan.progress.push(sizeLabel(size)+' · 已答 '+s.answered+' / 5')
    }
    for (const session of local) {
      if (closed.has(session.id) || known.has(session.id)) return '進行中的盲測與匯入紀錄衝突。'
      if (!ids.has(session.id) && session.questions.some(q=>seen.has(boardKey(q))))
        return '匯入題面與其他未完成盲測重複。'
    }
    return ''
  }
  async function inspect(input, active = () => true, progress = () => {}) {
    const legacy = Array.isArray(input)
    const file = legacy ? input : input?.rows
    const transfer = input?.schemaVersion === 3 && input.model === 'river-lessons-3'
    if (transfer && (!Array.isArray(input.sessions) || !input.sessions.length ||
        input.sessions.length!==input.activeCount || input.excludedActive!==false)) throw Error('Invalid sessions')
    const mixed = transfer || input?.schemaVersion === 2 && input.model === 'river-lessons-2'
    if (!Array.isArray(file) || !file.length || (!legacy && (input.format !== 'riverlab-weight' ||
      (!mixed && (input.schemaVersion !== 1 || input.model !== 'river-weight-1')) || input.total !== file.length ||
      input.complete !== true || !Number.isInteger(input.pending) || input.pending < 0 || input.pending > file.length)))
      throw Error('Invalid backup')
    const raw = await answerJournal(dbName)
    const plan = { legacy, count:0, duplicate:0, invalid:0, conflict:0, issue:'',
      progress:[], batch:latest(raw)+1, snapshot:JSON.stringify(raw), additions:[] }
    const known = new Map(), provided = new Map()
    for (const r of raw) {
      if (inFlight(r)) { if (!transfer) plan.issue = '請先完成進行中的盲測。' }
      else if (!usable(r) && !RangeLesson.usable(r)) plan.issue = '本機有無法辨識的紀錄，請先備份。'
      else known.set(identity(r),r)
    }
    for (const [i,r] of file.entries()) {
      if (i && i % 100 === 0) {
        progress(i,file.length)
        await new Promise(resolve=>setTimeout(resolve,0))
      }
      if (!active()) return null
      const clean = !legacy && !mixed && isRange(r) ? null : verify(r)
      if (!clean) { plan.invalid++; continue }
      if (!clean.id) plan.legacy = true
      const k = identity(clean), previous = known.get(k)
      provided.set(k,clean)
      if (previous) {
        if (serialize(previous) === serialize(clean)) plan.duplicate++
        else plan.conflict++
      } else {
        known.set(k,clean)
        plan.additions.push(clean)
      }
    }
    if (transfer && !plan.issue) plan.issue = checkSessions(input.sessions,raw.filter(inFlight),provided,known,plan)
    plan.count = plan.additions.length
    if (plan.invalid || plan.conflict) plan.issue = '內容異常或同筆作答衝突，整批暫停。'
    else plan.issue ||= linkIssue([...provided.values()]) || linkIssue([...known.values()])
    return plan
  }
  function undoPreview(raw) {
    const batch = latest(raw)
    if (!batch) return null
    const retained = raw.filter(r => r.importBatch !== batch)
    return { batch, snapshot:JSON.stringify(raw), count:raw.length-retained.length,
      issue: raw.some(inFlight) ? '請先完成盲測。' : linkIssue(retained) }
  }
  async function commit(plan) {
    if (!plan?.count || plan.issue || busy || writing || queue.length) throw Error('Not ready')
    busy = true
    try {
      await changeAnswers(dbName, (rows, keys, store) => {
        if (queue.length || writing || JSON.stringify(rows) !== plan.snapshot) throw Error('Stale')
        if (plan.additions) {
          for (const r of plan.additions) store.add({ ...r, importBatch:plan.batch })
        } else {
          rows.forEach((r,i) => { if (r.importBatch === plan.batch) store.delete(keys[i]) })
        }
      })
    } finally { busy = false }
  }
  async function previewFile(input) {
    const file = input.files[0], output = $('#weightCheck')
    if (!output) return
    output.plan = null
    output.textContent = ''
    if (!file) return
    const active = () => modal.open && output === $('#weightCheck') && file === input.files[0]
    output.textContent = '正在核對…'
    try {
      const data = JSON.parse(await file.text())
      const p = await inspect(data,active,(i,n)=>{ output.textContent = `已重算 ${i} / ${n}` })
      if (!active() || !p) return
      output.innerHTML = `新增 ${p.count} · 重複 ${p.duplicate} · 異常 ${p.invalid} · 衝突 ${p.conflict}。尚未寫入。
        ${p.progress.length ? '<p>未完盲測每組算一筆。'+p.progress.join('、')+'</p>' : ''}
        ${p.legacy ? '<p>舊作答沒有唯一編號，依題面和時間比對。舊清單無總數，不能確認漏筆。</p>' : ''}
        ${p.issue || (p.count ? btn('weight:merge','確認合併 '+p.count+' 筆','primary wide') : '')}`
      output.plan = p
    } catch {
      if (active()) output.textContent = '無法核對。請選完整的權重短課備份或作答清單。未寫入資料。'
    }
  }
  async function apply(plan) {
    if (!modal.open || !plan || busy) return
    const target = $('#weightRound')
    try {
      await commit(plan)
      notice()
      if (target !== $('#weightRound') || !modal.open) return
      modal.querySelector?.('.modalAlert')?.remove()
      const label = plan.additions ? '已合併' : '已撤回'
      target.innerHTML = `<p>${label} ${plan.count} 筆。原本的作答保留。</p>${btn('weight:all','回到短課紀錄','primary wide')}`
    } catch { toast('未寫入。請先補存、確認空間並重新核對。') }
  }

  function analyze({ hole, board, before, call }) {
    const pairs = Study.river(hole, board, ['AA','KK','QQ'], evaluate)
    const ak = Study.river(hole, board, ['AKs','AKo'], evaluate)
    return { before, call, pairs, ak }
  }
  function prepare({ hole, board, before, call }) {
    spot = { hole: [...hole], board: [...board], before, call }
  }
  function fresh() {
    const deck = Study.deck.slice()
    const draw = () => deck.splice(Math.floor(Math.random() * deck.length), 1)[0]
    const call = [2,3,4,6][Math.floor(Math.random() * 4)]
    return { hole: [draw(), draw()], board: Array.from({ length: 5 }, draw), before: 4 + call, call }
  }
  function newComparison(previous, seen) {
    // Deliberately retain some ties, without letting trivial boards dominate.
    const seekDifference = Math.random() < 0.8
    let q
    for (let i=0; i<12; i++) {
      const hand = fresh()
      if (previous) {
        if (boardKey(previous) === boardKey(hand) || seen?.has(boardKey(hand))) continue
        hand.before = previous.before
        hand.call = previous.call
      }
      q = RangeLesson.make(hand)
      if (!seekDifference || q.result.delta !== 0) break
    }
    return q
  }
  function question(hand, source, retry = false, weight) {
    const data = analyze(hand)
    const { pairs, ak, before, call } = data
    const calc = w => Study.riverWeight(pairs, ak, w, before, call)
    const { crossing } = calc(0)
    const pivot = crossing * 100
    // Use both sides of an interior crossing. An exact tie and a range
    // with no crossing are also valid exercises.
    const options = crossing > 0 && crossing < 2 ?
      [Math.ceil(pivot) - 1, Math.floor(pivot) + 1] : [25, 50, 100, 150]
    weight ??= options[Math.floor(Math.random() * options.length)]
    return { hand, source, retry, data, options, weight, result: calc(weight) }
  }
  // Use the last 30 distinct first boards. Reopening the same archived
  // spot or changing its weight does not give the hand a second vote.
  function recommend(first) {
    const groups = new Map()
    for (const r of first.slice(0, 30)) {
      const ratio = r.call / (r.before - r.call)
      if (!groups.has(ratio)) groups.set(ratio, [])
      groups.get(ratio).push(r)
    }
    const picks = []
    for (const [ratio, rows] of groups) {
      const misses = rows.filter(r => r.expected !== r.choice)
      if (misses.length < 2 || !rows.slice(0, 5).some(r => r.expected !== r.choice)) continue
      const { before, call, at } = misses[0]
      picks.push({ ratio, before, call, at, day:dayOf(misses[0]), misses: misses.length, n: rows.length })
    }
    return picks.sort((a,b) => b.misses-a.misses || b.at-a.at)
  }
  let journal = [], suggested, reviewLinks
  function newDeal(target) {
    // Mix challenging boundaries with hands where counting alone suffices.
    const focus = Math.random() < 0.75
    let q
    for (let i = 0; i < 24; i++) {
      const hand = fresh()
      if (target) {
        hand.before = target.before
        hand.call = target.call
      }
      q = question(hand, target ? 'target' : 'practice')
      if (!focus || q.result.opposite != null) break
    }
    return q
  }
  function recent(info, days) {
    const today = Date.parse(localDay(new Date(Date.now())))
    const groups = new Map()
    function collect(list, category) {
      const seen = new Set()
      for (const r of list) {
        const age = (today - Date.parse(dayOf(r))) / 86400000
        if (!(age >= 0 && age < days)) continue
        const key = spotKey(r)
        if (seen.has(key)) continue
        seen.add(key)
        const ratio = sizeOf(r)
        if (!groups.has(ratio)) groups.set(ratio, { first:[], retry:[], exam:[] })
        groups.get(ratio)[category].push(r)
      }
    }
    collect(info.distinct,'first')
    collect(info.all.filter(r => r.retry),'retry')
    collect(info.exams,'exam')
    return groups
  }
  const categories = { first:'首答', retry:'重試', exam:'盲測' }
  function reviewPanel(groups, days) {
    const card = ([ratio,group]) => `<div class="lessonSize"><b>${sizeLabel(ratio)}</b>
      <div class="coachActions">${Object.entries(categories).map(([key,label]) => {
        const rows = group[key]
        return rows.length ? btn('weight:days'+days+'_'+key+'_'+ratio,
          label+' '+rows.filter(matches).length+' / '+rows.length,'secondary') : '<small>'+label+' 0 手</small>'
      }).join('')}</div></div>`
    return `<b>近 ${days} 天 · 吻合手數 / 題面數</b>
      <p>按作答當地日期，含今天。首答只取首次，重試與已完成盲測各取期間內同題最後一次。點數字看作答。樣本和題目不同，不能推論進步。</p>
      ${[...groups].sort(([a],[b])=>a-b).map(card).join('') || '<p>這段期間尚無權重作答。</p>'}`
  }
  async function history(filter, start = 0) {
    const target = $('#weightRound')
    if (!target) return
    while (writing) await writing
    let saved
    try { saved = await answerJournal('riverlab-weight') }
    catch { return toast('無法讀取短課紀錄，請重試。') }
    if (!modal.open || target !== $('#weightRound')) return
    const undo = undoPreview(saved)
    modal.scrollTop = 0
    target.undo = undo
    const records = saved.concat(queue)
    const info = summary(records)
    const plan = rangePlan(records)
    const { ranges } = plan
    reviewLinks = plan.links
    const examples = filter.startsWith('examples_')
    const compare = filter === 'ranges' || examples
    const { all, first, exams } = info
    suggested = info.pick
    const miss = first.filter(r => !matches(r))
    const [period, category, size] = filter.split('_')
    const days = period === 'days7' ? 7 : period === 'days30' ? 30 : 0
    const groups = days && recent(info,days)
    const topic = examples && plan.topics.find(g=>g.size===Number(category))
    const rows = examples ? topic?.miss || [] : compare ? ranges : days ? groups.get(Number(size))?.[category] || [] :
      filter === 'miss' ? miss : filter === 'exams' ? exams : all
    function invitationForPeriod() {
      if (!days) return invitation(info)
      if (!category) return reviewPanel(groups,days)
      return '<b>近 '+days+' 天 · '+sizeLabel(Number(size))+' · '+categories[category]+' '+rows.length+' 手</b>'
    }
    journal = rows.slice(start, start + 8)
    current = null
    target.innerHTML = `<section class="riverWorkshop weightClass">
      ${compare ? `<b>範圍短課 · 共 ${ranges.length} 筆</b>
        <p>比較兩種假設的跟注 EV。初答 ${ranges.filter(r=>!r.retry).length} 筆，重試另計。GTO 未評分。</p>` :
        `<b>權重短課 · 共 ${all.length} 筆</b>
        <p>初次作答 ${first.length} 筆，判斷不符 ${miss.length} 筆。重練及同牌換權重另計。只反映假設下的判斷，不能推論長期進步。</p>
        <div class="coachActions">${btn('weight:days7','近 7 天','secondary')}${btn('weight:days30','近 30 天','secondary')}</div>`}
      ${examples ? '<b>'+sizeLabel(Number(category))+' · 首答錯題</b>' : compare ? rangePanel(plan) : invitationForPeriod()}
      ${!compare && !days && suggested ? btn('weight:target','同尺度換新牌 →','secondary wide') : ''}
      <div class="coachActions">${btn('weight:all','全部權重','secondary')}${btn('weight:miss','初答不符','secondary')}${btn('weight:exams','盲測','secondary')}${btn('weight:ranges','範圍 A/B','secondary')}</div>
      ${days && !category ? '' : journal.map((r,i) => btn('weight:open-' + i,
        '<span>' + esc(dayOf(r)) + (compare ? ' · A/B · '+sizeLabel(sizeOf(r)) : ' · AK × ' + (r.weight/100).toFixed(2)) +
        (examples ? (r.choice==='tie'||r.expected==='tie' ? ' · 等值誤判' : ' · 方向相反') : r.interval ? ' · 間隔 '+r.interval+' 天' : r.retry ? ' · 重練' : r.quiz ? ' · 盲測' : '') + '</span><span>' + (r.expected === r.choice ? '吻合' : '不符') + ' ›</span>', 'weightEntry')).join('') || '<p>尚無符合的作答。</p>'}
      <div class="coachActions">
      ${start ? btn('weight:' + filter + '-' + (start - 8), '上一頁','secondary') : ''}
      ${start + 8 < rows.length ? btn('weight:' + filter + '-' + (start + 8), '下一頁','secondary') : ''}
      ${btn(compare ? 'weight:range' : 'weight:next','練新題','primary')}</div>
      ${info.sessions.length ? `<p>未完成盲測 · ${info.sessions.map(s=>sizeLabel(sizeOf(s.questions[0]))+' 已答 '+s.answers.length+' / 5').join('、')}</p>
        ${btn('weight:transfer','含未完成盲測備份 v3','primary wide')}` : ''}
      ${btn('weight:backup','下載短課備份 v'+(ranges.length?2:1),'secondary wide')}
      <details class="weightBackup"><summary>核對與合併短課備份</summary>
        <p>在本機重算權益與 EV。v1、v2 只含已完成紀錄，v3 另含進行中的盲測。確認前關閉即可取消。</p>
        <input id="weightFile" type="file" accept=".json,application/json" aria-label="權重短課備份">
        <p id="weightCheck" role="status"></p></details>
      ${undo ? `<details><summary>撤回最新匯入 · ${undo.count} 筆</summary>
        ${undo.issue || btn('weight:undo','確認撤回最新一批','secondary wide')}</details>` : ''}
      ${btn('weight:export','匯出短課作答','secondary wide')}${back()}</section>`
  }
  function back() {
    return $('.weightLab') ? btn('weight:back','回到原牌','secondary wide') : ''
  }
  function reasoning(row, data) {
    if (matches(row)) return ''
    if (row.expected === 'tie') return '<p>兩個動作期望值相同。即使選擇跟注或棄牌，都沒有 EV 損失。</p>'
    const distance = Math.abs(row.equity-row.threshold)*100
    const gap = distance < 0.01 ? '不足 0.01' : String(+distance.toFixed(2))
    const check = row.expected === 'call' ? '高於' : '低於'
    const { pairs, ak } = data
    const effect = ak.n ? ak.equity > pairs.equity ? '上升' : ak.equity < pairs.equity ? '下降' : '不變' : '不變'
    return `<p>你的權益${check}門檻，差距${gap} 個百分點。增加 AK 的相對權重，權益會${effect}。先比較兩類牌的勝率，再決定要不要跟。</p>`
  }
  function render() {
    const target = $('#weightRound')
    if (!target || !current) return
    if (current.a) return RangeLesson.render(current,back(),queue.length)
    const { hand, source, data, weight, row } = current
    const credit = g => g.wins + g.ties / 2
    const { hole, board, before, call } = hand
    const label = { fold: '棄牌', call: '跟注', tie: '等值' }
    const count = g => `${g.n} 組，贏 ${g.wins}、平 ${g.ties}、輸 ${g.losses}`
    const lesson = row ? `<b>${row.choice === row.expected ? '判斷吻合' : '再算一次'} · 你選了${label[row.choice]}</b>
      <p>先扣除可見牌。QQ+ 有 ${count(data.pairs)}。AK 有 ${count(data.ak)}。平手算半勝。</p>
      <p>設 AK 每組權重為 x。打平時，(${credit(data.pairs)} + ${credit(data.ak)}x) ÷ (${data.pairs.n} + ${data.ak.n}x) = ${call} ÷ (${before} + ${call})。</p>
      ${weightOutput(data, weight)}
      ${reasoning(row,data)}
      ${row.quiz ? `<div class="coachActions">${btn('weight:report','本組回顧','secondary')}${row.step < 4 ? btn('weight:following','下一手解析 →','primary') : ''}</div>` : ''}
      <div class="coachActions">${row.quiz ? '' : btn('weight:next','下一手 →','primary')}${btn('weight:other','同牌換權重','secondary')}${btn('weight:retry','原題重試','secondary')}</div>
      <small id="weightSave" role="status">${current.review ? '回看已存作答' : queue.length ? '正在儲存…' : '已存於本機短課紀錄'}</small>` :
      `<p>先數你能贏或平分的組合，再判斷跟注與棄牌哪個 EV 較高。</p>
      <div class="coachActions">${Object.keys(label).map(k => btn('weight:' + k, label[k], 'secondary')).join('')}</div>`
    target.innerHTML = `<section class="riverWorkshop weightClass">
      <b>河牌權重 · ${row?.quiz ? '盲測解析 ' + (row.step+1) + ' / 5' : source === 'table' ? '原牌變式' : source === 'target' ? '同尺度新題' : '模擬題'}${current.retry ? ' · 重練' : ''}</b>
      <div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div>
      <p>下注前 ${before-call} BB，對手下注 ${call} BB。只考慮跟棄，無抽水。每組 QQ+ 權重為 1，每組 AK 權重為 <strong>${(weight/100).toFixed(2)}</strong>。</p>
      ${lesson}
      <small>river-weight-1 · 假設範圍逐組枚舉，EV 顯示至 0.001 BB。GTO 未評分，與盲練分開。</small>
      ${btn('weight:all','短課紀錄與重練','secondary wide')}${back()}</section>`
    modal.scrollTop = 0
  }
  async function flush() {
    if (writing) return writing
    writing = (async () => {
      try {
        while (queue.length) {
          await answerJournal('riverlab-weight', queue[0])
          queue.shift()
        }
      } catch { /* Retain the entire unwritten suffix. */ }
      finally { writing = null; storageStatus() }
    })()
    await writing
    notice()
    const note = $('#weightSave')
    if (note) note.textContent = queue.length ? '未寫入，請補存或匯出。' : '已存於本機短課紀錄'
  }
  async function command(action) {
    if (action === 'rangeDue') return openDue()
    if (action.startsWith('focus-')) return focusRange(Number(action.slice(6)))
    if (action === 'starter') {
      show('入門 · 比較兩種範圍','<div id="weightRound"></div>')
      const hand = {hole:['Ts','Th'],board:['2h','4d','6c','8s','9d'],before:6,call:2}
      current = RangeLesson.make(hand,{a:[100,100,100,0,0],b:[100,100,100,100,100]})
      current.retry = false
      current.hint = 'A 只有大口袋對，B 再加入 AK。先找出你能贏的牌，再比較它們各佔多少。'
      return render()
    }
    if (action === 'rangeLog' || action.startsWith('examples_')) {
      if (!modal.open || !$('#weightRound')) show('短課 · 範圍複習','<div id="weightRound"></div>')
      const [filter,start] = action.split('-')
      return history(filter === 'rangeLog' ? 'ranges' : filter,Number(start)||0)
    }
    if (action === 'history') {
      show('短課 · 紀錄與複習','<div id="weightRound"></div>')
      return history('all')
    }
    if (action === 'blind' || action.startsWith('blind-')) return openQuiz(Number(action.slice(6)))
    if (action.startsWith('q-')) {
      const [,index,choice] = action.split('-')
      return answerQuiz(+index, choice)
    }
    if (action === 'flush') return queue.length && flush()
    if (action === 'merge') return apply($('#weightCheck')?.plan)
    if (action === 'undo') return apply($('#weightRound')?.undo)
    if (action === 'export' || action === 'backup' || action === 'transfer') {
      while (writing) await writing
      const pending = queue.slice()
      let rows
      try { rows = await answerJournal('riverlab-weight') }
      catch {
        if (!pending.length) return toast('無法讀取短課紀錄，請重試。')
        return downloadHands('riverlab-weight-partial.json', pending.map(r => JSON.stringify(r, fieldsFor(r))))
      }
      const items = rows.filter(r=>!inFlight(r)).concat(pending).map(serialize)
      if (action === 'transfer') {
        const sessions = rows.filter(inFlight).map(portable)
        if (!sessions.length) return toast('盲測狀態已變更，請重開紀錄。')
        return downloadHands('riverlab-weight-v3.json',items,{
          format:'riverlab-weight',schemaVersion:3,model:'river-lessons-3',total:items.length,
          pending:pending.length,complete:true,excludedActive:false,activeCount:sessions.length,sessions,
        })
      }
      if (action === 'backup') {
        if (!items.length) return toast('還沒有可備份的短課作答。')
        const mixed = rows.some(isRange) || pending.some(isRange)
        const version = mixed ? 2 : 1
        return downloadHands('riverlab-weight-v'+version+'.json', items, {
          format:'riverlab-weight', schemaVersion:version, model:mixed ? 'river-lessons-2' : 'river-weight-1', total:items.length,
          pending:pending.length, complete:true, excludedActive:rows.some(inFlight),
        })
      }
      return downloadHands('riverlab-weight.json', items)
    }
    if (modal.open && $('#weightRound')) {
      const [op, index] = action.split('-')
      if (op === 'back') {
        current = null
        $('#weightRound').innerHTML = ''
        return
      }
      if (op === 'all' || op === 'miss' || op === 'exams' || op === 'ranges' || /^days(7|30)(_(first|retry|exam)_[0-9.]+)?$/.test(op)) return history(op, Number(index) || 0)
      if ((op === 'report' || op === 'following') && current?.row?.quiz) {
        const item = current.row, target = $('#weightRound')
        const raw = await answerJournal(dbName)
        if (!modal.open || target !== $('#weightRound') || item !== current?.row) return
        const rows = raw.filter(r => r.quiz === item.quiz).sort((a,b) => a.step-b.step)
        if (rows.length !== 5) return toast('這組盲測已變更，請重開紀錄。')
        if (op === 'report' || item.step === 4) return showReport(rows,raw)
        journal = rows
        return command('open-' + (item.step + 1))
      }
      if (op === 'target' && suggested && !current) {
        current = newDeal(suggested)
        return render()
      }
      if (op === 'open' && journal[index]) {
        const row = journal[index]
        const { hole, board, before, call, weight } = row
        const hand = {hole, board, before, call}
        current = isRange(row) ? { ...RangeLesson.make(hand,row), retry:row.retry } :
          question(hand, row.source, row.retry, weight)
        current.row = row
        if (row.interval) current.state = reviewLinks?.get(row.id)
        current.review = true
        return render()
      }
    }
    if (action === 'range') {
      show('短課 · 範圍差異', '<div id="weightRound"></div>')
      current = newComparison()
    } else if (action === 'start') {
      show('短課 · 權重與跟棄', '<div id="weightRound"></div>')
      current = newDeal()
    } else if (!modal.open || !$('#weightRound')) return
    else if (action === 'compare' && spot) {
      current = RangeLesson.make(spot)
    } else if (action === 'table' && spot) {
      const lab = $('.weightLab')
      if (lab) lab.open = false
      current = question(spot, 'table')
    } else if ((!current || current.row) && action === 'next') current = newDeal()
    else if (!current) return
    else if (current.a) {
      const { row, hand } = current
      if (row && action === 'rangeNext') {
        const next = newComparison(hand)
        if (!next) return toast('找不到新題，請再試一次。')
        current = next
      } else if (row && action === 'rangeRetry') current = RangeLesson.make(hand,row)
      else if (!row && action.startsWith('pick-')) {
        const result = RangeLesson.record(current,action.slice(5))
        if (!result) return
        if (current.state) return answerDue(current,result)
        current.row = { ...result, id:uid(), ...dateFields(Date.now()) }
        queue.push(current.row)
        render()
        return flush()
      } else return
    } else if (current.row && ['retry','other'].includes(action)) {
      const { hand, source, options, weight, row } = current
      current = question(hand, source, true, action === 'retry' ? weight : options.find(w => w !== weight))
      current.parent = row.parent || row.id || 'legacy-' + row.at
    } else if (!current.row && ['call','fold','tie'].includes(action)) {
      const { hand, source, retry, weight, result } = current
      const { ev, equity, threshold, crossing } = result
      current.row = { ...hand, source, retry, weight, choice: action, id:uid(), ...dateFields(Date.now()),
        ...(retry && { parent:current.parent }),
        model: 'river-weight-1', version: riverlabVersion, status: 'unscored',
        ev, equity, threshold, crossing, expected: ev === 0 ? 'tie' : ev > 0 ? 'call' : 'fold' }
      queue.push(current.row)
      render()
      return flush()
    } else return
    render()
  }
  return { command, rangePlan, prepare, question, notice, inspect, commit, undoPreview, previewFile, pending: () => queue.length }
})()
