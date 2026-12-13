// Imported answers are a separate layer. The four original databases are
// never rewritten. A single transaction publishes or removes one entire batch.
const Restore = (() => {
  const dbName = 'riverlab-imports'
  const streets = Object.keys(streetTrainers)
  const question = q => {
    const { model, role, board, btn, bb, index, pot, bet } = q
    const result = { model, role, board, btn, bb, index, pot, bet }
    if (model === 'push-lp-1') {
      result.ids = { btn: q.ids.btn, bb: q.ids.bb }
      result.shift = q.shift
      result.depth = q.depth
    }
    return result
  }
  const keyOf = q => JSON.stringify(question(q))
  const identity = r => r.mode === 'coach' ? 'lesson/' + r.coachId + '/' + r.coachIndex :
    JSON.stringify([r.at, keyOf(r.q), r.retryOf, r.reviewKey])
  const same = (a, b) => a.at === b.at && a.choice === b.choice && keyOf(a.q) === keyOf(b.q) &&
    (a.mode ?? 'mix') === (b.mode ?? 'mix') && (a.retry ?? false) === (b.retry ?? false) &&
    a.blind === b.blind && a.reviewStage === b.reviewStage &&
    (a.status === 'unscored') === (b.status === 'unscored')

  // Never copy imported display labels, arbitrary nested data or scores.
  // The caller supplies only the locally recomputed grade.
  function clean(r, grade) {
    const { at, choice, retry = false, mode = 'mix' } = r
    if (![undefined, 'scored', 'unscored'].includes(r.status)) return null
    if (!Number.isSafeInteger(at) || at < 0 || at > Date.now() || typeof retry !== 'boolean' ||
        !['mix', 'target', 'bet', 'call', 'focus', 'coach', 'manual', 'delayed'].includes(mode) ||
        retry !== ['manual', 'delayed'].includes(mode) || !Number.isFinite(r.q.bet)) return null
    if (mode !== 'coach' && (r.coachId != null || r.coachIndex != null || r.blind != null)) return null
    if (mode !== 'manual' && r.retryOf != null) return null
    if (mode !== 'delayed' && (r.reviewKey != null || r.reviewStage != null)) return null
    const q = question(r.q)
    const row = { ...grade, q, at, choice, retry, mode }
    if (mode === 'coach') {
      if (typeof r.coachId !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(r.coachId) ||
          !Number.isInteger(r.coachIndex) || r.coachIndex < 0 || r.coachIndex >= 5 ||
          typeof r.blind !== 'boolean') return null
      Object.assign(row, { coachId: r.coachId, coachIndex: r.coachIndex, blind: r.blind })
    } else if (mode === 'manual') {
      if (!Number.isSafeInteger(r.retryOf) || r.retryOf > at) return null
      row.retryOf = r.retryOf
    } else if (mode === 'delayed') {
      if (r.status === 'unscored' || typeof r.reviewKey !== 'string' || ![1, 2, 3].includes(r.reviewStage)) return null
      Object.assign(row, { reviewKey: r.reviewKey, reviewStage: r.reviewStage })
    }
    return row
  }

  function checkLinks(local, incoming) {
    const issues = new Set(), lessons = new Map(), known = new Map(), additions = {}
    const add = (id, r, fresh) => {
      const key = identity(r), old = known.get(key)
      if (old) {
        if (fresh && (old.id !== id || !same(old.r, r))) issues.add('同題紀錄衝突')
        return
      }
      known.set(key, { id, r, fresh })
      if (fresh) additions[id].push(r)
      if (r.mode === 'coach') {
        if (!lessons.has(r.coachId)) lessons.set(r.coachId, [])
        lessons.get(r.coachId).push({ id, r, fresh })
      }
    }
    for (const id of streets) {
      additions[id] = []
      for (const r of local[id]) add(id, r, false)
    }
    for (const id of streets) for (const r of incoming[id]) add(id, r, true)
    for (const group of lessons.values()) {
      if (!group.some(x => x.fresh)) continue
      const { id, r } = group[0]
      if (group.some(x => x.id !== id)) issues.add('同課混用街次')
      if (group.some(x => x.r.blind !== r.blind || x.r.q.role !== r.q.role ||
          Drill.sizeOf(x.r.q) !== Drill.sizeOf(r.q))) issues.add('課程情境不一致')
      if (group.length !== 5 || group.sort((a,b) => a.r.coachIndex - b.r.coachIndex)
          .some((x,i) => x.r.coachIndex !== i || (i && x.r.at < group[i - 1].r.at)))
        issues.add(r.blind ? '盲測未完成或題號錯誤' : '課程未完成或題號錯誤')
    }
    for (const id of streets) {
      const queue = new Map(), parents = new Set()
      const records = [...local[id], ...additions[id]].sort((a,b) => a.at - b.at || Number(a.retry) - Number(b.retry))
      const fresh = new Set(additions[id])
      for (const r of records) {
        const qKey = keyOf(r.q)
        if (fresh.has(r) && r.mode === 'manual' && !parents.has(r.retryOf + '/' + qKey))
          issues.add('重練來源缺漏或牌面不符')
        if (r.status === 'unscored') continue
        parents.add(r.at + '/' + qKey)
        if (!r.retry && r.loss > 0) {
          const key = Drill.reviewKey(r)
          if (queue.has(key) && (fresh.has(r) || queue.get(key).fresh)) issues.add('複習來源不唯一')
          queue.set(key, { q: r.q, due: r.at + 86400000, count: 0, stage: 1, fresh: fresh.has(r) })
        } else if (r.reviewKey) {
          const item = queue.get(r.reviewKey)
          if (!item || item.stage > 3 || item.due > r.at || item.stage !== r.reviewStage ||
              keyOf(streetTrainers[id].remix(item.q, item.count)) !== qKey) {
            if (fresh.has(r) || item?.fresh) issues.add('複習來源、時間、階段或牌面不符')
            continue
          }
          item.fresh ||= fresh.has(r)
          item.count++
          item.stage = r.loss === 0 ? item.stage + 1 : 1
          item.due = r.at + [0, 1, 3, 7][item.stage] * 86400000
        }
      }
    }
    return { issues: [...issues], additions }
  }

  async function state() {
    const entries = await answerJournal(dbName, null, true)
    if (!entries.length) return { revision: 0, batches: [] }
    const s = entries[0]
    if (entries.length !== 1 || !Number.isInteger(s?.revision) || !Array.isArray(s.batches))
      throw Error('Invalid import state')
    return s
  }
  function combine(id, raw, s) {
    if (!s.batches.length) return raw
    const seen = new Set(raw.filter(streetTrainers[id].validRow).map(identity))
    const extra = s.batches.flatMap(b => b.rows[id]).filter(r => !seen.has(identity(r)))
    return raw.concat(extra).sort((a,b) => a?.at - b?.at)
  }
  async function localSnapshot() {
    const s = await state(), rows = {}, counts = {}
    for (const id of streets) {
      const t = streetTrainers[id], raw = await t.originals()
      if (raw.some(r => !t.validRow(r))) throw Error('Unreadable original journal')
      counts[id] = raw.length
      rows[id] = combine(id, raw, s)
    }
    return { s, rows, counts }
  }
  async function undoPreview() {
    const { s, rows, counts } = await localSnapshot()
    const last = s.batches.at(-1)
    const result = { revision: s.revision, batches: s.batches.length, at: last?.at,
      count: last?.count, counts, manual: 0, delayed: 0 }
    if (!last) return result
    for (const id of streets) {
      // combine retains references only for imported rows not shadowed by local answers.
      const removed = new Set(last.rows[id])
      const parents = new Set(), retained = new Set(), interrupted = new Set()
      for (const r of rows[id]) {
        if (r.status === 'unscored') continue
        const key = r.at + '/' + keyOf(r.q)
        parents.add(key)
        if (!removed.has(r)) retained.add(key)
        else if (!r.retry && r.loss > 0) interrupted.add(Drill.reviewKey(r))
      }
      for (const r of rows[id]) {
        if (removed.has(r)) {
          if (r.reviewKey) interrupted.add(r.reviewKey)
        } else if (r.mode === 'manual') {
          const key = r.retryOf + '/' + keyOf(r.q)
          if (parents.has(key) && !retained.has(key)) result.manual++
        } else if (r.reviewKey && interrupted.has(r.reviewKey)) result.delayed++
      }
    }
    return result
  }
  function overlapsCourse(rows) {
    const current = JSON.parse(localStorage.getItem('riverlab-coach-1') ?? 'null')
    return current && !current.ended && current.id &&
      streets.some(id => rows[id].some(r => r.coachId === current.id))
  }
  async function inspect(file, active, progress) {
    const shape = backupShape(file), issues = new Set()
    const incoming = Object.fromEntries(streets.map(k => [k, []]))
    const report = await auditDrills(file, active, progress, (id, r, grade) => {
      const row = clean(r, grade)
      if (!row) issues.add('作答時間或來源標記無效')
      else incoming[id].push(row)
    })
    if (!report) return null
    let total = 0
    for (const [id, stats] of Object.entries(report)) {
      if (!stats) { issues.add('街次缺漏'); continue }
      if (stats.mismatch) issues.add('分數核對不一致')
      if (stats.invalid) issues.add('格式異常或未知模型，隔離為未評分')
      if (!shape.legacy) {
        const section = file.streets[id]
        total += section.rows.length
        if (section.model !== id + '-lp-1' || section.readStatus !== 'ok' || section.skipped !== 0 ||
            section.count !== section.rows.length || section.unscored !== stats.unscored ||
            !Number.isInteger(section.pending) || section.pending < 0 || section.pending > section.count)
          issues.add('街次筆數或狀態不符')
      }
    }
    if (!shape.legacy && (file.complete !== true || file.total !== total ||
        Object.keys(file.streets).some(id => !streets.includes(id)))) issues.add('備份不完整或總數不符')
    const local = await localSnapshot()
    const check = checkLinks(local.rows, incoming)
    if (overlapsCourse(check.additions)) issues.add('與本機進行中的課程重疊')
    for (const message of check.issues) issues.add(message)
    const count = streets.reduce((n,k) => n + check.additions[k].length, 0)
    return { report, issues: [...issues], count, rows: check.additions,
      revision: local.s.revision, counts: local.counts }
  }
  function write(next, revision) {
    // Compare the revision inside the read-write transaction. Other tabs
    // can prepare a plan concurrently but only one can publish a revision.
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(dbName, 1)
      let blocked = false
      open.onerror = open.onblocked = () => { blocked = true; reject(Error('Unavailable')) }
      open.onupgradeneeded = () => open.result.createObjectStore('answers', { autoIncrement: true })
      open.onsuccess = () => {
        const db = open.result
        try {
          if (blocked) return
          const tx = db.transaction('answers', 'readwrite')
          tx.onabort = () => reject(Error('Import aborted'))
          tx.oncomplete = () => resolve()
          const store = tx.objectStore('answers'), request = store.get('state')
          request.onsuccess = () => {
            try {
              if ((request.result?.revision ?? 0) !== revision) return tx.abort()
              store.put(next, 'state')
            } catch { tx.abort() }
          }
        } catch (e) { reject(e) } finally { db.close() }
      }
    })
  }
  const safe = () => !backingUp && !blindQueue.length &&
    streets.every(k => !streetTrainers[k].hasUnsaved() && !streetTrainers[k].snapshot().busy)
  let writing = false
  async function commit(plan, undo = false) {
    if (writing || !safe() || (!undo && (plan.issues.length || !plan.count))) throw Error('Not ready')
    writing = true
    try {
      const { s, counts } = await localSnapshot()
      if (s.revision !== plan.revision || !safe() || (undo && !s.batches.length) ||
          ((!undo || plan.counts) && streets.some(k => counts[k] !== plan.counts[k]))) throw Error('Stale preview')
      if (!undo && overlapsCourse(plan.rows)) throw Error('Active course')
      const batches = s.batches.slice()
      if (undo) batches.pop()
      else batches.push({ at: Date.now(), count: plan.count, rows: plan.rows })
      const next = { revision: s.revision + 1, batches }
      await write(next, s.revision)
      return next
    } finally { writing = false }
  }
  return { state, combine, inspect, commit, safe, undoPreview }
})()

