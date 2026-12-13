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

const archiveSize = 25

function archiveActionIndex(a) {
  if (a.action === 'call' && a.amount === 0) return 1
  return ['fold', 'check', 'call', 'raise'].indexOf(a.action)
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
async function queryArchive(criteria = {}, offset = 0, serialize, analyze = false) {
  const { position, source, from, to } = criteria
  const number = (v) => v == null || v === '' ? null : Number(v)
  const depth = number(criteria.depth), street = number(criteria.street)
  const start = from ? archiveMidnight(from) : -Infinity
  const end = to ? archiveMidnight(to, true) : Infinity
  if (start >= end) throw RangeError('Invalid archive date range')
  const fast = !serialize && !analyze && !(source && position) &&
    !from && !to && depth == null && street == null
  return journalTransaction('readonly', (tx, reject) => {
    const store = tx.objectStore('replays')
    const index = position ? store.index('position') : source ? store.index('source') : store
    const key = position || source || undefined
    const stats = analyze
      ? Object.fromEntries(positions.map(p => [p, { hands: 0, counts: [0, 0, 0, 0] }]))
      : null
    const result = { total: 0, rows: [], stats }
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
      if (!cursor) return
      try {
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
        if (from && id[0] < start) return
        if (fast) {
          result.rows.push(hand)
          if (result.rows.length === archiveSize) return
        } else if (
          (!source || row.source === source) &&
          (depth == null || hand.depth === depth) &&
          (!(from || to) || (Number.isFinite(hand.completedAt) &&
            hand.completedAt >= start && hand.completedAt < end)) &&
          ((street == null && !stats) || archiveDecisions(hand, street, stats?.[row.position]))
        ) {
          if (serialize) result.rows.push(serialize(hand, id[1]))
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
