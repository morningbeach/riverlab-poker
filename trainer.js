// Append-only, separate from the capped general-practice journal.
const Trainer = (() => {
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
    warning = '',
    saving = false,
    auto = false,
    timer
  const labels = (q) => (q.role === 'bet' ? ['過牌', '全下'] : ['棄牌', '跟注'])
  const hole = (q) => (q.role === 'bet' ? q.btn : q.bb)[q.index]
  const pc = (n) => +(n * 100).toFixed(1) + '%'
  const fmt = (n) =>
    Math.abs(n) < 1e-7
      ? '0'
      : Math.abs(n) < 0.01
        ? (n < 0 ? '−' : '') + '<0.01'
        : String(+n.toFixed(2))
  const role = (q) => (q.role === 'bet' ? 'BTN 進攻' : 'BB 防守')
  const stamp = (n) =>
    new Date(n).toLocaleString('zh-TW', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  function data(row) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('riverlab-drill', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('answers', { autoIncrement: true })
      req.onerror = req.onblocked = () => reject(Error('storage unavailable'))
      req.onsuccess = () => {
        const db = req.result
        try {
          const tx = db.transaction('answers', row ? 'readwrite' : 'readonly')
          const store = tx.objectStore('answers')
          const op = row ? store.add(row) : store.getAll()
          tx.oncomplete = () => resolve(op.result)
          tx.onabort = () => reject(tx.error)
        } catch (e) {
          reject(e)
        } finally {
          db.close()
        }
      }
    })
  }
  async function load() {
    if (loaded) return
    if (!pending)
      pending = (async () => {
        q = Drill.deal(mode)
        try {
          const all = await data()
          rows = all.filter(Drill.valid).reverse()
          if (rows.length !== all.length) warning = '部分紀錄格式不符，已保留原始資料並略過顯示。'
        } catch {
          warning = '無法讀取舊紀錄。請在離開前匯出本頁紀錄。'
        }
        loaded = true
      })()
    await pending
  }
  function pause() {
    clearTimeout(timer)
    auto = false
  }
  function schedule() {
    clearTimeout(timer)
    if (auto && answer && !review && !saving && page === 'drill' && tab === 'train')
      timer = setTimeout(() => {
        if (document.hidden || modal.open) {
          pause()
          render()
          return
        }
        if (page === 'drill' && auto) command('next')
      }, 3000)
  }
  function mini(h) {
    return h
      .map((c) => `<span class="suit-${c[1]}">${c[0] === 'T' ? '10' : c[0]}${suits[c[1]]}</span>`)
      .join(' ')
  }
  function ranges(q, row) {
    const r = row ? Drill.analyze(q) : null
    return ['btn', 'bb']
      .map((seat, i) => {
        const mine = (q.role === 'bet') === !i
        return `<div class="drRange"><strong>${seat.toUpperCase()} ${mine ? '· 你' : ''}</strong><small>${row ? (i ? '跟注' : '全下') + '頻率' : '起始範圍'}</small>
    <div>${q[seat].map((h, k) => `<span class="${mine && q.index === k ? 'mine' : ''}">${mini(h)}${r ? `<small>${pc((i ? r.y : r.x)[k])}</small>` : ''}</span>`).join('')}</div></div>`
      })
      .join('')
  }
  function feedback(row) {
    const { q, ev, loss, choice, freq, frequency } = row
    return `<div class="drFeedback"><div class="drLine"><strong class="${loss ? 'red' : 'green'}">${loss ? 'EV 損失 ' + fmt(loss) + ' BB' : '無 EV 損失'}</strong><small>所選動作頻率 ${pc(frequency)}</small></div>
  ${labels(q)
    .map(
      (label, i) =>
        `<div class="drResult"><b>${i === choice ? '✓ ' : ''}${label}</b><span><i style="width:${pc(i ? freq : 1 - freq)}"></i></span><b>${pc(i ? freq : 1 - freq)}</b><small>${fmt(ev[i])} BB</small></div>`,
    )
    .join('')}
  <p>${loss ? '面對均衡對手，' + labels(q)[1 - choice] + ' 的期望值較高。' : freq > 1e-7 && freq < 1 - 1e-7 ? '兩個動作等值。混合策略要用多次決策判斷。' : '此結果只比較目前範圍和下注尺度。'}</p></div>`
  }
  function summary(set) {
    const n = set.length,
      avg = (f) => (n ? set.reduce((s, r) => s + f(r), 0) / n : 0)
    return `<div class="drMetrics"><div>已練手數<b>${n}</b></div><div>有 EV 損失<b>${set.filter((r) => r.loss > 0).length}</b></div><div>每手平均損失<b>${n ? fmt(avg((r) => r.loss)) : '—'} <small>BB</small></b></div></div>`
  }
  function table() {
    const row = review || answer,
      t = row?.q || q,
      bet = t.role === 'bet'
    const sit = bet ? '大盲已過牌' : '莊位全下 ' + t.bet + ' BB'
    const hand = hands[category([...hole(t), ...t.board])]
    return `<div class="drGrid"><section class="drDesk">
  <div class="drLine drSetup drModes">${review ? btn('dr.back', '← 返回紀錄', 'secondary') : ['mix', 'bet', 'call', 'focus'].map((m, i) => btn('dr.mode:' + m, ['混合', '進攻', '防守', '弱點加練'][i], mode === m ? 'active' : '')).join('')}<div class="grow"></div>
  ${review ? stamp(row.at) : btn('dr.auto', auto ? '自動下一手 ✓' : '自動下一手', auto ? 'active' : '')}</div>
  ${focusInfo()}<div class="drFelt">
    <div class="drVillain"><i></i><i></i><span>${bet ? 'BB' : 'BTN'} · ${sit}</span></div>
    <div class="drPot"><span aria-hidden="true"></span>底池 <strong>${t.pot + (bet ? 0 : t.bet)} BB</strong></div>
    <div class="cards">${cards(t.board)}</div>
    <div class="drInfo">下注前底池 ${t.pot} BB　·　有效籌碼 ${t.bet} BB</div>
    <div class="cards drHole">${cards(hole(t))}</div>
    <div class="drYou">${role(t)}　·　${hand}</div>
  </div>
  <div class="drMoves">${
    row
      ? review
        ? btn('dr.retry', '重練這手', 'primary') + btn('dr.back', '返回紀錄', 'secondary')
        : btn(
            'dr.next',
            saving ? '紀錄中…' : (auto ? '3 秒後自動換牌' : '下一手') + '　→',
            'primary',
            '',
            '' + (saving ? 'disabled' : ''),
          )
      : labels(t)
          .map((label, i) =>
            btn(
              'dr.answer:' + i,
              label + (i ? ' ' + t.bet + ' BB' : '') + '<kbd>' + (i + 1) + '</kbd>',
              i ? 'primary' : 'secondary',
            ),
          )
          .join('')
  }</div>
  </section>
  <section class="drSide">
  ${summary(rows)}
  ${row ? feedback(row) : `<div class="drQuestion"><small>第 ${rows.length + 1} 手　/　${role(t)}</small><h3>${bet ? '過牌攤牌，還是全下？' : '面對 ' + pc(t.bet / t.pot) + ' 底池全下，你會跟注嗎？'}</h3><p>${bet ? '全下後對手只能跟注或棄牌。' : '跟注需要 ' + pc(t.bet / (t.pot + 2 * t.bet)) + ' 的攤牌權益。'} 作答後顯示 GTO 頻率和 EV。</p></div>`}
  <div class="drRanges">${ranges(t, row)}<small>雙方各 6 組等權起手牌，排除撞牌。對手實際手牌未知。</small></div>
  </section></div>`
  }
  let sample = 'both'
  function history() {
    const filtered = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => sample === 'both' || Boolean(r.retry) === (sample === 'retry'))
      .filter(({ r }) => filter === 'all' || (filter === 'loss' ? r.loss > 0 : r.q.role === filter))
    const set = filtered.map((x) => x.r)
    return `<div class="drLog"><div class="drLine drSetup">${['all', 'loss', 'bet', 'call'].map((f, i) => btn('dr.filter:' + f, ['全部', '有損失', '進攻', '防守'][i], filter === f ? 'active' : '')).join('')}<div class="grow"></div>${btn('dr.export', '匯出全部 JSON', '', '', rows.length ? '' : 'disabled')}</div>
   <div class="drLine drSetup">${['both', 'first', 'retry'].map((f, i) => btn('dr.sample:' + f, ['所有作答', '只看首答', '只看重練'][i], sample === f ? 'active' : '')).join('')}</div>
   ${summary(set)}
   ${['bet', 'call']
     .map((side, i) => {
       const a = set.filter((r) => r.q.role === side)
       if (!a.length) return ''
       const avg = (k) => a.reduce((s, r) => s + r[k], 0) / a.length
       const diff = (avg('choice') - avg('freq')) * 100
       return `<p>${i ? '跟注' : '全下'} · ${a.length} 手　實際 ${pc(avg('choice'))}　GTO 平均 ${pc(avg('freq'))}　<b>${signed(+diff.toFixed(1))} 個百分點</b></p>`
     })
     .join('')}
   <small>僅統計目前篩選的決策。正負偏差可能互相抵銷，小樣本不代表長期傾向。</small>
   ${
     set.length
       ? `<details class="drBreakdown"><summary>各下注尺度的偏離</summary>
    ${['bet', 'call']
      .map((side) =>
        [0.5, 0.75, 1, 1.5]
          .map((v) => {
            const group = set.filter((r) => r.q.role === side && r.q.bet === r.q.pot * v)
            if (!group.length) return ''
            const n = group.length
            const bias = (group.reduce((s, r) => s + r.choice - r.freq, 0) * 100) / n
            const loss = group.reduce((s, r) => s + r.loss, 0) / n
            return `<div><b>${pc(v)} 底池 · ${side === 'bet' ? '全下' : '跟注'}</b><span>${n} 手</span><span>${signed(+bias.toFixed(1))} 百分點</span><span>損失 ${fmt(loss)} BB / 手</span></div>`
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
           `<button data-do="dr.open:${i}"><span>${mini(hole(r.q))}</span><span>${role(r.q)} · ${labels(r.q)[r.choice]}${r.retry ? ' · 重練' : ''}<small>${stamp(r.at)}</small></span><span>GTO ${pc(r.frequency)}<small>所選動作</small></span><b class="${r.loss ? 'red' : 'green'}">${fmt(r.loss)} BB<small>EV 損失</small></b>›</button>`,
       )
       .join('') || '<p>目前沒有符合的手牌。</p>'
   }</div>
   <div class="drLine">${btn('dr.prev', '上一頁', 'secondary', '', offset ? '' : 'disabled')}<div class="grow"></div>${offset / 12 + 1} / ${Math.max(1, Math.ceil(set.length / 12))}<div class="grow"></div>${btn('dr.more', '下一頁', 'secondary', '', offset + 12 < set.length ? '' : 'disabled')}</div></div>`
  }
  function view() {
    if (!loaded) return '<p>讀取練牌紀錄…</p>'
    return `<section class="dr"><div class="drHead"><div><small>RIVERLAB　/　HEADS-UP</small><h2>河牌連續練習</h2></div><div class="grow"></div>${btn('dr.train', '練牌', tab === 'train' ? 'active' : '')}${btn('dr.history', '全部紀錄', tab === 'history' ? 'active' : '')}</div>
  ${warning ? `<p role="alert" class="red">${warning}</p>` : ''}
  ${tab === 'history' && !review ? history() : table()}
  <details class="drHelp"><summary>GTO 計算範圍與紀錄方式</summary><p>單挑河牌，大盲先過牌，莊位僅能過牌或全下。模型 river-lp-1 以線性規劃求一組均衡，檢查雙方最佳回應。雙方起始範圍各 6 組，排除共用牌後每對組合等權。防守時依對手全下頻率重新加權。題目會抽取不同決策，不模擬實戰出現率。結果限於畫面上的範圍與動作，未涵蓋完整六人桌。</p>
  <p>弱點加練只看最近 100 手新題。每手的 EV 損失除以下注前底池，再按位置和下注尺度加總，優先練習合計最高的情境。每次換牌重新計算，原題重練不列入。這是選題依據，無法單獨判斷長期能力。</p>
  <p>EV 從當前決策計算，損失為最高 EV 減去所選 EV。每次作答獨立存於此瀏覽器，沒有 500 手上限。清除網站資料前請匯出。按 1、2 作答，空白鍵下一手。</p></details></section>`
  }
  let retry = false,
    target = null
  function newHand() {
    target = mode === 'focus' ? Drill.weakness(rows) : null
    q = target
      ? Drill.deal(target.role, Math.random, target.ratio)
      : Drill.deal(mode === 'focus' ? 'mix' : mode)
    answer = null
    retry = false
    clearTimeout(timer)
  }
  function focusInfo() {
    if (mode !== 'focus' || review) return ''
    if (!target)
      return '<div class="drFocus">先從混合題開始，出現 EV 損失後會自動挑選加練情境。</div>'
    return `<div class="drFocus"><strong>${target.role === 'bet' ? 'BTN 進攻' : 'BB 防守'} · ${pc(target.ratio)} 底池</strong>　近 100 手首答中，這類有 ${target.n} 手，合計損失 ${fmt(target.loss)} BB。${target.n < 5 ? ' 樣本少，先做探索練習。' : ''}</div>`
  }
  async function command(k, arg) {
    if (page !== 'drill' || !loaded || saving) return
    if (k === 'answer') {
      if (answer || review || tab !== 'train' || !['0', '1'].includes(arg)) return
      answer = { ...Drill.grade(q, +arg), retry, mode }
      rows.unshift(answer)
      saving = true
      clickTone()
      render()
      try {
        await data(answer)
      } catch {
        warning = '寫入失敗，部分手牌只保留在本頁。請先到全部紀錄匯出。'
        pause()
      }
      saving = false
      if (page !== 'drill') return
      schedule()
    } else if (k === 'next') {
      if (!answer || review || tab !== 'train') return
      newHand()
    } else if (k === 'auto') {
      auto = !auto
      schedule()
    } else if (k === 'mode') {
      if (mode === arg) return
      mode = arg
      newHand()
    } else if (k === 'export') {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }),
      )
      a.download = 'Riverlab-GTO.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      return
    } else {
      pause()
      if (k === 'history' || k === 'train') {
        tab = k
        review = null
        offset = 0
      }
      if (k === 'open') review = rows[+arg]
      if (k === 'back') review = null
      if (k === 'retry' && review) {
        q = review.q
        review = null
        tab = 'train'
        answer = null
        retry = true
        mode = q.role
      }
      if (k === 'sample') {
        sample = arg
        offset = 0
      }
      if (k === 'filter') {
        filter = arg
        offset = 0
      }
      if (k === 'prev') offset = Math.max(0, offset - 12)
      if (k === 'more') offset += 12
      window.scrollTo(0, 0)
    }
    render()
  }
  return { load, view, command, pause }
})()
