// Browser-only study workspace. No credentials or external services.
const Academy = (() => {
  const S = Study
  let state = {
    tab: 'daily',
    mode: 'mix',
    q: null,
    history: [],
    misses: [],
    ranges: Object.fromEntries(S.spots.map((p) => [p, S.preset(p)])),
    spot: 'BTN',
    target: 20,
    river: {
      cards: ['As', 'Qd', 'Qs', '7h', '2d', '9s', 'Kc'],
      pot: 24,
      bet: 12,
      range: [
        'AA',
        'KK',
        'QQ',
        '99',
        '77',
        '22',
        'KQs',
        'KQo',
        'KJs',
        'AJs',
        'ATs',
        'JTs',
        'T8s',
        '86s',
        '65s',
      ],
    },
    stacks: [40, 30, 20, 10],
    prizes: [50, 30, 20],
  }
  try {
    let saved = JSON.parse(localStorage.getItem('riverlab-study-1'))
    if (saved) Object.assign(state, saved)
  } catch {}
  function storeState() {
    try {
      localStorage.setItem('riverlab-study-1', JSON.stringify(state))
    } catch {
      toast('練習進度暫時無法寫入。')
    }
  }
  const today = () => new Date().toLocaleDateString('sv-SE')
  const selected = (a, b) => (a === b ? 'chosen' : '')
  const cardBar = (n, total) =>
    `<span class="meter"><i style="width:${total ? Math.min((n / total) * 100, 100) : 0}%"></i></span>`
  const stat = (name, v) => `<div>${name}<b>${v}</b></div>`
  const rate = (a, b) => (b ? S.pct(a / b) : '—')
  function tabs() {
    return `<div class="studyNav">${[
      ['daily', '今日練習'],
      ['ranges', '開池範圍'],
      ['river', '河牌分析'],
      ['icm', '錦標賽 ICM'],
    ]
      .map(([id, name]) => btn('lab.tab:' + id, name, selected(id, state.tab)))
      .join('')}</div>`
  }
  const modes = {
    mix: '混合題',
    open: '翻牌前',
    price: '跟注門檻',
    bluff: '詐唬門檻',
    misses: '錯題複習',
  }
  function next(focus) {
    if (state.mode === 'misses' && !state.misses.length) state.mode = 'mix'
    state.q = S.question(state.mode, state.ranges, state.misses, state.history, focus)
  }
  function daily() {
    if (!state.q) next()
    const q = state.q,
      answered = q.answer != null,
      ok = q.answer === q.correct
    const recent = state.history.filter((a) => a.date === today()),
      hits = recent.filter((a) => a.ok).length
    let sample = state.history.slice(-100)
    let groups = [...S.spots, '跟注門檻', '詐唬門檻'].map((group) => {
      const list = sample.filter((e) => e.group === group)
      return { group, n: list.length, hits: list.filter((a) => a.ok).length }
    })
    const weak = groups.filter((g) => g.n >= 5).sort((a, b) => a.hits / a.n - b.hits / b.n)[0]
    const retry = state.misses.find((e) => e.id === q.id)
    return `<div class="studyGrid">
 <div class="panel quiz"><div class="studyHeading"><span>決策練習</span><select id="mode" aria-label="練習主題">${Object.entries(
   { ...modes, ...Object.fromEntries(S.spots.map((p) => [p, p + ' 開池'])) },
 )
   .map(
     ([id, label]) =>
       `<option value="${id}" ${state.mode === id ? 'selected' : ''} ${id === 'misses' && !state.misses.length ? 'disabled' : ''}>${label}</option>`,
   )
   .join('')}</select></div>
 <div class="quizFelt"><small>${q.kind === 'open' ? 'PREFLOP　/　6-MAX' : 'RIVER　/　HEADS-UP'}</small><h2>${q.title}</h2>
 ${q.hole ? `<div class="cards trainingCards">${cards(q.hole)}</div>` : `<div class="betScene"><div>原底池<b>${q.pot} BB</b></div>${icon('arrow', 21)}<div>${q.kind === 'price' ? '對手' : '你'}下注<b>${q.bet} BB</b></div></div>`}
 <p>${q.prompt}</p></div>
 <div class="answers">${q.choices.map((c, i) => btn('lab.answer:' + i, c, answered ? (q.correct === i ? 'right' : q.answer === i ? 'wrong' : '') : '', '', answered ? 'disabled' : '')).join('')}</div>
 ${
   answered
     ? `<div class="explain" role="status"><b class="${ok ? 'green' : 'red'}">${ok ? '答對了' : '參考答案為 ' + q.choices[q.correct]}</b><p>${q.why}</p>
 ${retry ? `<small>錯題複習 · 連續答對 ${retry.streak} / 2 次</small>` : ''}
 <div class="studyButtons">${q.spot ? btn('lab.chart:' + q.spot, '對照 ' + q.spot + ' 範圍', 'secondary') : ''}${btn('lab.next', '下一題 ' + icon('arrow'), 'primary')}</div></div>`
     : `<p class="fine">${q.kind === 'open' ? '以目前的自訂表或示範表判分。這是範圍記憶練習，沒有使用 GTO 求解器。' : '選一個百分比，答題後可查看計算過程。'}</p>`
 }
 </div><div class="studySide">
 <div class="panel box"><div class="studyHeading">今日進度<select id="target" aria-label="每日目標">${[10, 20, 30, 50, 100].map((n) => `<option value="${n}" ${state.target === n ? 'selected' : ''}>${n} 題</option>`).join('')}</select></div>
 <div class="bigNum">${recent.length}<small> / ${state.target} 題</small><span>${recent.length >= state.target ? '已達標' : rate(hits, recent.length) + ' 正確'}</span></div>
 ${cardBar(recent.length, state.target)}
 ${btn('lab.mode:misses', '複習錯題 · ' + state.misses.length + ' ' + icon('chev', 15), 'secondary wide', '', state.misses.length ? '' : 'disabled')}
 <p class="fine">同一道題連續答對兩次就會移出錯題本。</p></div>
 <div class="panel box"><div class="studyHeading">分項正確率<small>最近 ${sample.length} 題</small></div>
 ${groups.map((g) => `<button class="groupBar" data-do="lab.mode:${g.group === '跟注門檻' ? 'price' : g.group === '詐唬門檻' ? 'bluff' : g.group}"><b>${g.group}</b>${cardBar(g.hits, g.n)}<small>${g.hits}/${g.n}</small>${icon('chev', 14)}</button>`).join('')}
 <p class="fine">${weak && weak.hits < weak.n ? '可加練 ' + weak.group + '，本組正確率 ' + rate(weak.hits, weak.n) + '。' : '點任一列可單獨練習。各組滿 5 題才納入建議。'}</p></div></div></div>`
  }
  function matrix(range, mark) {
    return `<div class="matrix">${S.grid.map((k) => btn('lab.cell:' + k, k, (range.includes(k) ? 'in ' : '') + (mark === k ? 'pin' : ''), k + ' · ' + S.combos[k].length + ' 組', 'aria-pressed="' + range.includes(k) + '"')).join('')}</div>`
  }
  function rangesPage() {
    let p = state.spot,
      r = state.ranges[p],
      n = S.count(r),
      custom = S.grid.some((k) => r.includes(k) !== S.preset(p).includes(k))
    let linked = state.q?.spot === p ? state.q.k : null
    const handsByType = ['口袋對子', '同花', '非同花']
      .map((label, i) => {
        let sub = r.filter((k) => (i === 0 ? k.length === 2 : k[2] === (i === 1 ? 's' : 'o')))
        return `<div class="event">${label}<span>${sub.length} 類　${S.count(sub)} 組</span></div>`
      })
      .join('')
    return `<div class="studyGrid"><div class="panel box">
 <div class="studyHeading">率先加注 · 100 BB<small>${custom ? '自訂表' : '示範表'}</small></div>
 <div class="segments">${S.spots.map((s) => btn('lab.chart:' + s, s, selected(p, s))).join('')}</div>
 ${matrix(r, linked)}
 <div class="legend"><span>■ 加注</span>　□ 棄牌　${linked ? '框線為目前題目 ' + linked : ''}</div></div>
 <div class="studySide"><div class="panel box"><div class="studyHeading">${p} 開池率<small>6-MAX</small></div>
 <div class="bigNum">${S.pct(n / 1326)}<small>　${n} / 1,326 組</small></div>${cardBar(n, 1326)}${handsByType}
 ${btn('lab.mode:' + p, '練習 ' + p + ' 開池 ' + icon('arrow'), 'primary wide')}
 ${btn('lab.reset', '還原此位置示範表', 'secondary wide', '', custom ? '' : 'disabled')}</div>
 <div class="panel box"><h3>如何使用</h3><p>點選牌格即可切換，變更自動儲存。上三角 s 是同花，下三角 o 是非同花。對子有 6 組、同花 4 組、非同花 12 組。</p><p>假設前面全棄、無前注、無抽水。小盲開到 3 BB，其餘開到 2.5 BB。大盲在全棄時直接收池，因此沒有 BB 開池表。</p><p>這是簡化的加注或棄牌範例，沒有混合策略。數據分析會依現有表重新對照，過去答題成績則保留。</p></div></div></div>`
  }
  function riverResult() {
    const r = state.river,
      h = r.cards.slice(0, 2),
      b = r.cards.slice(2),
      a = S.river(h, b, r.range, evaluate)
    const total = r.pot + 2 * r.bet
    let ev = a.n ? a.equity * total - r.bet : null
    return `<div class="metrics">${stat('攤牌權益', a.n ? S.pct(a.equity) : '—')}${stat('打平門檻', S.pct(r.bet / total))}${stat('跟注 EV', ev === null ? '—' : signed(+ev.toFixed(2)) + ' BB')}</div>
 ${
   a.n
     ? `<div class="segBar"><span style="width:${(100 * a.wins) / a.n}%"></span><span style="width:${(100 * a.ties) / a.n}%"></span><span style="width:${(100 * a.losses) / a.n}%"></span></div><div class="legend"><span>勝 ${a.wins}</span>　平 ${a.ties}　<span class="red">負 ${a.losses}</span>　·　共 ${a.n} 組</div>
 <p>已排除 ${S.count(r.range) - a.n} 組與牌面衝突的底牌。跟注 EV ＝ 權益 × ${total} − ${r.bet} BB，棄牌 EV 為 0。</p>
 <details><summary>檢視各類牌的勝 / 平 / 負</summary>${a.groups.map((g) => `<div class="event">${g.k}<span>${g.win} / ${g.tie} / ${g.loss}</span></div>`).join('')}</details>`
     : '<p>範圍裡沒有可用組合，請增加對手手牌。</p>'
 }`
  }
  function riverPage() {
    const r = state.river
    return `<div class="studyGrid"><div class="panel box">
 <div class="studyHeading">對手河牌下注範圍<small>${r.range.length} / 169 類</small></div>
 <div class="segments">${[
   ['sample', '範例'],
   ['all', '全選'],
   ['clear', '清空'],
   ['premium', '強牌'],
   ['pairs', '對子'],
 ]
   .map(([id, label]) => btn('lab.range:' + id, label))
   .join('')}</div>
 ${matrix(r.range)}<div class="legend"><span>■ 納入</span>　□ 排除　每個可用花色組合等權重</div></div>
 <div class="studySide"><div class="panel box"><div class="studyHeading">河牌跟注分析<small>單挑 · 無抽水</small></div>
 <div class="riverCards">${r.cards.map((c, i) => btn('lab.card:' + i, card(c), 'cards', '更換' + (i < 2 ? '底牌 ' + (i + 1) : '公共牌 ' + (i - 1)))).join('')}</div>
 <p class="fine">前兩張是底牌。點任何一張即可換牌。</p>
 <div class="rowInputs">${[
   ['pot', '下注前底池'],
   ['bet', '對手下注'],
 ]
   .map(
     ([id, name]) =>
       `<label>${name}（BB）<input type="number" min="0.5" max="10000" step="0.5" id="river-${id}" value="${r[id]}"></label>`,
   )
   .join('')}</div>
 <div id="riverResult">${riverResult()}</div></div>
 <div class="panel box"><h3>測試你的讀牌</h3><p>先只選可能的價值牌，再逐步加入沒中的聽牌，觀察跟注 EV 何時轉正。結果精確列舉你選的範圍，對手實際下注頻率仍是你的假設。</p></div></div></div>`
  }
  function pickCard(i) {
    let r = state.river
    show(
      '換牌 · ' + (i < 2 ? '底牌' : '公共牌'),
      `<div class="picker">${['s', 'h', 'd', 'c'].map((s) => [...'AKQJT98765432'].map((k) => btn('lab.pick:' + i + k + s, (k === 'T' ? 'T' : k) + suits[s], s === 'h' || s === 'd' ? 'red' : '', '', r.cards.includes(k + s) ? 'disabled' : '')).join('')).join('')}</div>`,
    )
  }
  function icmPage() {
    const { stacks, prizes } = state,
      a = S.icm(stacks, prizes),
      b = S.bubble(stacks, prizes),
      sum = prizes.reduce((a, b) => a + b, 0)
    return `<div class="studyGrid"><div class="panel box">
 <div class="studyHeading">決賽桌 · 獎金權益<small>${stacks.length} 人剩餘</small></div>
 <form id="icmForm"><label>每人籌碼<input name="stacks" required value="${stacks.join(', ')}"></label>
 <label>各名次獎金<input name="prizes" required value="${prizes.join(', ')}"></label>
 <p class="fine">用逗號分隔。第一位是你，第二位是對手。可輸入 2 到 9 人。</p><button class="primary wide">計算 ICM</button></form>
 <div class="icmTable"><div><b>玩家</b><b>籌碼</b><b>冠軍率</b><b>獎金權益</b></div>
 ${stacks.map((n, i) => `<div class="${i ? '' : 'green'}"><b>${i ? 'P' + (i + 1) : '你'}</b><span>${n}</span><span>${S.pct(a.place[i][0])}</span><strong>${a.ev[i].toFixed(2)}</strong></div>${cardBar(a.ev[i], sum)}`).join('')}</div>
 <p class="fine">總獎池 ${sum}。模型按各人籌碼占比逐名次分配機率，假設技術相當。未納入盲注位置、賞金或未來技術優勢。</p></div>
 <div class="studySide"><div class="panel box"><h3>你與 P2 對決</h3><p>雙方各投入 ${b.risk}，沒有額外底池或平手，放棄則籌碼維持原狀。</p>
 <div class="bigNum">${b.need === null ? '無差異' : S.pct(b.need)}<small>　打平所需勝率</small></div>
 ${[
   ['放棄', b.base],
   ['贏下對決', b.win],
   ['輸掉對決', b.lose],
 ]
   .map(([k, v]) => `<div class="event">${k}<span>${v.toFixed(2)}</span></div>`)
   .join('')}
 <p>${b.need === null ? '獎金已固定。' : `籌碼打平點為 50%。獎金打平點多出 ${(100 * b.need - 50).toFixed(1)} 個百分點。`}</p></div>
 <div class="panel box"><h3>比較獎金結構</h3>${['四人泡沫期', '三人均碼', '冠軍全拿'].map((name, i) => btn('lab.icm:' + i, name, 'secondary wide')).join('')}</div></div></div>`
  }
  function renderPage() {
    let view = { daily, ranges: rangesPage, river: riverPage, icm: icmPage }[state.tab]
    let result = `<section class="academy"><div class="studyTop"><h2>專項訓練</h2>${tabs()}</div>${view()}</section>`
    storeState()
    return result
  }
  function drill(spot, k) {
    state.mode = spot
    state.tab = 'daily'
    page = 'lab'
    next(k ? { spot, k } : null)
  }
  function handle(key, arg) {
    let r = state.river,
      p = state.spot
    switch (key) {
      case 'tab':
        state.tab = arg
        break
      case 'mode':
        page = 'lab'
        state.mode = arg
        state.tab = 'daily'
        next()
        break
      case 'next':
        next()
        break
      case 'answer':
        if (S.grade(state, +arg, today())) clickTone()
        break
      case 'chart':
        state.spot = arg
        state.tab = 'ranges'
        break
      case 'cell': {
        let list = state.tab === 'river' ? r.range : state.ranges[p]
        let j = list.indexOf(arg)
        if (j < 0) list.push(arg)
        else list.splice(j, 1)
        if (
          state.tab === 'ranges' &&
          state.q?.spot === p &&
          state.q.k === arg &&
          state.q.answer == null
        )
          state.q = S.opening(p, arg, list)
        break
      }
      case 'reset':
        show(
          '還原 ' + p + ' 開池表',
          '<p>此位置的自訂牌格將回到示範值。其他位置與答題紀錄會保留。</p>' +
            btn('lab.confirm', '還原此位置', 'primary wide'),
        )
        return
      case 'confirm':
        state.ranges[p] = S.preset(p)
        if (state.q?.spot === p && state.q.answer == null)
          state.q = S.opening(p, state.q.k, state.ranges[p])
        modal.close()
        break
      case 'card':
        return pickCard(+arg)
      case 'pick':
        r.cards[+arg[0]] = arg.slice(1)
        modal.close()
        break
      case 'range':
        r.range = {
          all: S.grid.slice(),
          clear: [],
          premium: ['AA', 'KK', 'QQ', 'JJ', 'AKs', 'AKo', 'AQs'],
          pairs: S.grid.filter((k) => k.length === 2),
          sample: [
            'AA',
            'KK',
            'QQ',
            '99',
            '77',
            '22',
            'KQs',
            'KQo',
            'KJs',
            'AJs',
            'ATs',
            'JTs',
            'T8s',
            '86s',
            '65s',
          ],
        }[arg]
        break
      case 'icm':
        ;[state.stacks, state.prizes] = [
          [
            [40, 30, 20, 10],
            [50, 30, 20],
          ],
          [
            [30, 30, 30],
            [65, 35],
          ],
          [[40, 30, 20, 10], [100]],
        ][+arg]
        break
      case 'practice':
        drill(...arg.split('-'))
        break
      case 'load': {
        let t = records[+arg],
          action = t.log.find((a) => a.i === 0 && a.s === 3 && a.call)
        if (!action) return
        r.cards = t.p[0].hole.concat(t.board)
        r.bet = action.call
        r.pot = action.before - action.call
        state.tab = 'river'
        page = 'lab'
        modal.close()
        break
      }
    }
    render()
  }
  document.addEventListener('change', (e) => {
    let id = e.target.id
    if (id === 'mode') handle('mode', e.target.value)
    if (id === 'target') {
      state.target = +e.target.value
      render()
    }
    if (id === 'river-pot' || id === 'river-bet') {
      let k = id.slice(6)
      if (e.target.validity.valid && +e.target.value >= 0.5) state.river[k] = +e.target.value
      e.target.value = state.river[k]
      $('#riverResult').innerHTML = riverResult()
      storeState()
    }
  })
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'icmForm') return
    e.preventDefault()
    try {
      let data = new FormData(e.target),
        read = (name) =>
          data
            .get(name)
            .trim()
            .split(/[,，\s]+/)
            .map(Number)
      let stacks = read('stacks'),
        prizes = read('prizes')
      S.icm(stacks, prizes)
      state.stacks = stacks
      state.prizes = prizes
      render()
    } catch (err) {
      toast(err.message)
    }
  })
  return { renderPage, handle, ranges: state.ranges }
})()
