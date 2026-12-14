// Both hypothetical ranges are independent of the actual opponent's cards.
// A positive weight per class ensures a useful counterexample whenever the
// live classes differ in EV. Never infer a solution for the original hand.
const RangeLesson = (() => {
  const model = 'river-compare-1'
  const labels = { a:'A 較高', b:'B 較高', tie:'等值' }
  const choice = delta => delta === 0 ? 'tie' : delta > 0 ? 'b' : 'a'
  const calculate = ({hole,board,before,call,a,b}) =>
    Study.compareRiver({hole,board,before,call},a,b,evaluate)
  function make(hand, prior) {
    const sizes = [25,50,75,100,150,200]
    const weights = () => Array.from({length:5},()=>sizes[Math.floor(Math.random()*sizes.length)])
    const a = prior?.a || weights(), b = prior?.b || weights()
    if (!prior && a.every((n,i)=>n===b[i])) b[0] = a[0] === 100 ? 50 : 100
    const result = calculate({...hand,a,b})
    return { hand, a, b, result, retry:!!prior, parent:prior && (prior.interval ? prior.id : prior.parent || prior.id) }
  }
  function record(q, answer) {
    const { hand, a, b, retry, parent, result:{left,right,delta} } = q
    if (!Object.hasOwn(labels, answer) || delta == null) return null
    return { ...hand, a, b, retry, ...(retry && {parent}), source:'range', model,
      version:riverlabVersion, status:'unscored', choice:answer, expected:choice(delta),
      evA:left.ev, evB:right.ev, delta }
  }
  const validWeights = a => Array.isArray(a) && a.length === 5 &&
    a.every(n => Number.isInteger(n) && n >= 0 && n <= 200)
  function usable(r) {
    return r?.model === model && r.source === 'range' && r.status === 'unscored' &&
      Number.isSafeInteger(r.at) && Number.isFinite(r.before) && r.before > r.call && r.call > 0 &&
      Array.isArray(r.hole) && Array.isArray(r.board) && r.hole.length === 2 && r.board.length === 5 &&
      new Set([...r.hole,...r.board]).size === 7 && [...r.hole,...r.board].every(c => Study.deck.includes(c)) &&
      validWeights(r.a) && validWeights(r.b) && typeof r.choice === 'string' &&
      Object.hasOwn(labels,r.choice) && typeof r.expected === 'string' && Object.hasOwn(labels,r.expected)
  }
  function verify(r) {
    if (!usable(r) || !['1.3.12','1.3.13','1.3.14','1.3.15','1.3.16','1.3.17','1.3.18','1.3.19','1.3.20','1.3.21','1.3.22','1.3.23','1.3.24','1.3.25','1.3.26','1.3.27','1.3.28','1.3.29','1.3.30'].includes(r.version)) return null
    const { left, right, delta } = calculate(r)
    return left && right && r.evA === left.ev && r.evB === right.ev &&
      r.delta === delta && r.expected === choice(delta) ? r : null
  }
  function counter({left,rows,delta}) {
    const live = rows.filter(g=>g.n)
    const ev = g => g.net/g.n
    const candidate = live.sort((a,b)=>Math.abs(ev(b)-left.ev)-Math.abs(ev(a)-left.ev))
      .find(g => delta ? (ev(g)-left.ev)*delta < 0 : ev(g)!==left.ev)
    if (!candidate) return delta === 0 ?
      '反例檢查 · 所有有效類別的跟注 EV 相同，單改權重也不會改變結果。' :
      '反例檢查 · A 已在有效類別的極值，B 改成與 A 相同時兩邊等值。'
    return `反例 · A 不變，若 B 只剩 ${candidate.k}，跟注 EV 為 ${candidate.net} ÷ ${candidate.n} ≈ ${ev(candidate).toFixed(3)} BB，變成${labels[choice(ev(candidate)-left.ev)]}。`
  }
  function debrief(rows) {
    const original = rows.filter(r=>!r.retry && r.quiz).sort((a,b)=>a.step-b.step)
    if (original.length!==5 || original.some((r,i)=>r.quiz!==original[0].quiz || r.step!==i))
      return { message:'未滿同一組五手，暫不判讀錯因。', examples:[] }
    const missed = original.filter(r=>r.choice!==r.expected)
    const tie = missed.filter(r=>r.choice==='tie'||r.expected==='tie')
    const direction = missed.filter(r=>r.choice!=='tie' && r.expected!=='tie')
    const examples = []
    let message
    if (!missed.length) {
      message = '五手全對。試著說明下方例題的權重改變後，原判斷還能成立嗎？'
      examples.push(original.find(r=>r.expected!=='tie') || original[0])
    } else if (tie.length===direction.length) {
      message = '兩類錯因並列，各看一手。先核對權益是否相同，再看哪一側較高。'
      examples.push(tie[0],direction[0])
    } else if (tie.length>direction.length) {
      message = '先練等值判斷。分別算出加權勝數與總組數，用完整分數比較，別只看四捨五入的百分比。'
      examples.push(tie[0])
    } else {
      message = '先練方向判斷。扣除被擋住的牌，再比較你能贏的組合在兩邊各佔多少。'
      examples.push(direction[0])
    }
    return {message, examples, tie:tie.length, direction:direction.length}
  }
  function miniLesson(rows) {
    const {message,examples,tie,direction} = debrief(rows)
    if (!examples.length) return '<p>'+message+'</p>'
    const example = row=>{
      const result = calculate(row), {left,right,rows:groups} = result
      function side(name,weights,side) {
        const wins = groups.reduce((v,g,i)=>v+(2*g.win+g.tie)*weights[i],0)/200
        return `<p>${name} · ${wins} ÷ ${side.units/100} × ${row.before+row.call} − ${row.call} ≈ ${side.ev.toFixed(3)} BB</p>`
      }
      return `<details class="rangeExample"><summary>第 ${row.step+1} 手 · 你選${labels[row.choice]}，結果${labels[row.expected]}</summary>
        <div class="lessonCards"><div class="cards mini">${cards(row.hole)}</div><div class="cards mini">${cards(row.board)}</div></div>
        <p>跟注 EV = 加權勝數（平手算半勝）÷ 加權組數 × 跟注後底池 − 跟注額。</p>
        ${side('A',row.a,left)}${side('B',row.b,right)}
        <p>${counter(result)}</p>
        ${btn('weight:open-'+row.step,'看每類權重與阻擋牌','secondary wide')}</details>`
    }
    return `<div class="rangeReason"><b>等值誤判 ${tie} 手 · 方向相反 ${direction} 手</b>
      <p>${message}</p>${examples.map(example).join('')}</div>`
  }
  function explain({row, a, b, result:{rows,left,right}, hand:{before,call}}) {
    if (row.choice === row.expected) return ''
    // Twice the weighted win count keeps split pots exact. Use the integer
    // fractions for the comparison even if the displayed percentages round alike.
    const fraction = (weights,side) => {
      const wins = rows.reduce((n,g,i)=>n+(2*g.win+g.tie)*weights[i],0)
      return (wins/200)+' ÷ '+(side.units/100)
    }
    const relation = row.expected === 'tie' ? '=' : row.expected === 'a' ? '>' : '<'
    const reason = row.expected === 'tie' ? '兩邊權益相等。即使組合數不同，跟注 EV 仍相同。' :
      row.choice === 'tie' ? '兩邊權益不同。請用完整分數比較，避免被四捨五入誤導。' :
        '方向相反。先把每組的勝平負乘上權重，再除以各自的加權總組數。'
    return `<div class="rangeReason"><b>為什麼是${labels[row.expected]}？</b>
      <p>${reason}</p>
      <p>權益（平手算半勝）<br>A　${fraction(a,left)}<br>${relation === '<' ? '&lt;' : relation} B　${fraction(b,right)}</p>
      <p>兩邊都用權益 × ${before+call} − ${call} BB。權益越高，跟注 EV 越高。</p></div>`
  }
  function compareAttempts({row,state}) {
    if (!row.interval || !state) return ''
    const {root,last} = state
    const attempt = (label,r) => '<p>'+label+' · '+esc(r.day)+' · '+labels[r.choice]+'</p>'
    return `<div class="rangeReason">
      <b>同題對照 · ${row.interval} 天間隔</b>
      ${attempt('首次',root)}
      ${last.id===root.id ? '' : attempt('上次複習',last)}
      ${attempt('這次複習',row)}
      <details><summary>核對原牌與花色</summary>
        <div class="lessonCards"><div class="cards mini">${cards(root.hole)}</div><div class="cards mini">${cards(root.board)}</div></div>
        <p>四種花色一對一替換。各類剩餘組數、勝平負和兩側權益相同。這是同一題的記憶測驗，不能據此判斷新題表現。</p>
      </details></div>`
  }
  function originPanel({row,trace}) {
    if (!row.tableNo) return row.version==='1.3.13'||row.version==='1.3.12' ? '<small>舊題 · 來源未知</small>' : ''
    const title = '第 '+row.tableNo+' 桌 · '+esc(row.heroPos)+' · 第 '+row.decision+' 個動作'
    if (!trace) return btn('weight:trace','回查 '+title,'secondary wide')
    if (!Array.isArray(trace)) return '<p role="status">'+esc(trace)+'</p>'
    return `<div class="rangeReason"><b>${title}</b>
      <details open><summary>決策前的公開行動</summary>
      ${trace.map(a=>'<p>'+esc(a.street)+' · '+esc(a.position)+' · '+esc(a.label)+'</p>').join('')}
      <p>輪到你 · 底池 ${row.before} BB，跟注 ${row.call} BB。</p></details></div>`
  }
  function render(q, back, pending) {
    const { hand:{hole,board,before,call}, a, b, result, row } = q
    const share = (units,n,w) => (100*n*w/units).toFixed(1)+'%'
    const cell = (side,g,i) => {
      const value = side === 'a' ? a[i] : b[i]
      const s = side === 'a' ? result.left : result.right
      return '<span>'+value/100+(row ? '<small>'+share(s.units,g.n,value)+'</small>' : '')+'</span>'
    }
    const table = `<div class="rangePair lessonPair"><b>每組權重${row?'<small>下列為佔比</small>':''}</b><b>A</b><b>B</b>
        ${result.rows.map((g,i)=>'<span>'+g.k+'</span>'+cell('a',g,i)+cell('b',g,i)).join('')}</div>`
    const blind = Number.isInteger(q.blind)
    const lesson = row ? `<b>${row.choice===row.expected?'判斷吻合':'再算一次'} · 你選${labels[row.choice]}，結果${labels[row.expected]}</b>
      ${q.feedback ? '<small>'+esc(q.feedback)+'</small>' : ''}
      ${q.remaining ? btn('weight:rangeDue','下一題複習 · 還有 '+q.remaining+' 手','primary wide') : ''}
      <div class="coachActions">${btn('weight:rangeNext','同尺度新題 →','primary')}${btn('weight:rangeRetry','原題重試','secondary')}</div>
      ${q.returnList ? btn(q.returnList,q.returnList.startsWith('weight:pair-')?'返回異日錯因':'返回篩選紀錄','secondary wide') : ''}
      ${row.quiz ? `<div class="coachActions">${btn('weight:report','本組回顧','secondary')}${row.step<4?btn('weight:following','下一手解析 →','primary'):''}</div>` : ''}
      ${originPanel(q)}
      ${compareAttempts(q)}
      ${explain(q)}
      ${rangeResult(result)}
      <p>${counter(result)}</p>
      ${table}
      ${rangeCombinations(q.hand,result)}
      <details><summary>核對組合與算式</summary>
        <p>排除可見牌後，佔比 = 類別組數 × 每組權重 ÷ 加權總組數。A 共 ${result.left.units/100}，B 共 ${result.right.units/100}。平手算半勝。</p>
        <p>各類跟注 EV = (勝 + 平 ÷ 2) ÷ 組數 × ${before+call} − ${call} BB。按各類佔比加總。</p>
        ${result.rows.map(g=>`<p>${g.k} · ${g.original} → ${g.n} 組 · ${g.n ? '勝 '+g.win+' 平 '+g.tie+' 負 '+g.loss+' · '+(g.net/g.n).toFixed(3)+' BB' : '全被阻擋，略過'}。</p>`).join('')}
      </details>
      <small id="weightSave" role="status">${q.review ? '回看已存作答' : pending ? '正在儲存…' : '已存於本機短課紀錄'}</small>` :
      `<b>哪個範圍讓你的跟注 EV 較高？</b><div class="coachActions">${Object.entries(labels).map(([k,v])=>btn((blind?'weight:q-'+q.blind+'-':'weight:pick-')+k,v,'secondary')).join('')}</div>`
    const target = $('#weightRound')
    target.innerHTML = `<section class="riverWorkshop weightClass rangeClass">
      ${blind ? '<b>範圍盲測 · '+(q.blind+1)+' / 5</b>' :
        row?.quiz ? '<b>範圍盲測解析 · '+(row.step+1)+' / 5</b>' :
        `<b>河牌範圍 · A / B${q.state||row?.interval?' · 間隔複習':q.retry?' · 重練':''}</b>`}
      <div class="lessonCards"><div aria-label="手牌" class="cards mini">${cards(hole)}</div><div aria-label="公牌" class="cards mini">${cards(board)}</div></div>
      <p>下注前 ${before-call} BB，對手下注 ${call} BB。只看跟棄，無抽水。</p>
      ${q.error && !row ? '<b role="alert">'+esc(q.error)+'</b>' : ''}
      ${q.hint ? '<p>'+q.hint+'</p>' : ''}
      ${row ? '' : table}
      ${lesson}
      <small>river-compare-1 · 假設範圍逐組枚舉，EV 顯示至 0.001 BB。只比較跟注，兩者都可能不如棄牌。GTO 未評分。</small>
      ${blind ? '<small role="status">已存 '+q.blind+' 手。完成五手才揭示解析。</small>'+btn('close','稍後繼續','secondary wide') :
        btn('weight:ranges','範圍紀錄與重練','secondary wide')+back}</section>`
    modal.scrollTop = 0
  }
  return { model, make, record, render, usable, verify, labels, debrief, miniLesson }
})()
