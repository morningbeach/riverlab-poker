// Append-only, separate from the general-practice journal.
function createTrainer(Drill, street) {
  const pre = street === 'push', flop = street === 'flop'
  const runout = flop || street === 'turn'
  const nextCard = flop ? '轉牌' : '河牌'
  const dbName = pre ? 'riverlab-push' : runout ? 'riverlab-' + street : 'riverlab-drill'
  const scale = (v) => pre ? v + ' BB' : pc(v) + ' 底池'
  const scaleButton = (v) => v ? (pre ? scale(v) : pc(v)) : (pre ? '全部深度' : '全部尺度')
  const attacker = pre ? 'SB' : 'BTN'
  const axis = pre ? '深度' : '尺度'
  const scored = r => r.status !== 'unscored'
  let q,
    answer,
    review,
    loaded = false,
    pending,
    mode = 'mix',
    tab = 'train',
    filter = 'all',
    offset = 0,
    rows = [],
    allRows = [],
    warning = '',
    saving = false,
    showRivers = false,
    auto = false,
    delay = 3,
    timer
  const sizes = pre ? Drill.depths : [0.5, 0.75, 1, 1.5]
  const speeds = [1, 3, 5]
  const labels = (q) => (q.role === 'bet' ? [pre ? '棄牌' : '過牌', '全下'] : ['棄牌', '跟注'])
  const hole = (q) => (q.role === 'bet' ? q.btn : q.bb)[q.index]
  const pc = (n) => +(n * 100).toFixed(1) + '%'
  const fmt = (n) =>
    Math.abs(n) < 1e-7
      ? '0'
      : Math.abs(n) < 0.01
        ? (n < 0 ? '−' : '') + '<0.01'
        : String(+n.toFixed(2))
  const role = (q) => (q.role === 'bet' ? attacker + ' 進攻' : 'BB 防守')
  const stamp = (n) =>
    new Date(n).toLocaleString('zh-TW', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  const unsaved = []
  let writeFailed = false
  // String keys enforce one committed answer per lesson question in the
  // existing auto-increment store. IndexedDB sorts them after numeric keys,
  // so combine the two key types in time order before presenting the log.
  function restoreRows(valid) {
    const ordered = valid.reverse()
    if (ordered.some(r => r.mode === 'coach')) ordered.sort((a, b) =>
      b.at - a.at || (a.coachId && a.coachId === b.coachId ? b.coachIndex - a.coachIndex : 0))
    return pre ? ordered : ordered.map(Drill.restore)
  }
  function revealRows() {
    const hidden = Coach.hiddenId(street)
    rows = hidden ? allRows.filter(r => r.coachId !== hidden) : allRows
  }
  async function flush() {
    saving = true
    try {
      while (unsaved.length) {
        if (unsaved[0].mode === 'coach' && !Coach.canCommit(unsaved[0])) throw Error('stale lesson')
        await data(unsaved[0])
        unsaved.shift()
      }
      writeFailed = false
    } catch {
      writeFailed = true
      pause()
    } finally {
      saving = false
      revealRows()
    }
  }
  function storeAnswer(row) {
    allRows.unshift(row)
    unsaved.push(row)
    revealRows()
    return flush()
  }
  const originals = () => answerJournal(dbName, null, true)
  const data = async (row, preview) => {
    const result = await answerJournal(dbName, row, preview)
    if (row) return result
    try {
      return Restore.combine(street, result, await Restore.state())
    } catch (error) {
      if (preview || loaded || backingUp) throw error
      warning = '匯入批次讀取失敗，目前僅顯示本機原始作答。'
      return result
    }
  }
  async function load() {
    if (loaded) return
    if (!pending)
      pending = (async () => {
        q = Drill.deal(mode)
        try {
          const all = await data()
          allRows = restoreRows(all.filter(Drill.valid))
          revealRows()
          if (allRows.length !== all.length) warning = '部分紀錄格式不符，已保留原始資料並略過顯示。'
        } catch {
          warning = '無法讀取舊紀錄。請在離開前匯出本頁紀錄。'
        }
        loaded = true
      })()
    await pending
  }
  // Read each database afresh, including streets not yet visited and writes
  // from other tabs. An aborted add is never present in the committed list.
  async function backupStreet() {
    let items, skipped = 0, readStatus = 'ok'
    try {
      const saved = await data()
      const valid = saved.filter(Drill.valid)
      skipped = saved.length - valid.length
      items = unsaved.slice().reverse().concat(restoreRows(valid))
      if (skipped) readStatus = 'skipped'
    } catch {
      // allRows already contains each unsaved answer. Never prepend them twice.
      items = allRows.slice()
      readStatus = loaded ? 'memory-only' : 'unavailable'
    }
    return {
      model: street + '-lp-1', readStatus, skipped, count: items.length,
      pending: unsaved.length, unscored: items.filter(r => !scored(r)).length,
      rows: items,
    }
  }
  function pause() {
    clearTimeout(timer)
    auto = false
  }
  function schedule() {
    clearTimeout(timer)
    if (auto && Trainer === instance && answer && !review && !dueItem && !saving && page === 'drill' && tab === 'train')
      timer = setTimeout(() => {
        if (document.hidden || modal.open) {
          pause()
          render()
          return
        }
        if (Trainer === instance && page === 'drill' && auto) command('next')
      }, delay * 1000)
  }
  function mini(h) {
    return h
      .map((c) => `<span class="suit-${c[1]}">${c[0] === 'T' ? '10' : c[0]}${suits[c[1]]}</span>`)
      .join(' ')
  }
  function ranges(q, r) {
    return ['btn', 'bb']
      .map((seat, i) => {
        const mine = (q.role === 'bet') === !i
        return `<div class="drRange"><strong>${i ? 'BB' : attacker} ${mine ? '· 你' : ''}</strong><small>${r ? (i ? '跟注' : '全下') + '頻率' : '起始範圍'}</small>
    <div>${q[seat].map((h, k) => `<span class="${mine && q.index === k ? 'mine' : ''}">${mini(h)}${r ? `<small>${i && !r.defend[k] ? '未到達' : pc((i ? r.y : r.x)[k])}</small>` : ''}</span>`).join('')}</div></div>`
      })
      .join('')
  }
  function alertMessage() {
    const recovery = writeFailed
      ? `<p role="alert" class="red">寫入失敗，${unsaved.length} 手只保留在本頁。離開前請補存或匯出。</p>
        ${btn('dr.flush', saving ? '補存中…' : '重新儲存', 'secondary', '', saving ? 'disabled' : '')}
        ${btn('dr.export', '匯出本街紀錄', 'secondary')}`
      : ''
    const blind = rows.length !== allRows.length ? '<p>進行中的盲測暫時隱藏，結束後再顯示評分。四街備份仍保留原始作答。</p>' : ''
    return recovery + blind + (warning ? `<p role="alert" class="red">${warning}</p>` : '')
  }
  function riverBreakdown(q) {
    const toggle = btn('dr.rivers', (showRivers ? '▾ ' : '▸ ') + ('哪張' + nextCard + '對我有利？'),
      'riverToggle', '', 'aria-expanded="' + showRivers + '"')
    if (!showRivers) return '<div class="turnRivers">' + toggle + '</div>'
    const values = Drill.riverBreakdown(q)
    if (!values.length) return ''
    const heading = q.role === 'bet' ? '過牌後，對上大盲的起始範圍' : '跟注後，對上莊位的全下範圍'
    return `<div class="turnRivers">${toggle}
      <p>${heading}。每個點數合併所有可發花色，已排除雙方底牌。平手計一半。</p>
      <div class="runoutGrid">${values.slice().sort((a, b) => (b.equity ?? -1) - (a.equity ?? -1)).map(v =>
        `<div><b>${v.rank === 'T' ? '10' : v.rank}</b><span>${v.equity == null ? '—' : pc(v.equity)}</span><small>${pc(v.probability)}</small></div>`
      ).join('')}</div>
      <p>上排是攤牌權益，下排是${nextCard}出現機率${flop ? "，權益已計入所有可能的河牌" : ""}。按權益由高到低排列。</p>
    </div>`
  }
  function experiment(note, q) {
    const e = note.experiment
    if (!e) return ''
    const call = e.axis === 'equity'
    const axis = call ? '我的攤牌權益' : '對手棄牌率'
    const [first, second] = labels(q)
    return `<details class="coachReason coachExperiment">
      <summary>${call ? '權益不同，還要跟嗎？' : '對手更常棄牌，該全下嗎？'}</summary>
      <p>${call ? '保持底池和跟注金額不變，估算不同勝算下的跟注價值。' : '固定被跟注時的權益，只調整對手棄牌率。'}試算不更改評分。</p>
      <label>${axis}<input type="range" min="0" max="100" step="any" value="${e.base * 100}"
        data-first="${first}" data-second="${second}" data-values="${esc(JSON.stringify(e))}"></label>
      <output aria-live="polite">${esc(experimentText(e, e.base, first, second))}</output>
      <button type="button" data-original>回到原值 ${pc(e.base)}</button>
    </details>`
  }
  function feedback(row, solution, guided) {
    const notice = guided ? '' : alertMessage()
    if (!scored(row)) return `<div class="drFeedback">${notice}<strong>GTO 未評分</strong><p>這次決策沒有可用的均衡基準。已保留動作，不計入頻率與損失。</p></div>`
    const note = DecisionCoach.explain(row, solution)
    const { q, ev, loss, choice, freq, frequency } = row
    return `<div class="drFeedback">${notice}<div class="drLine"><strong class="${loss ? 'red' : 'green'}">${loss ? 'EV 損失 ' + fmt(loss) + ' BB' : '無 EV 損失'}</strong><small>所選動作頻率 ${pc(frequency)}</small></div>
  ${labels(q)
    .map(
      (label, i) =>
        `<div class="drResult"><b>${i === choice ? '✓ ' : ''}${label}</b><span><i style="width:${pc(i ? freq : 1 - freq)}"></i></span><b>${pc(i ? freq : 1 - freq)}</b><small>${fmt(ev[i])} BB</small></div>`,
    )
    .join('')}
  ${row.originalGrade ? '<p>舊紀錄已用 best5-v2 重新計算。</p>' : ''}
  ${note ? `<div class="coachTip"><strong>${esc(note.title)}</strong><p>${esc(note.reason)}</p><p>${esc(note.cue)}</p>
    <details class="coachReason"><summary>看計算過程</summary><ol>${note.steps.map(s => '<li>' + esc(s) + '</li>').join('')}</ol></details>${experiment(note, q)}</div>`
    : '<p>此結果只比較目前範圍和可選動作。</p>'}
  ${runout && !guided ? riverBreakdown(q) : ''}</div>`
  }
  function summary(set) {
    const total = set.length
    set = set.filter(scored)
    const n = set.length,
      avg = (f) => (n ? set.reduce((s, r) => s + f(r), 0) / n : 0)
    return `<div class="drMetrics"><div>${n === total ? '已練手數' : '已評分 / 全部'}<b>${n === total ? n : n + ' / ' + total}</b></div><div>有 EV 損失<b>${set.filter((r) => r.loss > 0).length}</b></div><div>每手平均損失<b>${n ? fmt(avg((r) => r.loss)) : '—'} <small>BB</small></b></div></div>`
  }
  // The guided lesson uses the same felt, actions, math and ranges, but
  // never takes over a pending ordinary drill, redo or spaced review.
  function table(lesson) {
    const row = lesson ? lesson.row : review || answer,
      t = lesson ? lesson.q : row?.q || q,
      reveal = row && !lesson?.blind ? row : null,
      solution = reveal && scored(reveal) ? Drill.analyze(t) : null,
      bet = t.role === 'bet'
    const sit = pre ? (bet ? '已下大盲 1 BB' : '全下至 ' + t.depth + ' BB')
      : bet ? '大盲已過牌' : '莊位全下 ' + t.bet + ' BB'
    const hand = pre ? hole(t).map(c => c[0]).join('') +
      (hole(t)[0][0] === hole(t)[1][0] ? '' : hole(t)[0][1] === hole(t)[1][1] ? 's' : 'o')
      : hands[category([...hole(t), ...t.board])]
    const cost = pre && !bet ? t.depth - 1 : t.bet
    const question = pre ? (bet ? '小盲要全下，還是棄牌？' : '面對小盲全下，你會跟注嗎？')
      : bet ? (flop ? '翻牌過牌到底，還是全下？' : runout ? '轉牌過牌到底，還是全下？' : '過牌攤牌，還是全下？') : '面對 ' + scale(t.bet / t.pot) + '全下，你會跟注嗎？'
    const hint = runout && bet ? '過牌就直接發' + (flop ? '轉牌與河牌' : '河牌') + '攤牌，雙方不再下注。'
      : bet ? '全下後對手只能跟注或棄牌。'
      : '跟注需要 ' + pc(cost / (pre ? 2 * t.depth : t.pot + 2 * t.bet)) + ' 的攤牌權益。'
    const setup = lesson ? lesson.header : `  <div class="drLine drSetup drModes">${redo ? '<strong>重練 ' + (redo.index + 1) + ' / ' + redo.items.length + '</strong>' : dueItem ? '<strong>間隔複習 · 第 ' + (dueItem.stage + 1) + ' 階段</strong>' : review ? btn('dr.back', '← 返回紀錄', 'secondary') : ['mix', 'bet', 'call', 'focus'].map((m, i) => btn('dr.mode:' + m, ['混合', '進攻', '防守', '弱點加練'][i], mode === m ? 'active' : '')).join('')}<div class="grow"></div>
  ${redo ? btn('dr.train', '返回原練習') : dueItem ? btn('dr.progress','返回趨勢') : review ? stamp(row.at) : btn('dr.auto', auto ? '自動下一手 ✓' : '自動下一手', auto ? 'active' : '')}</div>
  ${auto && !review && !dueItem ? `<div class="drSpeed" role="group" aria-label="作答後自動換牌時間">
    <span>結果停留時間</span>${speeds.map(n => btn('dr.speed:' + n, n + ' 秒', delay === n ? 'active' : '', '', 'aria-pressed="' + (delay === n) + '"')).join('')}
  </div>` : ''}
  ${redo ? redoStatus() : dueItem ? '' : focusInfo()}`
    return `<div class="drGrid"><section class="drDesk">
  ${setup}<div class="drFelt">
    <div class="drVillain"><i></i><i></i><span>${bet ? 'BB' : attacker} · ${sit}</span></div>
    <div class="drPot"><span aria-hidden="true"></span>底池 <strong>${t.pot + (bet ? 0 : t.bet)} BB</strong></div>
    ${pre ? `<div class="pushDepth"><small>起手有效籌碼</small><strong>${t.depth} BB</strong></div>
    <div class="drInfo">已付盲注 ${bet ? 0.5 : 1} BB　·　剩餘 ${cost} BB</div>`
    : `<div class="cards">${cards(t.board)}${flop ? '<span class="card empty turnPending" aria-label="待發轉牌">?</span>' : ''}${runout ? '<span class="card empty turnPending" aria-label="待發河牌">?</span>' : ''}</div>
    <div class="drInfo">下注前底池 ${t.pot} BB　·　有效籌碼 ${t.bet} BB</div>`}
    <div class="cards drHole">${cards(hole(t))}</div>
    <div class="drYou">${role(t)}　·　${hand}</div>
  </div>
  <div class="drMoves">${
    row
      ? lesson ? lesson.next : review
        ? (scored(review) ? btn('dr.retry', '重練這手', 'primary') : '') + btn('dr.back', '返回紀錄', 'secondary')
        : btn(
            'dr.next',
            saving ? '紀錄中…' : redo ? (redo.index + 1 < redo.items.length ? '下一手重練 →' : '返回原練習 →') : dueItem ? (Drill.reviews(rows).due.length ? '下一題複習 →' : '查看複習結果 →') : (auto ? delay + ' 秒後自動換牌' : '下一手') + '　→',
            'primary',
            '',
            '' + (saving ? 'disabled' : ''),
          )
      : labels(t)
          .map((label, i) =>
            btn(
              (lesson ? 'coach.answer:' : 'dr.answer:') + i,
              label + (i ? (pre && bet ? '至 ' + t.depth : ' ' + cost) + ' BB' : '') + '<kbd>' + (i + 1) + '</kbd>',
              i ? 'primary' : 'secondary',
            ),
          )
          .join('')
  }${!lesson && auto && answer && !saving && !review && !dueItem ? btn('dr.auto', '暫停', 'secondary drStop', '暫停自動換牌') : ''}</div>
  </section>
  <section class="drSide">
  ${lesson ? '' : summary(rows)}
  ${reveal ? feedback(row, solution, !!lesson) : row ? `<div class="drQuestion"><h3>已選擇${labels(t)[row.choice]}</h3><p>完成五手後一起看解析。</p></div>`
    : `<div class="drQuestion"><small>${lesson ? '第 ' + (lesson.index + 1) + ' / 5 手' : '第 ' + (rows.length + 1) + ' 手'}　/　${role(t)}</small><h3>${question}</h3><p>${lesson?.blind ? '盲測中，請自行判斷。五手後公布結果。' : hint + ' 作答後顯示 GTO 頻率和 EV。'}</p></div>`}
  <div class="drRanges">${ranges(t, solution)}<small>雙方各 6 組等權起手牌，排除撞牌。對手實際手牌未知。${pre ? '僅限推棄子局 · push-lp-1' : flop ? '翻牌過牌到底或全下 · flop-lp-1' : runout ? '轉牌過牌到底或全下 · turn-lp-1' : '河牌過牌或全下 · river-lp-1'}</small></div>
  </section></div>`
  }
  let sample = 'both', historySize = 0, lossesOnly = false
  function matches() {
    return rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => sample === 'both' || Boolean(r.retry) === (sample === 'retry'))
      .filter(({ r }) => filter === 'all' || r.q.role === filter)
      .filter(({ r }) => !historySize || Drill.sizeOf(r.q) === historySize)
      .filter(({ r }) => !lossesOnly || r.loss > 0)
  }
  function history() {
    const filtered = matches()
    const all = filtered.map((x) => x.r)
    const set = all.filter(scored)
    const mistakes = set.filter(r => !r.retry && r.loss > 0).length
    return `<div class="drLog">
   <div class="drLine drSetup">${['all', 'bet', 'call'].map((f, i) => btn('dr.filter:' + f, ['全部位置', '進攻', '防守'][i], filter === f ? 'active' : '')).join('')}<div class="grow"></div>
   ${btn('dr.filter:loss', '只看有損失', lossesOnly ? 'active' : '', '', 'aria-pressed="' + lossesOnly + '"')}</div>
   <div class="drLine drSetup">${[0,...sizes].map(v => btn('dr.size:' + v, scaleButton(v), historySize === v ? 'active' : '')).join('')}</div>
   <div class="drLine drSetup">${['both', 'first', 'retry'].map((f, i) => btn('dr.sample:' + f, ['所有作答', '只看首答', '只看重練'][i], sample === f ? 'active' : '')).join('')}</div>
   <div class="drLine drSetup drDownloads">
   ${btn('dr.export', '匯出全部 JSON', 'secondary', '', rows.length ? '' : 'disabled')}
   ${btn('dr.exportSet', '匯出篩選 ' + all.length + ' 手', 'secondary', '', all.length ? '' : 'disabled')}
   </div>
   <div class="drBackup">
     ${btn('dr.backup', backingUp ? '正在準備…' : '四街一鍵備份', 'secondary', '', backingUp ? 'disabled' : '')}
     ${btn('preview', '預覽備份', 'secondary')}
     ${btn('importHistory', '匯入紀錄', 'secondary')}
     <small role="status">${backupNote || '包含四街所有可讀作答與本頁待補存手牌，不受上方篩選影響。'}</small>
   </div>
   ${mistakes ? `<div class="drBatch">${btn('dr.batch', '連續重練 ' + mistakes + ' 手', 'primary')}
     <small>依目前篩選，從最近的首答失誤開始。重練不推進間隔複習。</small></div>` : ''}
   ${summary(all)}
   ${['bet', 'call']
     .map((side, i) => {
       const a = set.filter((r) => r.q.role === side)
       if (!a.length) return ''
       const avg = (k) => a.reduce((s, r) => s + r[k], 0) / a.length
       const diff = (avg('choice') - avg('freq')) * 100
       return `<p>${i ? '跟注' : '全下'} · ${a.length} 手　實際 ${pc(avg('choice'))}　GTO 平均 ${pc(avg('freq'))}　<b>${signed(+diff.toFixed(1))} 個百分點</b></p>`
     })
     .join('')}
   <small>篩選涵蓋所有日期和頁面。重練包含間隔複習。正負偏差可能互相抵銷，小樣本不代表長期傾向。</small>
   ${
     set.length
       ? `<details class="drBreakdown"><summary>${pre ? '各深度的偏離' : '各下注尺度的偏離'}</summary>
    ${['bet', 'call']
      .map((side) =>
        sizes
          .map((v) => {
            const group = set.filter((r) => r.q.role === side && Drill.sizeOf(r.q) === v)
            if (!group.length) return ''
            const n = group.length
            const bias = (group.reduce((s, r) => s + r.choice - r.freq, 0) * 100) / n
            const loss = group.reduce((s, r) => s + r.loss, 0) / n
            return `<div><b>${scale(v)} · ${side === 'bet' ? '全下' : '跟注'}</b><span>${n} 手</span><span>${signed(+bias.toFixed(1))} 百分點</span><span>損失 ${fmt(loss)} BB / 手</span></div>`
          })
          .join(''),
      )
      .join('')}
    </details>`
       : ''
   }
   <div class="drRows">${
     filtered
       .slice(offset, offset + 12)
       .map(
         ({ r, i }) =>
           `<button data-do="dr.open:${i}"><span>${mini(hole(r.q))}<small>${scale(Drill.sizeOf(r.q))}</small></span><span>${role(r.q)} · ${labels(r.q)[r.choice]}${r.reviewKey ? ' · 間隔複習' : r.retry ? ' · 重練' : r.mode === 'coach' ? (r.blind ? ' · 盲測' : ' · 教練') : ''}<small>${stamp(r.at)}</small></span><span>${scored(r) ? 'GTO ' + pc(r.frequency) : '未評分'}<small>所選動作</small></span><b class="${r.loss ? 'red' : 'green'}">${scored(r) ? fmt(r.loss) + ' BB' : '—'}<small>EV 損失</small></b>›</button>`,
       )
       .join('') || '<p>目前沒有符合的手牌。</p>'
   }</div>
   <div class="drLine">${btn('dr.prev', '上一頁', 'secondary', '', offset ? '' : 'disabled')}<div class="grow"></div>${offset / 12 + 1} / ${Math.max(1, Math.ceil(all.length / 12))}<div class="grow"></div>${btn('dr.more', '下一頁', 'secondary', '', offset + 12 < all.length ? '' : 'disabled')}</div></div>`
  }
  let period = 7, ratio = 0, selected = null, dueItem = null, suspended = null
  let showStreets = false, crossDays = 0
  function snapshot() {
    return {
      rows, busy: saving || redo || dueItem || review,
      warning: writeFailed ? unsaved.length + ' 手待補存，請回到該街處理。' : warning,
    }
  }
  function compareReports() {
    const journals = Object.fromEntries(Object.entries(streetTrainers).map(([id, t]) => [id, t.snapshot().rows]))
    return StreetComparison.summarize(journals, crossDays)
  }
  function compareStreets() {
    const toggle = btn('dr.compare', showStreets ? '收合四街弱點' : '比較四街弱點', 'secondary', '',
      'aria-expanded="' + showStreets + '"')
    if (!showStreets) return toggle
    return `${toggle}<div class="drWindows" role="group" aria-label="四街比較範圍">
      ${[0, 7, 30].map(d => btn('dr.window:' + d, d ? '近 ' + d + ' 天' : '最近 100 手',
        crossDays === d ? 'active' : '', '', 'aria-pressed="' + (crossDays === d) + '"')).join('')}</div>
      <p>各街只計已評分首答。每手損失除以下注前底池，取平均後顯示比例。下方列出各街累計比例最高的情境。翻前按 1.5 BB 計算，比例可能超過 100%。</p>
      <div class="drCross">${compareReports().map(({ street: id, n, loss, relative, spots }) => {
        const { warning, busy } = streetTrainers[id].snapshot()
        const spot = spots[0]?.totalRelative > 0 ? spots[0] : null
        const name = streetNames[id]
        const side = spot?.role === 'bet' ? (id === 'push' ? 'SB' : 'BTN') : 'BB'
        const size = spot && (id === 'push' ? spot.ratio + ' BB' : pc(spot.ratio))
        return `<section><strong>${name} · ${n} 手首答</strong>
          ${warning ? '<small>' + warning + '</small>' : ''}
          ${n ? `<span class="crossAverage">每手 ${fmt(loss)} BB · 底池 ${fmt(relative)}%</span>` : ''}
          ${spot ? `<b>${side} · ${size} · ${spot.n} 手${spot.n < 5 ? '（樣本少）' : ''}</b>
            <span>平均損失 ${fmt(spot.loss)} BB</span>
            <span>${side === 'BB' ? '跟注' : '全下'}率偏差 ${signed(+spot.delta.toFixed(1))} 百分點</span>
            ${busy ? '<small>請先返回該街完成複習或離開回看。</small>' : btn('dr.practice:' + id, '練' + name + ' ' + side + ' →', 'secondary')}`
            : '<span>' + (n ? '首答皆無 EV 損失' : '尚無已評分首答') + '</span>'}
        </section>`
      }).join('')}</div>`
  }
  function comparisons(now) {
    const sizeFilter = tab === 'pick' ? 0 : ratio
    const groups = Drill.scenarios(rows, period, now, sizeFilter)
    const stats = (label, m) => `<div><small>${label} · ${m.n} 手</small>
      <strong>${m.n ? fmt(m.loss) + ' BB' : '—'}</strong>
      <span>${m.n ? signed(+m.delta.toFixed(1)) + ' 百分點' : '—'}</span></div>`
    const spot = (side, size) => {
      const g = groups.find(x => x.role === side && x.ratio === size)
      const heading = role({role: side}) + ' · ' + scale(size)
      return `<div class="drSpot">
        <div class="drLine"><b>${scale(size)}</b><div class="grow"></div>
        ${g ? btn('dr.archive:' + side + '-' + size, '紀錄', 'drArchive', '紀錄 ' + heading + ' · 所有日期') : ''}
        ${btn('dr.target:' + side + '-' + size, '連練 →', 'secondary', '連練 ' + heading)}</div>
        ${g ? `<div class="drPeriods">${stats('本期', g.current)}${stats('前期', g.previous)}</div>
        <div class="drRetention"><span>初次複習通過 <b>${g.reviewed ? g.passed + ' / ' + g.reviewed : '—'}</b></span>
        <span>已到期 ${g.due} 手</span></div>` : ''}
      </div>`
    }
    return `<section class="drScenes" tabindex="-1">
      ${tab === 'pick' ? compareStreets() : ''}
      <h3>同類情境比較 · 近 ${period} 天</h3>
      <p>選一個位置與${pre ? '有效深度' : '全下尺度'}，連續練習新牌。</p>
      ${groups.length ? '<small>兩期各列首答手數、每手平均 EV 損失和動作頻率偏差。初次複習按第一次有效複習的日期計入，每手只算一次。到期數不限日期。無樣本顯示「—」。</small>' : '<small>完成首答後，這裡會顯示同類新題的損失、頻率偏差與初次複習通過手數。</small>'}
      <div class="drSceneGrid">${['bet', 'call'].map((side,i) =>
        `<section><h4>${i ? 'BB 防守 · 跟注率' : attacker + ' 進攻 · 全下率'}</h4>
        ${(sizeFilter ? [sizeFilter] : sizes).map(size => spot(side,size)).join('')}</section>`).join('')}</div>
    </section>`
  }
  function progress() {
    const now = Date.now()
    const { current, previous, days } = Drill.trend(rows, period, now, ratio)
    const queue = Drill.reviews(rows, now)
    const dateLabel = ({ date }) => {
      const d = new Date(date)
      return (d.getUTCMonth() + 1) + '/' + d.getUTCDate()
    }
    const lastPlayed = days.map((d) => d.n > 0).lastIndexOf(true)
    const index = selected ?? (lastPlayed < 0 ? days.length - 1 : lastPlayed)
    const focus = days[index]
    const peak = Math.max(...days.map((d) => d.loss || 0), 1e-7)
    const lossLabel = (d) => d.n ? fmt(d.loss) + ' BB' : '—'
    const note = (d) => d.n ? d.n + ' 手 · 平均損失 ' + lossLabel(d) : '當天未練習'
    const side = (role, label) => {
      const a = current[role], b = previous[role]
      const delta = (x) => x.n ? signed(+x.delta.toFixed(1)) + ' 個百分點' : '—'
      return `<section class="drStat">
        <div class="drLine"><h3>${label}</h3><div class="grow"></div><small>${a.n} 手</small></div>
        ${[['實際', a.actual], ['GTO', a.expected]].map(([name, value]) =>
          `<div class="drMeter"><span>${name}</span><i><b style="width:${pc(value || 0)}"></b></i><strong>${a.n ? pc(value) : '—'}</strong></div>`).join('')}
        <p>本期偏差 <b>${delta(a)}</b></p><small>前期 ${b.n} 手　${delta(b)}</small>
      </section>`
    }
    return `<section class="drProgress">
      <div class="drTrend">
        <div class="drLine"><h3>首答趨勢</h3><div class="grow"></div>
        ${[7,30].map(n => btn('dr.period:' + n, '近 ' + n + ' 天', period === n ? 'active' : '')).join('')}</div>
        <div class="drLine drRatios">${[0,...sizes].map(v => btn('dr.ratio:' + v, scaleButton(v), ratio === v ? 'active' : '')).join('')}</div>
        <div class="drCompare">${[current, previous].map((d,i) =>
          `<div><small>${i ? '前' : '近'} ${period} 天 · ${d.n} 手</small><strong>${lossLabel(d)}</strong>每手平均損失</div>`).join('')}</div>
        <div class="drDaily">${days.map((d,i) =>
          btn('dr.day:' + i, `<i style="height:${d.n ? Math.max(4,100*d.loss/peak) : 2}%"></i>`,
          (d.n ? 'played' : '') + (i===index ? ' picked' : ''), dateLabel(d) + ' ' + note(d))
        ).join('')}</div>
        <div class="drDates"><span>${dateLabel(days[0])}</span><span>今天</span></div>
        <div class="drInspect">
          ${btn('dr.day:' + (index - 1), '‹', '', '前一天', index ? '' : 'disabled')}
          <span aria-live="polite">${dateLabel(focus)}　${note(focus)}</span>
          ${btn('dr.day:' + (index + 1), '›', '', '後一天', index === days.length - 1 ? 'disabled' : '')}
        </div>
        <small>點選直條查看單日數據。首答含弱點加練與指定連練，排除原題重練與間隔複習。不同題型比例會影響比較。</small>
      </div>
      <div class="drStats">${side('bet',attacker + ' 全下率')}${side('call','BB 跟注率')}</div>
      <div class="drQueue">
        <div><h3>間隔複習</h3>
        <p>${queue.due.length ? '已到期 ' + queue.due.length + ' 手' : queue.next ? '下次複習 ' + stamp(queue.next) : '目前沒有待複習手牌'}　·　累計通過 ${queue.passed} / ${queue.attempts} 次</p>
        <small>所有${axis}共用。首答有損失的手牌隔一天再測，通過後再隔 3 天、7 天複習。失誤後從一天重新開始。</small></div>
        ${queue.due.length ? btn('dr.due','複習 ' + queue.due.length + ' 手','primary') : btn('dr.train','回到練牌','secondary')}
      </div>
      ${comparisons(now)}
    </section>`
  }
  // Freeze the selection before inserting new answers so pagination and
  // retries cannot change the set mid-run. Keep the unfinished deal intact.
  let redo = null
  function startRedo(items) {
    if (!items.length) return
    suspended = { q, answer, retry }
    redo = { items, index: 0, passed: 0, loss: 0 }
    review = null
    tab = 'train'
    retry = true
    q = items[0].q
    answer = null
  }
  function redoStatus() {
    const done = redo.index + Number(Boolean(answer))
    return `<div class="drFocus" role="status">已答 ${done} 手 · 零損失 ${redo.passed} 手 · 累計損失 ${fmt(redo.loss)} BB</div>`
  }
  function leaveRedo() {
    if (!redo) return
    ;({ q, answer, retry } = suspended)
    suspended = redo = null
  }
  function startDue() {
    pause()
    dueItem = Drill.reviews(rows).due[0] || null
    review = null
    if (!dueItem) {
      window.scrollTo(0, 0)
      tab = 'progress'
      return
    }
    suspended = { q, answer, retry }
    tab = 'train'
    retry = true
    answer = null
    q = Drill.remix(dueItem.q, dueItem.count)
    window.scrollTo(0, 0)
  }
  function leaveDue() {
    if (!dueItem) return
    dueItem = null
    ;({ q, answer, retry } = suspended)
    suspended = null
  }
  function view() {
    if (!loaded) return '<p>讀取練牌紀錄…</p>'
    return `<section class="dr"><div class="drHead"><div class="streetSwitch" role="group" aria-label="單挑連練模式">
      ${[['push', '翻前推棄'], ['flop', '翻牌連練'], ['turn', '轉牌連練'], ['river', '河牌連練']].map(([id, label]) =>
        btn('street:' + id, label, street === id ? 'active' : '', '', 'aria-pressed="' + (street === id) + '"')
      ).join('')}</div><div class="grow"></div>${btn('dr.train', '練牌', tab === 'train' ? 'active' : '')}${btn('dr.pick', '指定連練', tab === 'pick' ? 'active' : '')}${btn('dr.history', '全部紀錄', tab === 'history' ? 'active' : '')}${btn('dr.progress', '趨勢與複習', tab === 'progress' ? 'active' : '')}</div>
  ${(tab === 'train' && answer) || review ? '' : alertMessage()}
  ${tab === 'pick' ? comparisons(Date.now()) : tab === 'progress' ? progress() : tab === 'history' && !review ? history() : table()}
  <details class="drHelp"><summary>GTO 計算範圍與紀錄方式</summary>${pre ? `<p>push-lp-1 · 單挑翻前，無前注、無抽水。盲注 0.5 / 1 BB，莊位是小盲。SB 只能棄牌或全下，BB 面對全下只能棄牌或跟注。由 20 組指定手牌各抽 6 組，合法配對等權，題目出現率不代表實戰。這是限定範圍的均衡，不能套用到完整起手牌表。</p>
  <p>每個合法對局精確枚舉 1,712,304 個公共牌組合，平手各半。線性規劃求一組均衡，雙方最佳回應的增益總和不超過 10⁻⁸ BB。BB 跟注依 SB 推牌機率加權。兩個動作從當前決策計算，已付盲注不再扣除，棄牌 EV 為 0。</p>` : runout ? `<p>${flop ? 'flop-lp-1 · 單挑翻牌' : 'turn-lp-1 · 單挑轉牌'}，無抽水，大盲已過牌。莊位可以過牌到底或全下，大盲面對全下只能跟注或棄牌。之後不再下注。雙方各 6 組指定底牌，合法配對等權，${flop ? '每對排除 7 張已知牌後枚舉 45 張牌中的 990 種轉河組合' : '每對排除 8 張已知牌後逐張計算剩下的 44 張河牌'}，平手各半。</p><p>過牌以完整的相容範圍計算，跟注則依對方全下頻率加權。線性規劃求一組均衡，雙方最佳回應增益總和不超過下注前底池的 10⁻⁸。結果適用於本題指定的範圍、籌碼和動作。實戰若後續仍可下注，策略可能不同。</p>` : `<p>單挑河牌，大盲先過牌，莊位僅能過牌或全下。模型 river-lp-1 以線性規劃求一組均衡，要求雙方最佳回應的增益總和不超過下注前底池的 10⁻⁸。雙方起始範圍各 6 組，排除共用牌後每對組合等權。防守時依對手全下頻率重新加權。題目會抽取不同決策，不模擬實戰出現率。結果限於畫面上的範圍與動作，未涵蓋完整六人桌。舊版紀錄以 best5-v2 重算，原評分另存於匯出欄位 originalGrade。</p>`}
  <p>弱點加練只看最近 100 手新題。每手的 EV 損失除以下注前底池，再按位置和${axis}加總，優先練習合計最高的情境。每次換牌重新計算，原題重練不列入。這是選題依據，無法單獨判斷長期能力。</p>
  <p>間隔複習會一致替換花色，保留原牌的阻擋關係。選到零 EV 損失的動作就通過。未到達表示該手牌在此均衡中不會面對全下。趨勢依裝置當地日期計算，包含今天並與前一段相同天數比較。偏差是實際頻率減去同批題目的平均均衡頻率。</p>
  <p>EV 從當前決策計算，損失為最高 EV 減去所選 EV。翻前、翻牌、轉牌與河牌各自統計及匯出。每次作答獨立存於此瀏覽器，沒有 500 手上限。清除網站資料前請匯出。按 1、2 作答，空白鍵下一手。開啟自動下一手後可選擇結果停留 1、3 或 5 秒。切換頁面會暫停自動換牌。</p></details></section>`
  }
  let retry = false,
    target = null
  function newHand() {
    if (mode !== 'target') target = mode === 'focus' ? Drill.weakness(rows) : null
    q = target
      ? Drill.deal(target.role, Math.random, target.ratio)
      : Drill.deal(mode === 'focus' ? 'mix' : mode)
    answer = null
    retry = false
    clearTimeout(timer)
  }
  function focusInfo() {
    if (mode === 'target' && !review)
      return `<div class="drFocus drFixed"><strong>連練 · ${role(target)} · ${scale(target.ratio)}</strong>
      ${btn(target.from === 'pick' ? 'dr.pick' : 'dr.scenes', '回到比較')}</div>`
    if (mode !== 'focus' || review) return ''
    if (!target)
      return '<div class="drFocus">先從混合題開始，出現 EV 損失後會自動挑選加練情境。</div>'
    return `<div class="drFocus"><strong>${target.role === 'bet' ? attacker + ' 進攻' : 'BB 防守'} · ${scale(target.ratio)}</strong>　近 100 手首答中，這類有 ${target.n} 手，合計損失 ${fmt(target.loss)} BB。${target.n < 5 ? ' 樣本少，先做探索練習。' : ''}</div>`
  }
  async function command(k, arg) {
    if (page !== 'drill' || !loaded || saving) return
    if (backingUp) return
    if (k === 'backup' && tab === 'history' && !review) return backupDrills()
    if (k === 'window' && tab === 'pick' && showStreets && ['0', '7', '30'].includes(arg)) {
      crossDays = +arg
      render()
      return
    }
    if (k === 'flush') {
      if (!unsaved.length) return
      pause()
      const operation = flush()
      render()
      await operation
      if (Trainer === instance && page === 'drill') {
        render()
        if (!unsaved.length) toast('已補存所有待寫入紀錄')
      }
      return
    }
    if (k === 'compare' && tab === 'pick') {
      if (!showStreets) await Promise.all(Object.values(streetTrainers).map(t => t.load()))
      if (Trainer !== instance || page !== 'drill' || tab !== 'pick') return
      showStreets = !showStreets
      render()
      return
    }
    if (k === 'practice') {
      if (!showStreets || tab !== 'pick' || !Object.keys(streetTrainers).includes(arg)) return
      const destination = streetTrainers[arg]
      const spot = compareReports().find(r => r.street === arg).spots[0]
      if (!spot?.totalRelative || destination.snapshot().busy) return
      if (destination !== instance) await dispatch('street:' + arg)
      if (Trainer !== destination || page !== 'drill') return
      await destination.command('pick')
      if (Trainer === destination) await destination.command('target', spot.role + '-' + spot.ratio)
      return
    }
    if (k === 'pauseMath') {
      if (!auto) return
      pause()
      const toggle = document.querySelector('[data-do="dr.auto"]')
      const next = document.querySelector('[data-do="dr.next"]')
      if (toggle) {
        toggle.textContent = '自動下一手'
        toggle.classList?.toggle('active', false)
      }
      if (next) next.textContent = '下一手 →'
      document.querySelector('.drStop')?.remove?.()
      document.querySelector('.drSpeed')?.remove?.()
      return
    }
    if (k === 'rivers') {
      if (!runout || !(review || answer) || !scored(review || answer)) return
      pause()
      showRivers = !showRivers
      render()
      document.querySelector('.riverToggle')?.focus?.({ preventScroll: true })
      document.querySelector('.turnRivers')?.scrollIntoView?.({ block: 'nearest' })
      return
    }
    if (k === 'answer') {
      if (answer || review || tab !== 'train' || !['0', '1'].includes(arg)) return
      showRivers = false
      answer = { ...Drill.grade(q, +arg), retry, mode }
      if (!scored(answer)) pause()
      if (redo) {
        answer.mode = 'manual'
        answer.retryOf = redo.items[redo.index].at
        redo.passed += Number(answer.loss === 0)
        redo.loss += answer.loss
      }
      if (dueItem) {
        answer.mode = 'delayed'
        answer.reviewKey = dueItem.key
        answer.reviewStage = dueItem.stage + 1
      }
      const operation = storeAnswer(answer)
      clickTone()
      render()
      await operation
      if (page !== 'drill' || Trainer !== instance) return
      schedule()
    } else if (k === 'next') {
      if (!answer || review || tab !== 'train') return
      if (redo) {
        if (++redo.index === redo.items.length) {
          leaveRedo()
          if (answer) newHand()
        } else {
          q = redo.items[redo.index].q
          answer = null
        }
      } else if (dueItem) {
        leaveDue()
        startDue()
      } else newHand()
    } else if (k === 'auto') {
      if (tab !== 'train' || redo || dueItem || review) return
      auto = !auto
      schedule()
    } else if (k === 'speed') {
      if (!auto || redo || dueItem || review || tab !== 'train' || !speeds.includes(+arg) || delay === +arg) return
      delay = +arg
      schedule()
    } else if (k === 'target' || k === 'archive') {
      const [side, size, ...extra] = (arg || '').split('-')
      if (!['pick', 'progress'].includes(tab) || extra.length || !['bet', 'call'].includes(side) || !sizes.includes(+size)) return
      pause()
      if (k === 'archive') {
        filter = side
        historySize = +size
        lossesOnly = false
        sample = 'both'
        offset = 0
        tab = 'history'
      } else {
        const from = tab
        tab = 'train'
        if (mode !== 'target' || target.role !== side || target.ratio !== +size || answer) {
          mode = 'target'
          target = { role: side, ratio: +size, from }
          newHand()
        } else target.from = from
      }
      window.scrollTo(0, 0)
    } else if (k === 'mode') {
      if (mode === arg || redo || dueItem || review || tab !== 'train' || !['mix', 'bet', 'call', 'focus'].includes(arg)) return
      mode = arg
      newHand()
    } else if (k === 'export' || k === 'exportSet') {
      const subset = k === 'exportSet'
      const records = subset ? matches().map(x => x.r) : rows
      if (subset && !records.length) return
      const filename = (pre ? 'Riverlab-Push' : flop ? 'Riverlab-Flop' : runout ? 'Riverlab-Turn' : 'Riverlab-GTO') + (subset ? '-filtered' : '') + '.json'
      downloadDrill(records, filename)
      return
    } else {
      pause()
      if (k === 'due' && tab === 'progress') startDue()
      if (k === 'period' && [7, 30].includes(+arg)) {
        period = +arg
        selected = null
      }
      if (k === 'ratio' && [0, ...sizes].includes(+arg)) {
        ratio = +arg
        selected = null
      }
      if (k === 'day' && Number.isInteger(+arg) && +arg >= 0 && +arg < period) selected = +arg
      if (['history', 'train', 'pick', 'progress', 'scenes'].includes(k)) {
        leaveRedo()
        leaveDue()
        tab = k === 'scenes' ? 'progress' : k
        review = null
        offset = 0
      }
      if (k === 'open') {
        showRivers = false
        review = rows[+arg]
      }
      if (k === 'back') review = null
      if (k === 'retry' && review && scored(review)) startRedo([review])
      if (k === 'batch' && tab === 'history' && !review)
        startRedo(matches().map(({ r }) => r).filter(r => !r.retry && r.loss > 0))
      if (k === 'sample') {
        sample = arg
        offset = 0
      }
      if (k === 'size' && [0,...sizes].includes(+arg)) {
        historySize = +arg
        offset = 0
      }
      if (k === 'filter') {
        if (arg === 'loss') lossesOnly = !lossesOnly
        else filter = arg
        offset = 0
      }
      if (k === 'prev') offset = Math.max(0, offset - 12)
      if (k === 'more') offset += 12
      if (!['period', 'ratio', 'day'].includes(k)) window.scrollTo(0, 0)
    }
    render()
    if (k === 'answer') document.querySelector('.drFeedback')?.scrollIntoView?.({ block: 'nearest' })
    if (['next', 'target', 'mode', 'batch', 'retry', 'due'].includes(k) && tab === 'train') document.querySelector('.drMoves')?.scrollIntoView?.({ block: 'nearest' })
    if (k === 'day') document.querySelector('.drDaily .picked')?.focus?.({ preventScroll: true })
    if (k === 'scenes') {
      const scenes = document.querySelector('.drScenes')
      scenes?.focus?.({ preventScroll: true })
      scenes?.scrollIntoView?.({ block: 'start' })
    }
  }
  const instance = {
    validRow: Drill.valid, remix: Drill.remix, originals,
    async reload() {
      if (!loaded) return
      const saved = await data()
      allRows = restoreRows(saved.filter(Drill.valid))
      revealRows()
      offset = 0
    },
    readForPreview: async () => (await data(null, true)).filter(Drill.valid).concat(unsaved),
    load, view, command, pause, snapshot, backupStreet, isSaving: () => saving,
    hasUnsaved: () => unsaved.length > 0, storeAnswer, flush,
    table, labels, revealRows, allRows: () => allRows, reviews: () => Drill.reviews(rows),
    deal: (role, ratio) => Drill.deal(role, Math.random, ratio),
    grade: Drill.grade,
    validQuestion: q => Drill.valid({ q, at: 0, choice: 0, status: 'unscored', ev: null, loss: null }),
  }
  return instance
}
const riverlabVersion = '1.3.25'
const streetNames = { push: '翻前', flop: '翻牌', turn: '轉牌', river: '河牌' }
let backingUp = false, backupNote = ''
// Keep arbitrary storage metadata, account and general-table state out of
// all drill downloads. The same list covers the previous evaluator's grade.
const drillKeys = [
  'format', 'schemaVersion', 'appVersion', 'exportedAt', 'complete', 'total', 'streets',
  'push', 'flop', 'turn', 'river', 'readStatus', 'skipped', 'count', 'pending', 'unscored', 'rows',
  'q', 'model', 'role', 'pot', 'bet', 'btn', 'bb', 'index', 'board', 'depth', 'ids', 'shift',
  'choice', 'at', 'hero', 'action', 'position', 'street', 'blinds', 'additionalBB', 'boardsPerPair',
  'evaluator', 'status', 'freq', 'frequency', 'ev', 'loss', 'gap', 'deviationPP', 'originalGrade',
  'checkEquity', 'showdownEquity', 'foldEquity', 'retry', 'mode', 'retryOf', 'reviewKey', 'reviewStage', 'coachId', 'coachIndex', 'blind',
]
function downloadDrill(payload, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, drillKeys)], { type: 'application/json' }))
  a.download = filename
  try { a.click() } finally { setTimeout(() => URL.revokeObjectURL(a.href), 10000) }
}
async function backupDrills() {
  if (backingUp) return
  if (Object.values(streetTrainers).some(t => t.isSaving())) {
    backupNote = '正在寫入作答，請稍後再按一次。'
    render()
    return
  }
  backingUp = true
  backupNote = ''
  Trainer.pause()
  render()
  try {
    const streets = {}
    // Read sequentially to keep peak memory lower for long histories.
    for (const [id, trainer] of Object.entries(streetTrainers)) streets[id] = await trainer.backupStreet()
    const sum = key => Object.values(streets).reduce((n, s) => n + s[key], 0)
    const missing = Object.keys(streets).filter(id => streets[id].readStatus !== 'ok')
    const backup = {
      format: 'riverlab-drills', schemaVersion: 1, appVersion: riverlabVersion,
      exportedAt: new Date().toISOString(), complete: !missing.length,
      total: sum('count'), pending: sum('pending'), unscored: sum('unscored'), skipped: sum('skipped'), streets,
    }
    const date = backup.exportedAt.slice(0, 19).replace(/[-:]/g, '') + 'Z'
    downloadDrill(backup, 'Riverlab-Drills-' + date + (backup.complete ? '' : '-partial') + '.json')
    backupNote = (missing.length ? '部分備份，' + missing.map(id => streetNames[id]).join('、') + '讀取不完整。' : '') +
      '已請求下載 ' + backup.total + ' 手，含 ' + backup.pending + ' 手待補存、' + backup.unscored +
      ' 手未評分。請確認下載檔案。'
  } catch {
    backupNote = '無法建立四街備份。請先分街匯出，確認檔案後再離開。'
  } finally {
    backingUp = false
    if (page === 'drill') render()
  }
}
const riverTrainer = createTrainer(Drill, 'river')
const pushTrainer = createTrainer(Push, 'push')
const flopTrainer = createTrainer(Flop, 'flop')
const turnTrainer = createTrainer(Turn, 'turn')
const streetTrainers = { push: pushTrainer, flop: flopTrainer, turn: turnTrainer, river: riverTrainer }
let Trainer = riverTrainer
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    Trainer.pause()
    if (page === 'drill') render()
  }
})
// Counterfactuals only change this output, never the journal or solver.
function experimentText(e, x, first, second) {
  const result = DecisionCoach.simulate(e, x)
  if (!result) return '無法試算'
  const bb = n => Math.abs(n) < 1e-7 ? '0' : Math.abs(n) < 0.01 ? (n < 0 ? '−' : '') + '<0.01' : String(+n.toFixed(2))
  const { diff, active } = result
  const better = Math.abs(diff) < 1e-7 ? '兩者等值' : (diff > 0 ? second : first) + ' 多 ' + bb(Math.abs(diff)) + ' BB'
  return +(x * 100).toFixed(2) + '% 時，' + second + ' EV 為 ' + bb(active) + ' BB，' + better + '。'
}
function updateExperiment(input, reset = false) {
  const { values, first, second } = input.dataset
  const e = JSON.parse(values)
  if (reset) input.value = e.base * 100
  input.closest('.coachExperiment').querySelector('output').textContent =
    experimentText(e, reset ? e.base : +input.value / 100, first, second)
}
document.addEventListener('toggle', e => {
  if (page === 'drill' && e.target.open && e.target.matches?.('.coachReason')) Trainer.command('pauseMath')
}, true)

