// Independent slots for the tables and practice data. Compare the last read
// value before writing, so old tabs do not silently replace newer sessions.
function progressSlot(key, label, validate) {
  let observed = null,
    blocked = false,
    warning = ''
  const backup = key + '-previous'
  function decode(raw) {
    const data = JSON.parse(raw)
    if (!data || !validate(data)) throw Error('Invalid progress')
    return data
  }
  function stop(message) {
    blocked = true
    warning = label + '：' + message + ' 本頁暫停寫入，原檔已保留。'
    return null
  }
  function load() {
    try {
      observed = localStorage.getItem(key) ?? null
      if (observed !== null) return decode(observed)
      if (localStorage.getItem(backup) == null) return null
    } catch {}
    try {
      const previous = decode(localStorage.getItem(backup))
      stop('目前進度無法讀取，已載入上次備份。')
      return previous
    } catch {
      return stop('進度無法讀取，暫用新的練習內容。')
    }
  }
  function write(data) {
    if (blocked) return
    try {
      const raw = JSON.stringify(data)
      if ((localStorage.getItem(key) ?? null) !== observed) {
        return stop('其他分頁已變更進度，請重新整理以載入最新版本。')
      }
      if (raw === observed) return true
      // Saving current progress takes priority if the device is low on space.
      const prev = observed
      localStorage.setItem(key, raw)
      observed = raw
      warning = ''
      if (prev !== null) {
        try {
          localStorage.setItem(backup, prev)
        } catch {
          warning = label + '：最新進度已儲存，備份空間不足。'
        }
      }
      return true
    } catch {
      warning = label + '：寫入失敗，最近變更只保留在本分頁。'
    }
  }
  return {
    load,
    write,
    // A quota failure in localStorage must not stop an independent IndexedDB
    // write. A corrupt slot or a change from another tab still vetoes it.
    isCurrent() {
      try {
        return !blocked && (localStorage.getItem(key) ?? null) === observed
      } catch {
        return false
      }
    },
    get warning() {
      return warning
    },
  }
}
function validSession(s) {
  const validHand = (t) =>
    t &&
    Number.isInteger(t.id) &&
    t.id >= 0 &&
    t.id < 5 &&
    Number.isInteger(t.turn) &&
    t.turn >= 0 &&
    t.turn < 6 &&
    Array.isArray(t.p) &&
    t.p.length === 6 &&
    t.p.every(
      (p, i) =>
        p?.id === i &&
        Array.isArray(p.hole) &&
        p.hole.length === 2 &&
        Number.isFinite(p.stack) &&
        p.stack >= 0,
    ) &&
    Array.isArray(t.board) &&
    Array.isArray(t.deck) &&
    Array.isArray(t.log) &&
    t.log.every((a) => a && Number.isInteger(a.i) && a.i >= 0 && a.i < 6) &&
    (!t.done || (Array.isArray(t.winners) && Number.isFinite(t.net))) &&
    new Set([...t.deck, ...t.board, ...t.p.flatMap((p) => p.hole)]).size === 52 &&
    t.deck.length + t.board.length === 40
  return (
    (s.schema === undefined || s.schema === 1) &&
    Number.isInteger(s.config?.count) &&
    s.config.count >= 1 &&
    s.config.count <= 5 &&
    Number.isInteger(s.focus) &&
    s.focus >= 0 &&
    s.focus < s.config.count &&
    Array.isArray(s.tables) &&
    s.tables.length === 5 &&
    s.tables.every((t, i) => validHand(t) && t.id === i) &&
    Array.isArray(s.records) &&
    s.records.every((t) => validHand(t) && t.done) &&
    (s.pendingArchive === undefined ||
      (Array.isArray(s.pendingArchive) &&
        s.pendingArchive.every((t) => validHand(t) && t.done)))
  )
}
function validPractice(s) {
  const range = (list) => Array.isArray(list) && list.every((k) => Study.grid.includes(k))
  if (
    !['daily', 'ranges', 'river', 'icm'].includes(s.tab) ||
    !Study.spots.includes(s.spot) ||
    !Study.spots.every((p) => range(s.ranges?.[p])) ||
    !Array.isArray(s.history) ||
    !Array.isArray(s.misses) ||
    !range(s.river?.range) ||
    !Array.isArray(s.river.cards) ||
    s.river.cards.length !== 7 ||
    new Set(s.river.cards).size !== 7 ||
    !s.river.cards.every((c) => Study.deck.includes(c)) ||
    !Number.isFinite(s.river.pot) ||
    !Number.isFinite(s.river.bet) ||
    (s.q && (!Array.isArray(s.q.choices) || (s.q.hole && !Array.isArray(s.q.hole))))
  )
    return false
  Study.icm(s.stacks, s.prizes)
  return true
}
const gameSlot = progressSlot('riverlab2', '牌桌', validSession)
const practiceSlot = progressSlot('riverlab-study-1', '專項訓練', validPractice)

