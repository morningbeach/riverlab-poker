const $ = (s) => document.querySelector(s),
  root = $('#root'),
  modal = $('#modal')
const paths = {
  table: 'M5 4h14a3 3 0 013 3v10a3 3 0 01-3 3H5a3 3 0 01-3-3V7a3 3 0 013-3ZM7 12h10M12 8v8',
  history: 'M3 4v6h6M3 10a9 9 0 119 11 9 9 0 01-8-5M12 7v5l3 2',
  chart: 'M4 20v-7m6 7V5m6 15V9m5 11V3',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  focus: 'M3 4h18v16H3zM15 4v16m0-8h6',
  sound: 'M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6',
  settings: 'M3 7h5m4 0h9M3 17h9m4 0h5M8 5h4v4H8zM12 15h4v4h-4z',
  person: 'M16 8a4 4 0 11-8 0 4 4 0 018 0M4 21a8 7 0 0116 0',
  star: 'M10 3q0 9 9 10-9 0-9 9 0-9-9-9 9-1 9-10ZM19 2v6m3-3h-6',
  x: 'M6 6l12 12M6 18 18 6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  chev: 'm9 6 6 6-6 6',
  more: 'M5 12h14M12 5v14',
  down: 'm6 9 6 6 6-6',
  book: 'M6 3h12v18l-6-4-6 4z',
  help: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 115 2q-2 1-2 3m0 3h.01',
  chip: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M18 12a6 6 0 11-12 0 6 6 0 0112 0M12 2v4m0 12v4M2 12h4m12 0h4',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
}
const icon = (k, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const btn = (cmd, label, cls = '', title = '', attrs = '') =>
  `<button data-do="${cmd}" class="${cls}" ${title ? 'title="' + title + '" aria-label="' + title + '"' : ''} ${attrs}>${label}</button>`
const pad = (n) => String(n).padStart(2, '0'),
  signed = (n) => (n > 0 ? '+' : '') + n
const suits = { h: '♥', d: '♦', c: '♣', s: '♠' }
function card(c) {
  if (!c) return '<span class="card empty"></span>'
  return `<span class="card ${c[1]}" aria-label="${c[0] + suits[c[1]]}"><b>${c[0] === 'T' ? '10' : c[0]}</b><i>${suits[c[1]]}</i></span>`
}
const cards = (a) => a.map(card).join('')
// Original animal emblems, drawn in mirrored halves.
function portrait(i) {
  const [fur, light, dark, bg] = [
    ['#e39a47', '#ffecc3', '#542d25', '#5b3630'],
    ['#8094aa', '#e1eced', '#253148', '#324761'],
    ['#e4dbcc', '#fffaf0', '#282736', '#745277'],
    ['#de7139', '#fff1c9', '#562422', '#814234'],
    ['#a184cb', '#efddff', '#302542', '#453264'],
    ['#deb24f', '#fff3c8', '#423123', '#736234'],
  ][i]
  const round = i === 2 || i === 5,
    cat = i === 4
  let half = `<path d="M50 70Q17 69 10 104H50" fill="#151f29"/><path d="M50 92 21 78 38 100H50" fill="${dark}"/>
 ${round ? `<circle cx="23" cy="28" r="15" fill="${dark}"/><circle cx="23" cy="28" r="9" fill="${fur}"/>` : `<path d="M14 48 8 6Q29 10 44 28" fill="${dark}"/><path d="M17 40 13 14 35 32" fill="${fur}"/>`}
 <path d="M51 19Q21 17 16 46L9 60 20 58 16 68 51 86" fill="${fur}"/>
 <path d="M50 82 23 68 14 58 26 60 19 43 41 54 50 66" fill="${light}"/>
 ${i === 2 ? '<ellipse cx="33" cy="49" rx="13" ry="17" transform="rotate(30 33 49)" fill="#25232c"/>' : `<path d="M20 39 42 47 48 62 31 54Z" fill="${dark}"/>`}
 <path d="M27 46 40 49Q34 57 27 46Z" fill="#ffe791"/><path d="M34 48v3" stroke="#151518" stroke-width="3"/>
 <path d="M51 55Q24 71 51 77" fill="${light}"/><path d="M50 67q-3 5-8 2" stroke="${dark}" stroke-width="1.8" fill="none"/>
 ${i === 0 || i === 5 ? `<path d="m35 21 8 17 1-18M18 50l8 6-10-1M20 60l10 4-7 2" fill="${dark}"/>` : ''}
 ${cat ? '<path d="M30 62 5 59M31 64 7 67" stroke="#fff"/>' : ''}`
  return `<svg class="avatar" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${half}<g transform="translate(100)scale(-1 1)">${half}</g><path d="M42 61Q50 58 58 61L50 69Z" fill="#211d24"/>${i === 0 ? '<path d="M20 43h60l-5 14H56l-6-9-6 9H25Z" fill="#181d20"/><path d="M29 54l7-7m24 7 7-7" stroke="#636e77" stroke-width="4"/>' : ''}</svg>`
}
let tableDepths = [0, 0, 0, 0, 0]
let config = { count: 5, depth: 100, sound: false, colors: false, auto: false },
  tables = [],
  records = [],
  page = 'play',
  focus = 0,
  grid = false,
  account = {},
  started = Date.now(),
  raiseTo = 0,
  onlyStar = false
const savedGame = gameSlot.load()
if (savedGame) {
  ;({ config, tables, records, focus, started } = savedGame)
  if (savedGame.tableDepths?.length === 5) tableDepths = savedGame.tableDepths
}
if (!tables.length) tables = seats.slice(0, 5).map((_, i) => exercise(i))
// The recent-hand list can evict entries while an archive transaction is
// outstanding. Track unconfirmed hands independently, oldest first. A reload
// also checks the last 500 against IndexedDB for upgrades and interrupted writes.
const pendingHands = new Map()
const pendingKey = t => JSON.stringify(journalId(t, started))
for (const hand of [...records, ...(savedGame?.pendingArchive || [])].reverse())
  pendingHands.set(pendingKey(hand), hand)
if (savedGame) delete savedGame.pendingArchive
let journalFailed = false, checkpointed = false, overflow = false, syncing = false
function save() {
  // Store each hand only once in the same atomic, tab-guarded snapshot.
  const state = { schema: 1, tables, focus, records, config, started, tableDepths }
  if (pendingHands.size) {
    const recent = new Set(records)
    const older = [...pendingHands.values()].filter(hand => !recent.has(hand))
    if (older.length) state.pendingArchive = older.reverse()
  }
  overflow = !!state.pendingArchive
  checkpointed = !!gameSlot.write(state)
  if (checkpointed || gameSlot.isCurrent()) syncJournal()
  storageStatus()
}
function syncJournal() {
  if (syncing || !pendingHands.size) return
  // Bound work per transaction even when the disk is still full. Only a
  // completed transaction confirms both the summaries and their replays.
  const batch = []
  for (const hand of pendingHands.values()) {
    batch.push(hand)
    if (batch.length === 100) break
  }
  syncing = appendJournal(batch.reverse(), started).then(
    () => {
      for (const hand of batch) pendingHands.delete(pendingKey(hand))
      syncing = false
      journalFailed = false
      // Recheck the tab before the next batch. Retrying a smaller snapshot
      // can succeed after a quota failure, even if new hands arrived meanwhile.
      if (pendingHands.size || overflow || !checkpointed) save()
      else storageStatus()
    },
    () => {
      syncing = false
      journalFailed = true
      storageStatus()
    },
  )
}
function storageStatus() {
  const count = pendingHands.size
  const warn = count && (journalFailed || !checkpointed || overflow)
  const journalWarning = warn
    ? (journalFailed ? '獨立決策紀錄寫入失敗。' : '') + count + ' 手待封存。' +
      (checkpointed ? '已暫存於本機，重新開啟會再嘗試。' : '部分牌局只保留在本分頁，離開前請先匯出。')
    : ''
  const blindWarning = blindQueue.length && !blindWriting
    ? '河牌盲練有 ' + blindQueue.length + ' 筆只保留在本頁，請在關閉前補存或匯出。' : ''
  const weightWarning = WeightLesson.pending() ? '權重短課有 ' + WeightLesson.pending() + ' 筆待存。' : ''
  const message = [gameSlot.warning, practiceSlot.warning, journalWarning, blindWarning, weightWarning].filter(Boolean).join(' ')
  const bar = $('#storageWarning')
  bar.textContent = message
  bar.hidden = !message
  if (weightWarning) {
    const actions = document.createElement('div')
    actions.className = 'journalActions'
    actions.innerHTML = btn('weight:flush', '補存短課', 'secondary') + btn('weight:export', '匯出短課', 'secondary')
    bar.append?.(actions)
  }
  if (blindWarning) {
    const actions = document.createElement('div')
    actions.className = 'journalActions'
    actions.innerHTML = btn('blindFlush', '補存盲練', 'secondary') + btn('blindExport', '匯出盲練', 'secondary')
    bar.append?.(actions)
  }
  if (warn) {
    const actions = document.createElement('div')
    actions.className = 'journalActions'
    actions.innerHTML = btn('exportPending', '匯出待封存 JSON', 'secondary') +
      btn('retryJournal', syncing ? '封存中…' : '重新封存', 'secondary', '', syncing ? 'disabled' : '')
    bar.append?.(actions)
  }
}
window.addEventListener?.('beforeunload', event => {
  if (!WeightLesson.pending() && !blindQueue.length && (checkpointed || !pendingHands.size) && !Object.values(streetTrainers).some(t => t.hasUnsaved())) return
  event.preventDefault()
  event.returnValue = true
})
let timer
function toast(msg) {
  if (modal.open) {
    let alert = modal.querySelector('.modalAlert') || document.createElement('p')
    alert.className = 'modalAlert red'
    alert.textContent = msg
    modal.querySelector('.content').append(alert)
    return
  }
  $('#notice').textContent = msg
  $('#notice').className = 'show'
  clearTimeout(timer)
  timer = setTimeout(() => ($('#notice').className = ''), 3600)
}
function clickTone() {
  if (!config.sound) return
  try {
    const ctx = clickTone.ctx || (clickTone.ctx = new AudioContext()),
      o = ctx.createOscillator(),
      g = ctx.createGain()
    o.connect(g)
    g.connect(ctx.destination)
    o.frequency.value = 570
    g.gain.value = 0.055
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.11)
    o.start()
    o.stop(ctx.currentTime + 0.12)
  } catch {}
}
const current = () => tables[focus],
  activeTables = () => tables.slice(0, config.count)