function backupShape(file) {
  const legacy = Array.isArray(file)
  const ids = Object.keys(streetTrainers)
  const street = legacy && ids.find(k => file[0]?.q?.model === k + '-lp-1')
  if (legacy ? !street || file.some(r => r?.q?.model !== street + '-lp-1') :
      file?.format !== 'riverlab-drills' || file.schemaVersion !== 1 ||
      !file.streets || typeof file.streets !== 'object' || Array.isArray(file.streets))
    throw Error('Unknown backup')
  return { legacy, ids, street }
}

// Only counts leave this routine. Read each local journal again so that
// another tab's saved answers are included, without restoring any file rows.
async function previewDrills(file) {
  const { legacy, ids, street } = backupShape(file)
  const report = {}
  const count = v => Number.isSafeInteger(v) && v >= 0
  for (const id of legacy ? [street] : ids) {
    const section = legacy ? { rows: file, count: file.length, skipped: 0, pending: 0,
      model: id + '-lp-1', readStatus: 'ok' } : file.streets[id]
    if (!Array.isArray(section?.rows) || section.model !== id + '-lp-1') {
      report[id] = null
      continue
    }
    const t = streetTrainers[id]
    let local
    try { local = await t.readForPreview() } catch {}
    const known = new Map()
    const identify = row => {
      const signature = JSON.stringify([row.at, row.q, row.choice, row.retry, row.mode,
        row.retryOf, row.reviewKey, row.reviewStage, row.blind], drillKeys)
      const key = row.mode === 'coach' ? JSON.stringify([row.coachId, row.coachIndex]) : signature
      const prior = known.get(key)
      if (!prior) known.set(key, signature)
      return !prior ? 'fresh' : prior === signature ? 'duplicate' : 'conflict'
    }
    for (const row of local || []) identify(row)
    const { rows, pending, skipped } = section
    const stats = report[id] = {
      fresh: 0, duplicate: 0, unresolved: 0, unscored: 0,
      pending: !legacy && count(pending) && pending <= rows.length ? pending : null,
      missing: count(section.count) && count(skipped) ? Math.max(0, section.count - rows.length) + skipped : null,
      partial: section.readStatus !== 'ok' || section.count !== rows.length || skipped !== 0 ||
        !count(pending) || pending > rows.length || (!legacy && file.complete !== true),
      unreadable: !local,
    }
    for (const row of rows) {
      if (!t.validRow(row) || (row.mode === 'coach' && (typeof row.coachId !== 'string' ||
          !row.coachId.trim() || !Number.isInteger(row.coachIndex) || row.coachIndex < 0 ||
          row.coachIndex > 4 || typeof row.blind !== 'boolean'))) {
        stats.unresolved++
        continue
      }
      if (row.status === 'unscored') stats.unscored++
      const result = identify(row)
      if (result === 'conflict' || (!local && result === 'fresh')) stats.unresolved++
      else stats[result]++
    }
  }
  return report
}