// Keep the journal, archive filters and statistics on the same definition of a
// fresh player decision. Older exercises may not have usable timestamps.
function journalActionSource(t, a, index) {
  if (t.replay && index < t.sourceStep) return 'history'
  if (!t.replay && t.exercise && index < t.scriptedCount) return 'preset'
  if (a.at == null && (t.replay || t.exercise)) return 'unknown'
  return a.i === 0 ? 'player' : 'bot'
}

function journalId(t, session) {
  return [t.completedAt ?? 0, session ?? 0, t.id + 1, t.num]
}

// Public decisions and outcomes only. A replay prefix is context, not fresh play.
function journalHand(t, session) {
  const source = t.replay ? 'retry' : t.exercise ? 'exercise' : 'random'
  return {
    schema: 1,
    id: journalId(t, session),
    table: t.id + 1,
    number: t.num,
    depth: t.depth,
    position: pos(t, 0),
    source,
    version: t.version || 'legacy',
    completedAt: t.completedAt ?? null,
    netBB: t.net,
    winners: t.winners,
    actions: t.log.map((a, index) => {
      const origin = journalActionSource(t, a, index)
      const liveAction = origin === 'player' || origin === 'bot'
      return {
        index,
        seat: a.i,
        street: a.s,
        source: origin,
        action: a.action,
        amount: a.amount,
        potBefore: a.before,
        call: a.call,
        at: liveAction ? (a.at ?? null) : null,
        hinted: origin === 'player' ? (a.hinted ?? null) : null,
        // General-table ranges and betting lines do not match the river trainer.
        ...(origin === 'player' && {
          gto: {
            status: 'unscored',
            reason: 'no_matching_benchmark',
            model: null,
            frequency: null,
            lossBB: null,
          },
        }),
      }
    }),
  }
}