function topBar() {
  document.body.classList.toggle('four', config.colors)
  $('#nav').innerHTML = [
    ['coach', 'star', '我的教練'],
    ['drill', 'chip', '連續練牌'],
    ['play', 'table', '訓練桌'],
    ['lab', 'bolt', '專項訓練'],
    ['history', 'history', '手牌紀錄'],
    ['stats', 'chart', '數據分析'],
  ]
    .map(([id, img, name], i) => {
      const compact = ['教練', '連練', '牌桌', '專項', '紀錄', '分析'][i]
      const label = icon(img) + '<span class="navFull">' + name + '</span><span class="navShort">' + compact + '</span>'
      return btn('nav:' + id, label, page === id ? 'selected' : '', name, page === id ? 'aria-current="page"' : '')
    })
    .join('')
  $('#tools').innerHTML =
    btn('sound', icon(config.sound ? 'sound' : 'mute'), 'square', '音效') +
    btn('settings', icon('settings'), 'square', '訓練設定') +
    btn('account', icon('person') + (account.email ? '我的帳號' : '登入'), 'login')
}
function chips(n) {
  return `<span class="chips">${[1, 2, 3].map((x, i) => `<i style="--z:${i === 1 ? Math.min(7, Math.ceil(n / 2)) : Math.min(i + 2, Math.ceil(n / 5))}"></i>`).join('')}</span>`
}
function player(t, p) {
  let i = p.id,
    hero = i === 0,
    show = t.show && !p.fold,
    win = t.winners?.includes(i)
  return `<div class="seat p${i} ${p.fold ? 'fold' : ''} ${win ? 'winner' : ''}">
 ${!hero && !p.fold && !t.done ? '<div class="backs"><i></i><i></i></div>' : ''}
 ${hero || show ? `<div class="hole cards">${cards(p.hole)}</div>` : ''}
 <div class="plate">${portrait(i)}<div><strong>${seats[i]} <small>${pos(t, i)}</small></strong><b>${p.stack} <span>BB</span></b></div></div>
 ${pos(t, i) === 'BTN' ? '<em>D</em>' : ''}
 ${!hero && p.action ? `<span class="action">${win ? '勝出' : p.action}</span>` : ''}</div>
 ${!t.done && p.bet ? `<div class="bet b${i}">${chips(p.bet)}${p.bet}</div>` : ''}`
}
function felt(t) {
  return `<div class="stage"><div class="rail"><div class="felt"></div></div>
 <div class="middle"><div class="pot">${chips(pot(t))}底池 <strong>${pot(t)} BB</strong></div>
 <div class="board cards">${cards([...t.board, ...Array(5 - t.board.length)])}</div>
 <div class="hand">${t.done ? t.winners.map((i) => seats[i]).join('、') + ' 勝出' : t.board.length ? hands[category([...t.p[0].hole, ...t.board])] + ' · ' + streets[t.street] : '翻牌前'}</div></div>
 ${t.p.map((p) => player(t, p)).join('')}</div>`
}
function calc(t, ratio) {
  let l = limits(t)
  return Math.max(
    l.min,
    Math.min(l.max, half(ratio === 0 ? l.max : t.price + (pot(t) + l.call) * ratio)),
  )
}
function controls(t, small = false) {
  if (t.done)
    return `<div class="finished"><b class="${t.net >= 0 ? 'green' : 'red'}">${signed(t.net)} BB</b>${btn('review:' + t.id, '覆盤', 'secondary')}${btn('next:' + t.id, '下一手 ' + icon('arrow'), 'primary')}</div>`
  let l = limits(t),
    id = t.id
  if (!small)
    raiseTo =
      t.draft?.step === t.log.length && t.draft.value >= l.min && t.draft.value <= l.max
        ? t.draft.value
        : calc(t, 0.66)
  return `<div class="controls">${
    small
      ? ''
      : `<div class="sizes">${
          l.raise
            ? `
 ${[0.33, 0.5, 0.66, 1, 0].map((v, i) => btn('size:' + v, ['33%', '50%', '66%', '底池', '全下'][i], (t.draft ? t.draft.preset === 'size:' + v : i === 2) ? 'on' : '')).join('')}
 <input aria-label="加注滑桿" type="range" id="slider" min="${l.min}" max="${l.max}" value="${raiseTo}" step="0.5">
 <div class="amount">${btn('adjust:-0.5', '−', '', '減少半個大盲')}<input type="number" aria-label="下注額" min="${l.min}" max="${l.max}" step=".5" value="${raiseTo}" id="amount"> BB${btn('adjust:0.5', '+', '', '增加半個大盲')}</div>`
            : '對手已全下，或本輪加注權尚未重開。'
        }</div>`
  }
 <div class="moves">${btn('fold:' + id, '棄牌' + (small ? '' : '<kbd>F</kbd>'), 'foldBtn', '', l.call ? '' : 'disabled')}
 ${btn('call:' + id, (l.call ? '跟注 ' + l.call + ' BB' : '過牌') + (small ? '' : '<kbd>C</kbd>'), 'call')}
 ${btn((small ? 'select:' : 'raise:') + id, small ? '加注…' : `<span id="raiseText">${raiseLabel(t)}</span><kbd>R</kbd>`, 'primary', '', l.raise ? '' : 'disabled')}</div></div>`
}
function raiseLabel(t) {
  return raiseTo === limits(t).max
    ? '全下 ' + raiseTo + ' BB'
    : (t.price ? '加注至 ' : '下注 ') + raiseTo + ' BB'
}
function menuRow(t) {
  let l = limits(t)
  return btn(
    'select:' + t.id,
    `<div class="tableName"><b>${pad(t.id + 1)}</b><small>${pos(t, 0)}</small></div>
 <span class="cards mini">${cards(t.p[0].hole)}</span><div class="info"><strong>${streets[t.street]}</strong><small>${pot(t)} BB</small></div>
 <span class="status">${t.done ? '已結束' : l.call ? '跟 ' + l.call : '過牌'}</span>${icon('chev', 14)}`,
    'row',
  )
}
function timeline(t) {
  let last = -1
  return t.log
    .map((a) => {
      const header = last !== a.s ? `<h4>${streets[a.s]} <span>${a.before} BB</span></h4>` : ''
      last = a.s
      return (
        header +
        `<div class="event ${a.i ? '' : 'green'}"><b>${pos(t, a.i)}</b> ${seats[a.i]}<span>${a.label} ${a.amount ? a.amount + ' BB' : ''}</span></div>`
      )
    })
    .join('')
}
function training() {
  let t = current()
  return `<section class="workspace"><div class="desk">
 <div class="title"><h2>牌桌 ${pad(focus + 1)}</h2><span class="details">${t.replay ? '重打' : t.exercise ? '情境' : 'NLH'} · 6-MAX · ${t.depth} BB</span><div class="grow"></div>${btn('hint', icon('bolt', 16) + '決策提示', 'hint', '決策提示', t.done ? 'disabled' : '')}${btn('bookmark', icon('book'), 'square ' + (t.star ? 'marked' : ''), '標記這手牌')}</div>
 <div class="playfield">${felt(t)}</div>
 ${controls(t)}</div>
 <aside><div class="panel"><div class="heading"><strong>多桌管理</strong>${btn('settings', config.count + ' 桌 ' + icon('down', 14), 'count')}<div class="grow"></div>${btn('grid', icon('grid', 17), 'square', '平鋪所有牌桌')}</div>
 ${
   activeTables()
     .map((m) => (m.id === focus ? '' : menuRow(m)))
     .join('') || btn('settings', '＋ 新增牌桌', 'row')
 }
 </div><div class="panel log"><div class="heading"><strong>行動紀錄</strong><small>#${String(t.num).padStart(4, '0')}</small><div class="grow"></div>${btn('log', icon('history', 17), 'square', '完整紀錄')}</div><div id="stream">${timeline(t)}</div></div>
 ${btn('coach', icon('star', 21) + '<span>AI 覆盤教練<small>' + (account.model ? esc(account.model.name) : 'ChatGPT') + '</small></span>' + icon('chev'), 'coach')}</aside></section>`
}
function mosaic() {
  return `<div class="title"><h2>多桌訓練</h2><div class="grow"></div>${btn('settings', '桌數與設定', 'secondary')}${btn('grid', icon('focus') + ' 聚焦模式', 'secondary')}</div><section class="mosaic">${activeTables()
    .map(
      (t) =>
        `<article class="panel"><div class="heading">${btn('select:' + t.id, '牌桌 ' + pad(t.id + 1) + ' · ' + pos(t, 0) + icon('chev'))}<div class="grow"></div>${streets[t.street]} · ${pot(t)} BB</div><button class="compact" data-do="select:${t.id}"><div class="cards">${cards([...t.board, ...Array(5 - t.board.length)])}</div><div class="cards">${cards(t.p[0].hole)}<b>${t.p[0].stack} BB</b></div></button>${controls(t, true)}</article>`,
    )
    .join('')}</section>`
}
function render() {
  topBar()
  root.innerHTML =
    page === 'coach' ? Coach.view()
      : page === 'drill' ? Trainer.view()
      : page === 'play'
        ? grid
          ? mosaic()
          : training()
        : page === 'lab'
          ? Academy.renderPage()
          : page === 'history'
            ? historyPage()
            : statsPage()
  if (page === 'coach') refreshBlindHome()
  let stream = $('#stream')
  if (stream) stream.scrollTop = stream.scrollHeight
  save()
}
function show(title, body) {
  modal.innerHTML = `<div class="heading"><h2>${title}</h2><div class="grow"></div>${btn('close', icon('x'), 'square', '關閉')}</div><div class="content">${body}</div>`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function settings() {
  let options = (k, v) =>
    v.map((n) => `<option ${config[k] === n ? 'selected' : ''}>${n}</option>`).join('')
  show(
    '訓練設定',
    `<form id="prefs">
 <label>同時操作桌數<select name="count">${options('count', [1, 2, 3, 4, 5])}</select></label>
 <label>預設起始籌碼（BB）<select name="depth">${options('depth', [20, 40, 50, 100, 150, 200])}</select></label>
 ${[
   ['colors', '四色牌面'],
   ['auto', '行動後自動切換到下一桌'],
   ['sound', '按鍵音效'],
 ]
   .map(
     ([key, label]) =>
       `<label>${label}<input type="checkbox" name="${key}" ${config[key] ? 'checked' : ''}></label>`,
   )
   .join('')}
 <details class="tableOptions"><summary>各桌起始籌碼 · 下一手生效</summary>
 ${tableDepths.map((d, i) => `<label>牌桌 ${pad(i + 1)}<select name="depth${i}">${[0, 20, 40, 50, 100, 150, 200].map((v) => `<option value="${v}" ${v === d ? 'selected' : ''}>${v ? v + ' BB' : '使用預設'}</option>`).join('')}</select></label>`).join('')}</details>
 <p>縮減桌數會保留各桌進度。首次開桌為 100 BB 指定練習情境，之後採隨機發牌，每手重置籌碼並輪換位置。</p>
 <p>快捷鍵　1–5 切桌　F 棄牌　C 過牌或跟注　R 加注　G 平鋪　空白鍵 下一手</p>
 <button class="primary wide">儲存設定</button></form>`,
  )
  $('#prefs').onsubmit = (e) => {
    e.preventDefault()
    let form = new FormData(e.target)
    for (let key in config)
      config[key] = typeof config[key] === 'boolean' ? form.has(key) : Number(form.get(key))
    tableDepths = tableDepths.map((_, i) => Number(form.get('depth' + i)))
    if (focus >= config.count) focus = 0
    modal.close()
    render()
  }
}
function hint() {
  const t = current(),
    l = limits(t),
    opp = live(t).length - 1,
    hole = t.p[0].hole
  t.hinted = true
  save()
  let e = equity(hole, t.board, opp, 3000)
  show(
    '決策提示',
    `<div class="cards">${cards(hole)}　${cards(t.board)}</div>
 <div class="metrics"><div>估計權益<b>${(100 * e).toFixed(1)}%</b></div><div>跟注門檻<b>${(l.odds * 100).toFixed(1)}%</b></div><div>剩餘對手<b>${opp}</b></div></div>
 <p>${l.call ? `需補 ${l.call} BB。若此後不用再下注，跟注至少需要 ${(100 * l.odds).toFixed(1)}% 權益。先想對手哪些牌會用這個尺度下注，再決定是否繼續。` : '可以免費看下一張牌或攤牌。若選擇下注，先找出哪些更差的牌會跟注，或哪些更好的牌會棄牌。'}</p>
 <p>以 3,000 次模擬對上隨機手牌，平分底池按比例計算。未納入對手下注範圍、未來下注與邊池差異，不能直接當作跟注建議。</p>`,
  )
}
function handStamp(t) {
  const source = t.replay ? '重打' : t.exercise ? '情境' : '隨機'
  if (!t.completedAt) return source
  const d = new Date(t.completedAt)
  return source + ' · ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
const recordRow = (t, i, archived = false) =>
  `<div class="entry">${archived ? '' : btn('mark:' + i, icon('book'), 'square ' + (t.star ? 'marked' : ''), '標記')}${btn((archived ? 'archived:' : 'record:') + i, `<span>桌 ${pad(t.id + 1)} · #${t.num}<small class="handStamp">${handStamp(t)}${archived && t.depth ? ' · ' + Number(t.depth) + ' BB' : ''}</small></span><span class="cards mini">${cards(t.p[0].hole)}</span><strong>${pos(t, 0)}</strong><span class="cards mini community">${cards(t.board)}</span><span class="grow"></span><b class="${t.net >= 0 ? 'green' : 'red'}">${signed(t.net)} BB</b>${icon('chev')}`, 'row')}</div>`
let archiveView = null, archiveRequest = 0, recentOffset = 0
const archiveSources = { random: '隨機', exercise: '指定情境', retry: '重打' }
const archiveDepths = [20, 40, 50, 100, 150, 200]
function localDay(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}
function archiveControls({ criteria: c, total, analyze }) {
  const blind = c.street === 'blind'
  const select = (name, label, options, value) =>
    `<label>${label}<select id="archive${name}"><option value="">全部</option>${
      Object.entries(options).map(([k, text]) =>
        `<option value="${k}"${k === String(value) ? ' selected' : ''}>${text}</option>`
      ).join('')
    }</select></label>`
  const options = (items, suffix = '') => Object.fromEntries(items.map(x => [x, x + suffix]))
  const date = (name, label, value) =>
    `<label>${label}<input type="date" id="archive${name}" value="${esc(value || '')}" min="0001-01-01" max="9999-12-31"></label>`
  const active = Object.values(c).some(x => x !== null && x !== undefined && x !== '')
  return `<div class="archiveQuery panel">
    <div class="archiveFields">
      ${select('Source', '牌局來源', archiveSources, c.source)}
      ${select('Position', '我的位置', options(positions), c.position)}
      ${select('Depth', '起始籌碼', options(archiveDepths, ' BB'), c.depth)}
      ${select('Street', '我的決策街次', { ...streets, blind: '可盲練的河牌' }, c.street)}
      ${date('From', '完成日期起', c.from)}${date('To', '完成日期迄', c.to)}
    </div>
    <div class="archiveCommands">
      ${btn('archiveDays:7', '近 7 天')}${btn('archiveDays:30', '近 30 天')}
      <div class="grow"></div>${btn('library:all', '清除條件')}${btn('archiveApply', '套用篩選', 'primary')}
    </div>
    <div id="archiveMessage" role="status" hidden></div>
  </div>
  <div class="handTools archiveResults">
    <strong>${active ? '符合條件' : '全部封存'} · ${total} 手</strong><div class="grow"></div>
    ${blind ? btn('blindStart:0', '從這頁連練 →', 'primary', '', total ? '' : 'disabled') : btn('archiveAnalyze', icon('chart', 16) + (analyze ? '收起分析' : '位置分析'), 'secondary', '', `aria-expanded="${analyze}" ${total ? '' : 'disabled'}`)}
    ${btn('exportArchive', '匯出 ' + total + ' 手', 'secondary', '', total ? '' : 'disabled')}
  </div>`
}
function routeReport(view) {
  const { criteria, routes, total } = view
  if (criteria.street!=='blind') return ''
  if (criteria.line) {
    const row = routes?.[0]
    return `<div class="panel routeReport"><b>${row ? esc(row.hero)+' 對 '+esc(row.opponent) : '原路線已變更'} · ${total} 手</b>
      <p>下方只列這條路線，可選原局盲練。作答後再看原牌覆盤。</p>
      ${btn('riverRoutes','回全部路線','secondary wide')}</div>`
  }
  if (!routes) return total ? btn('riverRoutes','分析河牌路線 · 顯示原動作統計','secondary wide') : ''
  const item = (r,i)=>{
    const count = (name,n)=>name+' '+n+' 手（'+Study.pct(n/r.n)+'）'
    return `<div class="routeItem">
      <b>${esc(r.hero)} 對 ${esc(r.opponent)} · ${r.n} 手</b>
      ${r.line.map((s,j)=>'<p>'+streets[j]+'　'+esc(s)+'</p>').join('')}
      <div class="routeCounts">${[count('跟注',r.call),count('棄牌',r.fold),count('加注',r.raise)].map(v=>'<span>'+v+'</span>').join('')}</div>
      ${btn('riverLine:'+i,'看這條路線 · '+r.n+' 手','secondary wide')}</div>`
  }
  const samples = routes.reduce((n,r)=>n+r.n,0)
  return `<section class="panel routeReport">
    <div class="handTools"><b>河牌路線 · ${routes.length} 類</b>${btn('hideRoutes','收起統計','secondary')}</div>
    <p>符合篩選的 ${total} 手中，${samples} 手從翻牌起單挑。按位置與決策前的行動順序分組，不分下注大小。每組以該組親自作答手數為分母。GTO 未評分。</p>
    ${routes.slice(0,4).map(item).join('') || '<p>目前沒有符合的路線。可放寬日期或位置。</p>'}
    ${routes.length>4?'<details><summary>其他路線 · '+(routes.length-4)+'</summary>'+routes.slice(4).map((r,i)=>item(r,i+4)).join('')+'</details>':''}
  </section>`
}
function archiveReport({ stats, criteria, total }) {
  if (!stats || !total) return ''
  const street = streets[criteria.street] || '全部街次'
  let decisions = 0
  const rows = positions.map(p => {
    const { hands, counts } = stats[p]
    if (!hands) return ''
    const n = counts.reduce((a, b) => a + b, 0)
    decisions += n
    return `<tr><th scope="row">${p}<small>${hands} 手</small></th><td>${n}</td>${counts.map(count =>
      `<td>${n ? Study.pct(count / n) + '<small>' + count + ' 次</small>' : '—'}</td>`
    ).join('')}</tr>`
  }).join('')
  return `<section class="panel streetStats archiveReport">
    <div class="studyHeading">位置分析<small>${street} · ${total} 手 · ${decisions} 次決策</small></div>
    <table aria-label="所有符合條件的手牌依位置統計"><thead><tr>
      <th>位置</th><th>決策</th><th>棄牌</th><th>過牌</th><th>跟注</th><th>下注或加注</th>
    </tr></thead><tbody>${rows}</tbody></table>
    <p>涵蓋符合條件的所有頁。比例以各位置的親自決策次數為分母，同一手可能決策多次。排除預設行動和重打前的歷史動作。樣本少時請先回看手牌。</p>
  </section>`
}
function archiveSelection(days) {
  const source = $('#archiveSource').value || ''
  const position = $('#archivePosition').value || ''
  const depth = $('#archiveDepth').value
  const street = $('#archiveStreet').value
  const from = $('#archiveFrom'), to = $('#archiveTo')
  if (days) {
    const now = new Date()
    to.value = localDay(now)
    now.setDate(now.getDate() - days + 1)
    from.value = localDay(now)
  }
  if ([from, to].some(el => el.validity && !el.validity.valid) ||
    (from.value && to.value && from.value > to.value)) {
    archiveMessage('請檢查日期，起日不得晚於迄日。下方保留上次查詢結果。')
    return
  }
  return openArchive({
    source, position, depth: depth ? Number(depth) : null,
    street: street === 'blind' ? street : street === '' || street == null ? null : Number(street),
    from: from.value || '', to: to.value || '',
    ...(street==='blind' && archiveView?.criteria?.routes ? {routes:true} : {}),
  }, 0, archiveView?.analyze)
}
function archiveMessage(message) {
  const status = $('#archiveMessage')
  if (!status) return
  status.textContent = message
  status.hidden = false
  document.querySelectorAll('.handLibrary .routeReport button, .handLibrary [data-do="riverRoutes"], .handLibrary [data-do^="blindStart:"], .handLibrary [data-do="exportArchive"], .handLibrary [data-do="archiveAnalyze"], .handLibrary [data-do^="handPage:"]').forEach(b => { b.disabled = true })
}
async function openArchive(criteria, offset = 0, analyze = false) {
  if (criteria.street === 'blind') analyze = false
  const request = ++archiveRequest
  archiveView = { loading: true }
  render()
  window.scrollTo(0, 0)
  try {
    while (syncing) await syncing
    if (request !== archiveRequest || page !== 'history') return
    const data = await queryArchive(criteria, offset, undefined, analyze)
    if (request !== archiveRequest || page !== 'history') return
    if (data.routes) data.routes.sort((a,b)=>b.n-a.n || a.key.localeCompare(b.key))
    archiveView = { criteria, offset, analyze, ...data }
  } catch {
    if (request !== archiveRequest || page !== 'history') return
    archiveView = { failed: true, criteria, analyze }
  }
  render()
}
function historyPage() {
  const full = archiveView
  const header = `<div class="title"><h2>手牌紀錄</h2><div class="grow"></div>
    ${btn('recent', '最近 500 手', full ? '' : 'primary')}
    ${btn('library:all', '完整紀錄', full ? 'primary' : '')}</div>`
  const section = (body) => '<section class="library handLibrary">' + header + body + '</section>'
  if (full?.loading) return section('<p role="status">讀取本機紀錄中…</p>')
  if (full?.failed) return section('<p role="alert">無法開啟完整紀錄。請關閉其他舊分頁後重試，或切回最近 500 手匯出。</p>')
  const recent = records.map((t, i) => ({ t, i })).filter(({ t }) => !onlyStar || t.star)
  const total = full ? full.total : recent.length
  const last = Math.max(0, Math.floor((total - 1) / archiveSize) * archiveSize)
  const offset = full ? full.offset : Math.min(recentOffset, last)
  const blind = full?.criteria.street === 'blind'
  const rows = full
    ? full.rows.map((t, i) => blind ? btn('blindStart:' + i,
        `<span>第 ${offset + i + 1} 手 · ${pos(t, 0)}<small>${handStamp(t)} · ${Number(t.depth)} BB</small></span>盲練 ${icon('chev', 15)}`, 'blindRow')
        : recordRow(t, i, true))
    : recent.slice(offset, offset + archiveSize).map(({ t, i }) => recordRow(t, i))
  const move = (to, label) => btn('handPage:' + to, label, 'secondary', '', to === offset ? 'disabled' : '')
  const pager = `<div class="handTools">${move(Math.max(0, offset - archiveSize), '上一頁')}
    <span aria-live="polite">${total ? offset + 1 : 0}–${offset + rows.length} / ${total} 手</span>
    ${move(Math.min(last, offset + archiveSize), '下一頁')}</div>`
  const tools = full
    ? archiveControls(full) + archiveReport(full) + routeReport(full)
    : `<div class="handTools">${btn('filter', onlyStar ? '顯示全部' : '只看標記', 'secondary')}${btn('export', '匯出近期 JSON', 'secondary')}</div>`
  const empty = blind ? '<p>這些條件下還沒有可盲練的河牌。可放寬篩選，或先用教練的新題練習底池賠率。</p>' +
    btn('riverCourse', '先練半池全下 · 5 手', 'secondary wide') : '<p>尚無符合的紀錄。</p>'
  const practice = blind
    ? btn('popularRiver','全部封存 · 近 30 天常見路線','secondary wide') + btn('blindHistory', '盲練紀錄與匯出', 'secondary wide') + '<p>只收錄可還原的單挑河牌首次面對下注、可完整跟注的決策。作答後揭示原動作。匯出的原牌含結局。</p>'
    : btn('blindLibrary', '從封存盲練河牌 →', 'secondary wide')
  return section(`${practice}${tools}${pager}<div class="panel">${rows.join('') || empty}</div>
    ${rows.length > 8 ? pager : ''}
    <p>${full ? '依完成時間排序，日期以裝置當地時間為準。只列成功封存的牌局，匯出包含所有符合條件的完整手牌摘要。' : '近期匯出包含最近 500 手，不受標記篩選影響。'}
    ${blind ? '選一手開始，作答後可連練下一手。' : '點選手牌可重播或重打。'}一般牌桌缺少匹配基準，GTO 未評分。</p>`)
}

function publicHand(t, session) {
  return {
    ...summary(t),
    correctedShowdown: showdownAudit(t),
    journal: journalHand(t, session),
    table: t.id + 1,
    number: t.num,
    depth: t.depth,
    source: t.replay ? 'retry' : t.exercise ? 'exercise' : 'random',
    version: t.version || 'legacy',
    completedAt: t.completedAt,
    decisions: t.log.flatMap((a, index) =>
      a.i === 0 && a.at ? [{ index, at: a.at, hinted: a.hinted }] : [],
    ),
  }
}
function downloadHands(name, rows, header = null) {
  const link = document.createElement('a')
  link.download = name
  const parts = [header ? JSON.stringify(header).slice(0, -1) + ',"rows":[' : '[']
  for (const row of rows) {
    if (parts.length > 1) parts.push(',\n')
    parts.push(row)
  }
  parts.push(header ? ']}' : ']')
  link.href = URL.createObjectURL(new Blob(parts, { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

let statsScope = 'random'
function streetStats(playerHands) {
  const counts = streets.map(() => [0, 0, 0, 0])
  let n = 0
  for (const actions of playerHands) {
    for (const a of actions) {
      if (!Number.isInteger(a.street) || !counts[a.street]) continue
      const index = archiveActionIndex(a)
      if (index < 0) continue
      counts[a.street][index]++
      n++
    }
  }
  return `<section class="panel streetStats">
    <div class="studyHeading">我的逐街動作<small>GTO 未評分 · ${n} 次決策</small></div>
    <table><thead><tr><th>街次</th><th>棄牌</th><th>過牌</th><th>跟注</th><th>下注或加注</th></tr></thead>
    <tbody>${counts.map((row, i) => {
      const total = row.reduce((sum, x) => sum + x, 0)
      return `<tr><th scope="row">${streets[i]}<small>${total} 次</small></th>${row.map(count =>
        `<td>${total ? Study.pct(count / total) + '<small>' + count + ' 次</small>' : '—'}</td>`
      ).join('')}</tr>`
    }).join('')}</tbody></table>
    <p>以各街的實際決策次數為分母，同一手可能行動多次。只計入你親自選擇的動作。一般牌桌沒有匹配的求解基準，未計算 GTO 頻率或 EV 損失。</p>
  </section>`
}
const opponentLabels=['自願入池','翻前加注','再加注','翻牌持續下注']
// Keep only public opportunity evidence and stable replay keys. Fetch a
// complete replay only when its exact row is requested.
const OpponentArchive=(()=>{
  let report
  const select=(key,title,choices,value)=>`<label>${title}<select id="opp${key}">${choices.map(([v,name])=>
    `<option value="${v}"${v===value?' selected':''}>${name}</option>`).join('')}</select></label>`
  const action=(cmd,name,cls='secondary')=>btn('oppa:'+cmd,name,cls)
  function render() {
    const {who,seat,table,days,rows,hands,missing,range,depth,players,matched,unknown}=report
    show('五桌對手 · 完整封存',`<section class="riverWorkshop oppArchive">
      <div class="archiveFields">
        ${select('Who','對手',seats.slice(1).map((v,i)=>[i+1,v]),who)}
        ${select('Seat','對手位置',[['','全部'],...positions.map(v=>[v,v])],seat)}
        ${select('Table','桌號',[[0,'全部'],...[1,2,3,4,5].map(n=>[n,'桌 '+n])],table)}
        ${select('Days','完成日期',[[7,'近 7 天'],[30,'近 30 天'],[0,'不限日期']],days)}
        ${select('Depth','有效起始深度',[[0,'全部'],[20,'≤20 BB'],[50,'>20 至 50 BB'],[100,'>50 BB']],depth)}
        ${select('Players','決策前在局',[[0,'全部'],[2,'單挑'],[3,'三人'],[4,'四至六人']],players)}
      </div>
      ${action('apply','套用篩選','primary wide')}
      <p>${seats[who]} · ${seat||'所有位置'} · ${table?'桌 '+table:'所有桌'} · ${range}</p>
      <b>符合條件的隨機局 ${hands} 手</b>
      <p>其中符合機會篩選 ${matched} 手 · ${rows.flat().length} 項機會</p>
      ${unknown?`<p>缺少深度或投入證據 ${unknown} 項，${depth||players?'已排除':'僅計入不限深度與人數的統計'}。</p>`:''}
      <details><summary>如何計算深度與人數？</summary>
        <p>各項以本手第一次有機會時為準。在局人數含行動者與未棄牌的全下者。有效起始深度取行動者與當時仍在局的最深對手，兩者起始籌碼的較小值。</p>
        <p>先依桌號、日期與位置選手牌，再依深度與人數篩選各項機會。自願入池和翻前加注看整手翻前是否發生，可能晚於首次機會。</p></details>
      ${hands?rows.map((list,j)=>{
        const hits=list.filter(x=>x.hit).length
        return list.length?action('detail-'+j+'-0',opponentLabels[j]+'　'+hits+' / '+list.length+' · '+Study.pct(hits/list.length),'secondary wide'):
          `<p>${opponentLabels[j]} · 無樣本</p>`
      }).join(''):'<p>這個篩選沒有已封存的隨機局。可換桌或放寬期間。</p>'}
      ${missing.length?action('detail-4-0','缺加注權證據 · '+missing.length+' 手','secondary wide'):''}
      ${matched?action('save','匯出所有頁面機會 · JSON','secondary wide'):''}
      <div id="oppSave" role="status"></div>
      <small>按本機完成日期，含今天。只讀已封存的六人隨機局，排除重打與情境。每項每手最多一次。盲注不算自願入池。缺加注權的步驟不推算加注機會，其他可驗證動作仍保留。樣本可能重疊，不能直接推論對手策略。</small></section>`)
  }
  async function load(who,seat,table,days,depth=0,players=0) {
    const now=Date.now(),start=new Date(now)
    start.setDate(start.getDate()-days+1)
    const from=days?localDay(start):'',to=days?localDay(new Date(now)):''
    report=null
    const data={who,seat,table,days,depth,players,from,to,matched:0,unknown:0,range:days?from+' 至 '+to:'不限日期',hands:0,missing:[],rows:[[],[],[],[]]}
    show('五桌對手 · 完整封存','正在核對行動機會…')
    const anchor=$('#modal .content')
    try {
      await queryArchive({source:'random',from,to},0,undefined,false,(t,id)=>{
        if (!t.done || t.replay || t.exercise || t.tournament || !Array.isArray(t.log) ||
            (table && table!==t.id+1) || (seat && pos(t,who)!==seat) || t.completedAt>now) return
        data.hands++
        let matched=false
        const contexts=new Map()
        const evidence=(step,hit,start=step)=>{
          if (!contexts.has(start)) contexts.set(start,Study.opponentContext(t,start))
          const ctx=contexts.get(start)
          if (!ctx && (players||depth)) return null
          if (players && Math.min(ctx.players,4)!==players) return null
          if (depth && (ctx.depth<=20?20:ctx.depth<=50?50:100)!==depth) return null
          const a=t.log[step-1]
          return {id,step,hit,start,ctx,move:a.action,position:pos(t,who),label:a.label,amount:a.amount}
        }
        const missing=t.log.findIndex(a=>a.i===who && (a.s===0||a.s===1) && typeof a.canRaise!=='boolean')
        const absent=missing>=0 && evidence(missing+1,false)
        if (absent) data.missing.push(absent)
        Study.opponentReport([t])[who-1].forEach((entries,j)=>{
          for (const {step,hit,start} of entries) {
            const row=evidence(step,hit,start)
            if (!contexts.get(start)) data.unknown++
            if (row) {data.rows[j].push(row);matched=true}
          }
        })
        if (matched) data.matched++
      })
      if (modal.open && anchor===$('#modal .content')) {report=data;render()}
    } catch {
      if (modal.open && anchor===$('#modal .content')) show('五桌對手','封存讀取失敗，未顯示不完整統計。請檢查本機儲存空間。')
    }
  }
  // Export the displayed snapshot, including all pages. File-local hand numbers
  // connect overlapping metrics without exporting session keys or any cards.
  function saveReport() {
    const out=$('#oppSave')
    if (!out) return
    const {who,seat,table,days,depth,players,from,to,hands,matched,rows,unknown,missing}=report
    for (const [key,v] of Object.entries({Who:who,Seat:seat,Table:table,Days:days,Depth:depth,Players:players})) {
      if ($('#opp'+key).value!==String(v)) return out.textContent='條件已變更，請先套用篩選。'
    }
    try {
      const numbers=new Map(),items=[]
      const metrics=rows.map((list,j)=>{
        const metric=opponentLabels[j],seen=new Set()
        let hits=0
        for (const {id,start,step,hit,ctx,position,move,amount} of list) {
          if (id.length!==4 || !id.every(Number.isSafeInteger) || !positions.includes(position) ||
              !['raise','call','fold'].includes(move) || !Number.isFinite(amount)) throw Error()
          const key=JSON.stringify(id)
          if (!numbers.has(key)) numbers.set(key,numbers.size+1)
          if (seen.has(key)) throw Error()
          seen.add(key)
          if (hit) hits++
          items.push(JSON.stringify({metric,hand:numbers.get(key),day:localDay(new Date(id[0])),
            table:id[2],number:id[3],position,start,step,move,amount,hit,context:ctx}))
        }
        return {metric,hits,opportunities:list.length}
      })
      if (numbers.size!==matched) throw Error()
      downloadHands('riverlab-opportunities.json',items,{
        format:'riverlab-opportunities',schema:1,version:riverlabVersion,source:'random',
        filters:{opponent:seats[who],position:seat||null,table:table||null,days:days||null,from:from||null,to:to||null,
          depthBB:({20:'<=20',50:'>20 and <=50',100:'>50'})[depth]||null,
          players:players===4?'4-6':players?String(players):null},
        handsBeforeContext:hands,matchedHands:matched,total:items.length,metrics,
        unknownContextBeforeFilter:unknown,missingRaiseEvidenceHands:missing.length,
        definitions:{hand:'檔內去重編號，同手可有多項指標',day:'本機完成日',start:'首次機會步驟，context 為該步驟前的狀態',
          step:'判定命中與否的動作步驟，從 1 起算',amount:'單位 BB，加注記本街加至額，跟注記新增額',
          depth:'行動者與最深在局對手的起始籌碼取較小值，單位 BB',players:'含行動者與未棄牌的全下者',
          context:'paid 累計投入、left 餘額、before 底池、call 需跟額均為 BB，allIn 為已全下人數，證據不足時 context 為 null'}
      })
      out.textContent='已建立 '+matched+' 手 · '+items.length+' 項機會，不含任何牌張。'
    } catch {out.textContent='無法核對整份資料，未匯出。請重新套用篩選。'}
  }
  function detail(j,offset) {
    const list=j===4?report.missing:report.rows[j]
    const title=opponentLabels[j]||'缺加注權證據'
    show(seats[report.who]+' · '+title,`<section class="riverWorkshop">
      ${action('back','回篩選結果')}
      <p>第 ${offset+1}–${Math.min(offset+10,list.length)} 手，共 ${list.length} 手</p>
      ${list.slice(offset,offset+10).map(({id,step,hit,position,label,amount,ctx,start},i)=>`<section>
        <b>${localDay(new Date(id[0]))} · 桌 ${id[2]} · 第 ${id[3]} 手 · ${position}</b>
        <p>步驟 ${step} · ${j===4?'缺加注權紀錄':(hit?'有':'未')+title} · ${esc(label)}${amount?' '+esc(String(amount))+' BB':''}</p>
        ${ctx?`<p>機會在步驟 ${start} · 有效 ${ctx.depth} BB · ${ctx.players} 人在局（已全下 ${ctx.allIn} 人）</p>
          <small>決策前底池 ${ctx.before} BB · 已投入 ${ctx.paid} BB · 剩餘 ${ctx.left} BB · 需跟 ${ctx.call} BB</small>`:'<p>深度與投入無法核對</p>'}
        ${action('hand-'+j+'-'+(offset+i),'回看原手','secondary wide')}</section>`).join('')}
      <div class="coachActions">${offset?action('detail-'+j+'-'+(offset-10),'上一頁'):''}${offset+10<list.length?action('detail-'+j+'-'+(offset+10),'下一頁'):''}</div>
    </section>`)
  }
  async function command(arg) {
    const [op,metric,index]=arg.split('-'),j=+metric,n=+index
    if (op==='open') return load(1,'',0,7)
    if (op==='apply') return load(+$('#oppWho').value,$('#oppSeat').value,+$('#oppTable').value,+$('#oppDays').value,+$('#oppDepth').value||0,+$('#oppPlayers').value||0)
    if (!report) return
    if (op==='save') return saveReport()
    if (op==='back') return render()
    if (op==='detail') return detail(j,n)
    if (op==='hand') {
      const item=(j===4?report.missing:report.rows[j])[n]
      const anchor=$('#modal .content')
      try {
        const [t]=await routeHands([item.id])
        if (!modal.open || anchor!==$('#modal .content')) return
        const a=t?.log?.[item.step-1]
        if (!a || JSON.stringify(Study.opponentContext(t,item.start))!==JSON.stringify(item.ctx) || a.i!==report.who || a.amount!==item.amount || a.label!==item.label ||
          JSON.stringify(journalId(t,item.id[1]))!==JSON.stringify(item.id)) throw Error()
        review(t,action('detail-'+j+'-'+(n-n%10),'回對手機會清單','secondary wide'))
      } catch {if (modal.open && anchor===$('#modal .content')) show('無法核對原手','封存已變動或無法讀取。')}
    }
  }
  return {command}
})()
function opponentPanel() {
  const report=Study.opponentReport(records)
  const cell=(rows,i,j)=>{
    if (!rows.length) return '<span>無樣本</span>'
    const hits=rows.filter(x=>x.hit).length
    return btn('opp:'+i+'-'+j+'-0',Study.pct(hits/rows.length)+' · '+hits+' / '+rows.length,'secondary')
  }
  return `<section class="panel box opponentReport">
    <div class="studyHeading">五桌對手 · 隨機局<small>次數 / 機會數</small></div>
    ${btn('oppa:open','完整封存 · 按桌、位置與日期查詢','secondary wide')}
    <p>最近 500 手內的隨機局，合併各桌同名模擬對手，排除情境與重打。點比例可看每次機會。樣本少時波動大，不能據此認定打法。</p>
    ${report.map((row,i)=>`<details><summary>${seats[i+1]} · 自願入池 ${row[0].filter(x=>x.hit).length} / ${row[0].length} 手</summary>
      ${row.map((rows,j)=>`<div><span>${opponentLabels[j]}</span>${cell(rows,i,j)}</div>`).join('')}</details>`).join('')}
    <p>每手每項最多計一次。入池須自願付費，盲注不算。翻前加注需有合法加注機會，再加注限面對一次加注且可再加。持續下注只計翻前最後加注者於翻牌首次行動前無人下注且可下注。缺加注權紀錄不推算。</p></section>`
}
function opponentDetail(arg) {
  const [i,j,start]=arg.split('-').map(Number)
  const rows=Study.opponentReport(records)[i]?.[j]
  if (!rows?.length) return
  const nav=(offset,label)=>btn('opp:'+i+'-'+j+'-'+offset,label,'secondary')
  show(seats[i+1]+' · '+opponentLabels[j],`<div class="riverWorkshop">
    <p>${rows.filter(r=>r.hit).length} / ${rows.length} 手 · 第 ${start+1}–${Math.min(start+10,rows.length)} 手</p>
    ${rows.slice(start,start+10).map(({index,step,hit})=>{
      const t=records[index],a=t.log[step-1]
      return `<section><b>桌 ${t.id+1} · 第 ${t.num} 手 · ${pos(t,i+1)}</b>
      <p>步驟 ${step} · ${hit?'有':'未'}${opponentLabels[j]} · ${esc(a.label)}${a.amount?' '+a.amount+' BB':''}</p>
      ${btn('record:'+index,'回看原手','secondary wide')}</section>`
    }).join('')}
    <div class="coachActions">${start?nav(start-10,'上一頁'):''}${start+10<rows.length?nav(start+10,'下一頁'):''}</div></div>`)
}
function statsPage() {
  const pool = records.filter(
    (t) =>
      statsScope === 'all' ||
      (statsScope === 'random'
        ? !t.exercise && !t.replay
        : statsScope === 'retry'
          ? t.replay
          : t.exercise && !t.replay),
  )
  const d = Study.diagnose(pool, Academy.ranges)
  const diff = Object.values(d.report).flatMap((r) => r.diff)
  const ratio = (a, b) => (b ? Study.pct(a / b) : '—')

  let n = pool.length,
    total = pool.reduce((sum, r) => sum + r.net, 0)
  const playerHands = pool.map(t => journalHand(t, started).actions.filter(a => a.source === 'player'))
  const preflop = playerHands.map(actions => actions.filter(a => a.street === 0)).filter(a => a.length)
  const percentage = fn => ratio(preflop.filter(actions => actions.some(fn)).length, preflop.length)
  let series = [0]
  for (let t of [...pool].reverse()) series.push(series.at(-1) + t.net)
  let max = Math.max(...series),
    min = Math.min(...series),
    y = (v) => 180 - (160 * (v - min)) / (max - min || 1)
  let line = series.map((v, i) => [(i * 800) / (n || 1), y(v)].join(',')).join(' ')
  return `<section class="library"><div class="title"><h2>數據分析</h2></div>
<div class="segments scope">${[
    ['random', '隨機牌局'],
    ['preset', '指定情境'],
    ['retry', '重打'],
    ['all', '全部'],
  ]
    .map(([k, name]) => btn('scope:' + k, name, statsScope === k ? 'chosen' : ''))
    .join('')}</div>
 <div class="metrics">${[
   ['完成手數', n],
   ['淨輸贏', signed(total) + ' BB'],
   ['VPIP 入池率', percentage((a) => a.amount > 0)],
   ['PFR 加注率', percentage((a) => a.action === 'raise')],
 ]
   .map(([label, v]) => `<div>${label}<b>${v}</b></div>`)
   .join('')}</div>
 <div class="panel chart"><h3>累計輸贏 · BB</h3>${n ? `<svg viewBox="0 0 800 200"><path d="M0 ${y(0)}h800" stroke="#525960" stroke-dasharray="5 5"/><polyline points="${line}" fill="none" stroke="#bfff55" stroke-width="3"/></svg>` : '<p>這組還沒有完成的手牌。首手在「指定情境」，下一手起才是隨機牌局。</p>'}
 ${positions
   .map((p) => {
     let a = pool.filter((t) => pos(t, 0) === p)
     return `<div class="event"><b>${p}</b>${a.length} 手<span>${signed(a.reduce((s, r) => s + r.net, 0))} BB</span></div>`
   })
   .join('')}</div>

 ${streetStats(playerHands)}
 ${['random','all'].includes(statsScope)?opponentPanel():''}
 <p>上方依最近 500 手篩選。入池率和加注率以翻牌前親自決策的 ${preflop.length} 手為分母，排除預設動作和重打起點前的歷史。以下進階分析只看目前篩選中的隨機牌局。</p>
 <section class="panel box"><div class="studyHeading">翻牌前與持續下注<small>實際次數 / 機會數</small></div>
 <div class="metrics">${[
   ['3-bet 再加注', d.three, d.threeOpp],
   ['翻牌持續下注', d.cbet, d.cbetOpp],
 ]
   .map(([k, a, b]) => `<div>${k}<b>${ratio(a, b)}　<small>${a} / ${b}</small></b></div>`)
   .join('')}</div>
 <div class="studyHeading">開池對照 · 100 BB<small>目前參考表</small></div>
 ${Study.spots
   .map((p) => {
     let a = d.report[p]
     return `<div class="event breakdown"><b>${p}</b>${a.raised} / ${a.opp}　${ratio(a.raised, a.opp)}<span>${a.diff.length} 手不同</span>${btn('lab.mode:' + p, '加練 ' + icon('chev', 14), 'studyLink')}</div>`
   })
   .join('')}
 <p class="fine">僅對照起始 100 BB、前面無人入池的第一個決策。偏離目前開池表值得覆盤，不能單憑輸贏或表格認定是錯誤。</p>
 ${
   diff.length
     ? `<h3>與參考表不同的手牌</h3>${diff
         .slice(0, 12)
         .map(
           (a) =>
             `<div class="event breakdown"><b>${a.spot}</b>${a.k} · ${a.label}<span>表內${a.expected ? '加注' : '棄牌'}</span>${btn('record:' + records.indexOf(a.t), '回看', 'studyLink')}${btn('lab.practice:' + a.spot + '-' + a.k, '練這題', 'studyLink')}</div>`,
         )
         .join('')}`
     : ''
 }
 </section></section>`
}
function summary(t) {
  return {
    position: pos(t, 0),
    hero: t.p[0].hole,
    board: t.board,
    initialBB: t.p.map((p) => [pos(t, p.id), p.initial]),
    netBB: t.net,
    actions: t.log.map((a) => [
      streets[a.s],
      pos(t, a.i),
      a.label,
      a.amount,
      'potBefore',
      a.before,
    ]),
    showdown: t.show ? live(t).map((p) => [pos(t, p.id), p.hole]) : [],
  }
}
let reviewing = null
function displayFrame(i) {
  const t = handFrame(reviewing, i),
    size = reviewing.log.length,
    last = t.log.at(-1)
  const nextAction = t.done ? '結束' : pos(t, t.turn) + ' ' + seats[t.turn] + ' 行動'
  show(
    '逐步重播 · ' + i + ' / ' + size,
    `<div class="playfield replayField">${felt(t)}</div>
 <div class="frameText"><span>${last ? seats[last.i] + ' ' + last.label + (last.amount ? ' ' + last.amount + ' BB' : '') : '已投入大小盲'}</span><b>${nextAction}</b></div>
 <div class="studyButtons frameButtons">${btn('frame:' + (i - 1), '上一步', 'secondary', '', i ? '' : 'disabled')}${btn('summary', '回到覆盤', 'secondary')}${btn('frame:' + (i + 1), '下一步', 'primary', '', i < size ? '' : 'disabled')}</div>
 ${!t.done && t.turn === 0 ? btn('retry:' + i, '從這裡重打', 'secondary wide') : ''}`,
  )
}
const blindFields = ['model', 'version', 'day', 'offset', 'id', 'index', 'at', 'hole', 'board', 'hero', 'opponent',
  'call', 'before', 'range', 'assumption', 'choice', 'retry', 'wins', 'ties', 'n', 'callEV', 'status', 'delayed', 'reviewOf', 'stage']
function blindDateValid(r) {
  if (['1.3.7','1.3.8','1.3.9'].includes(r.version)) return r.day === undefined && r.offset === undefined
  if (!Number.isInteger(r.offset) || r.offset < -840 || r.offset > 720) return false
  return new Date(r.at - r.offset * 60000).toISOString().slice(0, 10) === r.day
}
function blindFileRows(input) {
  if (Array.isArray(input)) return input
  const { format, model, schemaVersion, total, pending, complete, rows } = input ?? {}
  if (format !== 'riverlab-blind' || schemaVersion !== 1 || model !== 'river-range-1' ||
      !Array.isArray(rows) || total !== rows.length || !Number.isInteger(pending) ||
      pending < 0 || pending > total || complete !== true) throw Error('Incomplete file')
  return rows
}
// Check a standalone file in its original order, without borrowing missing
// parents from local history. The export has no hidden cards or action log.
async function auditBlind(input, active = () => true, progress = () => {}) {
  const file = blindFileRows(input)
  if (!Array.isArray(file) || !file.length) throw Error('Not a blind journal')
  const local = await readBlind()
  if (!local.complete) throw Error('Local read failed')
  const key = r => JSON.stringify([r.id, r.index, r.at])
  const spot = r => JSON.stringify([r.hole, r.board, r.hero, r.opponent, r.before, r.call])
  const known = new Map(), decisions = new Map(), seen = new Map()
  const serialize = r => JSON.stringify(r, blindFields)
  for (const r of local.rows) if (validBlind(r)) {
    known.set(key(r), serialize(r))
    decisions.set(JSON.stringify([r.id, r.index]), spot(r))
  }
  const result = { invalid: 0, conflict: 0, duplicate: 0, missing: 0, fresh: 0 }
  const rows = [], additions = [], originals = new Set(), accepted = new Set(), now = Date.now()
  for (const [i, r] of file.entries()) {
    if (i && i % 100 === 0) {
      progress(i, file.length)
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    if (!active()) return null
    if (!validBlind(r) || r.status !== 'unscored' || r.index < 0 ||
        !Number.isSafeInteger(r.at) || r.at < 0 || r.at > now ||
        !r.id.every(n => Number.isSafeInteger(n) && n >= 0) ||
        typeof r.version !== 'string' || !/^1[.]3[.](7|8|9|10|11|12|13|14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30)$/.test(r.version) || !blindDateValid(r) ||
        Object.keys(r).some(k => !blindFields.includes(k)) ||
        JSON.stringify(r.assumption) !== JSON.stringify(riverRanges[r.range]) ||
        (r.delayed === true ? !r.retry : ['delayed','reviewOf','stage'].some(k => k in r))) {
      result.invalid++
      continue
    }
    const { n, wins, ties, equity } = Study.river(r.hole, r.board, riverRanges[r.range], evaluate)
    const ev = equity * (r.before + r.call) - r.call
    if (!Number.isFinite(ev) || r.n !== n || r.wins !== wins || r.ties !== ties ||
        Math.abs(ev - r.callEV) > 1e-7) {
      result.invalid++
      continue
    }
    const id = key(r), decision = JSON.stringify([r.id, r.index]), value = serialize({ ...r, callEV: ev })
    if ((decisions.has(decision) && decisions.get(decision) !== spot(r)) ||
        (known.has(id) && known.get(id) !== value) || (seen.has(id) && seen.get(id) !== value)) {
      result.conflict++
      continue
    }
    if (seen.has(id)) {
      result.duplicate++
      continue
    }
    seen.set(id, value)
    decisions.set(decision, spot(r))
    if (!r.retry) originals.add(decision)
    else if (!r.delayed && !originals.has(decision)) {
      result.missing++
      continue
    }
    // Only the derived value is used when deciding whether to schedule.
    rows.push({ ...r, callEV: ev })
  }
  blindReviews(rows, now, accepted)
  for (const r of rows) {
    if (r.delayed && !accepted.has(r)) result.missing++
    else if (known.has(key(r))) result.duplicate++
    else {
      result.fresh++
      additions.push(r)
    }
  }
  result.legacy = rows.some(r => !r.day)
  if (result.fresh && !result.missing && !result.invalid && !result.conflict)
    result.plan = BlindImport.preview(local, additions)
  return result
}
function blindPlanText(plan) {
  if (!plan) return '請先補存待寫作答，並確認本機紀錄與複習關聯完整。'
  if (plan.issue) return plan.issue
  return `到期 ${plan.before} → ${plan.after} 手。原本的作答會保留。`
}
async function applyBlindPlan(undo) {
  const plan = undo ? modal.blindUndo : $('#blindCheck')?.plan
  if (!modal.open || !plan || plan.issue) return
  modal.blindUndo = null
  show('更新盲練紀錄', '<p id="blindBusy">正在核對本機紀錄…</p>')
  const target = $('#blindBusy')
  let note
  try {
    await BlindImport.commit(plan)
    blindPlan = []
    refreshBlindHome()
    note = (undo ? '已撤回 ' : '已合併 ') + plan.count + ' 筆盲練紀錄。'
  } catch {
    note = '未寫入。請重新核對本機紀錄、其他分頁和剩餘空間。'
  }
  if (modal.open && target === $('#blindBusy'))
    show('盲練紀錄', '<p>' + note + '</p>' + btn('blindHistory', '查看紀錄與複習', 'primary wide'))
  else toast(note)
}
async function showBlindCheck(input) {
  const file = input.files?.[0], output = $('#blindCheck')
  if (!file || !output) return
  const active = () => modal.open && output === $('#blindCheck') && input.files[0] === file
  output.plan = null
  output.textContent = '正在本機核對…'
  try {
    const rows = JSON.parse(await file.text())
    if (!active()) return
    const result = await auditBlind(rows, active, (i, n) => { output.textContent = `已檢查 ${i} / ${n}` })
    if (!active() || !result) return
    const { fresh, duplicate, invalid, missing, conflict } = result
    output.innerHTML = `共 ${blindFileRows(rows).length} 筆。相符新紀錄 ${fresh}，重複 ${duplicate}，格式或算式異常 ${invalid}，複習或重試關聯異常 ${missing}，內容衝突 ${conflict}。尚未寫入資料。`
    if (result.legacy || Array.isArray(rows))
      output.innerHTML += '<br>舊版作答依本機日期推算，跨時區可能使複習關聯不符。清單檔無法檢查漏筆。'
    if (invalid || missing || conflict) output.innerHTML += '<br>整批暫停。請使用完整、未修改的原始備份。'
    else if (fresh) {
      output.innerHTML += '<br>' + blindPlanText(result.plan)
      if (result.plan && !result.plan.issue) {
        output.plan = result.plan
        output.innerHTML += btn('mergeBlind', '確認合併 ' + fresh + ' 筆', 'primary wide')
      }
    }
  } catch {
    if (active()) output.textContent = '無法辨識檔案或讀取本機紀錄。未寫入資料。'
  }
}
async function blindHistory(download = false) {
  const data = await readBlind()
  const { rows, pending, complete } = data
  if (download) {
    const items = rows.map(r => JSON.stringify(r, blindFields))
    if (download === 'backup') return downloadHands('riverlab-blind-v1.json', items, {
      format: 'riverlab-blind', schemaVersion: 1, model: 'river-range-1',
      total: rows.length, pending, complete, exportedAt: new Date().toISOString(),
    })
    return downloadHands('riverlab-blind' + (complete ? '' : '-partial') + '.json', items)
  }
  modal.blindUndo = BlindImport.preview(data)
  const undo = modal.blindUndo
  const recent = blindFirst(rows), groups = blindStats(recent)
  pairedRiver = null
  const followUp = complete ? blindRecommendation(recent) : ''
  const { due, total, pending: waiting } = blindReviews(rows)
  blindPlan = complete ? due : []
  const reviewBox = complete && waiting ? `<section><b>間隔複習 · 排程中 ${waiting} 手 · 到期 ${total} 手</b>
    <p>首答在假設下選了較低 EV 的動作，隔天再練。通過後隔 3、7 天再測，失誤回到隔天。只看原假設，當場重試不推進。</p>
    ${due.length ? btn('blindDue', '練到期題 · ' + due.length + ' 手 →', 'primary wide') : '<p>今天沒有到期題。</p>'}</section>` : ''
  show('河牌盲練紀錄', `<div class="riverWorkshop">
    ${complete ? '' : '<b role="alert">讀取失敗，僅列本頁待存作答。</b>'}
    <p>共 ${rows.length} 次作答，含待存 ${pending} 次。以下取最近 ${groups[0].n + groups[1].n} 手不同原牌的首次盲練（最多 100 手），換範圍重試和重複作答不計。</p>
    ${btn('extra:list-0','路線加練紀錄與到期題','secondary wide')}
    ${reviewBox}
    ${followUp}
    ${groups.map(({ n, calls, costlyCalls, costlyFolds }, i) => {
      const tip = costlyCalls > costlyFolds ? '先數能贏的組合，確認權益足以支付跟注。' :
        costlyFolds > costlyCalls ? '棄牌前先檢查是否低估了能贏或平手的組合。' : '比較兩種假設下的跟注門檻與權益。'
      return `<section><b>${riverRanges[i].join('、')} · ${n} 手</b>
        ${n ? `<p>跟注 ${calls} 次（${Study.pct(calls / n)}），棄牌 ${n - calls} 次。</p>
        <p>跟注 EV 為負仍跟注 ${costlyCalls} 次，為正卻棄牌 ${costlyFolds} 次。</p>
        <p>${tip}</p>` : '<p>還沒有這個假設的首答。</p>'}</section>`
    }).join('')}
    <p>river-range-1 · 假設範圍內每個合法組合等權，逐組枚舉，比較跟注與棄牌。原牌 GTO 未評分。樣本與選題不同，不能推論長期進步。</p>
    ${pending ? btn('blindFlush', '重試寫入', 'secondary wide') : ''}
    ${rows.length && complete ? btn('blindBackup', '下載盲練備份 v1', 'primary wide') : ''}
    ${rows.length ? btn('blindExport', complete ? '匯出所有盲練作答' : '僅匯出待存作答', 'secondary wide') : ''}
    ${undo ? `<details><summary>撤回最新盲練匯入 · ${undo.count} 筆</summary>
      <p>${blindPlanText(undo)} 建議先下載完整備份。</p>
      ${undo.issue ? '' : btn('undoBlind', '確認撤回最新批次', 'secondary wide')}</details>` : ''}
    <details><summary>核對與合併盲練備份</summary>
      <p>選擇盲練備份 v1 或舊版 JSON 清單。先逐組重算 EV、核對首答和排程。無法證明原始牌局真實性。確認前關閉即可取消。</p>
      <input type="file" accept=".json,application/json" id="blindFile" aria-label="選擇盲練備份">
      <p id="blindCheck" role="status"></p></details>
    ${btn('close', '關閉紀錄', 'primary wide')}</div>`)
}
let blindRun = null, blindPlan = []
let routeReset
function savedRouteAnswers(marker,records) {
  return marker.times.map((at,i)=>{
    const matches=records.filter(r=>r.at===at && JSON.stringify(r.id)===JSON.stringify(marker.ids[i]))
    const r=matches[0]
    if (matches.length!==1 || !validBlind(r) || r.retry) return null
    const {hole,board,choice,range,call,before}=r
    const {wins,ties,n,equity}=Study.river(hole,board,riverRanges[range],evaluate)
    const total=before+call, ev=equity*total-call, edge=(2*wins+ties)*total-2*n*call
    if (ev!==r.callEV || n!==r.n || wins!==r.wins || ties!==r.ties) return null
    return {hole,board,choice,range,call,total,wins,ties,n,ev,edge,lower:choice==='call'?edge<0:edge>0}
  })
}
const RoutePractice=(()=>{
  const db='riverlab-route-practice'
  let session,source,index,retrying,invited,busy=false
  const key=q=>[...q.hole].sort().join('')+'/'+[...q.board].sort().join('')
  function focus(rows) {
    return rows.filter(r=>r.lower).sort((a,b)=>Math.abs(b.ev)-Math.abs(a.ev))[0]
  }
  // Store the local calendar day with each attempt. Manual retries never
  // advance the 1/3/7-day schedule or enter a fresh sample.
  let catalog,delayed=false
  function schedule(q) {
    const first=q.attempts[0]
    if (!first || first.match) return
    let stage=0, due=Date.parse(first.day)+86400000
    for (const a of q.attempts) {
      if (!a.delayed || Date.parse(a.day)<due) continue
      stage=a.match?stage+1:0
      if (stage===3) return
      due=Date.parse(a.day)+[1,3,7][stage]*86400000
    }
    return due
  }
  const today=()=>Date.parse(localDay(new Date(Date.now())))
  async function backlog() {
    const rows=(await answerJournal(db)).reverse()
    const queue=[]
    let pending=0,unfinished
    const day=today()
    rows.forEach((r,i)=>r.questions.forEach((q,j)=>{
      if (!q.attempts.length) {
        pending++
        if (!unfinished) unfinished=r
      }
      const due=schedule(q)
      if (due) queue.push({due,i,j})
    }))
    queue.sort((a,b)=>a.due-b.due)
    return {rows,queue,ready:queue.filter(x=>x.due<=day),pending,unfinished}
  }
  let lastDay,remaining=0
  async function home() {
    try {
      const {rows,ready,pending,queue}=await backlog()
      const day=today()
      const changed=lastDay!==undefined && lastDay!==day
      lastDay=day
      const status=rows.length?'到期 '+ready.length+' 手 · 未答 '+pending+' 手':
        '尚無加練紀錄。常見路線首答有誤時，可換新牌練習。'
      return `<div class="riverTransfer"><b>路線加練</b>
        <p>${changed?'已按新日期更新 · ':''}${status}</p>
        ${ready.length?'<p>優先複習最早到期的跟棄誤判。與原牌分開計算。</p>':
          queue.length?'<p>下次複習 '+new Date(queue[0].due).toISOString().slice(0,10)+'</p>':''}
        ${rows.length?'<div class="coachActions">'+
          (ready.length?btn('extra:due','連練到期題','primary'):'')+
          (pending?btn('extra:continue','接續未答題',ready.length?'secondary':'primary'):'')+
          btn('extra:list-0','加練紀錄','secondary')+'</div>':''}</div>`
    } catch {
      return '<p role="alert">無法讀取加練紀錄。'+btn('extra:refresh','重新讀取','secondary')+'</p>'
    }
  }
  async function list(offset=0) {
    const target=$('#modal .content')
    const {rows,queue,ready}=await backlog()
    if (!modal.open || target!==$('#modal .content')) return
    catalog={rows}
    show('路線加練紀錄',`<section class="riverWorkshop">
      <b>共 ${rows.length} 組 · 排程中 ${queue.length} 手 · 到期 ${ready.length} 手</b>
      ${ready.length?btn('extra:due','盲測最早到期的一手','primary wide'):queue.length?'<p>下次複習 '+new Date(queue[0].due).toISOString().slice(0,10)+'</p>':''}
      <p>首答選到較低 EV，隔天再測。答對後隔 3、7 天再測，失誤回到隔天。當場重試不推進。GTO 未評分。</p>
      ${rows.length?'':'<p>從常見路線的首答回看開始同尺度加練。</p>'}
      ${rows.slice(offset,offset+10).map((r,i)=>{
        const n=r.questions.filter(q=>q.attempts.length).length
        return btn('extra:resume-'+(offset+i),esc(r.started)+' · '+Study.pct(r.call/(r.before-r.call))+' 底池 · '+(n===5?'回看 5 手':'續練 '+n+' / 5'),'secondary wide')
      }).join('')}
      ${offset?btn('extra:list-'+(offset-10),'上一頁','secondary wide'):''}
      ${offset+10<rows.length?btn('extra:list-'+(offset+10),'下一頁','secondary wide'):''}
      ${btn('practice:route','備份或還原加練','secondary wide')}${btn('blindHistory','返回盲練紀錄','secondary wide')}</section>`)
  }
  function resume(row,origin,reviewIndex) {
    session=row
    source=origin
    delayed=reviewIndex!==undefined
    index=delayed?reviewIndex:session.questions.findIndex(q=>!q.attempts.length)
    if (index<0) index=4
    draw(delayed)
  }
  function invitation(rows,marker) {
    invited=marker.token
    const pick=focus(rows)
    if (!pick) return '<p>本組 '+rows.length+' 手首答未選到較低 EV，暫無錯因加練。小樣本不能判斷整體表現。</p>'
    return btn('extra:start','第 '+(rows.indexOf(pick)+1)+' 手 · 同尺度加練 5 手','primary wide')
  }
  function make(marker,rows,history,blind,lessons) {
    const pick=focus(rows)
    const seen=new Set()
    for (const r of [...blind,...lessons,...history]) {
      if (r.hole && r.board) seen.add(key(r))
      for (const q of r.questions||[]) seen.add(key(q))
    }
    const questions=[]
    for (let i=0;i<100 && questions.length<5;i++) {
      const deck=shuffle([...DECK])
      const q={hole:deck.slice(0,2),board:deck.slice(2,7),attempts:[]}
      if (seen.has(key(q))) continue
      seen.add(key(q))
      questions.push(q)
    }
    if (questions.length!==5) throw Error('No unique deals')
    return {id:marker.token,started:localDay(new Date(Date.now())),model:'river-range-1',version:riverlabVersion,status:'unscored',
      step:rows.indexOf(pick),size:rows.length,choice:pick.choice,range:pick.range,
      call:pick.call,before:pick.total-pick.call,questions}
  }
  function compute(q,record=session) {
    const {before,call,range}=record
    const {n,wins,ties,equity}=Study.river(q.hole,q.board,riverRanges[range],evaluate)
    const edge=(2*wins+ties)*(before+call)-2*n*call
    return {n,wins,ties,ev:equity*(before+call)-call,expected:edge===0?'tie':edge>0?'call':'fold'}
  }
  const answerLabel=c=>c==='call'?'跟注':'棄牌'
  function draw(retry=false) {
    const {call,before,questions,range,step,size,choice}=session
    const q=questions[index],last=!retry && q.attempts.at(-1)
    const actions=questions.flatMap(r=>r.attempts)
    const score=list=>list.filter(a=>a.match).length+' / '+list.length
    const first=actions.filter(a=>!a.retry),again=actions.filter(a=>a.retry && !a.delayed),reviews=actions.filter(a=>a.delayed)
    const done=first.length===5
    let body=''
    if (!last) body=`<div class="coachActions">${btn('extra:fold','棄牌','secondary')}${btn('extra:call','跟注 '+call+' BB','primary')}</div>`
    else {
      const {n,wins,ties,ev,expected}=compute(q)
      const alt=Study.river(q.hole,q.board,riverRanges[1-range],evaluate).equity*(before+call)-call
      body=`<b>${last.delayed?'到期盲測':last.retry?'重試':'首答'}選${answerLabel(last.choice)} · ${expected==='tie'?'跟棄等值':answerLabel(expected)+'較高'}</b>
        ${delayed ? (remaining?btn('extra:due','下一手到期題 · 剩 '+remaining+' 手','primary wide'):'<p>本次到期題已完成</p>') : !done ? btn('extra:next','下一手 →','primary wide') : '<p>本組完成 · 逐手回看</p><div class="coachActions">'+questions.map((x,i)=>btn('extra:view-'+i,(i+1)+' · '+(x.attempts[0].match?'吻合':'再看'),'secondary')).join('')+'</div>'}
        ${last.retry?'<p>本手首答選'+answerLabel(q.attempts[0].choice)+'，重練不改首答。</p>':''}
        <p>打平門檻 ${call} ÷ ${before+call} ≈ ${Study.pct(call/(before+call))}。跟注 EV = (${wins} + ${ties} ÷ 2) ÷ ${n} × ${before+call} − ${call} ≈ ${ev.toFixed(3)} BB。棄牌 EV = 0。</p>
        <p>若對手改用 ${riverRanges[1-range].join('、')}，跟注 EV ≈ ${alt.toFixed(3)} BB。</p>
        ${delayed?'':btn('extra:retry','重試這手','secondary wide')}`
    }
    show(delayed?'路線加練 · 到期盲測':'路線加練 · '+(index+1)+' / 5',`<section class="riverWorkshop">
      <small>${delayed?'首答曾選到較低 EV。請依相同金額與假設範圍重新判斷。':
        '原組 '+size+' 手中，第 '+(step+1)+' 手選了較低 EV 的'+answerLabel(choice)+'，跟棄差額最大。換新牌，保留金額與範圍。'}</small>
      <div class="cards mini">${cards(q.hole)}</div><div class="cards mini">${cards(q.board)}</div>
      <b>下注前 ${before-call} BB · 對手下注 ${call} BB</b>
      <p>假設 ${riverRanges[range].join('、')} · ${Study.pct(call/(before-call))} 底池</p>${body}
      <small>新牌吻合 · 首答 ${score(first)} · 重試 ${score(again)} · 到期 ${score(reviews)}。river-range-1 等權枚舉，無抽水，只比較跟棄。GTO 未評分，與原局分開。</small>
      <p id="extraNotice" role="alert"></p>
      ${actions.length && (!delayed || last)?btn('extra:export','匯出新牌作答','secondary wide'):''}${source?btn('extra:back','返回原組首答','secondary wide'):btn('extra:list-0','返回加練紀錄','secondary wide')}</section>`)
    retrying=retry
  }
  async function command(arg) {
    const fromHome=!modal.open && page==='coach'
    if (busy || (!modal.open && !fromHome)) return
    if (fromHome && arg==='refresh') return refreshBlindHome()
    if (fromHome && !['due','continue','list-0'].includes(arg)) return
    busy=true
    try {
      if (fromHome) show('路線加練','<p>正在核對進度…</p>')
      if (/^list-\d+$/.test(arg)) return await list(Number(arg.slice(5)))
      if (arg==='due' || arg==='continue') {
        const target=$('#modal .content')
        const {rows,ready,unfinished}=await backlog()
        if (!modal.open || target!==$('#modal .content')) return
        if (arg==='continue' && unfinished) return resume(unfinished,null)
        if (arg==='due' && ready.length) {
          const {i,j}=ready[0]
          remaining=ready.length-1
          return resume(rows[i],null,j)
        }
        refreshBlindHome()
        return await list()
      }
      if (/^resume-\d+$/.test(arg)) {
        const row=catalog?.rows[Number(arg.slice(7))]
        if (row) resume(row,null)
        return
      }
      if (arg==='start') {
        const target=$('#modal .riverWorkshop')
        const [data,history,lessons]=await Promise.all([readBlind(),answerJournal(db),answerJournal('riverlab-weight')])
        if (!modal.open || target!==$('#modal .riverWorkshop')) return
        const marker=data.route
        if (!data.complete || !marker || marker.token!==invited || marker.times.length!==marker.ids.length)
          return toast('原組已變更，請重開常見路線。')
        const rows=savedRouteAnswers(marker,data.rows)
        if (!rows.every(Boolean) || !focus(rows)) return toast('缺少完整的首答錯題。')
        const row=history.find(r=>r.id===marker.token) || await writePractice(db,undefined,make(marker,rows,history,data.rows,lessons))
        if (!modal.open || target!==$('#modal .riverWorkshop')) return
        return resume(row,{marker,rows})
      }
      if (!session) return
      if (arg==='back' && source) return routeReportCard(source.marker,source.rows)
      const q=session.questions[index]
      if (arg==='export') {
        const {id,questions,...meta}=session
        return downloadHands('riverlab-route-extra.json',questions.filter(x=>x.attempts.length).map(x=>JSON.stringify(x)),meta)
      }
      if (arg==='retry' && !delayed && q.attempts.length) return draw(true)
      if (arg==='next' && q.attempts.length && index<4) {index++;return draw()}
      if (/^view-[0-4]$/.test(arg) && session.questions.every(x=>x.attempts.length)) {
        index=Number(arg.at(-1))
        return draw()
      }
      if (!['call','fold'].includes(arg) || (q.attempts.length && !retrying)) return
      const result=compute(q), next=structuredClone(session), target=$('#extraNotice')
      const at=Date.now()
      if (delayed && !(schedule(q)<=today())) return await list()
      next.questions[index].attempts.push({choice:arg,at,day:localDay(new Date(at)),delayed,retry:!!q.attempts.length,
        ...result,match:result.expected==='tie'||arg===result.expected})
      session=await writePractice(db,session,next)
      refreshBlindHome()
      if (modal.open && target===$('#extraNotice')) draw()
    } catch (err) {
      const msg=err.message.startsWith('其他分頁')?err.message:'讀寫失敗，未跳題。請檢查本機空間後重試。'
      if (fromHome && modal.open) show('路線加練','<p>無法讀取加練紀錄，請稍後再試。</p>')
      else if (['start','due','continue'].includes(arg) || arg.startsWith('list-')) toast(msg)
      else if ($('#extraNotice')) $('#extraNotice').textContent=msg
    } finally { busy=false }
  }
  return {command,invitation,home,compute,schedule}
})()
function routeReportCard(marker,answers) {
  routeReset=marker
  const details=answers.map((r,i)=>{
    const {choice,range,wins,ties,n,call,total,ev}=r
    return `<details class="routeReason"><summary>第 ${i+1} 手 · ${choice==='call'?'跟注':'棄牌'} · ${r.lower?'再看一次':r.edge?'較高 EV':'等值'}</summary>
      <div class="lessonCards"><div class="cards mini">${cards(r.hole)}</div><div class="cards mini">${cards(r.board)}</div></div>
      <p>假設 ${riverRanges[range].join('、')}。門檻 ${call} ÷ ${total} ≈ ${Study.pct(call/total)}。</p>
      <p>跟注 EV = (${wins} + ${ties} ÷ 2) ÷ ${n} × ${total} − ${call} ≈ ${ev.toFixed(3)} BB。棄牌 EV = 0。</p></details>`
  }).join('')
  show('常見路線 · 首答回看',`<div class="riverWorkshop">${RoutePractice.invitation(answers,marker)}${routeLesson({answers})}${details}
    <small>假設範圍等權枚舉，無抽水。原局 GTO 未評分。重新選題會取代本組連結，逐手答案仍在盲練紀錄。</small>
    ${btn('routeRestart','重新選題','primary wide')}${btn('close','返回','secondary wide')}</div>`)
}
async function resumeRoute(marker,records,origin,active) {
  const {ids,times}=marker
  const missing=()=>{
    routeReset=marker
    show('常見路線暫停','<p>找不到完整封存或首答，未跳過任何題目。請確認使用原裝置。重新選題只會清除本組連結，保留既有答案。</p>'+
      btn('routeRestart','放棄本組並重新選題','secondary wide')+btn('close','保留進度','primary wide'))
  }
  if (!Array.isArray(ids) || !ids.length || ids.length>5 || !Array.isArray(times) ||
      times.length>ids.length || !ids.every(id=>Array.isArray(id) && id.length===4 && id.every(Number.isFinite))) return missing()
  const answers=savedRouteAnswers(marker,records)
  if (!answers.every(Boolean)) return missing()
  if (times.length===ids.length) return routeReportCard(marker,answers)
  const rows=await routeHands(ids)
  if (!active()) return
  if (ids.some((id,i)=>riverIndex(rows[i])<0)) return missing()
  const line=riverLine(rows[0],riverIndex(rows[0]))
  if (!line || rows.some(r=>riverLine(r,riverIndex(r))?.key!==line.key)) return missing()
  const reason=`<details class="routeReason"><summary>接續常見路線 · 已答 ${times.length} / ${ids.length} 手</summary>
    <p>沿用選題當時近 30 天最常見的單挑路線。此次不重新排序。</p>
    <p>${line.line.map((s,j)=>streets[j]+' '+esc(s)).join('<br>')}</p></details>`
  blindRun={marker,origin,reason,answers,range:answers.at(-1)?.range||0,
    returnTo:page==='coach'?'教練':'原清單',batch:{rows,ids,offset:0}}
  return presentBlind(times.length)
}
async function saveRouteAnswer(run,index,range,choice,spot) {
  run.busy=true
  const {hole,board,call,before,hero,opponent}=spot
  const {n,wins,ties,equity}=Study.river(hole,board,riverRanges[range],evaluate)
  const at=Date.now(),date=new Date(at)
  const marker={...run.marker,times:[...run.marker.times,at]}
  const record={model:'river-range-1',version:riverlabVersion,status:'unscored',
    id:run.batch.ids[run.i],hole,board,call,before,hero,opponent,index,at,day:localDay(date),
    offset:date.getTimezoneOffset(),range,assumption:riverRanges[range],choice,retry:false,n,wins,ties,callEV:equity*(before+call)-call}
  const active=()=>modal.open && run===blindRun && run.origin===archiveView && $('#routePending')===target
  const target=$('#routePending')
  if (target) target.textContent='正在儲存首答…'
  try {
    await writeRoute(run.marker,marker,record)
  } catch (error) {
    if (active() && target) target.textContent=error.message
    return
  } finally { run.busy=false }
  run.marker=marker
  if (active()) return riverWorkshop(index,range,choice,true)
}
// Keep the caller's filters mounted while the independent 30-day sample runs.
async function popularRiver(replace) {
  if (modal.open || !['coach','history'].includes(page)) return
  const origin = archiveView, startPage = page
  const now = new Date(Date.now()), to = localDay(now)
  now.setDate(now.getDate()-29)
  const from = localDay(now)
  show('常見路線','<p id="routeLoading">正在比對近 30 天的五桌封存…</p>')
  const target = $('#routeLoading')
  const active = ()=>modal.open && target===$('#routeLoading') && page===startPage && archiveView===origin
  try {
    while (syncing) await syncing
    if (!active()) return
    const local=await readBlind()
    if (!active()) return
    if (!local.complete) throw Error('Unavailable')
    if (local.route && !replace) return await resumeRoute(local.route,local.rows,origin,active)
    const {practice} = await queryArchive({street:'blind',routes:true,from,to,popular:true})
    if (!active()) return
    if (!practice) return show('常見路線',`<p>${from} 至 ${to} 沒有可重建、從翻牌起單挑且河牌能完整跟注的封存決策。</p>
      ${btn('riverCourse','先練半池全下 · 5 手','primary wide')}${btn('close','返回','secondary wide')}`)
    const {rows,ids,route,total,ties} = practice
    const reason = `<details class="routeReason"><summary>近 30 天 · ${route.n} / ${total} 手 · 選題理由</summary>
      <p>${from} 至 ${to} 的全部五桌封存。只看翻牌起單挑的可盲練決策，同一路線的相同底牌與公牌只取最新一次。</p>
      <p>${route.hero} 對 ${route.opponent} · 最常見路線<br>${route.line.map((s,j)=>streets[j]+' '+esc(s)).join('<br>')}</p>
      <p>${ties>1?ties+' 條路線並列，優先最近出現的。':''}取最新 ${rows.length} 手，依公開行動次序分組，不分金額。常見程度不代表弱點。</p></details>`
    const marker={kind:'river-practice-1',ids,times:[],token:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
    try { await writeRoute(replace,marker) }
    catch (err) { if (active()) show('常見路線暫停','<p>'+esc(err.message)+'</p>'); return }
    if (!active()) return
    blindRun = {marker,origin,reason,answers:[],range:0,returnTo:page==='coach'?'教練':'原清單',batch:{rows,ids,offset:0}}
    presentBlind(0)
  } catch {
    if (active()) show('常見路線','<p>未能讀取完整封存，請稍後重試。原篩選保留。</p>')
  }
}
function routeLesson(run) {
  const rows = run.answers
  const misses = rows.filter(r=>r.lower)
  const wrongCalls = misses.filter(r=>r.choice==='call').length
  const tied = rows.filter(r=>!r.edge).length
  const pick = [...misses].sort((a,b)=>Math.abs(b.ev)-Math.abs(a.ev))[0] || rows[0]
  const {hole,board,range,wins,ties,n,call,total,ev} = pick
  const other = Study.river(hole,board,riverRanges[1-range],evaluate)
  const alternative = other.equity*total-call
  const explain = misses.length ? '優先回看跟棄差額最大的誤判' : '沒有選到較低 EV，換範圍檢查第一手'
  const number = v=>Math.abs(v)<0.0005 ? '0.000' : v.toFixed(3)
  return `<details class="routeReason"><summary>本組首答 · ${rows.length} 手中 ${misses.length} 手可再看</summary>
    <p>依各手自選範圍，跟注較差仍跟 ${wrongCalls} 手，棄牌較差仍棄 ${misses.length-wrongCalls} 手，跟棄等值 ${tied} 手。換範圍重試不重算。</p>
    <b>第 ${rows.indexOf(pick)+1} 手 · ${explain}</b>
    <div class="lessonCards"><div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div></div>
    <p>你選${pick.choice==='call'?'跟注':'棄牌'}。假設 ${riverRanges[range].join('、')}，跟注 EV = (${wins} + ${ties} ÷ 2) ÷ ${n} × ${total} − ${call} ≈ ${number(ev)} BB。</p>
    <p>如果改成 ${riverRanges[1-range].join('、')}，跟注 EV ≈ ${number(alternative)} BB。兩種情況的棄牌 EV 都是 0。</p>
    <small>river-range-1 · 只比較本組假設。原局未評分，不能推論長期表現。</small></details>`
}
function presentBlind(i) {
  const run = blindRun
  run.i = i
  run.answered = false
  run.attempt = 0
  if (run.plan) {
    run.range = run.plan[i].original.range
    return riverWorkshop(run.plan[i].original.index, run.range)
  }
  reviewing = run.batch.rows[i]
  riverWorkshop(riverIndex(reviewing), run.range)
}

// Keep the original page mounted. Fetch just one further page when needed,
// checking the boundary so another tab's new hands cannot repeat a decision.
async function nextBlind() {
  const run = blindRun
  if (!run?.answered || run.busy || !modal.open || run.origin !== archiveView) return
  const { batch, i, origin } = run
  if (i + 1 < batch.rows.length) return presentBlind(i + 1)
  const offset = batch.offset + batch.rows.length
  if (run.plan) return blindHistory()
  if (run.reason || offset >= origin.total) return modal.close()
  run.busy = true
  const active = () => run === blindRun && modal.open && archiveView === origin
  try {
    const data = await queryArchive(origin.criteria, offset)
    if (!active()) return
    if (data.total !== origin.total || !data.rows.length ||
        JSON.stringify(data.previous) !== JSON.stringify(batch.ids[i]))
      throw Error('Selection changed')
    run.batch = { ...data, offset }
    run.busy = false
    presentBlind(0)
  } catch {
    if (active()) show('暫停連練', '<p>封存內容已變動或暫時讀不到，請重新套用篩選後繼續。</p>' +
      btn('close', '回到原清單', 'secondary wide'))
  } finally {
    run.busy = false
  }
}
const riverRanges = [['AA', 'KK', 'QQ'], ['AA', 'KK', 'QQ', 'AKs', 'AKo']]
// Match position and exact sizing only. The real opponent's cards,
// action, stack and range are never inputs to the new solver questions.
let pairedRiver = null
function riverMatch({ hero, opponent, before, call }) {
  const ratio = call / (before - call)
  return hero === 'BB' && opponent === 'BTN' && [0.5, 0.75, 1, 1.5].includes(ratio) ? ratio : null
}
function blindPick(recent) {
  const groups = new Map()
  for (const r of recent) {
    const ratio = riverMatch(r)
    if (!ratio) continue
    const key = ratio + '/' + r.range
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
  }
  let pick
  for (const set of groups.values()) {
    for (const choice of ['call', 'fold']) {
      const lower = r => r.choice === choice && (choice === 'call' ? r.callEV < -1e-7 : r.callEV > 1e-7)
      const misses = set.filter(lower)
      if (misses.length < 2 || !set.slice(-5).some(lower)) continue
      const example = misses.at(-1)
      if (!pick || misses.length > pick.count || (misses.length === pick.count && example.at > pick.example.at))
        pick = { example, n: set.length, count: misses.length }
    }
  }
  return pick
}
function blindReason({ example, n, count }) {
  const action = example.choice === 'call' ? '跟注' : '棄牌'
  return `<p>為什麼練這組？BB 對 BTN、下注 ${riverMatch(example) * 100}% 底池、假設 ${riverRanges[example.range].join('、')} 時，${n} 手首答有 ${count} 次選了 EV 較低的${action}。樣本僅供選題。</p>`
}
function blindRecommendation(recent) {
  const pick = blindPick(recent)
  if (!pick) return ''
  const { example } = pick
  return blindReason(pick) + riverTransfer(example, example.range, example.choice, example.callEV, true)
}
function blindHomeCard({ rows, complete, pending, route }) {
  const nextRoute = !route ? '近 30 天常見路線 · 最多 5 手' :
    route.times?.length===route.ids?.length ? '常見路線 · 首答回看' :
    '接續常見路線 · 已答 '+route.times?.length+' / '+route.ids?.length
  const recent = blindFirst(rows)
  const pick = complete && blindPick(recent)
  const { total, due } = blindReviews(rows)
  const status = !complete ? '未能讀取紀錄，暫停推薦。' :
    `到期 ${total} 手 · 最近 ${recent.length} 手首答` + (pending ? ` · 待存 ${pending} 次` : '')
  return `<div><b>五桌河牌盲練</b><p class="green">${status}</p>
    <p>從封存練跟棄。原牌只比較假設範圍，GTO 未評分。</p></div>
    <div class="coachActions">
      ${complete && total ? btn('homeRiver:due', '複習 ' + due.length + ' 手 →', 'primary') : ''}
      ${btn('popularRiver',nextRoute,'secondary')}${btn('blindLibrary', '挑選手牌', 'secondary')}${btn('blindHistory', '紀錄與複習', 'secondary')}${btn('weight:start','權重短課','secondary')}${btn('weight:range','範圍短課','secondary')}${btn('weight:history','短課紀錄','secondary')}</div>
    ${pick ? `<div class="riverTransfer">${blindReason(pick)}
      <p>同位置與比例的新題採 river-lp-1，BTN 全下，雙方各 6 組牌。</p>
      <div class="coachActions">${btn('homeRiver:guide', '逐手練 5 手', 'primary')}${btn('homeRiver:test', '盲測 5 手', 'secondary')}</div></div>` : ''}`
}
let homeRequest = 0, midnightTimer
async function refreshBlindHome() {
  const target = $('#blindHome')
  if (!target || page !== 'coach') return
  const request = ++homeRequest
  clearTimeout(midnightTimer)
  const now=Date.now(), next=new Date(now)
  next.setHours(24,0,0,0)
  midnightTimer=setTimeout(refreshBlindHome,next.getTime()-now+50)
  const [data,extra,prices,mix,review]=await Promise.all([readBlind(),RoutePractice.home(),Academy.reviewHome(),MixCoach.home(),RiverReview.home()])
  if (request === homeRequest && target === $('#blindHome') && page === 'coach') {
    target.innerHTML = blindHomeCard(data) + review + mix + prices + extra + '<div id="weightNotice"></div>'
    await WeightLesson.notice()
  }
}
async function startHomeRiver(action) {
  const target = $('#blindHome')
  if (!target || page !== 'coach' || modal.open) return
  const data = await readBlind()
  if (target !== $('#blindHome') || page !== 'coach' || modal.open) return
  const pick = data.complete && blindPick(blindFirst(data.rows))
  if (action === 'due' && data.complete) {
    const { due } = blindReviews(data.rows)
    if (due.length) return startBlindReviews(due)
  } else if (pick && ['guide', 'test'].includes(action)) {
    const { range, choice, callEV } = pick.example
    return Coach.command('paired', { ratio: riverMatch(pick.example), range, choice, callEV,
      fromHistory: true, blind: action === 'test' })
  }
  return refreshBlindHome()
}
function startBlindReviews(plan) {
  blindPlan = []
  blindRun = { origin: archiveView, plan, batch: {
    offset: 0, rows: plan, ids: plan.map(item => item.original.id),
  } }
  return presentBlind(0)
}
function riverTransfer(spot, range, choice, callEV, fromHistory = false) {
  const ratio = riverMatch(spot)
  if (!ratio) return `<p>原牌位置或下注比例不符合河牌模型。以下是獨立練習，不能直接對照。</p>
    ${btn('riverCourse', '另練 BB 面對半池全下', 'secondary wide')}`
  pairedRiver = { ratio, range, choice, callEV, fromHistory }
  return `<section class="riverTransfer"><b>換新牌 · BB 對 BTN · ${ratio * 100}% 底池</b>
    <p>位置與比例相同。新題設定 BTN 全下，雙方各 6 組牌，用 river-lp-1 求解。原牌的假設範圍與分數不會帶入模型。</p>
    <div class="coachActions">${btn('paired:guide', '逐手練 5 手', 'primary')}${btn('paired:test', '盲測 5 手', 'secondary')}</div></section>`
}
function weightOutput({ pairs, ak, before, call }, weight) {
  const { equity, ev, crossing, opposite, threshold } = Study.riverWeight(pairs, ak, weight, before, call)
  const pct = n => (n * 100).toFixed(2) + '%'
  const multiple = n => (n / 100).toFixed(2)
  const credit = g => g.wins + g.ties / 2
  const verdict = n => n === 0 ? '跟棄等值' : n > 0 ? '跟注較高' : '棄牌較高'
  const money = n => Math.abs(n) > 0 && Math.abs(n) < 0.001 ? (n > 0 ? '正值，低於 0.001' : '負值，絕對值低於 0.001') : signed(+n.toFixed(3))
  const alt = opposite == null ? null : Study.riverWeight(pairs, ak, opposite, before, call)
  const contrast = alt ? `反例：改為 ${multiple(opposite)} 倍，跟注 EV ${money(alt.ev)} BB，${verdict(alt.ev)}。` :
    ev === 0 ? '此處剛好打平。' : '在 0 到 2 倍內，沒有相反的嚴格優勢。'
  return `<b>AK × ${multiple(weight)} · ${verdict(ev)}</b>
    <p>權益 = (${credit(pairs)} + ${multiple(weight)} × ${credit(ak)}) ÷ (${pairs.n} + ${multiple(weight)} × ${ak.n}) = ${pct(equity)}。跟注門檻 ${pct(threshold)}。</p>
    <p>跟注 EV = 權益 × ${before + call} − ${call} = <strong>${money(ev)} BB</strong>，棄牌 EV 0。</p>
    <p>${crossing == null ? '' : '打平權重約 ' + crossing.toFixed(3) + ' 倍。'}${contrast}</p>`
}
function rangeCombinations({hole,board}, {rows}) {
  const hero = evaluate([...hole,...board])
  const symbol = c => (c[0] === 'T' ? '10' : c[0]) + suits[c[1]]
  const item = pair => {
    const blockers = pair.flatMap(c => hole.includes(c) ? ['手牌 '+symbol(c)] :
      board.includes(c) ? ['公牌 '+symbol(c)] : [])
    const opponent = blockers.length ? null : evaluate([...pair,...board])
    const reason = blockers.length ? blockers.join('、') :
      hero === opponent ? '平分' : hero > opponent ? '你勝' : '你負'
    return `<li><b>${pair.map(symbol).join(' ')}</b><span>${reason}</span></li>`
  }
  return `<details class="comboList"><summary>查看花色組合與阻擋牌</summary>
    <p>逐組檢查七張可見牌。標出手牌或公牌的組合已排除。剩餘組合若權重為零，也不計入該範圍。</p>
    ${rows.map(g=>`<details><summary>${g.k} · 剩 ${g.n} / ${g.original} 組</summary>
      <ul>${Study.combos[g.k].map(item).join('')}</ul></details>`).join('')}</details>`
}
function rangeCompare(spot) {
  const { hole, board, before, call } = spot
  const select = (side,k,value) =>
    `<select aria-label="範圍 ${side} 的 ${k} 權重" data-side="${side}">${[0,25,50,75,100,150,200].map(w =>
      `<option value="${w}" ${w === value ? 'selected' : ''}>${w/100}</option>`).join('')}</select>`
  const left = [100,100,100,0,0], right = [100,100,100,100,100]
  const result = Study.compareRiver(spot,left,right,evaluate)
  return `<details class="rangeCompare" data-spot="${esc(JSON.stringify({hole,board,before,call}))}">
    <summary>比較兩種下注範圍 A / B</summary>
    <p>每組合法牌的相對權重，0 代表排除。預設 A 為 QQ+，B 加上 AK。兩邊都可調整。</p>
    <div class="rangePair"><b>組合 · 阻擋前 → 後</b><b>A</b><b>B</b>
    ${result.rows.map((g,i) => `<span>${g.k} · ${g.original} → ${g.n}<small>勝 ${g.win} 平 ${g.tie} 負 ${g.loss}</small></span>
      ${select('A',g.k,left[i])}${select('B',g.k,right[i])}`).join('')}</div>
    <div class="rangeResult" aria-live="polite">${rangeResult(result)}</div>
    ${rangeCombinations(spot,result)}
    ${btn('weight:compare','用這手練新範圍 →','secondary wide')}
    <small>river-compare-1 · 排除可見牌，逐組枚舉，平手算半勝。無抽水，只比較跟棄。EV 最多顯示三位小數。原牌 GTO 未評分，不寫入成績。</small>
  </details>`
}
function rangeResult({ left, right, delta, rows }) {
  if (!left || !right) return '<p>請讓 A 和 B 各至少有一組未被阻擋的牌具有正權重。暫不比較。</p>'
  const bb = n => Math.abs(n) < 1e-10 ? '0' : Math.abs(n) < 0.001 ?
    (n < 0 ? '−' : '+') + '不足 0.001' : signed(+n.toFixed(3))
  const side = (name,s) => `<p>${name} · 權益 ${(s.equity*100).toFixed(2)}% · 跟注 EV ${bb(s.ev)} BB · ${s.ev === 0 ? '等值' : s.ev > 0 ? '跟注較高' : '棄牌較高'}</p>`
  const largest = Math.max(...rows.map(g => Math.abs(g.delta)))
  const names = rows.filter(g => Math.abs(Math.abs(g.delta)-largest)<1e-10).map(g=>g.k)
  return `${side('A',left)}${side('B',right)}
    <p><strong>跟注 EV 差值 B − A = ${bb(delta)} BB</strong></p>
    <p>${largest < 1e-10 ? '各類貢獻均為零。' : '絕對貢獻最大的是 ' + names.join('、') + '。'}各類佔比變化 × 該類跟注 EV，合計為差值。</p>
    <p>${rows.map(g=>g.k+' '+bb(g.delta)).join(' · ')} BB</p>`
}
function updateRangeCompare(select) {
  const lab = select.closest('.rangeCompare')
  const weights = side => [...lab.querySelectorAll('[data-side="'+side+'"]')].map(el=>Number(el.value))
  lab.querySelector('.rangeResult').innerHTML =
    rangeResult(Study.compareRiver(JSON.parse(lab.dataset.spot),weights('A'),weights('B'),evaluate))
}
// A saved assumption contains no hand or result. Validate both sides again
// on the next board before replacing either text area.
const RiverPresets = (() => {
  const db='riverlab-river-presets'
  let list=[],confirming=null
  function validate(row) {
    if (row?.model!=='river-custom-1' || typeof row.name!=='string' ||
        !row.name.trim() || row.name.length>36 || typeof row.b!=='string') throw Error('無法辨識這組設定。')
    Study.customRiver(customSpot,row.a,evaluate)
    if (row.b) Study.customRiver(customSpot,row.b,evaluate)
  }
  function render(out,rows) {
    list=rows
    confirming=null
    out.innerHTML=rows.length?rows.map((r,i)=>{
      return `<details><summary>${esc(r?.name||'未命名')}</summary>
        <p>A　${esc(r?.a||'—')}<br>B　${esc(r?.b||'—')}</p>
        <div class="coachActions">${btn('preset:load-'+i,'載入','secondary')}${btn('preset:remove-'+i,'刪除','secondary')}</div></details>`
    }).join(''):'尚未保存範圍。'
  }
  async function command(arg) {
    const out=$('#presetList'),status=$('#presetStatus'),spot=customSpot
    if (!out || !status || !spot || !modal.open) return
    const active=()=>spot===customSpot && out===$('#presetList') && modal.open
    const [op,i]=arg.split('-'),selected=list[i]
    const a=$('#customA'),b=$('#customB'),name=$('#presetName')
    status.textContent=''
    try {
      if (op==='load') {
        validate(selected)
        a.value=selected.a
        b.value=selected.b
        name.value=selected.name
        clearCustomResult()
        status.textContent='已載入並重新檢查阻擋牌。請先預測或核對算式。'
        return
      }
      if (op==='remove' && selected) {
        confirming=selected
        status.innerHTML=`刪除「${esc(selected.name)}」？ ${btn('preset:confirm-'+i,'確認刪除','secondary')} ${btn('preset:list','取消','secondary')}`
        return
      }
      let message=''
      if (op==='save') {
        const row={model:'river-custom-1',name:name.value.trim(),a:a.value.trim(),b:b.value.trim()}
        if (!row.name || row.name.length>36) throw Error('請輸入 1 至 36 字的名稱。')
        validate(row)
        await answerJournal(db)
        let duplicate=false
        try {
          await changeAnswers(db,(rows,keys,store)=>{
            if (rows.some(x=>x?.name===row.name)) {duplicate=true;throw Error()}
            store.add(row)
          })
        } catch {throw Error(duplicate?'已有同名設定，請另取名稱。':'儲存失敗，原設定保留。')}
        message='已儲存範圍。'
      } else if (op==='confirm' && selected && selected===confirming) {
        confirming=null
        await changeAnswers(db,(rows,keys,store)=>{
          const index=rows.findIndex(x=>JSON.stringify(x)===JSON.stringify(selected))
          if (index<0) throw Error()
          store.delete(keys[index])
        })
        message='已刪除設定，輸入內容仍保留。'
      }
      const rows=await answerJournal(db)
      if (active()) {render(out,rows);status.textContent=message}
    } catch(e) {
      if (active()) status.textContent=e.message && /[一-龥]/.test(e.message)?e.message:'無法讀寫，請重新查看本機設定。'
    }
  }
  return {command}
})()
// The question freezes A and the public decision state. Editing a preset
// cannot silently change a submitted answer or the denominator of a retry.
const RiverCounter=(()=>{
  const db='riverlab-river-counter',labels=['棄牌','等值','跟注']
  let quiz
  function reset() { quiz=null }
  function ask(q) {
    quiz=q
    if (q.review) {
      customSpot=q.spot
      show('反例盲測 · '+q.review.progress,`<div class="riverWorkshop riverRecall">
        ${RiverReview.board(q.spot)}<div id="customResult" aria-live="polite"></div></div>`)
    }
    const {spot,changes,index}=q
    const {a,b,k,from,to}=changes[index]
    $('#customResult').innerHTML=`<section class="riverGuess">
      ${q.review?.rank===2?`<b>抓詐唬 · 面對下注，要跟嗎？</b>
        <p>底池含對手下注 ${spot.before} BB，跟注 ${spot.call} BB。</p>
        <p class="catchWeights">假設 B ${b.split(' ').map(v=>`<span>${esc(v.replace(':',' '))}</span>`).join('')}</p>
        <small>先算打平門檻，再按權重數贏和平的組合。單挑無抽水，只比較跟棄。</small>`:`<b>只改一類 · ${k}　${from} → ${to}</b>
      ${q.review?`<p>A　${esc(a)}</p><p>B 只改上方權重。底池 ${spot.before} BB，跟注 ${spot.call} BB。B 怎麼選？</p>`:
        `<p>以 A 為起點。假設 B 只改這個權重，其他牌不變。底池 ${spot.before} BB，跟注 ${spot.call} BB。你選哪個？</p>
        <details><summary>核對起點 A</summary>${esc(a)}</details>`}`}
      <div class="coachActions">${labels.map((x,i)=>btn('counter:'+i,x,'secondary')).join('')}</div>
      <small>提交後在本機記錄自己的牌、公牌、金額、範圍與答案，不含對手暗牌。只驗算假設，GTO 未評分。</small>
      <div id="counterError" role="status"></div></section>`
    if (!q.review) $('#customResult').scrollIntoView?.({block:'start'})
  }
  async function command(arg) {
    const out=$('#customResult'),input=$('#customA')
    if (!customSpot || !out || (!input && !quiz?.review) || !modal.open) return
    if (arg==='start' && input) {
      reset()
      try {
        const changes=Study.riverChanges(customSpot,input.value,evaluate)
        input.oninput=$('#customB').oninput=()=>{reset();out.textContent='已修改範圍，請重新出題。'}
        ask({spot:customSpot,changes,index:0})
      } catch(e) {out.textContent=e.message}
      return
    }
    const q=quiz
    if (!q || q.spot!==customSpot || q.busy) return
    const {spot,changes,index}=q
    if (q.done) {
      if (arg==='retry'||arg==='next') ask({spot,changes,review:q.review?{...q.review,ref:null,fresh:null,newCatch:false}:null,index:arg==='next'?(index+1)%changes.length:index})
      return
    }
    if (!/^[012]$/.test(arg)) return
    q.busy=true
    const {a,b,k,from,to}=changes[index]
    const left=Study.customRiver(spot,a,evaluate),right=Study.customRiver(spot,b,evaluate)
    const correct=1+Math.sign(right.ev)
    const model='river-custom-1'
    const id=JSON.stringify([model,[...spot.hole].sort(),spot.board,spot.before,spot.call,a,b])
    const row={model,id,spot,a,b,k,from,to,at:Date.now(),choice:+arg,correct,status:'unscored',
      uid:crypto.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
    row.day=localDay(new Date(row.at))
    row.offset=new Date(row.at).getTimezoneOffset()
    let report
    try {
      await answerJournal(db)
      await changeAnswers(db,(rows,keys,store)=>{
        report=RiverReview.append(rows,row,q.review)
        store.add(row)
      })
    } catch {
      q.busy=false
      if (q===quiz && out===$('#customResult')) $('#counterError').textContent=q.review?.fresh?'題目已變動或無法儲存，請重開短課。':q.review?.ref?'排程已變更或儲存失敗。請重開到期題。':'作答未存，請檢查儲存空間再試。'
      return
    }
    refreshBlindHome()
    if (quiz!==q || out!==$('#customResult') || !modal.open) return
    q.done=true
    q.busy=false
    const {first,retries,reviews,plan}=report
    const missed=+arg!==correct
    const threshold=spot.call/(spot.before+spot.call)
    const gap=(right.equity-threshold)*100
    const distance=Math.abs(gap)<0.001?'不到 0.001':String(+Math.abs(gap).toFixed(3))
    const actions=`<div class="coachActions">${q.review?.actions||''}${btn('counter:retry','重試這題','secondary')}${changes.length>1?btn('counter:next','換個權重','secondary'):''}</div>`
    out.innerHTML=`<b>${missed?'再想一次':'判斷吻合'} · 你選${labels[+arg]}，B 為${labels[correct]}</b>
      ${q.review?.rank===2?actions:''}
      ${q.review?.rank===2?`<p>假設 B　${esc(b)}<br>反例 A　${esc(a)}</p>${RiverReview.catchProof(spot,left,right)}`:
        `<p>${k}　${from} → ${to}。${first.origin?'沿用來源錯題的跟注門檻與權重，換牌後重新列舉合法組合。':'本題選擇'+((q.review?q.review.rank:index)?'接近跟棄門檻的變化':'讓跟注 EV 變動最大的調整')+'，候選權重為 0、25、50、100。'}</p>`}
      <p>B 的攤牌權益${right.ev===0?'正好等於門檻':(right.ev>0?'高於':'低於')+'門檻 '+distance+' 個百分點'}。${missed?'先用跟注額除以跟注後底池，再比較勝加半平的比例。':''}</p>
      <p>同題首答 ${Number(first.choice===correct)} / 1 · 重試 ${retries.filter(x=>x.choice===correct).length} / ${retries.length} · 間隔複習 ${reviews.filter(x=>x.choice===correct).length} / ${reviews.length}。同手重練不增加牌局樣本。</p>
      <p>${plan?'下次複習 '+plan.day:reviews.length?'已完成三次間隔複習。':''}</p>
      ${q.review?.rank===2?'':actions}
      ${!q.review && blindRun?'':RiverReview.follow(first)}${RiverReview.slider(first)}
      ${customProof(spot,left,right,'calc')}`
    out.scrollIntoView?.({block:'start'})
  }
  return {command,reset,review:(row,review)=>ask({spot:row.spot,changes:[row],index:0,review})}
})()
function clearCustomResult() {
  RiverCounter.reset()
  $('#customResult').innerHTML=''
}
let customSpot
function customLesson({hole,board,before,call}) {
  RiverCounter.reset()
  customSpot={hole:[...hole],board:[...board],before,call}
  return `<details class="weightLab customLesson"><summary>自訂河牌範圍 · 哪組更值得跟？</summary>
    <p>只用這手的底牌、公牌和金額。先假設對手用哪些牌下注。每個花色組合可給 0 至 100 的相對權重，省略為 100。0 不計入，總和不用等於 100。</p>
    <label>範圍 A<textarea id="customA" rows="2" spellcheck="false" maxlength="3000">AA KK QQ</textarea></label>
    <label>範圍 B（選填）<textarea id="customB" rows="2" spellcheck="false" maxlength="3000">AA KK QQ AKs AKo:50</textarea></label>
    <small>例如 AKo:50，每個非同花 AK 組合的比重是 AA 的一半（AA 為 100 時）。預填是算術範例，不引用翻前表。</small>
    <details class="presets"><summary>保存或載入範圍</summary>
      <label>設定名稱<input id="presetName" maxlength="36" autocomplete="off" placeholder="例　價值牌與錯過的聽牌"></label>
      <small>只在本機存名稱和 A、B 範圍，不含手牌。載入會替換這兩個輸入欄。</small>
      <div class="coachActions">${btn('preset:save','另存設定','secondary')}${btn('preset:list','查看已存','secondary')}</div>
      <div id="presetStatus" role="status"></div><div id="presetList"></div>
    </details>
    <div class="coachActions">${['A 較高','相同','B 較高'].map((name,i)=>btn('customRiver:'+i,name,'secondary')).join('')}</div>
    ${btn('customRiver:calc','直接核對算式','secondary wide')}
    ${btn('counter:start','從 A 盲測跟棄 · 只改一類','primary wide')}
    <div id="customResult" aria-live="polite"></div>
    <small>river-custom-1 · 單挑可完整跟注，無抽水、不考慮加注。逐組列舉，按未取整數值比較。直接試算不存檔，盲測另記作答。GTO 未評分。</small></details>`
}
function runCustomRiver(choice) {
  const out=$('#customResult'),a=$('#customA'),b=$('#customB')
  if (!out||!a||!b||!customSpot||!modal.open) return
  a.oninput=b.oninput=()=>{out.textContent='已修改範圍，請重新核對。'}
  RiverCounter.reset()
  try {
    const left=Study.customRiver(customSpot,a.value,evaluate)
    const right=b.value.trim()?Study.customRiver(customSpot,b.value,evaluate):null
    if (!right && choice!=='calc') return out.textContent='請填入 B 再預測，或直接核對 A。'
    out.innerHTML=customProof(customSpot,left,right,choice)
    out.scrollIntoView?.({block:'start'})
  } catch (error) {out.textContent=error.message}
}
function customProof({before,call},left,right,choice) {
  const fmt=x=>Math.abs(x)>0 && Math.abs(x)<0.0005?x.toPrecision(3):String(+x.toFixed(3))
  const units=n=>fmt(n/100)
  const describe=(name,r)=>`<section><b>${name} · 跟注 EV ${fmt(r.ev)} BB · ${r.ev>0?'跟注較高':r.ev<0?'棄牌較高':'跟棄等值'}</b>
      <p>阻擋前 ${r.raw} 組，排除 ${r.raw-r.n} 組，剩 ${r.n} 組。按權重折算 ${units(r.mass)} 組。</p>
      <p>加權贏 ${units(r.wins)}、平 ${units(r.ties)}、輸 ${units(r.losses)}。權益 ≈ (${units(r.wins)} ＋ ${units(r.ties)} ÷ 2) ÷ ${units(r.mass)} ≈ ${fmt(r.equity*100)}%。</p>
      <p>跟注 EV ＝ 權益 × ${before+call} − ${call} ≈ ${fmt(r.ev)} BB。</p>
      <details><summary>逐類核對 · ${r.classes.length} 類</summary>
      <small>各類貢獻 ＝ 該類加權組數占比 × 該類跟注 EV。加總為整體跟注 EV。勝平負列原始合法組數。</small>
      ${r.classes.map(x=>`<p>${x.k} · 權重 ${x.weight} · ${x.initial} → ${x.n} 組<br>贏 ${x.win}、平 ${x.tie}、輸 ${x.loss} · 貢獻 ${fmt(x.contribution)} BB</p>`).join('')}</details>
    </section>`
  let feedback=''
  if (right) {
    const result=1+Math.sign(right.ev-left.ev)
    const differences=new Map(left.classes.map(x=>[x.k,-x.contribution]))
    for (const x of right.classes) differences.set(x.k,(differences.get(x.k)||0)+x.contribution)
    const [k,d]=[...differences].sort((x,y)=>Math.abs(y[1])-Math.abs(x[1]))[0]
    feedback=`<b>${choice==='calc'?'':+choice===result?'預測吻合 · ':'再核對 · '}${['A 較高','相同','B 較高'][result]}</b>
      <p>B − A ≈ ${fmt(right.ev-left.ev)} BB。${d?'貢獻變化最大的是 '+k+'（'+fmt(d)+' BB）。':'各類貢獻相同。'}${left.ev*right.ev<0?'換範圍後跟棄選擇翻轉。':''}</p>`
  }
  return feedback+'<p>棄牌 EV ＝ 0。打平門檻 '+call+' ÷ '+(before+call)+' ≈ '+fmt(100*call/(before+call))+'%。</p>'+
    describe('A',left)+(right?describe('B',right):'')
}
function weightLab({ hole, board, before, call, hero, index }, range, tableNo) {
  WeightLesson.prepare({ hole, board, before, call }, { tableNo, heroPos:hero, decision:index+1 })
  const pairs = Study.river(hole, board, riverRanges[0], evaluate)
  const ak = Study.river(hole, board, ['AKs', 'AKo'], evaluate)
  const describe = g => `${g.n} 組，贏 ${g.wins}、平 ${g.ties}、輸 ${g.losses}`
  const data = { pairs, ak, before, call }
  return `<details class="weightLab"><summary>調整 AK 比重 · 看跟棄何時翻轉</summary>
    <p>扣除可見牌後，QQ+ 有 ${describe(pairs)}。AK 有 ${describe(ak)}。平手算半勝。</p>
    <label>每組 QQ+ 固定 1 倍，AK 每組 0 至 2 倍
    <input type="range" min="0" max="200" step="1" value="${range * 100}" data-weights="${esc(JSON.stringify(data))}" aria-valuetext="${range} 倍" ${ak.n ? '' : 'disabled'}></label>
    ${ak.n ? '' : '<p>AK 全被阻擋，調整權重不影響權益。</p>'}
    <div aria-live="polite">${weightOutput(data, range * 100)}</div>
    <p>river-weight-1 · 相對下注權重，逐組枚舉後再四捨五入。僅試算，不改作答或 GTO 評分。</p>
    ${btn('weight:table', '用這手練權重 →', 'secondary wide')}</details><div id="weightRound"></div>`
}
function riverWorkshop(index, range, choice, committed=false) {
  const reviewItem = blindRun?.plan?.[blindRun.i]
  const original = reviewItem?.original
  const spot = original || riverSpot(reviewing, index)
  if (!spot) return
  const { hole, board, call, before, hero, opponent } = spot
  const total = call + before, pct = v => (100 * v).toFixed(1) + '%'
  const cmd = 'workshop:' + index
  const selected = riverRanges[range]
  const answer = selected && ['call', 'fold'].includes(choice)
  const run = blindRun
  if (run) {
    if (original && (original.range !== range || original.index !== index || run.answered)) return
    if (run.busy || run.origin !== archiveView || !selected || (run.answered && answer)) return
    if (run.marker && answer && !run.attempt && !committed)
      return saveRouteAnswer(run,index,range,choice,spot)
    run.range = range
    run.answered = !!answer
  }
  const number = run && run.batch.offset + run.i + 1
  const size = run && (run.reason ? run.batch.rows.length : run.plan?.length ?? run.origin.total)
  const last = run && number === size
  const next = run && answer ? btn('blindNext', last ? (original ? '完成 · 看盲練紀錄' : '完成 · 回'+(run.returnTo || '原清單')) : '下一手 →', 'primary wide') : ''
  const threshold = `跟注門檻 = ${call} ÷ (${before} + ${call}) = ${pct(call / total)}。`
  pairedRiver = null
  let saved, feedback = '', transfer = ''
  const results = answer ? [range, 1 - range].map((r, i) => {
    const { n, wins, ties, losses, equity } = Study.river(hole, board, riverRanges[r], evaluate)
    const ev = equity * total - call
    const edge = (2 * wins + ties) * total - 2 * n * call
    if (!i) transfer = riverTransfer(spot, range, choice, ev)
    if (run && !i) {
      const lower = choice === 'call' ? edge < 0 : edge > 0
      if (run.answers && !run.attempt)
        run.answers[run.i] = {choice,range,hole,board,call,total,n,wins,ties,ev,edge,lower}
      feedback = !edge ? '此假設下跟棄等值。' :
        lower ? `此假設下${choice === 'call' ? '棄牌' : '跟注'}多 ${+Math.abs(ev).toFixed(2)} BB。` :
          `此假設下${choice === 'call' ? '跟注' : '棄牌'}較好。`
      const at = Date.now(), date = new Date(at)
      if (committed) {
        run.attempt++
        saved=Promise.resolve()
      } else {
        blindQueue.push({
          model: 'river-range-1', version: riverlabVersion, status: 'unscored',
          id: run.batch.ids[run.i], hole, board, call, before, hero, opponent, index,
          at, day: localDay(date), offset: date.getTimezoneOffset(), range, assumption: selected, choice,
          ...(original && { delayed: true, reviewOf: original.at, stage: reviewItem.stage }),
          retry: !!original || run.attempt++ > 0, n, wins, ties, callEV: ev,
        })
        saved = flushBlind()
      }
    }
    const verdict = !edge ? '兩者相同' : edge > 0 ? '跟注較高' : '棄牌較高'
    return `<section><b>${i ? '換個假設' : '你選了' + (choice === 'call' ? '跟注' : '棄牌')} · ${riverRanges[r].join('、')}</b>
      <p>${n} 組中贏 ${wins}、平 ${ties}、輸 ${losses}。權益 = (${wins} + ${ties} ÷ 2) ÷ ${n} = ${pct(equity)}。</p>
      <p>跟注 EV = 權益 × ${total} − ${call} = <strong>${signed(+ev.toFixed(2))} BB</strong>。棄牌 EV = 0，${verdict}。</p></section>`
  }).join('') : ''
  const options = original ? `<b>假設範圍 · ${selected.join('、')}</b>` :
    '<b>假設對手只用哪些牌下注？</b>' + riverRanges.map((list, r) =>
      btn(cmd + '-' + r, list.join('、'), 'secondary wide', '', 'aria-pressed="' + (range === r) + '"')
    ).join('')
  const moves = selected ? `<div class="coachActions">${btn(cmd + '-' + range + '-fold', '棄牌', 'secondary')}${btn(cmd + '-' + range + '-call', '跟注 ' + call + ' BB', 'primary')}</div>` : ''
  show(run ? `${original ? '間隔複習' : '河牌盲練'} · ${number} / ${size}` : '我的教練 · 河牌跟注', `<div class="riverWorkshop">
    ${run?.reason && !answer ? run.reason : ''}
    <b>你在 ${hero} · ${opponent} 下注 ${call} BB</b>
    <div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div>
    <p>下注前 ${before - call} BB，現在 ${before} BB。${run && !answer ? '先估算打平需要的權益。' : threshold}</p>
    ${run && answer ? `<b class="green">${feedback}</b><span>${original ? '首答 · ' + (original.choice === 'call' ? '跟注' : '棄牌') : '原牌動作 · ' + esc(reviewing.log[index].label)}　GTO 未評分</span>${next}<small id="blindSaved" role="status">儲存中…</small>` : ''}
    ${run?.marker && !answer ? '<small id="routePending" role="status">首答存入本機後可中斷續練。</small>' : ''}
    ${last && answer && run.answers ? routeLesson(run)+RoutePractice.invitation(run.answers,run.marker)+btn('routeReview','逐手回看首答','secondary wide') : ''}
    ${answer ? results + (original ? '' : btn(run ? cmd + '-' + (1 - range) : cmd, '換範圍再試', 'secondary wide')) : options + moves}
    <p>原牌 GTO 未評分。這裡只比較跟注與棄牌，不考慮加注。對手範圍是假設，扣除可見牌後逐組等權枚舉，EV 用完整權益計算。試算不計入成績。</p>
    ${answer ? weightLab(spot, range, original ? original.id?.[2] : reviewing?.id+1) + rangeCompare(spot) + customLesson(spot) : ''}
    ${transfer}
    ${original || (run && !answer) ? '' : btn('retry:' + index, '從原決策重打', 'secondary wide') +
      btn('summary', run ? '看原牌覆盤' : '回到覆盤', 'secondary wide')}
    ${run ? btn('close', original ? '結束複習' : '回到'+(run.returnTo || '原清單'), 'secondary wide') : ''}
  </div>`)
  if (saved) {
    if (page === 'coach') refreshBlindHome()
    const status = $('#blindSaved')
    return saved.then(() => {
      if (status && status === $('#blindSaved')) status.textContent = blindQueue.length ?
        '未寫入，關頁前請至盲練紀錄補存或匯出。' : '已存到本機盲練紀錄'
    })
  }
}
function review(t,returnAction='') {
  const workshop = riverIndex(t)
  blindRun = null
  reviewing = t
  const corrected = showdownAudit(t)
  const streetActions = t.log.filter((a) => a.s === 3)
  const riverDecision = streetActions.findIndex((a) => a.i === 0 && a.call)
  const previous = streetActions.slice(0, riverDecision)
  const canStudy =
    riverDecision > 0 &&
    t.log.filter((a) => a.s < 3 && a.action === 'fold').length === 4 &&
    previous.filter((a) => a.action === 'raise').length === 1 &&
    streetActions[riverDecision].call === previous.at(-1)?.amount &&
    previous.at(-1)?.action === 'raise'
  const recordIndex = records.findIndex((a) => a.num === t.num && a.id === t.id && a.completedAt === t.completedAt)
  const decisions = t.log.filter((a) => !a.i && a.call)
  show(
    '手牌覆盤 · 桌 ' + pad(t.id + 1) + ' / #' + t.num,
    `${returnAction}${workshop >= 0 ? btn('workshop:' + workshop, '我的教練 · 試算河牌跟注', 'secondary wide') : ''}<div class="cards">${cards(t.p[0].hole)}　${cards(t.board)}</div>
 ${btn('frame:0', '逐步重播 ' + icon('arrow'), 'secondary wide')}
 <h3>${signed(t.net)} BB · ${t.winners.map((i) => seats[i]).join('、')} 勝出</h3>
 ${corrected ? `<p class="green">上方為舊版結算。依最佳五張牌重新計算，應為 ${signed(corrected.netBB)} BB · ${corrected.winners.map(i => seats[i]).join('、')} 勝出。重播採新規則，原帳面紀錄保留。</p>` : ''}
 <p>GTO 未評分。這手沒有匹配的求解基準，淨輸贏與跟注門檻僅供覆盤。</p>
 ${
   t.show
     ? live(t)
         .map(
           (p) =>
             `<div class="event">${seats[p.id]}<div class="cards mini">${cards(p.hole)}</div><span>${hands[category(p.hole.concat(t.board))]}</span></div>`,
         )
         .join('')
     : '<p>其他玩家棄牌，未攤牌。</p>'
 }
 ${decisions.map((a) => `<p>${streets[a.s]}面對 ${a.call} BB，當時底池 ${a.before} BB。若之後不再下注，跟注門檻為 ${(a.odds * 100).toFixed(1)}%。你選擇${a.label}。</p>`).join('')}
 ${canStudy && recordIndex !== -1 ? btn('lab.load:' + recordIndex, '帶入河牌分析 · 自訂對手範圍', 'secondary wide') : ''}
 <p>啟用 AI 時，僅送出這手的牌面、位置、籌碼、行動與結果，使用你的 ChatGPT 方案額度。</p>
 ${btn(account.model ? 'analyze' : 'account', icon('star') + (account.model ? '用 ' + esc(account.model.name) + ' 覆盤' : '連接 ChatGPT 教練'), 'primary wide')}
 <div id="answer"></div>
 ${t.log.map((a, j) => (a.i === 0 ? `<div class="retry"><span>${streets[a.s]} · ${a.label} ${a.amount || ''}</span>${btn('retry:' + j, '從這裡重打 ' + icon('arrow', 14))}</div>` : '')).join('')}
 ${timeline(t)}`,
  )
}
const local = location.hostname === '127.0.0.1' && location.protocol === 'http:'
async function api(path, body = {}) {
  let r = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Riverlab': '1' },
    body: JSON.stringify(body),
  })
  let j = await r.json()
  if (!r.ok) throw Error(j.error || '連線失敗')
  return j
}
async function refresh() {
  if (!local) return
  try {
    account = await api('status')
    render()
  } catch {
    toast('教練服務暫時離線')
  }
}
function login() {
  show(
    'ChatGPT 帳號',
    `<p>Riverlab 免費開源。連接後可用你的 ChatGPT 方案分析已完成的模擬牌局。模型和額度以帳號授權為準。一般訓練無需登入。</p>
 ${
   !local
     ? `<h3>目前為免登入訓練版</h3><p>請下載 <a href="https://github.com/morningbeach/riverlab-poker/archive/refs/heads/main.zip" target="_blank" rel="noopener">GitHub 完整版</a>，在 Mac 執行 Start.command，或使用 Node.js 22 以上執行 npm start。於開啟的本機頁面選擇「登入」。</p>`
     : account.email
       ? `<h3>${esc(account.email)}</h3><p>${account.model ? '使用模型 · ' + esc(account.model.name) : esc(account.issue || '此帳號未提供 GPT-6.3 Astra。')}</p>${btn('auth', '重新授權', 'secondary')} ${btn('logout', '登出', 'secondary')}`
       : `${btn('auth', 'Continue with ChatGPT', 'auth wide')}${account.saved ? btn('different', '使用其他帳號', 'secondary wide') : ''}`
 }
 <p>登入由 OpenAI 處理。權杖保留在本機服務，牌局保留在目前瀏覽器，登出不會清除訓練紀錄。</p>`,
  )
}
async function dispatch(cmd, element) {
  let [key, arg] = cmd.split(':'),
    i = Number(arg),
    t = current()
  if (key === 'recall') return RiverReview.command(arg)
  if (key === 'counter') return RiverCounter.command(arg)
  if (key === 'preset') return RiverPresets.command(arg)
  if (key === 'customRiver') return runCustomRiver(arg)
  if (key === 'mixCoach') return MixCoach.command(arg)
  if (key === 'practice') return PracticeBackup.command(arg)
  if (key === 'six') return Academy.raceCommand(arg)
  if (key === 'weight') return WeightLesson.command(arg)
  if (key.startsWith('coach.')) return Coach.command(key.slice(6), arg)
  if (key.startsWith('dr.')) return Trainer.command(key.slice(3), arg)
  if (key.startsWith('lab.')) {
    const from = page
    Academy.handle(key.slice(4), arg)
    if (from !== page) window.scrollTo(0, 0)
    return
  }
  switch (key) {
    case 'importHistory':
      return showImports()
    case 'backupBeforeUndo': {
      const note = $('#undoNote')
      if (!modal.open || !note || backingUp) return
      note.textContent = '正在準備備份…'
      await backupDrills()
      note.textContent = backupNote
      return
    }
    case 'undoImport':
      if (modal.undoPlan?.revision === i && $('#undoNote')) return applyImport(modal.undoPlan, true)
      return
    case 'mergeDrills':
      return applyImport($('#previewResult')?.restorePlan, false)
    case 'audit':
      return showAudit()
    case 'preview':
      return show('預覽備份', `<p>選擇四街或單街 JSON。檔案只在本機處理，核對後按確認才會合併。</p>
        <input id="previewFile" type="file" accept=".json,application/json" aria-label="備份檔案">
        <div id="previewResult" role="status"></div>
        <p>依作答時間、題目、選擇和複習關聯比對。候選只檢查格式，未驗證分數。待處理含格式錯誤或課程題號衝突。未評分與原待存可能和其他項目重疊。</p>
        ${btn('close', '關閉預覽', 'secondary wide')}`)
    case 'close':
      return modal.close()
    case 'street':
    case 'nav':
      Trainer.pause()
      if (key === 'street') {
        Trainer = arg === 'push' ? pushTrainer : arg === 'flop' ? flopTrainer : arg === 'turn' ? turnTrainer : riverTrainer
        arg = 'drill'
      }
      archiveRequest++
      archiveView = null
      recentOffset = 0
      page = arg
      if (
        typeof history !== 'undefined' &&
        location.protocol !== 'file:' &&
        (!location.hash || ['#coach', '#drill', '#push', '#flop', '#turn', '#archive', '#river-practice'].includes(location.hash))
      ) {
        const hash = arg === 'drill'
          ? (Trainer === pushTrainer ? '#push' : Trainer === flopTrainer ? '#flop' : Trainer === turnTrainer ? '#turn' : '#drill')
          : arg === 'coach' ? '#coach' : ''
        if (hash !== location.hash)
          history.replaceState(null, '', location.pathname + (location.search || '') + hash)
      }
      if (page === 'drill') await Trainer.load()
      if (page === 'coach') await Coach.load()
      window.scrollTo(0, 0)
      break
    case 'scope':
      statsScope = arg
      break
    case 'settings':
      return settings()
    case 'account':
      return login()
    case 'auth':
    case 'different': {
      let { url } = await api('login', { different: key === 'different' })
      location.assign(url)
      return
    }
    case 'logout': {
      let r = await api('logout')
      await refresh()
      login()
      toast(r.revoked ? '已登出' : '本機已登出，請在 ChatGPT 設定確認撤銷狀態')
      return
    }
    case 'coach':
      if (!records.length)
        return show(
          'AI 覆盤教練',
          '<p>完成一手牌後，點選「覆盤」即可分析。你也可以從手牌紀錄選擇指定牌局。AI 只接受已結束的手牌。</p>' +
            btn('account', account.email ? '帳號設定' : '連接 ChatGPT', 'primary wide'),
        )
      return review(records[0])
    case 'analyze': {
      let target = $('#answer')
      element.disabled = true
      target.textContent = '正在分析這手牌…'
      try {
        let data = await api('review', { hand: summary(reviewing) })
        target.textContent = data.text
      } catch (e) {
        target.textContent = e.message
      } finally {
        element.disabled = false
      }
      return
    }
    case 'hint':
      return hint()
    case 'log':
      return show('行動紀錄', timeline(t))
    case 'sound':
      config.sound = !config.sound
      clickTone()
      break
    case 'grid':
      grid = !grid
      break
    case 'select':
      focus = i
      grid = false
      break
    case 'bookmark':
      t.star = !t.star
      let found = records.find((r) => r.id === focus && r.num === t.num)
      if (found) found.star = t.star
      break
    case 'mark':
      records[i].star = !records[i].star
      let a = tables[records[i].id]
      if (a.num === records[i].num) a.star = records[i].star
      break
    case 'retry': {
      const idx = tables.findIndex((x, j) => j < config.count && x.done)
      if (idx < 0) {
        show(
          '保留進行中的牌局',
          '<p>請先完成任一桌的牌局，再回到這手牌選擇重打。練習將從空出的桌位開始。</p>',
        )
        return
      }
      const retry = replayDecision(reviewing, i, tables[idx].num + 1)
      retry.id = idx
      tables[idx] = retry
      focus = idx
      grid = false
      page = 'play'
      modal.close()
      break
    }
    case 'frame':
      return displayFrame(i)
    case 'workshop': {
      const [index, range, choice] = arg.split('-')
      return riverWorkshop(+index, Number(range), choice)
    }
    case 'paired': {
      if (!modal.open || !pairedRiver || !['test', 'guide'].includes(arg)) return
      const source = pairedRiver
      pairedRiver = null
      modal.close()
      await dispatch('nav:coach')
      if (page === 'coach') return Coach.command('paired', { ...source, blind: arg === 'test' })
      return
    }
    case 'riverCourse':
      modal.close()
      await dispatch('nav:coach')
      return Coach.command('start', 'river')
    case 'summary':
      if (blindRun && (!blindRun.answered || blindRun.plan)) return
      return review(reviewing)
    case 'review':
      return review(tables[i])
    case 'oppa': return OpponentArchive.command(arg)
    case 'opp': return opponentDetail(arg)
    case 'record':
      return review(records[i])
    case 'filter':
      onlyStar = !onlyStar
      recentOffset = 0
      break
    case 'recent':
      archiveRequest++
      archiveView = null
      recentOffset = 0
      break
    case 'library':
      if (positions.includes(arg)) return openArchive({ position: arg })
      return openArchive(Object.keys(archiveSources).includes(arg) ? { source: arg } : {})
    case 'archiveDays':
      return archiveSelection(i)
    case 'archiveApply':
      return archiveSelection()
    case 'homeRiver':
      return startHomeRiver(arg)
    case 'blindDue':
      if (modal.open && blindPlan.length) return startBlindReviews(blindPlan)
      return
    case 'blindHistory':
      return blindHistory()
    case 'mergeBlind':
      return applyBlindPlan(false)
    case 'undoBlind':
      return applyBlindPlan(true)
    case 'blindBackup':
      return blindHistory('backup')
    case 'blindExport':
      return blindHistory(true)
    case 'blindFlush':
      await flushBlind()
      return blindHistory()
    case 'blindLibrary':
      Trainer.pause()
      if (typeof history !== 'undefined' && location.protocol !== 'file:' && location.hash !== '#river-practice')
        history.replaceState(null, '', location.pathname + (location.search || '') + '#river-practice')
      page = 'history'
      return openArchive({ ...archiveView?.criteria, street: 'blind' })
    case 'extra': return RoutePractice.command(arg)
    case 'routeReview':
      if (modal.open && blindRun?.marker && blindRun.answers.length===blindRun.batch.rows.length)
        return routeReportCard(blindRun.marker,blindRun.answers)
      return
    case 'routeRestart':
      if (!modal.open || !routeReset) return
      modal.close()
      return popularRiver(routeReset)
    case 'popularRiver': return popularRiver()
    case 'riverRoutes':
    case 'hideRoutes':
    case 'riverLine': {
      if (archiveView?.criteria?.street!=='blind' || !archiveView.rows) return
      const {line,routes,...filters} = archiveView.criteria
      if (key==='riverLine') {
        const item = archiveView.routes?.[i]
        if (!item) return
        return openArchive({...filters,line:item.key})
      }
      return openArchive(key==='hideRoutes'?filters:{...filters,routes:true})
    }
    case 'blindStart':
      if (archiveView?.criteria?.street !== 'blind' || !archiveView.rows?.[i]) return
      blindRun = { origin: archiveView, batch: archiveView, range: 0, answered: false }
      return presentBlind(i)
    case 'blindNext':
      return nextBlind()
    case 'archiveAnalyze':
      if (archiveView?.criteria?.street === 'blind' || !archiveView?.rows) return
      if (!archiveView.analyze) return openArchive(archiveView.criteria, archiveView.offset, true)
      archiveView.stats = null
      archiveView.analyze = false
      break
    case 'archived':
      if (archiveView?.criteria?.street === 'blind') return
      return review(archiveView.rows[i])
    case 'handPage':
      if (archiveView) return openArchive(archiveView.criteria, i, archiveView.analyze)
      recentOffset = i
      window.scrollTo(0, 0)
      break
    case 'exportPending': {
      // Same descending compound key as the archive cursor. Never expose
      // the private deck or opponents' unshown holes in a recovery file.
      const pending = [...pendingHands.values()].sort((a, b) =>
        (b.completedAt ?? 0) - (a.completedAt ?? 0) || b.id - a.id || b.num - a.num)
      return downloadHands('riverlab-pending.json',
        pending.map(hand => JSON.stringify(publicHand(hand, started))))
    }
    case 'retryJournal': {
      const view = archiveView
      save()
      while (syncing) await syncing
      if (!pendingHands.size) toast('已封存所有待寫入手牌')
      if (page === 'history' && view === archiveView && view?.criteria)
        return openArchive(view.criteria, 0, view.analyze)
      return
    }
    case 'exportArchive': {
      const view = archiveView
      try {
        const result = await queryArchive(view.criteria, 0, (t, session) =>
          JSON.stringify(publicHand(t, session)),
        )
        if (result.rows.length !== result.total || result.total !== view.total)
          throw Error('Archive changed')
        if (view !== archiveView) return
        downloadHands('riverlab-' + (view.criteria.source || view.criteria.position || 'archive') + '.json', result.rows)
      } catch {
        toast('封存資料變動或讀取失敗，請重新開啟完整紀錄後再匯出。')
      }
      return
    }
    case 'export':
      return downloadHands('riverlab.json', records.map((t) => JSON.stringify(publicHand(t, started))))
    case 'next': {
      let old = tables[i]
      if (!old.done) return
      tables[i] = untilHero(deal(i, old.num + 1, tableDepths[i] || config.depth, (old.btn + 1) % 6))
      if (tables[i].done) archive(tables[i])
      clickTone()
      break
    }
    case 'size':
    case 'adjust':
      setRaise(key === 'size' ? calc(t, i) : raiseTo + i, true, element)
      return save()
    case 'fold':
    case 'call':
    case 'raise': {
      let table = tables[i]
      if (table.done) return
      if (key === 'fold' && !limits(table).call) return
      if (key === 'raise' && (!limits(table).raise || grid || i !== focus)) return
      act(table, key, raiseTo)
      const decision = table.log.at(-1)
      decision.at = Date.now()
      decision.hinted = !!table.hinted
      delete table.draft
      delete table.hinted
      untilHero(table)
      clickTone()
      if (table.done) archive(table)
      if (config.auto && !grid) {
        for (let k = 1; k < config.count; k++) {
          let candidate = (i + k) % config.count
          if (!tables[candidate].done) {
            focus = candidate
            break
          }
        }
      }
      break
    }
    default:
      return
  }
  render()
}
function archive(t) {
  t.completedAt = Date.now()
  t.version = riverlabVersion
  t.evaluator = 'best5-v2'
  pendingHands.set(pendingKey(t), t)
  records.unshift(t)
  records.length = Math.min(500, records.length)
}
function setRaise(n, replace = true, el) {
  let l = limits(current())
  raiseTo = Math.max(l.min, Math.min(l.max, half(n)))
  const table = current()
  table.draft = { step: table.log.length, value: raiseTo, preset: el?.dataset?.do || '' }
  $('#slider').value = raiseTo
  if (replace) $('#amount').value = raiseTo
  $('#raiseText').textContent = raiseLabel(current())
  document
    .querySelectorAll('.sizes button')
    .forEach((b) => b.classList.toggle('on', b === el && b.dataset.do.startsWith('size')))
}
window.addEventListener('focus', refreshBlindHome)
document.addEventListener('input', (e) => {
  if (e.target.matches?.('.streetLab input')) return RiverReview.command('bound-street-edit')
  if (e.target.matches?.('.riverBoundary input[data-boundary]')) return RiverReview.slide(e.target)
  if (e.target.matches?.('.weightLab input[type=range][data-weights]')) {
    const slider = e.target
    slider.setAttribute('aria-valuetext', +slider.value / 100 + ' 倍')
    slider.closest('.weightLab').querySelector('[aria-live]').innerHTML =
      weightOutput(JSON.parse(slider.dataset.weights), +slider.value)
    return
  }
  if (e.target.matches?.('.coachExperiment input')) return updateExperiment(e.target)
  if (page === 'history' && e.target.id?.startsWith('archive')) {
    archiveMessage('條件已變更。請按「套用篩選」更新下方結果。')
  }
  if (['amount', 'slider'].includes(e.target.id))
    setRaise(+e.target.value, e.target.id === 'slider')
})
document.addEventListener('change', (e) => {
  if (e.target.matches?.('.rangeCompare select')) return updateRangeCompare(e.target)
  if (e.target.id === 'riverFile') {
    const file=e.target.files[0]
    e.target.value=''
    return RiverReview.preview(file)
  }
  if (e.target.id === 'practiceFile') return PracticeBackup.preview(e.target.files[0])
  if (e.target.id === 'weightFile') return WeightLesson.previewFile(e.target)
  if (e.target.id === 'blindFile') return showBlindCheck(e.target)
  if (e.target.id === 'previewFile') return showPreview(e.target)
  if (e.target.id === 'amount') setRaise(+e.target.value)
  if (['amount', 'slider'].includes(e.target.id)) save()
})
document.addEventListener('click', (e) => {
  const reset = e.target.closest('.coachExperiment [data-original]')
  if (reset) return updateExperiment(reset.closest('.coachExperiment').querySelector('input'), true)
  let b = e.target.closest('[data-do]')
  if (b && !b.disabled) dispatch(b.dataset.do, b).catch((err) => toast(err.message))
})
document.addEventListener('keydown', (e) => {
  if (
    (page === 'drill' || page === 'coach') &&
    !modal.open &&
    !e.repeat &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)
  ) {
    if (e.key === ' ' && ['SUMMARY', 'BUTTON'].includes(e.target.tagName)) return
    const action = { 1: 'dr.answer:0', 2: 'dr.answer:1', ' ': 'dr.next' }[e.key]
    if (action) {
      e.preventDefault()
      dispatch(page === 'coach' ? action.replace('dr.', 'coach.') : action).catch((err) => toast(err.message))
    }
    return
  }
  if (
    e.repeat ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    modal.open ||
    page !== 'play' ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
    e.target.isContentEditable
  )
    return
  let k = e.key.toLowerCase(),
    action = { f: 'fold', r: 'raise', c: 'call', ' ': 'next' }[k]
  if (k === 'g') dispatch('grid')
  if (+k >= 1 && +k <= config.count) dispatch('select:' + (+k - 1))
  if (action && !grid) {
    e.preventDefault()
    dispatch(action + ':' + focus)
  }
})
if (location.hash === '#coach') dispatch('nav:coach')
else if (location.hash === '#push') dispatch('street:push')
else if (location.hash === '#flop') dispatch('street:flop')
else if (location.hash === '#turn') dispatch('street:turn')
else if (location.hash === '#river-practice') dispatch('blindLibrary')
else if (location.hash === '#archive') {
  page = 'history'
  openArchive({})
} else if (location.hash === '#drill') dispatch('nav:drill')
else render()
refresh().then(() => {
  if (local && location.search) {
    let ok = location.search === '?login=ok'
    history.replaceState(null, '', '/')
    if (ok) login()
    else toast('授權未完成，請再試一次。')
  }
})
