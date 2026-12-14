// A lesson owns its question, not the ordinary trainer's pending hand.
// Keep one small cursor in localStorage. The street journals are the only
// source of answers, including after a crash between writes.
const Coach = (() => {
  const starters = {
    river: ['call', 0.5],
    turn: ['call', 0.75],
    flop: ['bet', 1],
    push: ['bet', 8],
  }
  const keys = Object.keys(starters)
  const trainer = street => streetTrainers[street]
  const journal = street => trainer(street).snapshot().rows
  const journals = () => Object.fromEntries(keys.map(k => [k, journal(k)]))
  const title = s => streetNames[s.street] + ' · ' +
    (s.role === 'call' ? 'BB 防守' : s.street === 'push' ? 'SB 進攻' : 'BTN 進攻') + ' · ' +
    (s.street === 'push' ? s.ratio + ' BB' : s.ratio * 100 + '% 底池')
  const starter = street => ({ street, role: starters[street][0], ratio: starters[street][1] })
  const fmt = (n, unit) => n == null ? '—' :
    (n > 0 && n < 0.01 ? '&lt;0.01' : String(+n.toFixed(2))) + unit
  const hand = (q) => (q.role === 'bet' ? q.btn : q.bb)[q.index]
    .map(c => `<span class="suit-${c[1]}">${c[0] === 'T' ? '10' : c[0]}${suits[c[1]]}</span>`).join(' ')
  const valid = s => {
    if (s.schema === 1 && s.ended === true) return true
    const b = s.baseline
    return s.schema === 1 && typeof s.id === 'string' && /^[a-z0-9]+-[a-z0-9]+$/.test(s.id) &&
      keys.includes(s.street) && Number.isInteger(s.index) && s.index >= 0 && s.index < 5 &&
      typeof s.blind === 'boolean' && typeof s.answered === 'boolean' &&
      trainer(s.street).validQuestion(s.q) && s.q.role === s.role && Drill.sizeOf(s.q) === s.ratio &&
      b && Number.isInteger(b.n) && b.n >= 0 && b.n <= 20 && Number.isInteger(b.clean) &&
      b.clean >= 0 && b.clean <= b.n && [b.loss, b.relative, b.delta].every(n => b.n ? Number.isFinite(n) : n === null)
  }
  const slot = progressSlot('riverlab-coach-1', '教練課程', valid)
  let lesson, ready = false, screen = 'home', selected = 0, issue = '', busy = false, ending = false
  let rows = []
  const complete = () => rows.length === 5 && !trainer(lesson.street).hasUnsaved()
  function cursor() {
    if (lesson === undefined) {
      lesson = slot.load()
      if (lesson?.ended) lesson = null
    }
    return lesson
  }
  function hiddenId(street) {
    const s = cursor()
    if (!s?.blind || s.street !== street) return null
    const t = trainer(street)
    if (!t.hasUnsaved() && t.allRows().filter(r => r.coachId === s.id).length === 5) return null
    return s.id
  }
  function canCommit(row) {
    return row.coachId === lesson?.id && row.coachIndex === lesson.index && slot.isCurrent()
  }
  async function load() {
    screen = 'home'
    ending = false
    if (ready) return
    await Promise.all(keys.map(k => trainer(k).load()))
    if (ready) return
    ready = true
    if (!cursor()) return
    rows = trainer(lesson.street).allRows().filter(r => r.coachId === lesson.id && r.mode === 'coach').reverse()
    const inconsistent = rows.length < lesson.index + Number(lesson.answered) ||
      rows.length > 5 || rows.some((r, i) => r.coachIndex !== i || r.retry ||
        r.q.role !== lesson.role || Drill.sizeOf(r.q) !== lesson.ratio || r.blind !== lesson.blind) ||
      (rows[lesson.index] && JSON.stringify(rows[lesson.index].q) !== JSON.stringify(lesson.q))
    if (inconsistent) issue = '課程和作答紀錄不一致，已暫停這組。請先確認原分頁和備份，再重新載入。'
    else if (rows.length > lesson.index) {
      // If the cursor write ran out of space, an intact answer sequence
      // still lets us resume at the last committed decision.
      lesson.index = rows.length - 1
      lesson.q = rows[lesson.index].q
      lesson.answered = true
    }
  }
  function current() {
    if (!slot.isCurrent()) issue = '課程已由其他分頁變更或無法讀取。請重新整理後再繼續。'
    if (issue) render()
    return !issue
  }
  function begin(spot, blind, source = null) {
    const { street, role, ratio } = spot
    const q = trainer(street).deal(role, ratio)
    lesson = {
      schema: 1, id: Date.now().toString(36) + '-' + Math.floor(Math.random() * 2 ** 48).toString(36),
      street, role, ratio, q, index: 0, answered: false, blind,
      baseline: CoachPlan.baseline(journals(), spot),
      ...(source && { source }),
    }
    rows = []
    screen = 'play'
    slot.write(lesson)
  }
  function queue() {
    const all = keys.map(street => ({ street, ...trainer(street).reviews() }))
    const pending = all.reduce((n, s) => n + s.pending, 0)
    const waiting = all.filter(s => s.due.length).sort((a, b) => a.next - b.next)
    const next = pending ? new Date(Math.min(...all.filter(s => s.pending).map(s => s.next))) : null
    const label = waiting.length ? '今天可複習 ' + waiting.reduce((n, s) => n + s.due.length, 0) + ' 手'
      : next ? '下次複習 ' + next.toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
        : '還沒有待複習的牌'
    return `<section class="coachQueue"><div><b>${label}</b>
      <p>有損失的牌會在 1 天後回來。通過後，隔 3 天、7 天再練。</p></div>
      <div class="coachActions">${waiting.map(s =>
        btn('coach.due:' + s.street, streetNames[s.street] + ' ' + s.due.length + ' 手 →', 'secondary')).join('')}</div></section>`
  }
  const spotKey = s => [s.street, s.role, s.ratio].join('-')
  const retest = (s, text) => btn('coach.retest:' + spotKey(s), text + ' →', 'secondary')
  const dayStamp = at => new Date(at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })
  function followUp(due) {
    if (!due.length) return ''
    const first = due[0]
    return `<section class="coachQueue coachDue">
      <div><div class="coachLabel">${icon('book', 16)} 隔日驗收 · ${due.length} 個情境</div>
        <b>${title(first)}</b>
        <p>${dayStamp(first.guided[0].at)} 練過這一課。換五手新牌，試試不看提示能記住多少。</p></div>
      ${retest(first, '開始驗收')}</section>`
  }
  // Use decisions that actually lost EV. Playing a mixed, equal-EV action
  // more often than its target is not evidence of a repeated mistake.
  function pattern(spot, sets) {
    const recent = sets.filter(r => r.n).slice(0, 3)
    if (recent.length < 2) return ''
    const total = recent.reduce((n, s) => n + s.n, 0)
    const repeated = [0, 1].filter(i => recent.filter(s => s.missed[i]).length >= 2)
    if (!repeated.length) return ''
    const misses = i => recent.reduce((n, s) => n + s.missed[i], 0)
    const choice = repeated.sort((i, j) => misses(j) - misses(i))[0]
    const action = trainer(spot.street).labels(spot)[choice]
    const drill = spot.role === 'call'
      ? choice ? '跟注前，先排除對手不會全下的牌，再算你的攤牌權益。'
        : '棄牌前，先用跟注金額除以跟注後總池，看看需要多少權益。'
      : spot.street === 'push'
        ? choice ? '先估大盲的跟注範圍，再看被跟注時能分回多少籌碼。' : '先算直接贏得盲注的價值，再評估被跟注的代價。'
        : choice ? '先估過牌能保留的價值，再算全下能多贏多少。' : '找找哪些較差的牌會跟注、較強的牌會棄牌。'
    return `<p class="coachFocus">最近 ${recent.length} 組盲測的 ${total} 手已評分決策中，有 ${misses(choice)} 手選了${action}而損失 EV。${drill}</p>`
  }
  function logColumn(name, sets) {
    const recent = sets.slice(0, 5)
    return `<div><strong>${name} · ${sets.length} 組</strong>${!recent.length ? '<p>尚未完成</p>' :
      `<table><thead><tr><th>日期</th><th>零損失 / 已評</th><th>平均損失</th></tr></thead>
      <tbody>${recent.map(s => `<tr><td>${dayStamp(s.at)}</td><td>${s.clean} / ${s.n}</td><td>${fmt(s.loss, ' BB')}</td></tr>`).join('')}</tbody></table>`}</div>`
  }
  function learningLog({ groups, due }) {
    if (!groups.length) return ''
    return `<section class="coachLog"><h2>學習紀錄</h2>
      <p>每種情境分開看最近五組。只列完整課程，重練和間隔複習不計入。</p>
      ${groups.map(g => `<details><summary>${title(g)}${due.includes(g) ? '<small>待驗收</small>' : ''}</summary>
        <div class="coachColumns">${logColumn('逐手練習', g.guided)}${logColumn('盲測', g.blind)}</div>
        ${pattern(g, g.blind)}
        ${retest(g, '同情境盲測')}</details>`).join('')}
    </section>`
  }
  function compareBlind() {
    const group = CoachPlan.timeline(journals()).groups.find(s => spotKey(s) === spotKey(lesson))
    const index = group?.blind.findIndex(s => s.id === lesson.id) ?? -1
    if (index < 0) return ''
    const series = group.blind.slice(index)
    const latest = series[0], previous = series.slice(1).find(s => s.n)
    const detail = s => s.n ? `已評 ${s.n} 手，零損失 ${s.clean} 手，平均損失 ${fmt(s.loss, ' BB')}` : '本組未評分'
    return `<section class="blindReview"><h2>盲測比較</h2>
      <p>這次　${detail(latest)}</p>
      <p>${previous ? dayStamp(previous.at) + ' 上一次　' + detail(previous) : '這個情境還沒有可對照的盲測成績。'}</p>
      ${pattern(group, series)}</section>`
  }
  // Lessons use existing spots and their verified histories, with no
  // separate completion flags that could drift from the local journals.
  const course = [
    ['river', '底池賠率', '底池 12 BB，對手全下 6 BB。你的跟注要贏多少才打平？',
      '跟注後共有 12 + 6 + 6 = 24 BB。門檻是 6 ÷ 24 = 25%。權益只有 20% 時，跟注 EV = 0.2 × 24 − 6 = −1.2 BB。別漏算自己的跟注。'],
    ['turn', '範圍與權益', '底池 12 BB，對手全下 9 BB。假設兩組合法對手牌的權益分別讓你拿到 10% 和 50%，可以跟嗎？',
      '門檻是 9 ÷ 30 = 30%。兩組等權時剛好打平。若第一組出現機率是第二組的三倍，權益只有 (3 × 10% + 50%) ÷ 4 = 20%。新題會依對手全下頻率加權。'],
    ['push', '阻擋牌', '你在小盲剩 8 BB，手持一張 A。對手能拿到的 AA 從幾組變成幾組？',
      '四張 A 選兩張有 4 × 3 ÷ 2 = 6 組，剩三張時只有 3 組。你也可能擋住會棄牌的 Ax。練習時只算題目列出的合法組合，不能只憑有 A 就推。'],
    ['flop', '半詐唬', '底池 10 BB，全下 10 BB。假設對手棄牌四成，被跟時你有 30% 權益。全下一定比過牌好嗎？',
      '全下 EV = 0.4 × 10 + 0.6 × (0.3 × 30 − 10) = 3.4 BB。若過牌到底對整體範圍有 40% 權益，過牌值 4 BB，反而高出 0.6 BB。'],
  ]
  function courseHistory(street, timeline) {
    const group = timeline.groups.find(g => spotKey(g) === spotKey(starter(street)))
    const completed = group?.guided.length || 0
    const ids = new Set(group ? [...group.guided, ...group.blind].map(s => s.id) : [])
    const miss = journal(street).findIndex(r => ids.has(r.coachId) && r.status !== 'unscored' && r.loss > 0)
    return { completed, miss, due: timeline.due.includes(group) }
  }
  function syllabus(timeline) {
    const progress = course.map(([street]) => courseHistory(street, timeline))
    const next = progress.findIndex(p => !p.completed)
    return `<section class="coachLog syllabus"><h2>循序短課 · ${progress.filter(p => p.completed).length} / 4</h2>
      <p>從第一課開始，或自選一課。先心算，再展開例題解法。各課完成一組逐手練習就會留下紀錄，隔天可用新題驗收。</p>
      ${course.map(([street, name, question, solution], i) => {
        const { completed, miss, due } = progress[i]
        return `<details ${i === next ? 'open' : ''}><summary>${i + 1}　${name}<small>${due ? '待驗收' : completed ? '練過 ' + completed + ' 組' : i === next ? '建議下一課' : streetNames[street]}</small></summary>
          <p>${question}</p><details class="example"><summary>看解法與反例</summary><p>${solution}</p></details>
          <p>${title(starter(street))}</p><div class="coachActions">
          ${btn('coach.start:' + street, '逐手練 5 手', 'primary')}
          ${btn('coach.blind:' + street, due ? '隔日驗收' : '盲測 5 手', 'secondary')}
          ${miss < 0 ? '' : btn('coach.miss:' + street, '回看最近失誤', 'secondary')}</div></details>`
      }).join('')}</section>`
  }
  function home() {
    const inProgress = lesson && !complete()
    const timeline = inProgress ? null : CoachPlan.timeline(journals())
    const plan = inProgress ? lesson : CoachPlan.suggest(journals())
    const focus = CoachPlan.focusFor(plan)
    return `<div class="coachHome">
      <section class="coachHero"><div>
        <div class="coachLabel">${icon('star', 17)} ${inProgress ? '繼續' + (lesson.blind ? '盲測' : '練習') + ' · 已答 ' + rows.length + ' / 5 手' : '今日建議 · 5 手'}</div>
        <h1>${title(plan)}</h1>
        ${inProgress ? '' : '<p>' + esc(plan.reason) + '</p>'}
        ${inProgress && lesson.blind ? '' : '<p class="coachFocus">' + esc(focus) + '</p>'}
        <div class="coachActions">${inProgress ? btn('coach.resume', '繼續這一組 →', 'primary') +
          (ending ? btn('coach.end', '保留紀錄並結束', 'secondary') + btn('coach.home', '取消', 'secondary') : btn('coach.stop', '結束這組', 'secondary'))
          : btn('coach.start', '開始練 5 手 →', 'primary') + btn('coach.blind', '盲測 5 手', 'secondary')}</div>
      </div></section>
      ${timeline ? `<section class="coachQueue" id="blindHome"><div><b>五桌河牌盲練</b>
        <p>用自己的牌練跟棄決策。只比較假設範圍，原牌不計 GTO 分數。</p></div>
        <div class="coachActions">${btn('blindLibrary', '挑選手牌', 'secondary')}${btn('blindHistory', '紀錄與複習', 'secondary')}</div></section>` : ''}
      ${timeline ? '<section class="coachQueue"><div><b>五桌翻前 · 我的頻率</b><p>從相同位置、深度和尺度的牌譜選題。只對照自訂格，GTO 未評分。</p></div>'+
        '<div class="coachActions">'+btn('mixCoach:blind','盲練頻率','primary')+btn('mixCoach:report','對照牌譜','secondary')+btn('mixCoach:history','作答紀錄','secondary')+'</div></section>' : ''}
      ${timeline ? '<section class="coachQueue"><div><b>錦標賽 · 跟注門檻</b><p>從完整賽與決賽練習的首答找出高估或低估的題目。</p></div>'+
        btn('six:archive-0-4-0','跨賽紀錄與重練','secondary')+'</section>' : ''}
      ${timeline ? followUp(timeline.due) : ''}
      ${complete() ? `<section class="coachLast"><span>上一組　${title(lesson)}</span>${btn('coach.resume', '查看回顧 →', 'secondary')}</section>` : ''}
      ${inProgress && lesson.blind ? '' : queue()}
      ${timeline ? syllabus(timeline) : ''}
      ${timeline ? learningLog(timeline) : ''}
      <details class="drHelp"><summary>教練怎麼選題？練習和盲測有什麼不同？</summary>
      <p>逐手練習會顯示答案和算式。盲測隱藏提示與評分，五手結束再一起回看。兩種模式的首答都會加入該街連練紀錄。</p>
      <p>只看近 30 天、同一街與位置、相同深度或尺度的最近 20 手已評分首答。至少 2 手有損失，按損失手數 ÷（樣本數 + 5）排序。最近 5 手都無損失就先換題。沒有反覆失誤時先補足 5 手，再試較少練的情境。</p>
      <p>隔日驗收以裝置當地日期計算。完整練完一組的隔天起，可用同情境新題自測。同日盲測會留下紀錄。完全未評分的盲測仍可重新驗收。跨日驗收和原牌複習分開安排。</p>
      <p>教練依本機紀錄與單挑模型選題，雙方各 6 組起手牌，動作受限。EV 是期望值，BB 是大盲。結果只適用於本題，無法代表多人實戰。紀錄留在這個瀏覽器，清除網站資料前可在連續練牌的「全部紀錄」備份。</p></details>
    </div>`
  }
  function play() {
    const review = screen === 'review'
    const index = review ? selected : lesson.index
    const row = rows[index], q = row?.q || lesson.q
    const blind = !review && lesson.blind
    const steps = Array.from({ length: 5 }, (_, i) =>
      `<i class="${i === index ? 'here' : i < rows.length ? 'done' : ''}"></i>`).join('')
    const header = `<div class="coachBar"><strong>${review ? '回看' : blind ? '盲測' : '練習'} · ${index + 1} / 5</strong>
      <span aria-hidden="true">${steps}</span>${btn(review ? 'coach.report' : 'coach.home', review ? '回到回顧' : '稍後繼續', 'secondary')}</div>`
    let next = btn('coach.next', busy ? '紀錄中…' : index === 4 ? '看本組回顧 →' : '下一手 →', 'primary', '',
      busy || trainer(lesson.street).hasUnsaved() ? 'disabled' : '')
    if (review) next = btn('coach.report', '回到回顧', 'secondary') +
      (row.status === 'unscored' ? '' : btn('coach.retry:' + index, '重練這手', 'primary'))
    return trainer(lesson.street).table({ q, row, index, blind, header, next })
  }
  function sourceNote() {
    const s = lesson.source
    if (!s || lesson.street !== 'river' || lesson.role !== 'call' || s.ratio !== lesson.ratio ||
        ![0, 1].includes(s.range) || !Number.isFinite(s.callEV)) return ''
    return `<section class="coachQueue"><div><b>原牌試算 · GTO 未評分</b>
      <p>${s.fromHistory ? '以最近一次同類失誤為例，' : ''}你選了${s.choice === 'call' ? '跟注' : '棄牌'}。假設 ${riverRanges[s.range].join('、')} 等權，跟注 EV ${fmt(s.callEV, ' BB')}，棄牌 EV 0。</p>
      <p>新題沿用 BB 對 BTN 和 ${lesson.ratio * 100}% 底池，改用 river-lp-1 的全下範圍。下方只比較模型新題，不把原牌算進成績。</p></div></section>`
  }
  function report() {
    const stats = CoachPlan.score(rows), prior = lesson.baseline
    const graded = rows.filter(r => StreetComparison.eligible(r, lesson.street, null, Date.now()))
    const worst = graded.filter(r => r.loss > 0).sort((a, b) => b.loss - a.loss)[0]
    const note = worst && DecisionCoach.explain(worst)
    const metric = (label, a, b) => `<div><span>${label}</span><b>${a}</b><span>${b}</span></div>`
    const columns = [
      metric('已評分首答', '本組 ' + stats.n + ' 手', '先前 ' + prior.n + ' 手'),
      metric('零損失', stats.clean + ' 手', prior.n ? prior.clean + ' 手' : '—'),
      metric('平均損失', fmt(stats.loss, ' BB'), fmt(prior.loss, ' BB')),
      metric('損失占原底池', fmt(stats.relative, '%'), fmt(prior.relative, '%')),
      metric((lesson.role === 'call' ? '跟注' : '全下') + '偏差', fmt(stats.delta, ' 點'), fmt(prior.delta, ' 點')),
    ]
    const focus = worst ? '先看第 ' + (worst.coachIndex + 1) + ' 手' : stats.n === 5
      ? '五手都選到最高期望值的動作' : stats.n ? '已評分的手牌都沒有損失' : '這組沒有可用的評分'
    return `<div class="coachReport">
      <div class="coachLast"><h1>本組回顧</h1>${btn('coach.home', '我的教練', 'secondary')}</div>
      <p>${title(lesson)}　·　${lesson.blind ? '盲測' : '逐手練習'}</p>
      ${sourceNote()}
      <div class="coachSplit"><section>
        <h2>${focus}</h2>
        ${worst ? `<p>${hand(worst.q)}　${trainer(lesson.street).labels(worst.q)[worst.choice]}，這手損失 ${fmt(worst.loss, ' BB')}。</p>` : ''}
        <p>${note ? esc(note.reason) + '</p><p class="coachFocus">' + esc(note.cue) : stats.n ? esc(CoachPlan.focusFor(lesson)) : '已留下作答，未評分的決策不計入比較。'}</p>
        ${worst ? btn('coach.retry:' + worst.coachIndex, '重練第 ' + (worst.coachIndex + 1) + ' 手', 'primary') : ''}
      </section>
      <section class="coachStats">${columns.join('')}
        <small>對照開課前 30 天同情境最多 20 手。偏差為動作頻率減均衡頻率的百分點。五手樣本小，尚不足以判定長期進步。</small>
      </section></div>
      ${lesson.blind ? compareBlind() : ''}
      <h2>逐手回看</h2><section class="coachRows">${rows.map((r, i) =>
        btn('coach.open:' + i, `<span>${i + 1}</span><b>${hand(r.q)}</b><span>${trainer(lesson.street).labels(r.q)[r.choice]}</span>
        <span class="${r.loss > 0 ? 'red' : r.loss === 0 ? 'green' : ''}">${r.status === 'unscored' ? '未評分' : r.loss ? '損失 ' + fmt(r.loss, ' BB') : '零損失'}</span>${icon('chev', 15)}`)
      ).join('')}</section>
      <div class="coachActions">${btn('coach.test', '同情境盲測', worst ? 'secondary' : 'primary')}${btn('coach.again', '再練 5 手', 'secondary')}${btn('coach.home', '看下個建議 →', 'secondary')}</div>
    </div>`
  }
  function view() {
    if (!ready) return '<p>讀取四街紀錄…</p>'
    const notices = keys.map(k => {
      const t = trainer(k)
      const warning = t.hasUnsaved() && !t.isSaving() ? '作答尚未寫入，離開前請補存或備份。' : t.snapshot().warning
      if (!warning) return ''
      return `<div class="coachNotice" role="alert">${streetNames[k]} · ${esc(warning)}${t.hasUnsaved() ?
        btn('coach.flush:' + k, '重新儲存', 'secondary') + btn('coach.backup', '備份四街', 'secondary') : ''}</div>`
    }).join('')
    const problem = [issue, slot.warning].filter(Boolean).join(' ')
    return `<section class="dr coachPage">${problem ? '<p role="alert" class="coachNotice">' + esc(problem) + '</p>' : ''}${notices}
      ${issue ? btn('coach.backup', '備份可讀紀錄', 'secondary') +
        (slot.isCurrent() ? btn('coach.discard', '保留已存作答並結束這組', 'secondary') : '') : screen === 'home' ? home() : screen === 'report' ? report() : play()}</section>`
  }
  async function practice(street, index) {
    if (!keys.includes(street)) return
    const t = trainer(street)
    if (t.snapshot().busy) return toast('請先回到' + streetNames[street] + '連練，結束原本的複習或回看。')
    if (index == null && !t.reviews().due.length) return
    const row = index == null ? null : rows[index]
    if (index != null && (!row || row.status === 'unscored')) return
    await dispatch('street:' + street)
    if (page !== 'drill' || Trainer !== t) return
    if (row) {
      // Re-reading a merged journal produces fresh objects for the same lesson.
      const record = journal(street).findIndex(r => r.coachId === row.coachId && r.coachIndex === row.coachIndex)
      if (record < 0) return toast('目前紀錄找不到這手，請重新整理後再試。')
      await t.command('open', String(record))
      if (page === 'drill' && Trainer === t) await t.command('retry')
    } else {
      await t.command('progress')
      if (page === 'drill' && Trainer === t) await t.command('due')
    }
  }
  async function command(k, arg) {
    if (page !== 'coach' || !ready || busy || backingUp) return
    const t = lesson && trainer(lesson.street)
    if (k === 'backup') {
      await backupDrills()
      if (page === 'coach') {
        render()
        toast(backupNote)
      }
      return
    }
    if (k === 'flush') {
      const target = keys.includes(arg) ? trainer(arg) : t
      if ((arg && !keys.includes(arg)) || !target || !target.hasUnsaved() || target.isSaving()) return
      busy = true
      try { await target.flush() } finally { busy = false }
      if (target === t && rows[lesson.index] && !target.hasUnsaved()) {
        lesson.answered = true
        slot.write(lesson)
      }
      if (page === 'coach') render()
      return
    }
    if (issue && k !== 'discard') return
    if (k === 'home') {
      screen = 'home'
      ending = false
    } else if (k === 'due' && screen === 'home') return practice(arg)
    else if (k === 'resume' && lesson && screen === 'home') screen = complete() ? 'report' : 'play'
    else if (k === 'open' && screen === 'report' && /^[0-4]$/.test(arg)) {
      selected = +arg
      screen = 'review'
    } else if (k === 'report' && screen === 'review') screen = 'report'
    else if (k === 'retry' && ['report', 'review'].includes(screen) && /^[0-4]$/.test(arg)) return practice(lesson.street, +arg)
    else if (k === 'stop' && screen === 'home' && lesson && !complete()) ending = true
    else if ((k === 'end' && screen === 'home' && ending && current()) ||
      (k === 'discard' && issue && slot.isCurrent())) {
      if (!t || t.hasUnsaved() || !slot.write({ schema: 1, ended: true })) return render()
      lesson = null
      rows = []
      ending = false
      issue = ''
      t.revealRows()
    } else if (k === 'miss' && screen === 'home' && (!lesson || complete()) && keys.includes(arg)) {
      const target = trainer(arg)
      const { miss } = courseHistory(arg, CoachPlan.timeline(journals()))
      if (miss < 0) return
      if (target.snapshot().busy) return toast('請先結束該街的複習或回看。')
      const row = journal(arg)[miss]
      await dispatch('street:' + arg)
      if (page === 'drill' && Trainer === target && journal(arg).includes(row)) {
        await target.command('history')
        await target.command('open', String(journal(arg).indexOf(row)))
      }
      return
    } else if (k === 'paired' && screen === 'home') {
      if (!arg || ![0.5, 0.75, 1, 1.5].includes(arg.ratio) || !Number.isFinite(arg.callEV) ||
          ![0, 1].includes(arg.range) || !['call', 'fold'].includes(arg.choice) || !current()) return
      if (lesson && !complete()) return toast('已保留未完成的課程。請先完成或結束這組，再從原牌開課。')
      if (riverTrainer.isSaving() || riverTrainer.hasUnsaved()) return toast('請先儲存河牌作答。')
      begin({ street: 'river', role: 'call', ratio: arg.ratio }, arg.blind === true, arg)
    } else if (k === 'retest' && screen === 'home' && (!lesson || complete())) {
      const spot = CoachPlan.timeline(journals()).groups.find(s => spotKey(s) === arg)
      if (!spot || !current() || trainer(spot.street).isSaving() || trainer(spot.street).hasUnsaved()) return
      begin(spot, true)
    } else if (['start', 'blind'].includes(k) && screen === 'home' && (!lesson || complete())) {
      if (arg !== undefined && !keys.includes(arg)) return
      const spot = arg ? starter(arg) : CoachPlan.suggest(journals())
      if (!current() || trainer(spot.street).isSaving() || trainer(spot.street).hasUnsaved()) return
      begin(spot, k === 'blind')
    } else if (['again', 'test'].includes(k) && screen === 'report') {
      if (!current() || t.hasUnsaved()) return
      begin(lesson, k === 'test')
    } else if (k === 'answer' && screen === 'play' && ['0', '1'].includes(arg)) {
      if (rows.length !== lesson.index || t.isSaving() || t.hasUnsaved() || !current()) return
      const row = { ...t.grade(lesson.q, +arg), retry: false, mode: 'coach',
        coachId: lesson.id, coachIndex: lesson.index, blind: lesson.blind }
      // Mark this attempt before yielding to IndexedDB so a second open
      // lesson in another tab can detect the changed cursor immediately.
      lesson.attempt = Date.now().toString(36) + Math.random().toString(36)
      slot.write(lesson)
      if (!current()) return
      rows.push(row)
      busy = true
      try {
        const pending = t.storeAnswer(row)
        clickTone()
        render()
        await pending
      } finally { busy = false }
      if (!t.hasUnsaved()) {
        lesson.answered = true
        slot.write(lesson)
      }
      if (page !== 'coach') return
      render()
      document.querySelector('.drFeedback, .drQuestion')?.scrollIntoView?.({ block: 'nearest' })
      return
    } else if (k === 'next' && screen === 'play' && rows[lesson.index]) {
      if (t.hasUnsaved() || !current()) return
      if (complete()) screen = 'report'
      else {
        lesson.q = t.deal(lesson.role, lesson.ratio)
        lesson.index++
        lesson.answered = false
        delete lesson.attempt
        slot.write(lesson)
      }
    } else return
    render()
    window.scrollTo(0, 0)
  }
  return { load, view, command, hiddenId, canCommit }
})()