async function showPreview(input) {
  const file = input.files?.[0]
  if (!file) return
  const output = $('#previewResult')
  delete output.dataset.auditing
  delete output.restorePlan
  const current = () => modal.open && $('#previewResult') === output && input.files[0] === file
  output.textContent = '正在比對本機紀錄…'
  try {
    const report = await previewDrills(JSON.parse(await file.text()))
    if (!current()) return
    output.innerHTML = Object.entries(report).map(([id, s]) =>
      `<section><b>${streetNames[id]}</b>${!s ? ' · 缺少資料或版本不符，缺漏筆數未知' :
        `<p>可還原候選 ${s.fresh} · 重複 ${s.duplicate} · 待處理 ${s.unresolved}</p>
        <p>未評分 ${s.unscored} · 原待存 ${s.pending ?? '未知'} · 已知缺漏 ${s.missing ?? '未知'}</p>
        ${s.partial ? '<p>備份不完整或標記異常，可能另有缺漏。</p>' : ''}
        ${s.unreadable ? '<p>本機紀錄讀取失敗，無法確認新舊。</p>' : ''}`}</section>`
    ).join('')
    output.innerHTML += btn('audit', '用本機模型核對分數', 'secondary wide') +
      '<p>大量翻牌題可能需要數分鐘，關閉即可取消。</p>'
  } catch {
    if (current()) output.textContent = '無法辨識備份。請選擇四街 v1 或單街 JSON。未寫入資料。'
  }
}

