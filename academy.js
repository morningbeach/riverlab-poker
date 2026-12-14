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
  const savedPractice = practiceSlot.load()
  if (savedPractice) Object.assign(state, savedPractice)
  function storeState() {
    practiceSlot.write(state)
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
  // Independent from the binary teaching charts used for drill generation.
  function validMix(data) {
    if (!data || Object.keys(data).length!==2 || data.model!=='mix-1' ||
        !data.charts || typeof data.charts!=='object' || Array.isArray(data.charts)) return false
    for (const [id,chart] of Object.entries(data.charts)) {
      if (!/^(BTN|BB|vsOpen|vsThree|vsSmall)-(20|50|100)$/.test(id)) return false
      S.mixSummary(id.split('-')[0],chart)
    }
    return true
  }
  const mixSlot=progressSlot('riverlab-mix-1','自訂頻率',validMix)
  const mixSpots={
    BTN:['BTN 開池','前面全棄，BTN 開到 2.5 BB'],
    BB:['BB 防守','BTN 開到 2.5 BB，小盲棄牌，輪到 BB'],
    vsOpen:['BTN 對開池','CO 開到 2.5 BB，輪到 BTN'],
    vsSmall:['BTN 對 7.5 BB','BTN 開到 2.5 BB，小盲棄牌，BB 再加到 7.5 BB，輪到 BTN'],
    vsThree:['BTN 對 9 BB','BTN 開到 2.5 BB，小盲棄牌，BB 再加到 9 BB，輪到 BTN'],
  }
  async function mixPreview(file) {
    const out=$('#mixPreview')
    if (!file || !out) return
    const ticket={}
    out.ticket=ticket
    out.plan=null
    out.textContent='正在核對頻率…'
    try {
      if (file.size>512000) throw Error('Oversized')
      const data=JSON.parse(await file.text())
      if (out.ticket!==ticket || out!==$('#mixPreview')) return
      const row=data.rows?.[0]
      if (Object.keys(data).length!==3 || data.format!=='riverlab-mix' ||
          !Array.isArray(data.rows) || data.rows.length!==1 || !validMix(row)) throw Error('Bad range')
      const next=structuredClone(mixed)
      let added=0,same=0,conflict=0
      for (const [id,cells] of Object.entries(row.charts)) {
        const chart=(next.charts[id] ||= {})
        for (const [k,values] of Object.entries(cells)) {
          if (!chart[k]) {chart[k]=values;added++}
          else if (chart[k].every((v,i)=>v===values[i])) same++
          else conflict++
        }
      }
      if (!data.total || added+same+conflict!==data.total) throw Error('Incomplete')
      out.plan=added?{next,prior:mixed}:null
      out.innerHTML=`新增 ${added} 格 · 相同 ${same} 格 · 衝突 ${conflict} 格。保留本機已設定的格子。${added?btn('lab.mix:merge','確認新增 '+added+' 格','primary wide'):''}`
    } catch {
      if (out.ticket===ticket) out.textContent='無法核對備份，請確認格式、格數及頻率。未變更資料。'
    }
  }
  let mixed=mixSlot.load()||{model:'mix-1',charts:{}}, position='BTN', depth=20, hand='AA'
  const mixId=()=>position+'-'+depth
  const mixActions=(spot=position)=>spot==='BTN'?['加注','棄牌']:[['vsSmall','vsThree'].includes(spot)?'4-bet':'再加注','跟注','棄牌']
  function mixEdit(id,k) {
    const [spot,d]=id.split('-')
    if (!Object.hasOwn(mixSpots,spot) || !['20','50','100'].includes(d) || !S.grid.includes(k)) return
    position=spot
    depth=+d
    hand=k
    mixView()
  }
  function mixView(message='') {
    const cells=mixed.charts[mixId()]||{}
    const {covered,frequencies}=S.mixSummary(position,cells)
    const actions=mixActions(), values=cells[hand]
    const options=(list,current)=>'<div class="segments">'+list.map(([key,label])=>
      btn('lab.mix:'+key,label,selected(key,current))).join('')+'</div>'
    show('我的混合頻率',`<section class="riverWorkshop mixChart">
      <div class="mixSpots">${options(Object.entries(mixSpots).map(([k,v])=>[k,v[0]]),position)}</div>
      ${options([20,50,100].map(x=>[x,x+' BB']),depth)}
      <small>六人桌 · 有效 ${depth} BB · ${mixSpots[position][1]} · 無前注、無抽水</small>
      <label>選牌 · ${S.combos[hand].length} 組 · ${values?'已設定':'未設定'}
        <select id="mixHand">${S.grid.map(k=>'<option '+(k===hand?'selected':'')+'>'+k+'</option>').join('')}</select></label>
      <div class="mixFields">${actions.map((label,i)=>`<label>${label} %<input id="mix${i}" inputmode="numeric" value="${values?.[i]??''}" placeholder="0–100"></label>`).join('')}</div>
      <div class="coachActions">${btn('lab.mix:save','儲存 '+hand,'primary')}${btn('lab.mix:fill','補足棄牌','secondary')}</div>
      <div id="mixNotice" role="status">${mixSlot.warning||message}</div>
      <div class="matrix">${S.grid.map(k=>btn('lab.mix:'+k,k,(cells[k]?'in ':'')+(hand===k?'pin':''),
        k+' · '+(cells[k]?cells[k].join(' / ')+' %':'未設定'))).join('')}</div>
      <small>綠色為已設定。選格編輯，切換前請先儲存。每格各動作合計 100%。</small>
      <b>涵蓋 ${covered} / 1,326 組 · 未設定 ${1326-covered} 組</b>
      ${covered?'<p>已設定組合的加權頻率<br>'+frequencies.map((f,i)=>actions[i]+' '+f.toFixed(2)+'%').join(' · ')+'</p>':''}
      <small>各格百分比乘花色組合數，加總後除以已設定組合數。對子 6 組、同花 4 組、非同花 12 組。mix-1 只存本機，不變更開池示範表或出題評分。GTO 未評分。</small>
      ${btn('mixCoach:report','對照五桌牌譜','secondary wide')}
      ${values?btn('mixCoach:manual-'+mixId()+'-'+hand,'練這格的頻率','secondary wide'):''}
      <details><summary>移轉全部自訂頻率</summary>
        ${Object.keys(mixed.charts).length?btn('lab.mix:export','下載頻率備份','secondary wide'):''}
        <label>預覽備份<input type="file" accept=".json,application/json" id="mixFile"></label>
        <div id="mixPreview" role="status"></div></details>
    </section>`)
  }
  function mixCommand(arg) {
    if (arg==='open') return mixView()
    if (!modal.open) return
    if (arg==='export') {
      const total=Object.values(mixed.charts).reduce((n,c)=>n+Object.keys(c).length,0)
      if (total) downloadHands('riverlab-mix.json',[JSON.stringify(mixed)],{format:'riverlab-mix',total})
      return
    }
    if (arg==='merge') {
      const out=$('#mixPreview'), plan=out?.plan
      if (!plan || plan.prior!==mixed) return
      out.plan=null
      if (!mixSlot.write(plan.next)) return out.textContent='未合併。'+mixSlot.warning
      mixed=plan.next
      return mixView('已新增空白格的設定，原有頻率保留。')
    }
    if (Object.hasOwn(mixSpots,arg)) position=arg
    else if (['20','50','100'].includes(arg)) depth=+arg
    else if (S.grid.includes(arg)) hand=arg
    else if (arg==='save'||arg==='fill') {
      const out=$('#mixNotice')
      if (!out) return
      const fields=mixActions().map((_,i)=>$('#mix'+i))
      const values=fields.slice(0,arg==='fill'?-1:fields.length).map(x=>
        /^\d{1,3}$/.test(x.value.trim())?Number(x.value):NaN)
      const total=values.reduce((n,x)=>n+x,0)
      if (!(total<=100) || (arg==='save' && total!==100))
        return out.textContent='請填 0 到 100 的整數，所有動作須合計 100%。'
      if (arg==='fill') {
        fields.at(-1).value=String(100-total)
        return out.textContent='已補足，請確認後儲存。'
      }
      const id=mixId()
      const next={...mixed,charts:{...mixed.charts,[id]:{...mixed.charts[id],[hand]:values}}}
      if (!mixSlot.write(next)) return out.textContent=mixSlot.isCurrent()?
        '儲存失敗，請釋放空間後重試，切換前請保留輸入。':mixSlot.warning
      mixed=next
      return mixView(hand+' 已存到本機。')
    }
    mixView()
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
 ${btn('lab.mix:open','我的混合頻率 · BTN／BB','secondary wide')}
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
  // A single, independent save. Do not touch the five table journal or
  // accept a change if the browser could not persist that decision.
  const raceSlots = {
    6:progressSlot('riverlab-six-1','六人賽',data=>['six-1','six-2'].includes(data.model) && !!sixRestore(data)),
    9:progressSlot('riverlab-nine-1','九人賽',data=>data.model==='nine-1' && !!sixRestore(data))
  }
  const stageNames={4:'四人泡沫',3:'三人決賽',2:'單挑'}
  for (const n of [4,3,2]) {
    const model='final-'+n
    raceSlots[n]=progressSlot('riverlab-'+model,stageNames[n],data=>data.model===model && !!sixRestore(data))
  }
  const raceNames = [...seats,'Iris','Theo','Luna']
  let capacity, raceSlot, race, table
  const raceHome = ()=>capacity===6?'six:open':'six:open'+capacity
  const raceSize = ()=>stageNames[capacity] || (capacity===9?'九人':'六人')
  const prizeText=()=>capacity===4?'前三名分得 50、30、20':'前兩名分得 65、35'
  function stageOptions() {
    const stacks=finalStarts['final-'+capacity]
    return `<section class="riverWorkshop">
      <b>你在莊位 · ${stacks[0]} BB</b>
      <p>從你開始依序是 ${stacks.join(' / ')} BB。盲注 0.5 / 1，每 6 手加倍，最高 16 / 32，無前注。</p>
      <p>${prizeText()} 虛擬點。${capacity===4?'再淘汰一人就進獎金圈，留意比你更短的籌碼。':capacity===3?'三人均碼，第三名出局沒有點數。':'已保底 35 點，莊位先付小盲。'}</p>
      <small>每次從相同籌碼和位置重新發牌。每種起點各存一場，與完整賽事分開。模擬訓練，GTO 未評分。</small>
      ${btn('six:preset',table?'確認換牌並取代本場':'開始練習','primary wide')}</section>`
  }
  function prizeLesson(t) {
    const {before,after,delta} = S.sixLesson(t)
    const line = (label,r)=>`<p>${label} · ${r.stacks ? r.stacks.join(' / ')+' BB' : '名次已定'}<br>
      ${(t.awards||[65,35]).map((v,i)=>v+' × '+[r.first,r.second,r.third][i].toFixed(4)).join(' ＋ ')} ≈ ${r.value.toFixed(2)} 點</p>`
    return `<details class="sixICM"><summary>這手的籌碼與 ICM 權益</summary>
      <b>籌碼 ${signed(t.net)} BB · 權益 ${signed(Number(delta.toFixed(2)))} 點</b>
      <p>假設${prizeText()} 點，其餘 0 點。第一個籌碼是你。用各名次機率分別乘上點數，再相加。</p>
      ${line('手前',before)}${line('手後',after)}
      <p>ICM 假設打牌能力相同。冠軍率＝你的籌碼 ÷ 總籌碼。亞軍率要把每位對手的冠軍率乘上移除該對手後你的籌碼占比，再加總。同手出局先比手前籌碼，同碼平分該名次點數。</p>
      <small>${race.model} · 機率顯示至小數四位，點數以未四捨五入的機率計算。只比較手前與結算，無法據此評判動作或推論進步。</small></details>`
  }
  function sixOptions() {
    return `<div class="sixSetup">
      <label>盲注從 0.5 / 1 開始<select id="sixEvery">
        <option value="0">固定盲注</option><option value="6">每 6 手加倍</option><option value="12">每 12 手加倍</option>
      </select></label>
      <label>每人每手前注<select id="sixAnte">
        <option value="0">無前注</option><option value="0.5">固定 0.5 起始 BB</option>
      </select></label></div>
      <p>最高 16 / 32。先付前注，再付盲注。所有金額均以起始大盲為單位。</p>
      <div class="sixActions">${[20,50,100].map(n=>btn('six:start-'+n,n+' BB','primary')).join('')}</div>`
  }
  function sixBanner(t) {
    if (!t.level) return ''
    const {small,big,next,ante} = t.level
    const info = next ? '第 '+next+' 手升至 '+big+' / '+(big*2) : t.settings.every ? '已達最高級' : '固定盲注'
    return `<div class="sixLevel">盲注 ${small} / ${big} · 前注 ${ante} · ${info}<br>
      剩 ${+(t.p[0].stack/big).toFixed(2)} 個當前大盲 · 牌桌金額用起始 BB</div>`
  }
  function standingsPanel(t) {
    const rows=sixStandings(t)
    const final=rows.length===capacity
    const entrants=t.p.filter(p=>t.done?p.stack:p.initial).length
    const mine=rows.find(r=>!r.seat)
    const paid=t.awards?.length||2
    const title=final?'最終名次':entrants>paid?'距獎金圈還差 '+(entrants-paid)+' 人出局':'剩餘玩家已進獎金圈'
    const rank=r=>(r.tied>1?'並列':'')+'第 '+r.place+' 名'
    return `<details class="sixRanks" ${final?'open':''}><summary>${title}${mine?' · 你'+rank(mine):''}</summary>
      ${rows.map(r=>`<div class="${r.seat?'':'green'}"><span>${rank(r)} · ${raceNames[r.seat]}</span>
        <b>${+r.points.toFixed(3)} 點</b></div>`).join('')}
      <small>${prizeText()} 虛擬點。先按出局手次，再比手前籌碼，同手同碼平分所占名次的點數。顯示至小數三位。ICM 權益另計。</small>
      ${mine && mine.hand<t.num ? btn('six:view-'+mine.hand,'回看我的出局手','secondary wide'):''}</details>`
  }
  // Select one decision per completed hand. No future cards, opponent holes,
  // showdown results or subsequent bets enter the price calculation.
  // The training journal stores answers independently of tournament progress.
  // Rebuild visible cards and the eligible pot from the original actions.
  function priceQuestions(event=race) {
    const picks=[], contributions=new Map()
    let decisions=0
    sixRestore(event,t=>{
      if (!t.done || !t.p[0].initial) return
      const calls=t.log.filter(a=>a.i===0 && a.call>0)
      decisions+=calls.length
      if (!calls.length) return
      const a=calls.sort((x,y)=>y.call-x.call)[0]
      const step=t.log.indexOf(a)
      picks.push({num:t.num,totals:contributions.get(step),hole:t.p[0].hole,board:t.board.slice(0,[0,3,4,5][a.s]),role:t.p[0].role,a,step})
    },t=>contributions.set(t.log.length,t.p.map(p=>p.total)))
    return {picks,decisions}
  }
  const priceId=(event=race)=>[event.model,event.seed,event.depth,event.settings?.every,event.settings?.ante].join('/')
  const priceDb='riverlab-prices'
  let priceRecord,priceList,priceIndex,priceBusy=false,priceRetry=false
  // Keep only information visible before the decision. The tournament ID
  // includes the private seed, so it never enters a report or download.
  let archiveMode=false,archiveIndex=0,archiveItems=[],archiveFilter=[0,4,0]
  const classify=(value,exact)=>Math.abs(value-exact)<=0.05+1e-10?'吻合':value>exact?'高估':'低估'
  function snapshot(q) {
    const {num,step,role,hole,board,totals,a}=q
    return {num,step,role,hole,board,totals,s:a.s,call:a.call}
  }
  function rebuild(spot,r,size) {
    if (!spot || spot.step!==r.step || spot.num!==r.num || spot.call!==r.call ||
        !Number.isSafeInteger(r.call*2) || r.call<=0 || !Number.isSafeInteger(r.num) || r.num<1 ||
        !Array.isArray(spot.totals) || spot.totals.length!==size ||
        spot.totals.some(v=>!Number.isSafeInteger(2*v)||v<0) ||
        !['BTN','BTN/SB','SB','BB','UTG','UTG+1','UTG+2','LJ','HJ','CO'].includes(spot.role) ||
        !Array.isArray(spot.hole) || spot.hole.length!==2 || !Array.isArray(spot.board) ||
        !Number.isInteger(spot.s) || spot.board.length!==[0,3,4,5][spot.s]) return
    const visible=[...spot.hole,...spot.board]
    if (visible.some(c=>!DECK.includes(c)) || new Set(visible).size!==visible.length) return
    const {call,totals,s}=spot,cap=totals[0]+call
    const before=totals.reduce((n,x)=>n+x,0)
    const eligible=totals.reduce((n,x)=>n+Math.min(x,cap),0)
    if (before!==r.before || eligible!==r.eligible || !eligible) return
    return {...spot,a:{s,call,eligible,before,odds:call/(eligible+call)}}
  }
  // v1.3.18 stored arithmetic alone. Reconstruct only if a matching,
  // replayable event remains on this device, without mutating either slot.
  function priorSpots(record,size) {
    const key=size<=4?'riverlab-final-'+size:size===9?'riverlab-nine-1':'riverlab-six-1'
    for (const suffix of ['','-previous']) {
      try {
        const event=JSON.parse(localStorage.getItem(key+suffix))
        if (event && priceId(event)===record.id)
          return Object.fromEntries(priceQuestions(event).picks.map(q=>[q.num,snapshot(q)]))
      } catch {}
    }
    return {}
  }
  async function priceArchive(arg) {
    if (priceBusy) return
    const match=/^archive-([023469])-([0-4])-(\d+)$/.exec(arg)
    if (!match) return
    const [size,street,offset]=match.slice(1).map(Number)
    priceBusy=true
    show('跨賽門檻紀錄','<p>正在核對本機作答…</p>')
    const anchor=$('#modal .content')
    try {
      const records=await answerJournal(priceDb)
      if (!modal.open || anchor!==$('#modal .content')) return
      const items=[]
      let missing=0
      for (const record of records) {
        const model=record.id.split('/')[0]
        const seats=Object.hasOwn(finalStarts,model)?finalStarts[model].length:model==='nine-1'?9:6
        if (size && size!==seats) continue
        let prior
        for (const r of record.answers) {
          if (r.retry) continue
          const spot=record.spots?.[r.num] ?? (prior ||= priorSpots(record,seats))[r.num]
          const q=rebuild(spot,r,seats)
          if (!q || !Number.isFinite(r.value) || r.value<0 || r.value>100 || !Number.isFinite(r.at)) {missing++;continue}
          if (street!==4 && street!==q.s) continue
          const exact=q.a.odds*100
          items.push({record,r,q,seats,exact,kind:classify(r.value,exact)})
        }
      }
      items.sort((a,b)=>b.r.at-a.r.at || b.r.num-a.r.num)
      archiveFilter=[size,street,offset]
      archiveItems=items
      const link=(n,s,i,label,active=false)=>btn('six:archive-'+n+'-'+s+'-'+i,label,active?'primary':'secondary')
      const counts=['高估','低估','吻合'].map(k=>items.filter(x=>x.kind===k).length)
      const wrong=items.findIndex(x=>x.kind!=='吻合')
      show('跨賽門檻紀錄',`<section class="riverWorkshop priceTest priceArchive">
        <div class="coachActions">${[0,6,9,4,3,2].map(n=>link(n,street,0,n?n+' 人':'全部賽事',size===n)).join('')}</div>
        <div class="coachActions">${[4,0,1,2,3].map(s=>link(size,s,0,streets[s]||'所有街',street===s)).join('')}</div>
        <b>首答 ${items.length} 手 · 高估 ${counts[0]} · 低估 ${counts[1]} · 吻合 ${counts[2]}</b>
        ${missing?'<p>另有 '+missing+' 手缺少決策快照或金額不符，無法按街重算，未列入。</p>':''}
        ${items.length?'':'<p>沒有符合條件的首答。請在賽事結算後完成門檻盲測，或放寬篩選。</p>'}
        ${wrong<0?(items.length?'<p>目前篩選的首答均在容差內，沒有誤判例題。</p>':''):btn('six:again-'+wrong,'從最近誤判連練 · '+(counts[0]+counts[1])+' 手','primary wide')}
        <small>每手取最高跟注額，按首次作答日期排序。容差 0.05 個百分點，重試不計入。只核對算術，GTO 未評分。</small>
        ${items.slice(offset,offset+10).map(({seats,q,r,kind,exact},i)=>`<details class="routeReason">
          <summary>${localDay(new Date(r.at))} · ${seats} 人 · <span>第 ${q.num} 手 · ${streets[q.s]}</span></summary>
          <p>${q.role} · 首答 ${r.value}% · ${kind}。打平門檻 ${q.call} ÷ (${q.a.eligible} ＋ ${q.call}) ≈ ${S.pct(exact/100)}。</p>
          ${priceProof(q)}${kind==='吻合'?'':priceLesson(q.a,r.value)+btn('six:change-'+(offset+i),'換金額練 3 題','primary wide')}${btn('six:again-'+(offset+i),'重練這手','secondary wide')}</details>`).join('')}
        <div class="coachActions">${offset?link(size,street,offset-10,'上一頁'):''}
        ${offset+10<items.length?link(size,street,offset+10,'下一頁'):''}</div>
        ${items.length?btn('six:archiveExport','匯出篩選首答','secondary wide'):''}
        ${btn('practice:price','備份或還原全部門檻作答','secondary wide')}</section>`)
    } catch {
      if (modal.open && anchor===$('#modal .content')) show('跨賽門檻紀錄','<p>無法讀取紀錄，請檢查本機儲存空間。</p>')
    } finally { priceBusy=false }
  }
  function priceProof(q) {
    const cap=q.totals[0]+q.a.call
    return `<details><summary>如何算出可爭取的底池？</summary><p>各席已投入（你在第一位）共 ${q.a.before} BB，逐席最多計入你跟注後的 ${q.totals[0]} ＋ ${q.a.call} ＝ ${cap} BB。</p>
      <p>${q.totals.join('、')} → ${q.totals.map(x=>Math.min(x,cap)).join(' ＋ ')} ＝ ${q.a.eligible} BB。</p></details>`
  }
  function priceLesson(a,value) {
    const {call,eligible,before}=a
    const exact=100*call/(eligible+call)
    const delta=x=>Math.abs(x-exact).toFixed(3)
    const miss=100*call/eligible, whole=100*call/(before+call)
    return `<details class="priceLesson"><summary>短課 · ${classify(value,exact)} ${delta(value)} 個百分點</summary>
      <p>只看算式差異。跟注後你能拿回的總額才是分母。</p>
      <p>漏加自己的跟注，${call} ÷ ${eligible} ≈ ${miss.toFixed(3)}%，會高估 ${delta(miss)} 個百分點。</p>
      <p>${before>eligible?'若把整池算進來，'+call+' ÷ ('+before+' ＋ '+call+') ≈ '+whole.toFixed(3)+'%，會低估 '+delta(whole)+' 個百分點。':
        '本手整池都可爭取，兩種分母相同。若另有 '+call+' BB 屬於你無權爭取的邊池，算入會得到 '+call+' ÷ '+(before+2*call)+' ≈ '+S.pct(call/(before+2*call))+'，正確門檻仍是 '+S.pct(exact/100)+'。'}</p>
      <small>差額按未取整數值計算。反例不代表你採用了該算法。</small></details>`
  }
  async function reviewQueue() {
    const records=await answerJournal(priceDb)
    const queue=records.flatMap(record=>S.variantSchedule(record.variants||[])
      .filter(x=>x.due).map(x=>({...x,record})))
      .sort((a,b)=>a.due.localeCompare(b.due)||a.first.at-b.first.at)
    const today=localDay(new Date(Date.now()))
    return {queue,ready:queue.filter(x=>x.due<=today),rows:records.flatMap(r=>r.variants||[])}
  }
  async function reviewHome() {
    try {
      const {queue,ready,rows}=await reviewQueue()
      if (!rows.length) return ''
      const first=rows.filter(x=>!x.retry)
      const misses=first.filter(x=>!x.match)
      const high=misses.filter(x=>x.value>x.exact).length
      const score=list=>list.filter(x=>x.match).length+' / '+list.length
      return `<div class="riverTransfer"><b>換金額複習 · 到期 ${ready.length} 題</b>
        <p>首答 ${first.length} 題 · 高估 ${high} · 低估 ${misses.length-high}</p>
        <p>吻合次數　首答 ${score(first)} · 重試 ${score(rows.filter(x=>x.retry&&!x.delayed))} · 異日 ${score(rows.filter(x=>x.delayed))}</p>
        ${ready.length?'<p>先練最早到期的首答錯題，同日到期先練較早作答的題目。</p>'+btn('six:due','複習到期門檻','primary wide'):
          queue.length?'<p>下次複習 '+queue[0].due+'</p>':''}
        ${btn('six:reviews-0','回查換金額作答','secondary wide')}
        <small>隔 1、3、7 日再測，答錯回到隔日。只核對算式，重看題目可能影響結果。${rows.some(x=>!x.day)?'舊題缺時區，首答日按 UTC 換算。':''}</small></div>`
    } catch {return '<p role="alert">無法讀取換金額複習，請檢查本機紀錄。</p>'}
  }
  // Keep a local display marker, not a claim that the player read the answer.
  // The review captures the evidence at submission; later views cannot change it.
  const viewKey=a=>['riverlab-price-view',a.at,a.num,a.i,a.call,a.eligible].join('/')
  const failedViews=new Set()
  function noteView(first) {
    const key=viewKey(first)
    try {
      localStorage.setItem(key,localDay(new Date(Date.now())))
      failedViews.delete(key)
    } catch { failedViews.add(key) }
  }
  function exposure(first,day,rows) {
    if (rows.some(x=>x.num===first.num && x.i===first.i && x.day===day)) return 'seen'
    const key=viewKey(first)
    try {
      if (failedViews.has(key)) return 'unknown'
      const saved=localStorage.getItem(key)
      if (saved===day) return 'seen'
      return first.day?'unrecorded':'unknown'
    } catch { return 'unknown' }
  }
  const exposureLabel={seen:'同日已顯示',unknown:'證據不足',unrecorded:'本機無同日紀錄'}
  let historyItems=[]
  function reviewStats(rows) {
    const delayed=rows.filter(x=>x.delayed)
    const seen=delayed.filter(x=>x.exposure==='seen')
    const unknown=delayed.filter(x=>!x.exposure || x.exposure==='unknown')
    const other=delayed.filter(x=>x.exposure==='unrecorded')
    return '異日 '+delayed.length+' 次 · 同日已顯示 '+seen.length+' 次 · 本機無同日紀錄 '+other.length+' 次 · 證據不足 '+unknown.length+' 次'
  }
  async function reviewHistory(offset) {
    show('換金額回查','核對本機作答…')
    const anchor=$('#modal .content')
    try {
      const records=await answerJournal(priceDb)
      if (!modal.open || anchor!==$('#modal .content')) return
      const items=[]
      for (const r of records) {
        const groups=new Map()
        for (const x of r.variants||[]) {
          const key=x.num+'/'+x.i
          if (!groups.has(key)) groups.set(key,[])
          groups.get(key).push(x)
        }
        for (const rows of groups.values()) items.push({first:rows[0],rows})
      }
      historyItems=items.sort((a,b)=>b.rows.at(-1).at-a.rows.at(-1).at||b.first.at-a.first.at||a.first.i-b.first.i)
      show('換金額回查',`<section class="riverWorkshop">
        <b>${items.length} 題 · ${reviewStats(items.flatMap(x=>x.rows))}</b>
        <small>按最後作答時間排序。展開答案或重試後，當天再測會標記。未記錄不代表沒看過，舊版缺證據列未知。日期沿用作答當地日。</small>
        ${items.slice(offset,offset+10).map(({first:a,rows},i)=>btn('six:timeline-'+(offset+i),
          (a.day||'日期未知')+' · 第 '+a.num+' 手 · 題 '+(a.i+1)+' · 異日 '+rows.filter(x=>x.delayed).length+' 次','secondary wide')).join('')}
        <div class="coachActions">${offset?btn('six:reviews-'+(offset-10),'上一頁','secondary'):''}
          ${items.length>offset+10?btn('six:reviews-'+(offset+10),'下一頁','secondary'):''}</div>
        ${items.length?btn('six:reviewExport','匯出全部換金額作答','secondary wide'):''}</section>`)
    } catch {if (modal.open && anchor===$('#modal .content')) show('換金額回查','無法讀取作答，請檢查本機儲存空間。')}
  }
  function showTimeline(i) {
    if (!modal.open || !historyItems[i]) return
    const {first:a,rows}=historyItems[i]
    noteView(a)
    show('第 '+a.num+' 手 · 換金額題 '+(a.i+1),`<section class="riverWorkshop">
      <b>底池 ${a.before} BB · 可爭取 ${a.eligible} BB · 跟注 ${a.call} BB</b>
      <p>${a.call} ÷ (${a.eligible} ＋ ${a.call}) ≈ ${a.exact.toFixed(3)}%</p>
      ${rows.map(x=>`<section><b>${x.day||'日期未知'} · ${x.delayed?'異日複習':x.retry?'重試':'首答'}</b>
        <p>${x.value}% · ${classify(x.value,x.exact)}${x.delayed?' · '+exposureLabel[x.exposure||'unknown']:''}</p></section>`).join('')}
      <small>price-variant-1 · 容差 0.05 個百分點，只檢核算術。GTO 未評分。</small>
      ${btn('six:reviews-'+(i-i%10),'返回回查','secondary wide')}</section>`)
  }
  function exportReviews() {
    const rows=historyItems.flatMap(({rows},group)=>rows.map(x=>JSON.stringify({group:group+1,
      hand:x.num,question:x.i+1,at:x.at,day:x.day??null,offset:x.offset??null,
      type:x.delayed?'review':x.retry?'retry':'first',exposure:x.delayed?x.exposure||'unknown':null,
      before:x.before,eligible:x.eligible,call:x.call,exact:x.exact,value:x.value,match:x.match,version:x.version})))
    if (rows.length) downloadHands('riverlab-price-reviews.json',rows,
      {model:'price-variant-1',status:'unscored',total:rows.length})
  }
  let reviewItem
  async function reviewCommand(arg) {
    if (priceBusy) return
    priceBusy=true
    try {
      if (arg==='due') {
        show('換金額複習','正在讀取到期題…')
        const anchor=$('#modal .content')
        const {ready}=await reviewQueue()
        if (!modal.open || anchor!==$('#modal .content')) return
        reviewItem=ready.length?{...ready[0],remaining:ready.length-1}:null
        if (!reviewItem) return show('換金額複習','今天沒有到期題。')
        const {first:a,due}=reviewItem
        return show('換金額複習 · 尚有 '+ready.length+' 題',`<section class="riverWorkshop priceTest">
          <small>${due} 到期 · 第 ${a.num} 手的換金額題 · 無抽水、無後續下注</small>
          <b>底池 ${a.before} BB · 跟注 ${a.call} BB</b>
          <p>其中 ${a.before-a.eligible} BB 無權爭取。打平要拿回幾 %？</p>
          <label>百分比<input id="priceValue" inputmode="decimal" autocomplete="off"></label>
          ${btn('six:dueSubmit','提交答案','primary wide')}<p role="alert" id="priceStatus"></p></section>`)
      }
      const target=$('#priceStatus')
      if (!modal.open || !reviewItem || !target) return
      const value=percentInput(target)
      if (value===undefined) return
      const {record,first,remaining}=reviewItem
      const at=Date.now(), date=new Date(at)
      const answer={...first,value,exposure:exposure(first,localDay(date),record.variants),match:classify(value,first.exact)==='吻合',retry:true,delayed:true,
        at,day:localDay(date),offset:date.getTimezoneOffset(),version:riverlabVersion}
      const variants=[...record.variants,answer]
      const item=S.variantSchedule(variants).find(x=>x.last===answer)
      await writePractice(priceDb,record,{...record,variants})
      reviewItem=null
      refreshBlindHome()
      if (!modal.open || target!==$('#priceStatus')) return
      const {call,eligible,exact}=answer
      show('異日複習 · '+classify(value,exact),`<section class="riverWorkshop">
        <b>本次 ${value}% · 首答 ${first.value}%</b>
        <small>作答前的答案顯示紀錄 · ${exposureLabel[answer.exposure]}</small>
        <p>打平門檻 ${call} ÷ (${eligible} ＋ ${call}) ≈ ${exact.toFixed(3)}%</p>
        ${answer.match?'':priceLesson(answer,value)}
        <b>${item.due?'下次複習 '+item.due:'已完成三次間隔複習'}</b>
        <small>price-variant-1 · 容差 0.05 個百分點，GTO 未評分。單題不能判定進步。</small>
        ${remaining?btn('six:due','下一題 · 尚有 '+remaining+' 題','primary wide'):'<p>本輪到期題已完成</p>'}${btn('close','回到教練','secondary wide')}</section>`)
    } catch (e) {
      const target=$('#priceStatus')
      const message=e.message.startsWith('其他分頁')?e.message:'無法讀寫複習，請檢查日期和本機空間後重試。'
      if (arg==='dueSubmit' && target) target.textContent=message
      else if (modal.open) show('換金額複習',message)
    } finally {priceBusy=false}
  }
  let variantIndex=0,variantRetry=false
  function variantDraw(retry=false) {
    variantRetry=retry
    const q=priceList[priceIndex], a=S.priceVariant(q.a,variantIndex)
    const attempts=(priceRecord.variants||[]).filter(x=>x.num===q.num)
    const last=!retry && attempts.filter(x=>x.i===variantIndex).at(-1)
    if (last && last.day!==localDay(new Date(Date.now()))) noteView(attempts.find(x=>x.i===variantIndex))
    const score=flag=>{
      const rows=attempts.filter(x=>!x.delayed && x.retry===flag)
      return rows.filter(x=>x.match).length+' / '+rows.length
    }
    show('換金額盲練 · '+(variantIndex+1)+' / 3',`<section class="riverWorkshop priceTest">
      <small>第 ${q.num} 手 · ${streets[q.a.s]} · 原手首答超過容差。保留超出可爭取部分的金額，改用假設數字。</small>
      <b>底池 ${a.before} BB · 跟注 ${a.call} BB</b>
      <p>其中 ${a.before-a.eligible} BB 無權爭取。打平要拿回幾 %？</p>
      ${last?`<b>${last.delayed?'異日複習':last.retry?'重試':'新題首答'} ${last.value}% · ${classify(last.value,last.exact)}</b>
        <p>${a.before} − ${a.before-a.eligible} ＝ ${a.eligible} BB。門檻 ${a.call} ÷ (${a.eligible} ＋ ${a.call}) ≈ ${S.pct(last.exact/100)}。</p>
        ${!last.match?priceLesson(a,last.value):''}
        ${variantIndex<2?btn('six:priceVariantNext','下一題 →','primary wide'):'<b>三題完成</b>'}
        ${btn('six:priceVariantRetry','重試本題','secondary wide')}`:
        '<label>百分比<input id="priceValue" inputmode="decimal" autocomplete="off" placeholder="輸入 0 到 100"></label>'+btn('six:priceVariantSubmit','提交答案','primary wide')}
      <p role="alert" id="priceStatus"></p>
      <small>新題首答吻合 ${score(false)} · 重試 ${score(true)}。price-variant-1，容差 0.05 個百分點。無抽水、無後續下注。僅核對算術，GTO 未評分。</small>
      ${[0,1,2].every(i=>attempts.some(x=>x.i===i))?'<div class="coachActions">'+[0,1,2].map(i=>btn('six:priceVariantView-'+i,'第 '+(i+1)+' 題','secondary')).join('')+'</div>':''}
      ${btn('six:priceOriginal','返回原手','secondary wide')}</section>`)
  }
  function percentInput(target) {
    const input=String($('#priceValue').value).trim().replace(',','.')
    if (/^\d{1,3}(\.\d{1,3})?$/.test(input) && Number(input)<=100) return Number(input)
    target.textContent='請輸入 0 到 100 的百分比，最多三位小數。'
  }
  async function savePrice(next,target,draw) {
    const saved=await writePractice(priceDb,priceRecord,next)
    if (!modal.open || target!==$('#priceStatus')) return
    if (archiveMode) {
      for (const item of archiveItems) if (item.record===priceRecord) item.record=saved
    }
    refreshBlindHome()
    priceRecord=saved
    draw()
  }
  async function variantCommand(arg,q,target) {
    const first=priceRecord?.answers.find(r=>r.num===q.num && !r.retry)
    if (!first || first.match) return
    const variants=priceRecord.variants||[]
    const seen=i=>variants.some(r=>r.num===q.num && r.i===i)
    if (arg==='priceVariant') {
      variantIndex=[0,1,2].find(i=>!seen(i))??0
      return variantDraw()
    }
    if (arg==='priceVariantNext' && seen(variantIndex) && variantIndex<2) {
      variantIndex++
      return variantDraw()
    }
    if (/^priceVariantView-[012]$/.test(arg) && [0,1,2].every(seen)) {
      variantIndex=Number(arg.at(-1))
      return variantDraw()
    }
    if (arg==='priceVariantRetry' && seen(variantIndex)) return variantDraw(true)
    if (arg!=='priceVariantSubmit' || seen(variantIndex)!==variantRetry) return
    const value=percentInput(target)
    if (value===undefined) return
    const example=S.priceVariant(q.a,variantIndex)
    const at=Date.now()
    const answer={model:'price-variant-1',num:q.num,i:variantIndex,...example,value,
      day:localDay(new Date(at)),offset:new Date(at).getTimezoneOffset(),delayed:false,
      retry:variantRetry,match:classify(value,example.exact)==='吻合',at,version:riverlabVersion}
    const spots={...priceRecord.spots,[q.num]:snapshot(q)}
    await savePrice({...priceRecord,spots,variants:[...variants,answer]},target,variantDraw)
  }
  function priceDraw(retry=false) {
    priceRetry=retry
    const q=priceList[priceIndex], {a,num,role,hole,board}=q
    const attempts=priceRecord?.answers||[]
    const last=!retry && attempts.filter(r=>r.num===num).at(-1)
    const count=list=>list.filter(r=>r.match).length+' / '+list.length
    const first=attempts.filter(r=>!r.retry), again=attempts.filter(r=>r.retry)
    const done=first.length===priceList.length
    const nextMiss=archiveMode?archiveItems.findIndex((x,i)=>i>archiveIndex && x.kind!=='吻合'):-1
    const result=last ? `<b>${last.retry?'重試':'首答'} ${last.value}% · ${last.match?'在容差內':last.value>100*a.odds?'估得偏高':'估得偏低'}</b>
      ${last.retry?'<p>本題首答 '+first.find(r=>r.num===num).value+'%，重試不改首答。</p>':''}
      <p>${a.call} ÷ (${a.eligible} ＋ ${a.call}) × 100% ≈ ${S.pct(a.odds)}。</p>
      <p>${a.before>a.eligible?'超出你可爭取的 '+(a.before-a.eligible)+' BB 不列入分母。':''}若只拿回所需份額的一半，平均淨值為 −${a.call/2} BB。</p>
      ${priceProof(q)}
      ${first.find(r=>r.num===num)?.match?'':priceLesson(a,first.find(r=>r.num===num).value)+btn('six:priceVariant','換金額練 3 題','secondary wide')}
      ${archiveMode && nextMiss!==-1?btn('six:again-'+nextMiss,'下一手誤判 →','primary wide'):''}
      ${archiveMode?'':!done?btn('six:priceNext','下一題 →','primary wide'):'<b>本賽已結算題目全部完成</b>'}
      ${btn('six:priceRetry','重試本題','secondary wide')}
      ${!archiveMode && done?'<details><summary>逐題回看 · '+first.length+' 手</summary>'+priceList.map((p,i)=>
        btn('six:priceView-'+i,'第 '+p.num+' 手 · '+(first.find(r=>r.num===p.num)?.match?'吻合':'再練'),'secondary wide')).join('')+'</details>':''}`
      : `<label>打平需要拿回幾 %？
        <input id="priceValue" inputmode="decimal" autocomplete="off" placeholder="輸入 0 到 100"></label>
        <small>四捨五入到小數一位，與精確值相差不超過 0.05 個百分點即算吻合。</small>
        ${btn('six:priceSubmit',retry?'提交重試':'提交答案','primary wide')}`
    show(archiveMode?'跨賽門檻重練':'門檻盲測 · '+(priceIndex+1)+' / '+priceList.length,`<section class="riverWorkshop priceTest">
      <b>第 ${num} 手 · ${role} · ${streets[a.s]}</b>
      <div class="lessonCards"><div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div></div>
      <p>底池 ${a.before}，你能爭取 ${a.eligible}，跟注需 ${a.call} 起始 BB。</p>
      ${result}<p id="priceStatus" role="alert"></p>
      <small>${archiveMode?'跨賽重練不改首答。':'首答吻合 '+count(first)+' · 重試吻合 '+count(again)+'。'}每手取最高跟注額，僅計已結算手牌。假設無抽水、無後續下注，僅核對算術。GTO 未評分。</small>
      ${!archiveMode && attempts.length?btn('six:priceExport','匯出本賽盲測','secondary wide'):''}
      ${archiveMode?btn('six:archive-'+archiveFilter.join('-'),'返回篩選紀錄','secondary wide'):btn(raceHome(),'返回賽事','secondary wide')}</section>`)
  }
  async function priceCommand(arg) {
    if (!modal.open || priceBusy || (!archiveMode && !table?.done)) return
    priceBusy=true
    const target=$('#priceStatus')
    try {
      if (arg==='priceTest') {
        const {picks}=priceQuestions()
        if (!picks.length) return show('門檻盲測','<p>已結算手牌中有 0 次需要跟注的決策。請繼續比賽。</p>'+btn(raceHome(),'返回賽事','secondary wide'))
        const id=priceId()
        const anchor=$('#modal .content')
        const rows=await answerJournal(priceDb)
        if (!modal.open || anchor!==$('#modal .content')) return
        priceRecord=rows.find(r=>r.id===id)
        if (priceRecord && priceRecord.answers.some(r=>!picks.some(p=>p.num===r.num && p.step===r.step && p.a.call===r.call && p.a.eligible===r.eligible)))
          return toast('賽事紀錄不一致，請重開最新存檔。')
        archiveMode=false
        priceList=picks
        priceIndex=picks.findIndex(p=>!priceRecord?.answers.some(r=>r.num===p.num))
        if (priceIndex<0) priceIndex=picks.length-1
        return priceDraw()
      }
      if (!priceList || !target) return
      const q=priceList[priceIndex], {a,num,step}=q
      if (arg.startsWith('priceVariant')) return await variantCommand(arg,q,target)
      if (arg==='priceOriginal') return priceDraw()
      const rows=priceRecord?.answers||[]
      const answered=rows.some(r=>r.num===num)
      if (arg==='priceExport' && rows.length)
        return downloadHands('riverlab-price-quiz.json',rows.map(r=>JSON.stringify(r)),
          {model:'price-1',unit:'opening BB',status:'unscored',tolerancePoints:0.05})
      if (arg==='priceRetry' && answered) return priceDraw(true)
      if (arg==='priceNext' && answered && priceIndex+1<priceList.length) {priceIndex++;return priceDraw()}
      if (/^priceView-\d+$/.test(arg)) {
        const i=Number(arg.split('-')[1])
        if (priceList[i] && rows.some(r=>r.num===priceList[i].num)) {priceIndex=i;return priceDraw()}
        return
      }
      if (arg!=='priceSubmit' || answered!==priceRetry) return
      const value=percentInput(target)
      if (value===undefined) return
      const answer={num,step,call:a.call,eligible:a.eligible,before:a.before,value,exact:a.odds*100,
        match:classify(value,a.odds*100)==='吻合',retry:answered,at:Date.now(),version:riverlabVersion}
      const spots={...priceRecord?.spots}
      const answeredHands=new Set(rows.map(r=>r.num))
      for (const item of priceList) if (item.num===num || answeredHands.has(item.num)) spots[item.num]=snapshot(item)
      const next={...priceRecord,id:priceRecord?.id || priceId(),spots,answers:[...rows,answer]}
      await savePrice(next,target,priceDraw)
    } catch (err) {
      const text=err.message.startsWith('其他分頁')?err.message:'無法讀寫盲測紀錄，請檢查空間後重試。'
      if (target) target.textContent=text
      else toast(text)
    } finally { priceBusy=false }
  }
  function priceReview() {
    const {picks,decisions}=priceQuestions()
    const examples=picks.sort((a,b)=>b.a.call-a.a.call || b.num-a.num).slice(0,3)
    show(raceSize()+'賽 · 跟注門檻',`<section class="riverWorkshop">
      <b>${picks.length} 手 · ${decisions} 次面對下注或盲注</b>
      <p>已結算的手牌各取一次最高跟注額，再取金額最大的三手。單位為起始 BB。金額只用來選題。</p>
      ${examples.map(({num,hole,board,role,a})=>`<section>
        <b>第 ${num} 手 · ${role} · ${streets[a.s]}</b>
        <div class="lessonCards"><div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div></div>
        <p>底池 ${a.before}，其中你能爭取 ${a.eligible}。再跟 ${a.call}，平均拿回幾成底池才打平？</p>
        <details class="routeReason"><summary>看算式與當時動作</summary>
        <p>${a.call} ÷ (${a.eligible} ＋ ${a.call}) ≈ ${S.pct(a.odds)}。</p>
        <p>${a.before>a.eligible?'有 '+(a.before-a.eligible)+' 超出你能爭取的部分。若用整池計算，會低估門檻。':'你可爭取目前全部底池。'}當時動作為${esc(a.label)}${a.amount?' '+a.amount:''}。</p>
        <p>假設只拿回 ${S.pct(a.odds/2)}，平均淨值為 −${a.call/2} BB。</p>
        ${btn(num===table.num?raceHome():'six:view-'+num,'回看本手','secondary wide')}</details>
      </section>`).join('') || '<p>目前還沒有符合的決策。完成一手再回來。</p>'}
      <small>只計算無抽水、跟注後不再下注或追加籌碼的打平門檻。多池用可爭取各池的合計期望份額。未估勝率、ICM 或 GTO 損失。</small>
      ${btn(raceHome(),'回到賽事','primary wide')}</section>`)
  }
  let allInExamples=[]
  function allInTrial(match) {
    const [,i,mode]=match
    const r=allInExamples[i]?.result
    const input=$('#trialInput'+i), out=$('#trialResult'+i)
    if (!r || !input || !out) return
    input.oninput=()=>{out.textContent='勝率已更改，請重新試算。'}
    const presets={chips:r.chips,points:r.need,mid:(r.chips+r.need)/2}
    const raw=String(input.value).trim().replace(',','.')
    if (mode==='custom' && (!/^\d{1,3}(\.\d{1,4})?$/.test(raw) || +raw>100)) {
      out.textContent='請輸入 0 至 100，最多四位小數。'
      return
    }
    const p=mode==='custom'?Number(raw)/100:presets[mode]
    const {chips,points}=S.callDifference(r,p)
    const signed=x=>Math.abs(x)<1e-10?'0':(x>0?'+':'−')+(Math.abs(x)<0.0005?Math.abs(x).toPrecision(3):Math.abs(x).toFixed(3))
    const percent=+(p*100).toFixed(4)
    if (mode!=='custom') input.value=percent
    out.innerHTML=`<p>假設勝率 ${mode==='custom'?'':'約 '}${percent}% · 跟注相對棄牌</p>
      <b>${signed(chips)} BB　${signed(points)} 點</b>
      <p>${chips>1e-10 && points< -1e-10?'籌碼期望增加，點數期望卻下降。多贏的籌碼換不到等比例的名次點數。':'正值表示跟注期望較高，負值表示棄牌期望較高，0 表示打平。'}</p>
      <small>用 p 表示假設勝率。籌碼差 ＝ p × ${r.eligible} − (1 − p) × ${r.call}。點數差 ＝ p × ${r.win.points.toFixed(4)} ＋ (1 − p) × ${r.lose.points.toFixed(4)} − ${r.fold.points.toFixed(4)}。試算使用未取整值，僅供推理，不寫入賽事。</small>`
  }
  function allInReview() {
    let count=0
    const examples=[]
    sixRestore(race,null,t=>{
      const {call}=limits(t)
      if (!call) return
      count++
      const result=S.allInPrice(t.p,call,t.awards)
      if (result) examples.push({num:t.num,role:t.p[0].role,street:t.street,
        hole:t.p[0].hole,board:t.board.slice(),result})
    })
    allInExamples=examples
    examples.sort((a,b)=>b.result.call-a.result.call || b.num-a.num)
    const line=(label,r)=>`<div><span>${label}</span><b>${r.stacks[0]} BB</b><b>${r.points.toFixed(2)} 點</b></div>`
    show('全下決策 · ICM',`<section class="riverWorkshop">
      <b>${count} 次需要跟注 · ${examples.length} 次符合</b>
      <p>只看當時剩兩家在池、跟注後至少一家全下且沒有爭奪中邊池的決策。先看需跟注最多的一手。</p>
      ${examples.length?'':'<p>本賽還沒有符合的決策。多人底池、可繼續下注及複雜邊池保留原手，不套用此模型。</p>'}
      ${examples.map(({num,role,street,hole,board,result:r},i)=>{
        const {fold,win,lose}=r
        const gap=100*(r.need-r.chips)
        return `<details class="routeReason" ${i?'':'open'}><summary>第 ${num} 手 · ${role} · ${streets[street]} · 跟 ${r.call} BB</summary>
          <div class="lessonCards"><div class="cards mini">${cards(hole)}</div><div class="cards mini">${cards(board)}</div></div>
          <p>面對 ${raceNames[r.seat]}，底池 ${r.pot} BB，含已棄牌者的 ${r.dead} BB。${r.refund?'對手未被跟注的 '+r.refund+' BB 退回。':''}可爭取 ${r.eligible} BB。</p>
          <div class="allInGrid"><div><span>結果</span><span>你的籌碼</span><span>ICM 權益</span></div>
            ${line('棄牌',fold)}${line('跟注贏',win)}${line('跟注輸',lose)}</div>
          <p>籌碼打平點　${r.call} ÷ (${r.eligible} ＋ ${r.call}) ≈ ${S.pct(r.chips)}</p>
          <p>點數打平點　(${fold.points.toFixed(3)} − ${lose.points.toFixed(3)}) ÷ (${win.points.toFixed(3)} − ${lose.points.toFixed(3)}) ≈ ${S.pct(r.need)}</p>
          <b>${Math.abs(gap)<0.005?'兩個門檻相同':'點數門檻比籌碼門檻'+(gap>0?'高':'低')+' '+Math.abs(gap).toFixed(2)+' 個百分點'}</b>
          <div class="priceTest trial">
            <label>假設勝率 %（不估算實際勝率）<input id="trialInput${i}" inputmode="decimal" autocomplete="off" placeholder="0 到 100"></label>
            ${btn('six:trial-'+i+'-custom','算跟注與棄牌的差額','primary wide')}
            <div class="coachActions">${btn('six:trial-'+i+'-chips','籌碼打平點','secondary')}${btn('six:trial-'+i+'-points','點數打平點','secondary')}
              ${gap>0.005?btn('six:trial-'+i+'-mid','試兩者中間值','secondary'):''}</div>
            <div id="trialResult${i}" aria-live="polite"></div>
          </div>
          <details><summary>核對各席籌碼 · 起始 BB</summary>
            <p>依座號排列，第一位是你。0 表示該分支結算後沒有籌碼。</p>
            <p>決策前　${r.stacks.join(' / ')}<br>棄牌　${fold.stacks.join(' / ')}<br>跟贏　${win.stacks.join(' / ')}<br>跟輸　${lose.stacks.join(' / ')}</p>
            <p>每個分支用籌碼占比計冠軍率，逐一移除可能的冠軍再算亞軍率。${capacity===4?'依序計算前三名機率，分別乘以 50、30、20 點再相加。只剩三人時出局仍得 20 點。':'點數 ＝ 65 × 冠軍率 ＋ 35 × 亞軍率。只剩兩人時輸光仍得 35 點。'}</p></details>
          ${btn(num===table.num?raceHome():'six:view-'+num,'回看本手','secondary wide')}</details>`
      }).join('')}
      <small>icm-call-1 · 假設同等實力、無平手、無抽水。以未取整權益計算，顯示約值。未估實際勝率，GTO 未評分。</small>
      ${btn(raceHome(),'返回賽事','secondary wide')}</section>`)
  }
  function persistRace(data,t) {
    const hands = data.hands.slice()
    hands[t.num-1] = t.log.map(a=>[a.i,a.action,a.amount])
    const next = {...data,hands}
    if (!raceSlot.write(next)) {
      raceView(raceSlot.isCurrent() ? '儲存失敗，這次操作未生效。請釋放空間再試。' :
        '存檔無法寫入或已由其他分頁變更。請重開後繼續，原檔保留。')
      return false
    }
    race = next
    table = t
    return true
  }
  async function finishRace() {
    // Yield between hands. Closing this dialog pauses at the last saved deal.
    show('模擬剩餘賽事','<p id="raceProgress" role="status">逐手結算並儲存中…</p>'+btn('close','暫停並離開','secondary wide'))
    const target=$('#raceProgress')
    const active=()=>modal.open && target===$('#raceProgress')
    while (table.p.filter(p=>p.stack).length>1) {
      await new Promise(resolve=>setTimeout(resolve,0))
      if (!active()) return
      if (!persistRace(race,sixBots(sixNext(table)))) return
      target.textContent='已存第 '+table.num+' 手 · 剩 '+table.p.filter(p=>p.stack).length+' 人'
    }
    if (active()) raceView()
  }
  function raceView(note='',past=null) {
    const title = past ? '賽內回看' : raceSize()+'單桌賽'
    const warning = note || raceSlot.warning
    const notice = warning ? '<p role="alert">'+esc(warning)+'</p>' : ''
    if (!table && stageNames[capacity]) return show(title,notice+stageOptions())
    if (!table) return show(title,notice+`
      <p>選擇每人起始籌碼。每次決策自動存入本機，可隨時關閉續打。</p>
      ${sixOptions()}
      <p>前兩名各得 65、35 虛擬點。出局後可繼續模擬至結束。GTO 未評分。</p>`)
    const t = past || table, hero = t.p[0], count = t.p.filter(p=>p.stack).length
    const last = t.done && (!hero.stack || count===1)
    let actions
    if (t.done) {
      actions = `<p><b>${!hero.initial?'觀戰結算':(!hero.stack?'你已出局':count===1?'你獲得冠軍':'本手結束')+' · '+signed(t.net)+' BB'}</b><br>
        ${t.pots.filter(p=>!p.refund).map(p=>p.winners.map(i=>raceNames[i]).join('、')+' 分得底池 '+p.chips+' BB').join('<br>')}</p>
        ${past ? btn(raceHome(),'回目前第 '+table.num+' 手','primary wide') :
          (!hero.stack && count>1 ? btn('six:finish','模擬至賽事結束','primary wide') : '')+
          btn(last?'six:new':'six:next',last?'另開新賽…':'下一手 →',last && count>1?'secondary wide':'primary wide')}`
    } else {
      const {call,raise,min,max} = limits(t)
      const lastBet = t.log.filter(a=>a.s===t.street && a.action==='raise').at(-1)
      const price = lastBet ? t.p[lastBet.i].role+' '+lastBet.label+' '+lastBet.amount+' BB' :
        t.street===0 ? '大盲 '+t.p[t.bb].bet+' BB' : '本街尚無下注'
      actions = `<div>${price} · ${live(t).length} 人在池</div>
        <div class="sixActions">
        ${call ? btn('six:fold','棄牌','secondary') : ''}
        ${btn('six:call',call?'跟注 '+call:'過牌','primary')}
        ${raise ? [...new Set([min,Math.max(min,Math.min(max,half(t.price+(pot(t)+call)*0.66))),max])].map(to=>
          btn('six:raise-'+to,(to===max?'全下 ':t.price?'加至 ':'下注 ')+to,'secondary')).join('') : ''}
        </div>
        ${raise && min<max ? `<details><summary>自訂下注總額</summary>
          <label>加至 ${min}–${max} BB<input id="sixAmount" type="number" step="0.5" min="${min}" max="${max}" value="${min}"></label>
          ${btn('six:custom','確認金額','secondary wide')}</details>` : ''}`
    }
    show(title,`<section class="sixGame">
      ${notice}
      <div class="sixHead">第 ${t.num} 手 · ${streets[t.street]} · ${t.done?count:t.p.filter(p=>p.initial).length} 人 · ${hero.role||'觀戰'}</div>
      ${sixBanner(t)}
      <div class="sixFelt"><b>底池 ${pot(t)} BB</b>
        <div>${cards(t.board)}${card().repeat(5-t.board.length)}</div>
        <div>${cards(hero.hole)}</div>${hero.initial?'你 · '+hero.stack+' BB':'你已出局'}</div>
      ${actions}
      ${standingsPanel(t)}
      ${t.done && !past ? btn('six:priceTest','本賽盲測 · 跟注門檻','secondary wide')+btn('six:prices','本賽短課 · 看算式','secondary wide')+btn('six:compareICM','全下跟棄 · 比較 ICM','secondary wide') : ''}
      ${t.done && hero.initial ? prizeLesson(t) : ''}
      <div class="sixSeats">${t.p.filter(p=>p.initial).map(p=>`<div>
        <b>${raceNames[p.id]} · ${p.role}</b> ${p.stack} BB<br>
        ${t.done && t.show && !p.fold && p.id ? cards(p.hole) : esc(p.action)||'—'}</div>`).join('')}</div>
      <details ${past?'open':''}><summary>本手行動 · ${t.log.length} 次</summary>
      ${t.log.map(a=>streets[a.s]+'　'+raceNames[a.i]+' '+a.label+(a.amount?' '+a.amount:'')).join('<br>')}</details>
      <div class="sixActions">
        ${t.num>1 ? btn('six:view-'+(t.num-1),'回看上一手','secondary') : ''}
        ${past && t.num+1<table.num ? btn('six:view-'+(t.num+1),'回看下一手','secondary') : ''}
      </div>
      ${btn('close','暫停並離開','secondary wide')}
      ${stageNames[capacity] && !past && !last?btn('six:new','從相同起點再練…','secondary wide'):''}
      ${btn('six:export','匯出本賽牌譜 · '+table.num+' 手','secondary wide')}
      <small>已存本機 · ${t.level ? '金額以起始 BB 計。' : '固定盲注 0.5 / 1 BB。'}模擬對手，僅用虛擬點。GTO 未評分。匯出只含自己的底牌、已發公牌與公開紀錄。</small></section>`)
  }
  function raceCommand(arg) {
    if (/^reviews-\d+$/.test(arg)) return reviewHistory(+arg.slice(8))
    if (/^timeline-\d+$/.test(arg)) return showTimeline(+arg.slice(9))
    if (arg==='reviewExport' && modal.open) return exportReviews()
    if (arg==='due' || arg==='dueSubmit') return reviewCommand(arg)
    if (arg.startsWith('archive-')) return priceArchive(arg)
    if (arg==='archiveExport' && modal.open && archiveItems.length)
      return downloadHands('riverlab-price-history.json',archiveItems.map(({seats,r,q,kind,exact})=>
        JSON.stringify({seats,hand:q.num,street:q.s,role:q.role,at:r.at,value:r.value,kind,exact,
          before:q.a.before,eligible:q.a.eligible,call:q.a.call,totals:q.totals})),
        {model:'price-1',unit:'opening BB',status:'unscored',tolerancePoints:0.05})
    if (/^(again|change)-[0-9]+$/.test(arg) && modal.open && !priceBusy) {
      const item=archiveItems[Number(arg.split('-')[1])]
      if (!item) return
      archiveMode=true
      archiveIndex=Number(arg.split('-')[1])
      priceRecord=item.record
      priceList=[item.q]
      priceIndex=0
      if (arg.startsWith('change-')) return variantCommand('priceVariant',item.q)
      return priceDraw(true)
    }
    if (/^open[2349]?$/.test(arg)) {
      archiveMode=false
      const size=Number(arg.slice(4))||6
      if (size!==capacity) {
        capacity=size
        raceSlot=raceSlots[size]
        race=raceSlot.load()
        table=race ? sixRestore(race) : undefined
        priceList=priceRecord=undefined
      }
      return raceView()
    }
    if (!modal.open) return
    const trial=/^trial-(\d+)-(custom|chips|points|mid)$/.exec(arg)
    if (trial) return allInTrial(trial)
    if (arg==='compareICM' && race && table.done) return allInReview()
    if (arg==='prices' && race && table.done) return priceReview()
    if (arg.startsWith('price')) return priceCommand(arg)
    if (arg==='export' && race) {
      const rows = []
      sixRestore(race,t=>rows.push(JSON.stringify({
        hand:t.num,button:t.btn,small:t.sb,big:t.bb,stacks:t.p.map(p=>p.initial),
        ...(t.level && {level:t.level,antes:t.p.map(p=>p.ante),blinds:t.p.map(p=>
          Math.min(p.initial-p.ante,p.id===t.bb?t.level.big:p.id===t.sb?t.level.small:0))}),
        hole:t.p[0].hole,board:t.board,actions:t.log,done:t.done,
        ...(t.done ? {pots:t.pots,balances:t.p.map(p=>p.stack)} : {}),status:'unscored',
      })))
      return downloadHands(stageNames[capacity]?'riverlab-final-'+capacity+'.json':capacity===9?'riverlab-nine.json':'riverlab-six.json',rows,{model:race.model,awards:table.awards||[65,35],depth:race.depth,unit:race.settings?'opening BB':'BB',hero:0,settings:race.settings,standings:sixStandings(table),complete:sixStandings(table).length===capacity})
    }
    const finished = table?.done && (!table.p[0].stack || table.p.filter(p=>p.stack).length===1)
    if (arg==='finish' && finished && !table.p[0].stack) return finishRace()
    if (arg==='new' && table && (finished || stageNames[capacity])) return show('另開新賽',`<p>選擇起始籌碼會取代本賽紀錄。可先匯出留存。</p>
      ${btn('six:export','先匯出本賽','secondary wide')}
      ${stageNames[capacity]?stageOptions():sixOptions()}
      ${btn(raceHome(),'取消','secondary wide')}`)
    const [move,n] = arg.split('-'), amount = Number(n)
    if (move==='view' && Number.isInteger(amount) && amount>=1 && amount<table?.num)
      return raceView('',sixRestore({...race,hands:race.hands.slice(0,amount)}))
    if (move==='custom' && table && !table.done) {
      const field = $('#sixAmount')
      if (!field?.value || !field.reportValidity()) return
      return raceCommand('raise-'+Number(field.value))
    }
    let data = race, t
    if (move==='preset' && stageNames[capacity]) {
      const seed=Math.floor(Math.random()*2**32),model='final-'+capacity
      const stacks=finalStarts[model]
      data={seed,model,depth:stacks[0],settings:{every:6,ante:0},hands:[]}
      t=sixHand(seed,1,stacks,capacity-1,undefined,data.settings)
    } else if (move==='start' && !stageNames[capacity] && [20,50,100].includes(amount) && (!table || finished)) {
      const seed = Math.floor(Math.random()*2**32)
      const every=Number($('#sixEvery')?.value||0), ante=Number($('#sixAnte')?.value||0)
      data = {seed,model:'six-1',depth:amount,hands:[]}
      if (capacity===9 || every || ante) Object.assign(data,{model:capacity===9?'nine-1':'six-2',settings:{every,ante}})
      t = sixHand(seed,1,Array(capacity).fill(amount),capacity-1,undefined,data.settings)
    } else if (move==='next' && table?.done && !finished) {
      t = sixNext(table)
    } else if (table && !table.done && table.turn===0 && ['fold','call','raise'].includes(move)) {
      t = structuredClone(table)
      try { act(t,move,amount) } catch { return }
    } else return
    sixBots(t)
    if (persistRace(data,t)) raceView()
  }
  function icmPage() {
    const { stacks, prizes } = state,
      a = S.icm(stacks, prizes),
      b = S.bubble(stacks, prizes),
      sum = prizes.reduce((a, b) => a + b, 0)
    return `<div class="studyGrid"><div class="panel box">
 ${btn('six:open','六人單桌賽 · 開始或續打 →','primary wide')}
 ${btn('six:open9','九人單桌賽 · 開始或續打 →','secondary wide')}
 <div class="sixActions finalStarts">${[4,3,2].map(n=>btn('six:open'+n,stageNames[n],'secondary')).join('')}</div>
 ${btn('six:archive-0-4-0','跨賽門檻紀錄與重練','secondary wide')}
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
    if (key==='mix') return mixCommand(arg)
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
    if (id==='mixHand') return mixCommand(e.target.value)
    if (id==='mixFile') return mixPreview(e.target.files[0])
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
  return { mixSpots, mixActions, mixEdit, mixCurrent:mixSlot.isCurrent, mixCharts:()=>mixed.charts, mixPreview, reviewHome, renderPage, handle, raceCommand, ranges: state.ranges, rebuild, priorSpots, classify }
})()