// v1 hands remain public decision summaries. v2 replays are private to this
// device and include the simulated deck needed to retry from a decision.
function journalTransaction(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('riverlab-journal', 2)
    open.onupgradeneeded = (event) => {
      const db = open.result
      if (!event.oldVersion) db.createObjectStore('hands', { keyPath: 'id' })
      const replays = db.createObjectStore('replays', { keyPath: 'id' })
      replays.createIndex('source', 'source')
      replays.createIndex('position', 'position')
    }
    open.onerror = () => reject(open.error)
    let blocked = false
    open.onblocked = () => {
      blocked = true
      reject(Error('Journal blocked'))
    }
    open.onsuccess = () => {
      const db = open.result
      try {
        if (blocked) return
        const tx = db.transaction(['hands', 'replays'], mode)
        tx.onabort = () => reject(tx.error)
        const result = run(tx, reject)
        tx.oncomplete = () => resolve(result)
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}

function appendJournal(batch, session) {
  return journalTransaction('readwrite', (tx) => {
    const hands = tx.objectStore('hands'), replays = tx.objectStore('replays')
    const seen = new Set()
    for (const hand of batch.slice().reverse()) {
      const entry = journalHand(hand, session)
      const { id, source, position } = entry
      const key = JSON.stringify(id)
      if (seen.has(key)) continue
      seen.add(key)
      // No full key scan. Backfill even if a legacy summary already exists.
      const old = hands.getKey(id)
      old.onsuccess = () => {
        if (old.result === undefined) hands.add(entry)
      }
      const replay = replays.getKey(id)
      replay.onsuccess = () => {
        if (replay.result === undefined) replays.add({ id, source, position, hand })
      }
    }
  })
}

// Reconstruct only the public decision. Never condition the range on the
// actual opponent cards, folded hands, action chosen or showdown result.
function riverSpot(hand, index) {
  const a = hand?.log?.[index]
  if (!hand?.done || !a || a.i !== 0 || a.s !== 3 || !(a.call > 0) ||
      journalActionSource(hand, a, index) !== 'player') return null
  try {
    const t = handFrame(hand, index), last = t.log.at(-1)
    if (t.done || t.turn !== 0 || t.street !== 3 || live(t).length !== 2 ||
        last?.action !== 'raise' || last.s !== 3 || last.i === 0 ||
        !Number.isInteger(t.btn) || t.btn < 0 || t.btn > 5) return null
    const { call, raise, min, max } = limits(t), before = pot(t)
    if (!(a.action==='fold' && a.amount===0 ||
          a.action==='call' && a.amount===call ||
          a.action==='raise' && raise && a.amount>=min && a.amount<=max && Number.isInteger(2*a.amount))) return null
    if (call !== a.call || before !== a.before || t.price !== call ||
        t.p[0].bet || t.p[last.i].total !== t.p[0].total + call ||
        t.log.some((step, j) => ['amount', 'before', 'call'].some(k => step[k] !== hand.log[j][k])))
      return null
    const hole = t.p[0].hole, board = t.board
    if (hole.length !== 2 || board.length !== 5 || new Set([...hole, ...board]).size !== 7 ||
        ![...hole, ...board].every(c => Study.deck.includes(c))) return null
    return { hole, board, call, before, hero: pos(t, 0), opponent: pos(t, last.i), index }
  } catch {
    return null
  }
}
function riverIndex(hand) {
  return Array.isArray(hand?.log) ? hand.log.findIndex((_, j) => riverSpot(hand, j)) : -1
}

const archiveSize = 25

function archiveActionIndex(a) {
  if (a.action === 'call' && a.amount === 0) return 1
  return ['fold', 'check', 'call', 'raise'].indexOf(a.action)
}

// riverIndex has checked replay order, amounts and a full call. Group by
// public positions and action order only, never by the response or runout.
function riverLine(hand,index) {
  const prior = hand.log.slice(0,index)
  if (prior.filter(a=>a.s===0 && a.action==='fold').length!==4) return null
  const answer = hand.log[index]
  const action = archiveActionIndex(answer)
  const steps = streets.map(()=>[])
  for (const a of prior) {
    const moves = ['棄','過','跟',steps[a.s].some(x=>x.endsWith('注')) || a.s===0 ? '加注' : '下注']
    steps[a.s].push(pos(hand,a.i)+moves[archiveActionIndex(a)])
  }
  const hero = pos(hand,0), opponent = pos(hand,prior.at(-1).i)
  const line = steps.map(list=>list.join(' → '))
  return {key:JSON.stringify([hero,opponent,...line]),line,hero,opponent,action}
}

// Local calendar boundaries, even on days with a daylight saving transition.
function archiveMidnight(value, nextDay = false) {
  const d = new Date(value + 'T00:00:00')
  const [year, month, day] = value.split('-').map(Number)
  if (d.getFullYear() !== year || d.getMonth() + 1 !== month || d.getDate() !== day)
    throw RangeError('Invalid archive date')
  return nextDay ? d.setHours(24, 0, 0, 0) : d.getTime()
}

// Test the street and accumulate counts in one pass over the actual decisions.
// A hand with no decision still contributes one hand if no street was selected.
function archiveDecisions(hand, street, bucket) {
  let matched = street == null
  for (let i = 0; i < hand.log.length; i++) {
    const a = hand.log[i]
    if (a.i !== 0 || (street != null && street !== a.s)) continue
    if (!Number.isInteger(a.s) || !streets[a.s] || journalActionSource(hand, a, i) !== 'player')
      continue
    const index = archiveActionIndex(a)
    if (index < 0) continue
    if (!bucket) return true
    bucket.counts[index]++
    matched = true
  }
  if (matched && bucket) bucket.hands++
  return matched
}

// Read a consistent snapshot. Simple pages use count/advance. Compound queries
// scan matching index entries once and retain at most one page of replay data.
async function queryArchive(criteria = {}, offset = 0, serialize, analyze = false, visit) {
  const { position, source, from, to } = criteria
  const number = (v) => v == null || v === '' ? null : Number(v)
  const blind = criteria.street === 'blind'
  const depth = number(criteria.depth), street = blind ? 3 : number(criteria.street)
  const start = from ? archiveMidnight(from) : -Infinity
  const end = to ? archiveMidnight(to, true) : Infinity
  if (start >= end) throw RangeError('Invalid archive date range')
  const fast = !visit && !serialize && !analyze && !(source && position) &&
    !from && !to && depth == null && street == null
  return journalTransaction('readonly', (tx, reject) => {
    const store = tx.objectStore('replays')
    const index = position ? store.index('position') : source ? store.index('source') : store
    const key = position || source || undefined
    const stats = analyze
      ? Object.fromEntries(positions.map(p => [p, { hands: 0, counts: [0, 0, 0, 0] }]))
      : null
    const result = { total: 0, rows: [], stats, ids: [], previous: null }
    const groups = blind && (criteria.routes || criteria.line) ? new Map() : null
    if (groups) result.routes = []
    // Only retain keys during the scan. Read the winning route's five hands
    // in this same readonly transaction, so another tab cannot shift the set.
    const unique = criteria.popular && groups ? new Set() : null
    function finishRoutes() {
      if (!unique || !result.routes.length) return
      const routes = result.routes.sort((a,b)=>b.n-a.n)
      const route = routes[0], ids = route.sample
      const rows = []
      result.practice = {route, ids, rows, total:unique.size, ties:routes.filter(r=>r.n===route.n).length}
      ids.forEach((id,i)=>{
        const read = store.get(id)
        read.onsuccess = ()=>{
          if (!read.result) return reject(Error('Missing replay'))
          rows[i] = read.result.hand
        }
      })
    }
    function includeRiver(hand,id) {
      const index = riverIndex(hand)
      if (index<0 || !groups) return index>=0
      const route = riverLine(hand,index)
      if (!route) return !unique && !criteria.line
      const {key,line,hero,opponent,action} = route
      if (criteria.line && key!==criteria.line) return false
      if (!groups.has(key)) {
        const entry = {key,line,hero,opponent,n:0,call:0,fold:0,raise:0}
        groups.set(key,entry)
        result.routes.push(entry)
      }
      const group = groups.get(key)
      if (unique) {
        const board = JSON.stringify([key,[...hand.p[0].hole].sort(),[...hand.board].sort()])
        if (unique.has(board)) return false
        unique.add(board)
        group.sample ??= []
        if (group.sample.length<5) group.sample.push(id)
      }
      group.n++
      group[action===0?'fold':action===2?'call':'raise']++
      return true
    }
    if (fast) {
      const count = index.count(key)
      count.onsuccess = () => { result.total = count.result }
    }
    // The shorter array [end] sorts before every [end, session, table, hand].
    // Seek past newer hands without decoding all their replay payloads.
    const range = !key && to && typeof IDBKeyRange !== 'undefined'
      ? IDBKeyRange.upperBound([end], true)
      : key
    const request = index.openCursor(range, 'prev')
    let skip = fast ? offset : 0
    request.onsuccess = () => {
      const cursor = request.result
      try {
        if (!cursor) return finishRoutes()
        if (skip) {
          const distance = skip
          skip = 0
          cursor.advance(distance)
          return
        }
        if (key && to && cursor.continuePrimaryKey && cursor.primaryKey[0] >= end) {
          cursor.continuePrimaryKey(key, [end])
          return
        }
        const row = cursor.value
        const { id, hand } = row
        // Index ties follow the compound primary key, newest completion first.
        if (from && id[0] < start) return finishRoutes()
        if (fast) {
          result.rows.push(hand)
          if (result.rows.length === archiveSize) return
        } else if (
          (!source || row.source === source) &&
          (depth == null || hand.depth === depth) &&
          (!(from || to) || (Number.isFinite(hand.completedAt) &&
            hand.completedAt >= start && hand.completedAt < end)) &&
          (!blind || includeRiver(hand,id)) &&
          ((street == null && !stats) || archiveDecisions(hand, street, stats?.[row.position]))
        ) {
          if (blind && !serialize && !visit) {
            if (result.total === offset - 1) result.previous = id
            if (result.total >= offset && result.rows.length < archiveSize) result.ids.push(id)
          }
          if (visit) {
            if (visit(hand,id)===false) {result.total++;return}
          } else if (serialize) result.rows.push(serialize(hand, id[1]))
          else if (result.total >= offset && result.rows.length < archiveSize) result.rows.push(hand)
          result.total++
        }
        cursor.continue()
      } catch (error) {
        // Reject errors in the asynchronous callback instead of returning a
        // partial export when the readonly transaction completes.
        reject(error)
      }
    }
    return result
  })
}

// Independent, append-only practice journals.
function answerJournal(dbName, row, preview = false) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1)
    req.onupgradeneeded = () => {
      if (preview) {
        // Opening a missing journal must not create an empty store.
        req.transaction.abort()
        resolve([])
      } else req.result.createObjectStore('answers', { autoIncrement: true })
    }
    let abandoned = false
    req.onerror = req.onblocked = () => {
      abandoned = true
      reject(Error('storage unavailable'))
    }
    req.onsuccess = () => {
      const db = req.result
      // A blocked open can succeed later, after the player already retried.
      if (abandoned) return db.close()
      try {
        const tx = db.transaction('answers', row ? 'readwrite' : 'readonly')
        const store = tx.objectStore('answers')
        const op = !row ? store.getAll() : row.mode === 'coach'
          ? store.add(row, 'coach/' + row.coachId + '/' + row.coachIndex)
          : store.add(row)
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

// Blind practice is an assumption exercise, never an LP grade. Keep it
// separate from both the immutable table journal and all four model stores.
const blindQueue = []
let blindWriting = null
function flushBlind() {
  if (blindWriting) return blindWriting
  if (!blindQueue.length) return Promise.resolve()
  blindWriting = (async () => {
    try {
      while (blindQueue.length) {
        await answerJournal('riverlab-blind', blindQueue[0])
        blindQueue.shift()
      }
    } catch {
      // An aborted transaction leaves the head of the queue available.
    } finally {
      blindWriting = null
      storageStatus()
    }
  })()
  return blindWriting
}
// Store only ordered archive keys and links to first answers. The marker
// and the answer commit in one transaction, including the stale-tab check.
const routeMarker = r=>r?.kind==='river-practice-1'
async function writeRoute(previous,next,answer) {
  let conflict=false
  try {
    await changeAnswers('riverlab-blind',(rows,keys,store)=>{
      const i=rows.findIndex(routeMarker)
      if (JSON.stringify(rows[i])!==JSON.stringify(previous) ||
          (answer && rows.some(r=>r.at===answer.at && JSON.stringify(r.id)===JSON.stringify(answer.id)))) {
        conflict=true
        throw Error('Changed')
      }
      if (i>=0) store.delete(keys[i])
      if (answer) store.add(answer)
      if (next) store.add(next)
    })
  } catch {
    throw Error(conflict?'其他分頁已變更進度，請重開常見路線。':'進度未寫入。請檢查儲存空間後重試。')
  }
}
function routeHands(ids) {
  return journalTransaction('readonly',tx=>{
    const rows=Array(ids.length)
    ids.forEach((id,i)=>{
      const read=tx.objectStore('replays').get(id)
      read.onsuccess=()=>{rows[i]=read.result?.hand}
    })
    return rows
  })
}
async function readBlind() {
  while (blindWriting) await blindWriting
  // Take the pending snapshot before any later writer can start.
  const pending = blindQueue.slice()
  try {
    const rows = await answerJournal('riverlab-blind')
    return { route:rows.find(routeMarker), rows: rows.filter(r=>!routeMarker(r)).concat(pending).sort((a, b) => a?.at - b?.at), raw: rows,
      pending: pending.length, complete: true }
  } catch {
    return { rows: pending, pending: pending.length, complete: false }
  }
}
function validBlind(r) {
  return r?.model === 'river-range-1' && Array.isArray(r.id) && r.id.length === 4 &&
    r.id.every(Number.isFinite) && Number.isInteger(r.index) && Number.isFinite(r.at) &&
    Number.isFinite(new Date(r.at).getTime()) && typeof r.retry === 'boolean' &&
    [0, 1].includes(r.range) && ['fold', 'call'].includes(r.choice) && Number.isFinite(r.callEV) &&
    positions.includes(r.hero) && positions.includes(r.opponent) && r.hero !== r.opponent &&
    Number.isFinite(r.call) && r.call > 0 && Number.isFinite(r.before) && r.before > r.call &&
    Array.isArray(r.hole) && r.hole.length === 2 && Array.isArray(r.board) && r.board.length === 5 &&
    new Set([...r.hole, ...r.board]).size === 7 && [...r.hole, ...r.board].every(c => Study.deck.includes(c))
}
function blindFirst(rows) {
  const seen = new Set(), first = []
  for (const row of rows) {
    if (!validBlind(row) || row.retry || row.at > Date.now()) continue
    const key = JSON.stringify([row.id, row.index])
    if (seen.has(key)) continue
    seen.add(key)
    first.push(row)
  }
  return first.slice(-100)
}
function blindStats(recent) {
  return [0, 1].map(range => {
    const set = recent.filter(r => r.range === range)
    const calls = set.filter(r => r.choice === 'call')
    return {
      n: set.length, calls: calls.length,
      costlyCalls: calls.filter(r => r.callEV < -1e-7).length,
      costlyFolds: set.filter(r => r.choice === 'fold' && r.callEV > 1e-7).length,
    }
  })
}

// Only the first exposure to each original decision can start a schedule.
// An immediate retry or another visit from the archive cannot advance it.
function blindReviews(rows, now = Date.now(), accepted) {
  const seen = new Set(), waiting = new Map()
  const lowerEV = row => row.choice === 'call' ? row.callEV < -1e-7 : row.callEV > 1e-7
  // Compare calendar days, not elapsed 24-hour intervals. Old records
  // have no device offset and must fall back to the current local calendar.
  const day = row => Date.parse(row.day ?? localDay(new Date(row.at))) / 86400000
  const today = day({ at: now })
  for (const row of rows) {
    if (!validBlind(row) || row.at > now) continue
    const key = JSON.stringify([row.id, row.index])
    if (!row.retry && !seen.has(key)) {
      seen.add(key)
      if (lowerEV(row)) waiting.set(key, { original: row, stage: 0, due: day(row) + 1 })
    } else if (row.retry && row.delayed) {
      const item = waiting.get(key)
      if (!item || day(row) < item.due || row.at < item.original.at || row.range !== item.original.range ||
          row.reviewOf !== item.original.at || row.stage !== item.stage) continue
      accepted?.add(row)
      item.stage = lowerEV(row) ? 0 : item.stage + 1
      if (item.stage === 3) waiting.delete(key)
      else item.due = day(row) + [1, 3, 7][item.stage]
    }
  }
  const queue = [...waiting.values()].sort((a, b) => a.due - b.due)
  const ready = queue.filter(item => item.due <= today)
  return { due: ready.slice(0, 10), total: ready.length, pending: queue.length }
}

// A batch shares the blind journal's transaction with the snapshot check.
// Numeric IndexedDB keys of original answers are never rewritten.
const BlindImport = (() => {
  const decision = r => JSON.stringify([r.id, r.index])
  function links(rows) {
    const first = new Map(), accepted = new Set()
    const due = blindReviews(rows, Date.now(), accepted).total
    for (const r of rows) {
      const id = decision(r)
      if (r.retry) {
        if (!first.has(id) || (r.delayed && !accepted.has(r))) return null
      } else if (!first.has(id)) first.set(id, r)
    }
    return { first, due }
  }
  function preview(local, additions = null) {
    if (!local.complete || local.pending || local.rows.some(r => !validBlind(r))) return null
    const previous = links(local.rows)
    if (!previous) return null
    const last = local.raw.reduce((n, r) => Math.max(n, r.importBatch || 0), 0)
    if (!additions && !last) return null
    const batch = additions ? last + 1 : last
    const next = additions ? [...local.rows, ...additions].sort((a,b) => a.at - b.at) :
      local.rows.filter(r => r.importBatch !== batch)
    const updated = links(next)
    const plan = { batch, additions, snapshot: JSON.stringify(local.raw),
      count: Math.abs(next.length - local.rows.length), before: previous.due, after: updated?.due }
    if (!updated) return { ...plan, issue: '複習或重試會失去來源，或與既有排程衝突。' }
    for (const [id, r] of previous.first) {
      if (updated.first.get(id) !== r && (additions || updated.first.has(id)))
        return { ...plan, issue: '同一決策的首答會被替換。' }
    }
    return plan
  }
  function commit(plan) {
    if (!plan?.count || plan.issue || blindQueue.length || blindWriting) return Promise.reject(Error('Not ready'))
    return changeAnswers('riverlab-blind', (rows, keys, store) => {
      if (blindQueue.length || blindWriting || JSON.stringify(rows) !== plan.snapshot)
        throw Error('Stale')
      if (plan.additions) {
        for (const r of plan.additions) store.add({ ...r, importBatch: plan.batch })
      } else {
        rows.forEach((r,i) => {
          if (r.importBatch === plan.batch) store.delete(keys[i])
        })
      }
    })
  }
  return { preview, commit }
})()

// Check the same snapshot that will be mutated. No await inside the transaction.
function changeAnswers(name, update) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1)
    let blocked = false
    req.onblocked = req.onerror = () => { blocked = true; reject(Error('Unavailable')) }
    req.onupgradeneeded = () => req.transaction.abort()
    req.onsuccess = () => {
      const db = req.result
      try {
        if (blocked) return
        const tx = db.transaction('answers', 'readwrite')
        tx.onabort = () => reject(Error('Stale or aborted'))
        tx.oncomplete = () => resolve()
        const store = tx.objectStore('answers')
        const keys = store.getAllKeys(), all = store.getAll()
        all.onsuccess = () => {
          try {
            update(all.result, keys.result, store)
          } catch (error) {
            // An earlier request may already have aborted the transaction.
            try { tx.abort() } catch { reject(error) }
          }
        }
      } catch (e) { reject(e) } finally { db.close() }
    }
  })
}

// The question and its attempts share one atomic record. The caller advances
// only after commit. Another tab can never silently replace a newer answer.
async function writePractice(name,prior,next) {
  let stale=false
  try {
    await changeAnswers(name,(rows,keys,store)=>{
      const i=rows.findIndex(row=>row.id===next.id)
      if (JSON.stringify(rows[i])!==JSON.stringify(prior)) {
        stale=true
        throw Error('Changed')
      }
      if (i>=0) store.delete(keys[i])
      store.add(next)
    })
  } catch {
    throw Error(stale?'其他分頁已更新進度。請重開練習。':'寫入失敗，進度未變。請檢查空間後重試。')
  }
  return next
}