// Optional second pass over the file. Do not use any imported score for
// learning, and yield between expensive flop solves so closing cancels.
async function auditDrills(file, active = () => true, progress = () => {}, accept) {
  const { legacy, ids, street } = backupShape(file)
  const report = {}
  const same = (a, b) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-7)
  for (const id of legacy ? [street] : ids) {
    const section = legacy ? { rows: file, model: id + '-lp-1' } : file.streets[id]
    const t = streetTrainers[id]
    if (!Array.isArray(section?.rows)) {
      report[id] = null
      continue
    }
    const stats = report[id] = { match: 0, mismatch: 0, unscored: 0, invalid: 0 }
    let tick = Date.now()
    for (const [i, row] of section.rows.entries()) {
      if (!active()) return null
      if (i && (i % 100 === 0 || Date.now() - tick >= 60)) {
        progress(id, i, section.rows.length)
        await new Promise(resolve => setTimeout(resolve, 0))
        if (!active()) return null
        tick = Date.now()
      }
      try {
        if (section.model !== id + '-lp-1' || !t.validRow(row)) {
          stats.invalid++
          continue
        }
        if (row.status === 'unscored') {
          if (accept) accept(id, row, Drill.unscored(t.grade(row.q, row.choice)))
          stats.unscored++
          continue
        }
        const fresh = t.grade(row.q, row.choice)
        const agree = fresh.status !== 'unscored' && Array.isArray(row.ev) && row.ev.length === 2 &&
          ['loss', 'freq', 'frequency', 'gap'].every(key => same(fresh[key], row[key])) &&
          fresh.ev.every((v, index) => same(v, row.ev[index]))
        if (agree) {
          accept?.(id, row, fresh)
          stats.match++
        } else stats.mismatch++
      } catch {
        stats.invalid++
      }
    }
  }
  return report
}
async function showAudit() {
  const input = $('#previewFile'), output = $('#previewResult')
  const file = input?.files?.[0]
  if (!file || !output || output.dataset.auditing) return
  output.dataset.auditing = '1'
  const current = () => modal.open && $('#previewResult') === output && input.files[0] === file &&
    output.dataset.auditing === '1'
  const saved = output.querySelectorAll('section')
  const sections = Array.from(saved, el => el.outerHTML).join('')
  output.textContent = '本機逐手重算中，關閉即可取消…'
  try {
    const data = JSON.parse(await file.text())
    if (!current()) return
    const plan = await Restore.inspect(data, current, (street, n, total) => {
      output.textContent = streetNames[street] + ' · 已核對 ' + n + ' / ' + total + ' 手，關閉即可取消。'
    })
    if (!current() || !plan) return
    const { report, count, issues } = plan
    output.restorePlan = plan
    const action = issues.length ? '<p role="alert">整批隔離，未匯入。' + issues.join('、') + '。</p>' :
      count ? `<p>可新增 ${count} 手。原始紀錄保持不變，可撤回最新批次。請先關閉其他訓練分頁。</p>
        ${btn('mergeDrills', '確認合併 ' + count + ' 手', 'primary wide')}` : '<p>沒有需要新增的作答。</p>'
    output.innerHTML = '<b>核對結果 · 沒有寫入資料</b>' + action +
      Object.entries(report).map(([id, s]) => `<section><b>${streetNames[id]}</b>${!s ? ' · 缺少資料' :
        `<p>一致 ${s.match} · 不一致 ${s.mismatch} · 未評分 ${s.unscored} · 無法核對 ${s.invalid}</p>`}</section>`).join('') +
      '<p>用各街 lp-1 模型核對兩個動作 EV、損失、頻率與求解差距，絕對容差 0.0000001。已檢查課程、重練與複習關聯。舊版評估器可能有差異。</p>' + sections
  } catch {
    if (current()) output.textContent = '無法核對這份檔案。未寫入任何資料。'
  } finally {
    if (current()) delete output.dataset.auditing
  }
}
