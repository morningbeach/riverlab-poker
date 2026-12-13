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
      if (raw === observed) return
      if ((localStorage.getItem(key) ?? null) !== observed) {
        return stop('其他分頁已變更進度，請重新整理以載入最新版本。')
      }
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
    } catch {
      warning = label + '：寫入失敗，最近變更只保留在本分頁。'
    }
  }
  return {
    load,
    write,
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
    s.records.every((t) => validHand(t) && t.done)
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