async function showImports() {
  modal.undoPlan = null
  show('匯入紀錄', '<p id="importState">正在讀取…</p>')
  const target = $('#importState')
  try {
    const plan = await Restore.undoPreview()
    if (!modal.open || target !== $('#importState')) return
    modal.undoPlan = plan
    show('匯入紀錄', plan.batches ? `<p>已合併 ${plan.batches} 批。最新一批於 ${new Date(plan.at).toLocaleString('zh-TW')} 加入 ${plan.count} 手。</p>
      <p><b>撤回後，${plan.manual} 手重練會失去直接來源，${plan.delayed} 手間隔作答會缺少首答或先前階段。</b></p>
      <p>只移除最新匯入批次。親自作答的紀錄都會保留。請先關閉其他訓練分頁，保留原備份檔以便恢復關聯。</p>
      ${btn('backupBeforeUndo', '先匯出四街備份', 'secondary wide')}
      <p id="undoNote" role="status"></p>
      ${btn('undoImport:' + plan.revision, '確認撤回最新 ' + plan.count + ' 手', 'secondary wide')}
      ${btn('close', '取消', 'primary wide')}` : '<p>尚無匯入批次。請從預覽備份選檔，核對後再合併。</p>')
  } catch {
    if (target === $('#importState')) target.textContent = '無法讀取匯入紀錄，請關閉其他分頁後重試。'
  }
}

async function applyImport(plan, undo) {
  if (!plan || !modal.open) return
  if (!Restore.safe()) return toast('請先補存待寫資料，並結束各街回看、重練或間隔複習。')
  show('更新紀錄', '<p id="importBusy">正在核對最新版本與儲存狀態…</p>')
  const target = $('#importBusy')
  let committed = false
  try {
    await Restore.commit(plan, undo)
    committed = true
    await Promise.all(Object.values(streetTrainers).map(t => t.reload()))
    render()
    const note = undo ? '已撤回最新批次。' : '已合併 ' + plan.count + ' 手。可從匯入紀錄撤回。'
    if (modal.open && target === $('#importBusy'))
      show('更新完成', `<p>${note}原始作答未更動。</p>${btn('close', '回到紀錄', 'primary wide')}`)
    else toast(note)
  } catch {
    const message = committed ? '已更新，請重新整理後查看。' :
      '未寫入。請確認儲存空間、待存作答與其他分頁，再重新核對。'
    if (target === $('#importBusy')) target.textContent = message
    else toast(message)
  }
}
