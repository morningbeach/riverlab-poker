// Exercise the page's own command dispatcher against in-memory DOM sinks.
// This catches integration errors without writing test hands into a person's browser.
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm')
const path = require('node:path')
function app(store = new Map(), indexedDB = journalDB(), timers) {
  let blob
  const elements = new Map()
  const listeners = new Map()
  const unload = []
  function select(id) {
    if (!elements.has(id))
      elements.set(id, {
        innerHTML: '',
        classList: { toggle() {} },
        showModal() {
          this.open = true
        },
        close() {
          this.open = false
        },
      })
    return elements.get(id)
  }
  let context = vm.createContext({
    indexedDB,
    Blob,
    crypto: require('node:crypto').webcrypto,
    URL: {
      createObjectURL(data) {
        blob = data
        return 'test'
      },
    },
    document: {
      createElement: () => ({ click() {} }),
      body: select('body'),
      querySelector: select,
      querySelectorAll: () => [],
      addEventListener(name, fn) {
        listeners.set(name, fn)
      },
    },
    window: {
      scrollTo() {},
      addEventListener(name, fn) {
        if (name === 'beforeunload') unload.push(fn)
      },
    },
    location: { hostname: '', protocol: 'file:' },
    structuredClone,
    localStorage: { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) },
    setTimeout(callback, ms) {
      if (ms === 0 && !timers) queueMicrotask(callback)
      timers?.set(callback, ms)
      return callback
    },
    clearTimeout(callback) {
      timers?.delete(callback)
    },
  })
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  for (let match of read('index.html').matchAll(/<script src="([^"?]+)/g))
    vm.runInContext(read(match[1]), context)
  return {
    setTime(at) {
      context.Date = class extends Date {
        static now() { return at }
      }
    },
    warnsOnClose() {
      let prevented = false
      for (const fn of unload) fn({ preventDefault() { prevented = true } })
      return prevented
    },
    visibility(hidden) {
      context.document.hidden = hidden
      listeners.get('visibilitychange')()
    },
    async drillDownload(filtered = false) {
      await context.dispatch(filtered ? 'dr.exportSet' : 'dr.export')
      return JSON.parse(await blob.text())
    },
    async download(command = 'export') {
      blob = undefined
      await context.dispatch(command)
      return JSON.parse(await blob.text())
    },
    // Exercise the same archive/eviction and save paths as the table UI, but
    // skip rendering 1,200 hands. Distinct millisecond stamps give the cursor
    // and the emergency export an unambiguous order across all five tables.
    archiveBatch(hands, firstAt) {
      let tick = firstAt
      context.Date = class extends Date {
        static now() { return tick++ }
      }
      try {
        for (const hand of hands) context.archive(hand)
        context.save()
      } finally {
        delete context.Date
      }
    },
    archiveFields(values) {
      for (const key of ['Source', 'Position', 'Depth', 'Street', 'From', 'To']) {
        select('#archive' + key).value = String(values[key.toLowerCase()] ?? '')
      }
    },
    queryArchive: (...args) => context.queryArchive(...args),
    mixPreview: async data=>{
      const out=select('#mixPreview')
      out.innerHTML=''
      await vm.runInContext('Academy',context).mixPreview({text:async()=>JSON.stringify(data)})
      return out.innerHTML||out.textContent
    },
    practicePreview: async data=>{const out=select("#practicePreview");out.innerHTML="";await vm.runInContext("PracticeBackup",context).preview({text:async()=>JSON.stringify(data)});return out.innerHTML||out.textContent},
    practiceResult: ()=>select("#practicePreview").textContent,
    practiceSave: ()=>select("#practiceSave").textContent,
    extraStatus: () => select('#extraNotice').textContent,
    riverPreview:async data=>{
      const out=select('#riverPlan')
      out.innerHTML=''
      await vm.runInContext('RiverReview',context).preview({text:async()=>JSON.stringify(data)})
      return out.innerHTML||out.textContent
    },
    mixPlan:async data=>{
      const out=select('#mixPlan')
      out.innerHTML=''
      await vm.runInContext('MixCoach',context).preview({text:async()=>JSON.stringify(data)})
      return out.innerHTML||out.textContent
    },
    mixStatus:()=>select('#mixPlan').textContent,
    mixScan:vm.runInContext("MixCoach.scan",context),
    value:id=>select('#'+id).value,
    input:target=>listeners.get('input')({target}),
    statusText:id=>select('#'+id).textContent,
    field:(id,value)=>{select('#'+id).value=value},
    result:id=>select('#'+id).innerHTML,
    priceValue: v=>{select('#priceValue').value=v},
    priceStatus: ()=>select('#priceStatus').textContent,
    routeStatus: () => select('#routePending').textContent,
    warning: () => select('#storageWarning').textContent,
    preview: file => context.previewDrills(file),
    audit: (...args) => context.auditDrills(...args),
    restore: vm.runInContext('Restore', context),
    blindImport: vm.runInContext('BlindImport', context),
    undoBlind: async () => context.document.querySelector('#modal').blindUndo,
    auditBlind: (...args) => context.auditBlind(...args),
    weight: vm.runInContext('WeightLesson', context),
    range: vm.runInContext('RangeLesson', context),
    round: () => select('#weightRound').innerHTML,
    home: async ()=>{await context.refreshBlindHome();return select("#blindHome").innerHTML},
    blindCard: async () => context.blindHomeCard(await context.readBlind()),
    dialog: () => select('#modal').innerHTML,
    inspect: (hand) => context.review(hand),
    html: () => select('#root').innerHTML,
    send: (k) => context.dispatch(k),
    data: () => JSON.parse(store.get('riverlab-study-1')),
    game: () => JSON.parse(store.get('riverlab2')),
  }
}
test('browser commands: study, grade once, recover saved progress and keep five tables intact', async () => {
  let store = new Map(),
    ui = app(store)
  let before = ui.game()
  await ui.send('nav:lab')
  assert.match(ui.html(), /今日練習/)
  let q = ui.data().q
  await ui.send('lab.answer:' + ((q.correct + 1) % q.choices.length))
  await ui.send('lab.answer:' + q.correct)
  assert.equal(ui.data().history.length, 1)
  assert.equal(ui.data().misses.length, 1)
  ui = app(store)
  await ui.send('nav:lab')
  for (let n = 0; n < 2; n++) {
    await ui.send('lab.mode:misses')
    await ui.send('lab.answer:' + ui.data().q.correct)
  }
  assert.equal(ui.data().misses.length, 0)
  await ui.send('lab.chart:BTN')
  assert.equal((ui.html().match(/lab.cell:/g) || []).length, 169)
  await ui.send('lab.cell:AA')
  assert.ok(!ui.data().ranges.BTN.includes('AA'))
  await ui.send('lab.tab:river')
  await ui.send('lab.range:all')
  assert.match(ui.html(), /共 990 組/)
  await ui.send('lab.tab:icm')
  await ui.send('lab.icm:2')
  assert.match(ui.html(), /50.0%/)
  await ui.send('nav:stats')
  await ui.send('lab.mode:CO')
  assert.equal(ui.data().q.spot, 'CO')
  assert.match(ui.html(), /開池/)
  await ui.send('nav:play')
  assert.deepEqual(before.tables, ui.game().tables)
})
test('game commands: finish a hand, isolate results and retry without changing other tables', async () => {
  const ui = app(),
    before = ui.game()
  await ui.send('fold:0')
  assert.equal(ui.game().records.length, 1)
  await ui.send('nav:stats')
  assert.match(ui.html(), /這組還沒有完成的手牌/)
  await ui.send('scope:preset')
  assert.doesNotMatch(ui.html(), /這組還沒有完成的手牌/)
  await ui.send('record:0')
  await ui.send('retry:9')
  let after = ui.game()
  assert.equal(after.tables[0].replay, true)
  assert.deepEqual(before.tables[0].board, after.tables[0].board)
  assert.deepEqual(before.tables.slice(1), after.tables.slice(1))
})
test('all versioned static resources are served from the local allowlist', async () => {
  const route = require('../server').handler('http://127.0.0.1:4873', {})
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8')
  for (let resource of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    let status, content
    await route(
      { url: '/' + resource[1], method: 'GET', headers: { host: '127.0.0.1:4873' } },
      {
        setHeader() {},
        writeHead(n) {
          status = n
        },
        end(v) {
          content = v
        },
      },
    )
    assert.equal(status, 200)
    assert.ok(content.length > 200)
  }
})
test('five bet drafts survive navigation and reload without crossing tables or decisions', async () => {
  const store = new Map()
  let ui = app(store)
  for (let i = 0; i < 5; i++) {
    await ui.send('select:' + i)
    await ui.send('adjust:' + (i + 1))
  }
  const prev = ui.game()
  for (let i = 0; i < 5; i++) {
    ui = app(store)
    await ui.send('select:' + i)
    assert.ok(ui.html().includes('value="' + prev.tables[i].draft.value + '"'))
    assert.equal(ui.game().tables[i].draft.step, prev.tables[i].log.length)
  }
  await ui.send('fold:4')
  assert.equal(ui.game().tables[4].draft, undefined)
  assert.equal(ui.game().records[0].version, require('../package.json').version)
  assert.ok(ui.game().records[0].completedAt)
  assert.equal(ui.game().records[0].log.findLast((a) => !a.i).hinted, false)
  assert.deepEqual(ui.game().tables.slice(0, 4), prev.tables.slice(0, 4))
})
test('step replay navigates both directions, then restores a hero decision', async () => {
  const ui = app()
  await ui.send('fold:0')
  await ui.send('record:0')
  for (let n of [0, 4, 5, 4, ui.game().records[0].log.length, 9]) await ui.send('frame:' + n)
  await ui.send('retry:9')
  assert.equal(ui.game().tables[0].sourceStep, 9)
})
test('legacy five-table snapshot restores missing optional fields and preserves original backup', async () => {
  const store = new Map()
  let ui = app(store)
  await ui.send('fold:0')
  let legacy = ui.game()
  delete legacy.schema
  delete legacy.tableDepths
  const old = JSON.stringify(legacy)
  store.set('riverlab2', old)
  ui = app(store)
  assert.equal(store.get('riverlab2-previous'), old)
  assert.equal(ui.game().records.length, 1)
  assert.deepEqual(ui.game().tables, legacy.tables)
  assert.equal(ui.warning(), '')
})
test('invalid or newer game data cannot be overwritten, previous snapshot can be viewed', async () => {
  const store = new Map()
  let ui = app(store)
  await ui.send('select:3')
  await ui.send('select:1')
  for (const broken of [
    '{',
    'null',
    '{"tables":[]}',
    JSON.stringify({ ...ui.game(), schema: 100 }),
  ]) {
    store.set('riverlab2', broken)
    const reading = app(store)
    assert.match(reading.html(), /牌桌 04/)
    assert.match(reading.warning(), /上次備份/)
    await reading.send('select:2')
    assert.equal(store.get('riverlab2'), broken)
  }
})
test('malformed practice data stays untouched and does not disable independent game saves', async () => {
  const store = new Map([['riverlab-study-1', '{']])
  const ui = app(store)
  await ui.send('nav:lab')
  await ui.send('lab.tab:icm')
  assert.match(ui.warning(), /專項訓練/)
  assert.equal(store.get('riverlab-study-1'), '{')
  await ui.send('nav:play')
  await ui.send('select:2')
  assert.equal(ui.game().focus, 2)
})
test('a stale tab cannot roll back the other tab’s hand or study history', async () => {
  const store = new Map()
  const active = app(store),
    stale = app(store)
  await active.send('fold:0')
  await active.send('nav:lab')
  await active.send('lab.answer:0')
  await stale.send('select:1')
  await stale.send('nav:lab')
  assert.match(stale.warning(), /其他分頁/)
  assert.equal(active.game().records.length, 1)
  assert.equal(active.data().history.length, 1)
})

// In-memory IndexedDB adapter for the page's open/read/write transaction.
function journalDB(abort = false) {
  const rows = new Map(), replays = new Map()
  let writes = 0
  function store(table, field) {
    const select = (value) => [...table.values()].filter(r => !field || r[field] === value)
    return {
      index: (key) => store(table, key),
      get(id) {
        const request = {result:structuredClone(table.get(JSON.stringify(id)))}
        queueMicrotask(()=>request.onsuccess())
        return request
      },
      getKey(id) {
        const request = { result: table.get(JSON.stringify(id))?.id }
        if (!abort) queueMicrotask(() => request.onsuccess())
        return request
      },
      add(row) {
        const key = JSON.stringify(row.id)
        assert.ok(!table.has(key))
        table.set(key, structuredClone(row))
        if (table === rows) writes++
      },
      count(value) {
        const request = { result: select(value).length }
        queueMicrotask(() => request.onsuccess())
        return request
      },
      openCursor(value, order) {
        assert.equal(order, 'prev')
        const data = select(value).sort((a,b) => b.id[0] - a.id[0])
        const request = {}
        // Drain cursor requests before the fake transaction completes, without
        // recursive callbacks that overflow the JS stack on large exports.
        queueMicrotask(() => {
          let next = 0
          while (next !== null) {
            const i = next
            next = null
            request.result = data[i] && {
              value: structuredClone(data[i]),
              advance: n => { next = i + n },
              continue: () => { next = i + 1 },
            }
            request.onsuccess()
          }
        })
        return request
      },
    }
  }
  return {
    rows, replays,
    setAborted(value) { abort = value },
    writes: () => writes,
    open(name, version) {
      assert.equal(name, 'riverlab-journal')
      assert.equal(version, 2)
      const tx = {
        objectStore: key => store(key === 'hands' ? rows : replays),
      }
      const request = { result: { transaction: () => tx, close() {} } }
      queueMicrotask(() => {
        request.onsuccess()
        queueMicrotask(() => queueMicrotask(() => (abort ? tx.onabort() : tx.oncomplete())))
      })
      return request
    },
  }
}
const flush = () => new Promise((resolve) => setImmediate(resolve))
test('independent journal records all five tables, hints, bots and retries exactly once', async () => {
  const store = new Map(),
    db = journalDB(),
    ui = app(store, db)
  await ui.send('hint')
  await ui.send('close')
  for (let i = 0; i < 5; i++) await ui.send('fold:' + i)
  await flush()
  assert.equal(db.rows.size, 5)
  for (const entry of db.rows.values()) {
    const t = ui.game().tables[entry.table - 1]
    assert.equal(entry.source, 'exercise')
    assert.equal(entry.depth, t.depth)
    assert.equal(entry.netBB, t.net)
    assert.equal(entry.version, require('../package.json').version)
    assert.deepEqual(entry.winners, t.winners)
    assert.equal(entry.actions.length, t.log.length)
    assert.ok(!/("hole"|"deck"|"account"|"token")/.test(JSON.stringify(entry)))
    const hero = entry.actions[t.scriptedCount]
    assert.ok(hero.at && hero.at <= entry.completedAt)
    assert.equal(hero.hinted, t.id === 0)
    assert.equal(hero.source, 'player')
    assert.ok(
      entry.actions.slice(0, t.scriptedCount).every((a) => a.source === 'preset' && a.at === null),
    )
    assert.ok(
      entry.actions
        .slice(t.scriptedCount + 1)
        .every((a) => a.source === 'bot' && a.at && a.hinted === null),
    )
  }
  await ui.send('record:4')
  await ui.send('retry:9')
  await ui.send('fold:0')
  await flush()
  const retry = [...db.rows.values()].find((r) => r.source === 'retry')
  assert.ok(retry.actions.slice(0, 9).every((a) => a.source === 'history' && a.at === null))
  assert.equal(retry.actions[9].hinted, false)
  app(store, db)
  await flush()
  assert.equal(db.writes(), 6)
  const exported = await ui.download()
  assert.deepEqual(exported[0].journal, retry)
  assert.deepEqual(exported[0].decisions, [{ index: 9, at: retry.actions[9].at, hinted: false }])
})
test('migration preserves unknown values, failed writes leave both the original and export readable', async () => {
  const store = new Map()
  const ui = app(store, journalDB())
  await ui.send('fold:0')
  const legacy = ui.game(),
    t = legacy.records[0]
  delete t.completedAt
  delete t.version
  delete t.scriptedCount
  t.log.forEach((a) => {
    delete a.at
    delete a.hinted
  })
  const raw = JSON.stringify(legacy)
  store.set('riverlab2', raw)
  const failed = app(store, {
    open() {
      throw Error('storage unavailable')
    },
  })
  await flush()
  assert.match(failed.warning(), /決策紀錄/)
  assert.equal(store.get('riverlab2'), raw)
  const exported = await failed.download()
  assert.ok(exported[0].journal.actions.every((a) => a.at === null && a.hinted === null))
  assert.equal(exported[0].journal.version, 'legacy')
  const db = journalDB()
  app(store, db)
  await flush()
  assert.deepEqual([...db.rows.values()], [exported[0].journal])
  assert.equal(store.get('riverlab2'), raw)
})
test('stale tab and damaged game fallback cannot pollute the independent journal', async () => {
  const store = new Map(),
    db = journalDB()
  const live = app(store, db),
    stale = app(store, db)
  await live.send('fold:0')
  await stale.send('fold:4')
  await flush()
  assert.deepEqual(
    [...db.rows.values()].map((x) => x.table),
    [1],
  )
  store.set('riverlab2-previous', store.get('riverlab2'))
  store.set('riverlab2', '{')
  const empty = journalDB(),
    fallback = app(store, empty)
  await fallback.send('fold:1')
  await flush()
  assert.equal(empty.writes(), 0)
})
test('an aborted journal transaction is retried from the saved hand on reload', async () => {
  const store = new Map(),
    db = journalDB(true),
    ui = app(store, db)
  await ui.send('fold:2')
  await flush()
  assert.equal(db.rows.size, 0)
  assert.match(ui.warning(), /決策紀錄/)
  const recovered = journalDB(),
    reloaded = app(store, recovered)
  await flush()
  assert.equal(recovered.writes(), 1)
  assert.equal(reloaded.warning(), '')
  assert.deepEqual([...recovered.rows.values()][0], (await reloaded.download())[0].journal)
})
test('a full journal retains existing summaries beyond 500 and backfills available replays', async () => {
  const store = new Map(),
    db = journalDB(),
    ui = app(store, db)
  for (let i = 0; i < 500; i++) {
    const id = [i, 1, 1, i + 1]
    db.rows.set(JSON.stringify(id), { id })
  }
  await ui.send('fold:0')
  await ui.send('fold:1')
  await flush()
  app(store, db)
  await flush()
  assert.equal(db.writes(), 2)
  assert.equal(db.rows.size, 502)
  assert.equal(db.replays.size, 2)
  assert.deepEqual([...db.rows.values()][0].id, [0, 1, 1, 1])
  assert.deepEqual(
    [...db.rows.values()].slice(-2).map((r) => r.table),
    [1, 2],
  )
})

test('five tables recover 1,200 interrupted writes past the recent 500, preserving every public decision once', async () => {
  const sample = app()
  for (let i = 0; i < 5; i++) await sample.send('fold:' + i)
  const source = sample.game().records.reverse()
  const store = new Map(), db = journalDB(true), ui = app(store, db)
  const { started, tables } = ui.game()
  const hands = Array.from({ length: 1200 }, (_, i) => ({
    ...source[i % 5], num: 1 + Math.floor(i / 5),
  }))
  for (let i = 0; i < hands.length; i += 100) {
    ui.archiveBatch(hands.slice(i, i + 100), started + i + 1)
    await flush()
  }
  assert.equal(db.rows.size, 0)
  assert.equal(db.replays.size, 0)
  assert.match(ui.warning(), /1200/)
  assert.equal(ui.warnsOnClose(), false)
  const saved = ui.game()
  assert.deepEqual(saved.tables, tables)
  assert.equal(saved.records.length, 500)
  assert.equal(saved.pendingArchive.length, 700)
  const pending = await ui.download('exportPending')
  assert.equal(pending.length, 1200)
  assert.deepEqual(await ui.download(), pending.slice(0, 500))
  assert.doesNotMatch(JSON.stringify(pending), /"(deck|hole|p|account|token|hand)"/)
  for (const [index, row] of pending.entries()) {
    const hand = hands[1199 - index]
    assert.deepEqual(row.journal.id, [started + 1200 - index, started, hand.id + 1, hand.num])
    assert.deepEqual(row.hero, hand.p[0].hole)
    assert.equal(row.journal.actions.length, hand.log.length)
    assert.deepEqual(row.journal.actions.map(a => a.action), hand.log.map(a => a.action))
    assert.deepEqual(row.decisions, [{
      index: hand.scriptedCount, at: hand.log[hand.scriptedCount].at, hinted: false,
    }])
    // Folded opponents' cards and the unused deck must not leave the device.
    const visible = [...hand.p[0].hole, ...hand.board,
      ...(hand.show ? hand.p.filter(p => !p.fold).flatMap(p => p.hole) : [])]
    const cards = JSON.stringify(row).match(/"[2-9TJQKA][cdhs]"/g) || []
    assert.deepEqual(cards.map(c => JSON.parse(c)).sort(), visible.sort())
  }

  const reopened = app(store, db)
  await flush()
  assert.deepEqual(await reopened.download('exportPending'), pending)
  db.setAborted(false)
  await Promise.all([reopened.send('retryJournal'), reopened.send('retryJournal')])
  await flush()
  assert.equal(reopened.warning(), '')
  assert.equal(reopened.game().pendingArchive?.length ?? 0, 0)
  assert.equal(reopened.game().records.length, 500)
  assert.equal(db.writes(), 1200)
  assert.equal(db.replays.size, 1200)
  const restored = app(store, db)
  await restored.send('nav:history')
  await restored.send('library:all')
  assert.equal(db.writes(), 1200)
  assert.deepEqual(await restored.download('exportArchive'), pending)
})

test('interrupted catch-up preserves a hand arriving mid-write and retries only unconfirmed hands', async () => {
  const seed = app()
  await seed.send('fold:0')
  const sample = seed.game().records[0]
  const db = journalDB(), store = new Map(), ui = app(store, db)
  const start = ui.game().started
  const open = db.open
  let transactions = 0
  db.open = (...args) => {
    db.setAborted(++transactions > 1)
    return open(...args)
  }
  ui.archiveBatch(Array.from({ length: 600 }, (_, i) => ({ ...sample, num: i + 1 })), start)
  // Enqueue another hand before the first asynchronous transaction settles.
  ui.archiveBatch([{ ...sample, num: 601 }], start + 600)
  await flush()
  assert.ok(db.rows.size > 0 && db.rows.size < 600)
  assert.equal(db.rows.size, db.replays.size)
  const pending = await ui.download('exportPending')
  assert.equal(pending[0].number, 601)
  assert.equal(pending.length + db.rows.size, 601)
  assert.ok(pending.every(r => !db.rows.has(JSON.stringify(r.journal.id))))
  db.open = open
  db.setAborted(false)
  const restored = app(store, db)
  await restored.send('nav:history')
  await restored.send('library:all')
  assert.equal(db.writes(), 601)
  assert.equal(db.replays.size, 601)
  const complete = await restored.download('exportArchive')
  assert.deepEqual(complete.map(r => r.number), Array.from({ length: 601 }, (_, i) => 601 - i))
  assert.deepEqual(complete.slice(0, pending.length), pending)
})

test('quota failure keeps the overflowing hand exportable in memory and protects the last good save', async () => {
  let full = false
  const store = new class extends Map {
    set(key, value) {
      if (full) throw new Error('QuotaExceededError')
      return super.set(key, value)
    }
  }()
  const db = journalDB(true), ui = app(store, db)
  await ui.send('fold:0')
  await flush()
  const { started, records: [example] } = ui.game()
  const batch = Array.from({ length: 499 }, (_, i) => ({ ...example, num: i + 2 }))
  ui.archiveBatch(batch, started + 1000)
  await flush()
  const good = store.get('riverlab2')
  full = true
  ui.archiveBatch([{ ...example, num: 501 }], started + 1500)
  await flush()
  assert.equal(store.get('riverlab2'), good)
  assert.match(ui.warning(), /只保留在本分頁/)
  assert.equal(ui.warnsOnClose(), true)
  const pending = await ui.download('exportPending')
  assert.deepEqual(pending.map(r => r.number), Array.from({ length: 501 }, (_, i) => 501 - i))
  assert.doesNotMatch(JSON.stringify(pending), /"(deck|hole|p|account|token)"/)
  full = false
  db.setAborted(false)
  await ui.send('retryJournal')
  await flush()
  assert.equal(ui.warning(), '')
  assert.equal(ui.warnsOnClose(), false)
  assert.equal(db.writes(), 501)
  assert.equal(ui.game().records[0].num, 501)
  assert.equal(ui.game().records.length, 500)
  const restored = app(store, db)
  await restored.send('nav:history')
  await restored.send('library:all')
  assert.deepEqual(await restored.download('exportArchive'), pending)
})

test('a full local snapshot does not block the separate journal or duplicate an archived hand on retry', async () => {
  const store = new Map(), db = journalDB(), ui = app(store, db)
  const snapshot = store.get('riverlab2')
  store.set = () => { throw Error('QuotaExceededError') }
  await ui.send('fold:4')
  await flush()
  assert.equal(store.get('riverlab2'), snapshot)
  assert.match(ui.warning(), /寫入失敗/)
  assert.equal(db.writes(), 1)
  assert.equal(db.replays.size, 1)
  const hand = (await ui.download())[0]
  assert.deepEqual([...db.rows.values()][0], hand.journal)
  delete store.set
  await ui.send('select:4')
  await flush()
  assert.equal(ui.game().records.length, 1)
  assert.equal(ui.warning(), '')
  assert.equal(db.writes(), 1)
})

test('a corrupted overflow queue preserves the original and cannot inject replay rows from a fallback', async () => {
  const store = new Map(), first = app(store)
  await first.send('fold:1')
  await flush()
  const last = first.game()
  store.set('riverlab2-previous', JSON.stringify(last))
  for (const pendingArchive of [true, [{}], [last.tables[0]]]) {
    const bad = JSON.stringify({ ...last, pendingArchive })
    store.set('riverlab2', bad)
    const db = journalDB(), ui = app(store, db)
    await ui.send('fold:0')
    await ui.send('retryJournal')
    await flush()
    assert.equal(store.get('riverlab2'), bad)
    assert.match(ui.warning(), /上次備份/)
    assert.equal(db.writes(), 0)
    assert.equal(db.replays.size, 0)
  }
})

function drillDB(abort = false) {
  const general = journalDB(), river = [], pushes = [], turns = [], flops = [], blind = []
  // Directly seeded fixtures have numeric keys in insertion order. Explicit
  // IndexedDB string keys sort after all numbers, independent of write time.
  const keys = new WeakMap()
  const keyOf = (row, i) => keys.get(row) ?? i + 1
  const compare = (a, b) => typeof a !== typeof b ? (typeof a === 'number' ? -1 : 1)
    : a === b ? 0 : a < b ? -1 : 1
  let failPut = false
  const imports = [], weights = [], extras=[], prices=[], mixQuiz=[]
  const presets=[],counter=[],bounds=[],streetQuiz=[]
  const journals = { 'riverlab-street-quiz':streetQuiz, 'riverlab-river-boundary':bounds, 'riverlab-river-presets':presets, 'riverlab-river-counter':counter, 'riverlab-mix-quiz':mixQuiz, 'riverlab-route-practice':extras, 'riverlab-prices':prices, 'riverlab-weight': weights, 'riverlab-imports': imports, 'riverlab-drill': river, 'riverlab-push': pushes, 'riverlab-turn': turns, 'riverlab-flop': flops, 'riverlab-blind': blind }
  return {
    entries: river, presets, counter, bounds, streetQuiz, mixQuiz, pushes, turns, flops, blind, imports, weights, extras, prices, replays: general.replays,
    failImport(value) { failPut = value },
    setAbort(value) { abort = value },
    open(name, version) {
      const entries = journals[name]
      if (!entries) return general.open(name, version)
      assert.equal(version, 1)
      let cancelled = false, staged, batch, serial = 0
      const tx = {
        abort() { cancelled = true },
        objectStore() {
          return {
            get(key) {
              assert.equal(key, 'state')
              const op = { result: structuredClone(imports[0]) }
              queueMicrotask(() => op.onsuccess())
              return op
            },
            put(value, key) {
              assert.equal(key, 'state')
              staged = structuredClone(value)
              if (failPut) cancelled = true
            },
            getAllKeys() {
              batch = new Map(entries.map((r,i) => [i+1, r]))
              return { result: [...batch.keys()] }
            },
            delete(key) { batch.delete(key) },
            getAll() {
              const ordered = entries.map((r, i) => ({ r, key: keyOf(r, i) }))
                .sort((a, b) => compare(a.key, b.key))
              const op = { result: structuredClone(ordered.map(x => x.r)) }
              if (batch) queueMicrotask(() => op.onsuccess())
              return op
            },
            add(r, key) {
              if (batch) {
                if (failPut) cancelled = true
                batch.set(entries.length + (++serial), structuredClone(r))
                return
              }
              if (key !== undefined && entries.some((row, i) => keyOf(row, i) === key))
                throw new DOMException('Key already exists', 'ConstraintError')
              if (!abort) {
                const row = structuredClone(r)
                if (key !== undefined) keys.set(row, key)
                entries.push(row)
              }
              return { result: key ?? entries.length }
            },
          }
        },
      }
      const request = {
        result: {
          close() {},
          transaction() {
            return tx
          },
        },
      }
      queueMicrotask(() => {
        request.onsuccess()
        queueMicrotask(() => {
          if (abort || cancelled) return tx.onabort()
          if (batch) entries.splice(0, entries.length, ...batch.values())
          if (staged) imports[0] = staged
          tx.oncomplete?.()
        })
      })
      return request
    },
  }
}
test('continuous GTO: grade once, reload beyond 500, filter, retry, export, isolate tables', async () => {
  const db = drillDB(),
    store = new Map()
  let ui = app(store, db)
  const before = ui.game()
  await ui.send('nav:drill')
  await ui.send('dr.mode:call')
  assert.match(ui.html(), /BB 防守/)
  assert.doesNotMatch(ui.html(), /所選動作頻率/)
  await Promise.all([ui.send('dr.answer:1'), ui.send('dr.answer:0')])
  assert.match(ui.html(), /所選動作頻率/)
  assert.equal(db.entries.length, 1)
  await ui.send('dr.next')
  await ui.send('dr.mode:bet')
  await ui.send('dr.answer:0')
  assert.equal(db.entries.length, 2)
  for (let n = 0; n < 499; n++) db.entries.push(structuredClone(db.entries[1]))
  ui = app(store, db)
  await ui.send('nav:drill')
  await ui.send('dr.history')
  assert.match(ui.html(), /501/)
  await ui.send('dr.filter:call')
  assert.match(ui.html(), /跟注 · 1 手/)
  await ui.send('dr.open:500')
  await ui.send('dr.retry')
  await ui.send('dr.answer:0')
  assert.equal(db.entries.length, 502)
  assert.deepEqual(db.entries[501].q, db.entries[0].q)
  assert.equal(db.entries[501].retry, true)
  await ui.send('dr.history')
  await ui.send('dr.sample:retry')
  assert.match(ui.html(), /跟注 · 1 手/)
  assert.match(ui.html(), /各下注尺度的偏離/)
  await ui.send('dr.filter:bet')
  assert.match(ui.html(), /沒有符合的手牌/)
  await ui.send('dr.sample:first')
  assert.match(ui.html(), /全下 · 500 手/)
  const rows = await ui.drillDownload()
  assert.equal(rows.length, 502)
  assert.equal(rows[0].choice, 0)
  assert.equal(rows[501].choice, 1)
  assert.deepEqual(ui.game(), before)
})
test('continuous GTO: transaction failure warns and leaves export available', async () => {
  const ui = app(new Map(), drillDB(true))
  await ui.send('nav:drill')
  await ui.send('dr.answer:1')
  assert.match(ui.html(), /class="drFeedback"><p role="alert"[^>]*>寫入失敗/)
  assert.equal((await ui.drillDownload()).length, 1)
})
test('weakness mode deals new matching spots after reload and counts attempts as fresh', async () => {
  const db = drillDB(),
    store = new Map()
  const D = require('../drill')
  const q = D.deal('call', Math.random, 0.75)
  db.entries.push({ ...D.grade(q, 0), loss: 2, retry: false })
  const ui = app(store, db)
  await ui.send('nav:drill')
  await ui.send('dr.mode:focus')
  assert.match(ui.html(), /BB 防守 · 75% 底池/)
  assert.match(ui.html(), /樣本少/)
  await ui.send('dr.answer:1')
  await ui.send('dr.next')
  await ui.send('dr.answer:0')
  for (const r of db.entries.slice(1)) {
    assert.equal(r.mode, 'focus')
    assert.equal(r.retry, false)
    assert.equal(r.q.role, 'call')
    assert.equal(r.q.bet, r.q.pot * 0.75)
    assert.notDeepEqual(q.board, r.q.board)
  }
  assert.equal(db.entries.length, 3)
})

test('progress: blind delayed test persists and manual retries leave the queue untouched', async () => {
  const db = drillDB(), store = new Map()
  const D = require('../drill')
  const q = D.deal('bet')
  const miss = { ...D.grade(q, 0), loss: 1, at: Date.now() - 2 * 86400000 }
  db.entries.push(miss, { ...miss, retry: true, loss: 0, at: Date.now() })
  const ui = app(store, db)
  await ui.send('nav:drill')
  await ui.send('dr.progress')
  assert.match(ui.html(), /複習 1 手/)
  await ui.send('dr.period:30')
  assert.match(ui.html(), /近 30 天/)
  await ui.send('dr.ratio:1.5')
  await ui.send('dr.due')
  assert.match(ui.html(), /間隔複習/)
  assert.doesNotMatch(ui.html(), /所選動作頻率/)
  await ui.send('dr.answer:1')
  assert.equal(db.entries.length, 3)
  const r = db.entries.at(-1)
  assert.equal(r.retry, true)
  assert.ok(r.reviewKey)
  assert.notDeepEqual(r.q.board, q.board)
  assert.deepEqual(D.analyze(r.q), D.analyze(q))
  await ui.send('dr.next')
  assert.match(ui.html(), /下次複習/)
  const ui2 = app(store, db)
  await ui2.send('nav:drill')
  await ui2.send('dr.progress')
  assert.match(ui2.html(), /下次複習/)
  await ui2.send('dr.due')
  assert.doesNotMatch(ui2.html(), /dr.answer:/)
  await ui2.send('dr.history')
  assert.match(ui2.html(), /間隔複習/)
  assert.equal((await ui2.drillDownload())[0].reviewKey, r.reviewKey)
})

test('trend navigation preserves an unfinished hand and distinguishes empty dates from zero loss', async () => {
  const db = drillDB()
  const D = require('../drill')
  db.entries.push({ ...D.grade(D.deal('call'), 0), at: Date.now() - 3 * 86400000, loss: 1 })
  const ui = app(new Map(), db)
  await ui.send('nav:drill')
  const original = ui.html()
  await ui.send('dr.progress')
  assert.equal((ui.html().match(/class="[^"]*picked/g) || []).length, 1)
  await ui.send('dr.period:30')
  assert.equal((ui.html().match(/data-do="dr.day:/g) || []).length, 32)
  await ui.send('dr.day:29')
  assert.match(ui.html(), /aria-live="polite">[^<]*當天未練習/)
  assert.match(ui.html(), /aria-label="後一天" disabled/)
  await ui.send('dr.due')
  await ui.send('dr.progress')
  await ui.send('dr.train')
  assert.equal(ui.html(), original)
  assert.equal(db.entries.length, 1)
})

test('target training: eight selectable spots, no answer leakage, fixed new deals and export', async () => {
  const db = drillDB(), store = new Map(), ui = app(store, db)
  const game = ui.game()
  await ui.send('nav:drill')
  await ui.send('dr.progress')
  const empty = ui.html()
  assert.equal((empty.match(/data-do="dr.target:/g) || []).length, 8)
  for (const key of ['dr.target:call-2', 'dr.target:bet', 'dr.target:mix-1', 'dr.mode:target']) {
    await ui.send(key)
    assert.equal(ui.html(), empty)
  }
  await ui.send('dr.ratio:0.75')
  assert.equal((ui.html().match(/data-do="dr.target:/g) || []).length, 2)
  await ui.send('dr.target:call-0.75')
  const before = ui.html()
  assert.match(before, /連練 · BB 防守 · 75% 底池/)
  assert.doesNotMatch(before, /所選動作頻率/)
  await ui.send('dr.scenes')
  await ui.send('dr.target:call-0.75')
  assert.equal(ui.html(), before)
  await ui.send('dr.answer:1')
  await ui.send('dr.next')
  await ui.send('dr.answer:0')
  assert.equal(db.entries.length, 2)
  for (const r of db.entries) {
    assert.equal(r.mode, 'target')
    assert.equal(r.retry, false)
    assert.equal(r.q.role, 'call')
    assert.equal(r.q.bet / r.q.pot, 0.75)
  }
  assert.notDeepEqual(db.entries[0].q, db.entries[1].q)
  await ui.send('dr.scenes')
  assert.match(ui.html(), /本期 · 2 手/)
  assert.match(ui.html(), /前期 · 0 手<\/small>\s*<strong>—/)
  await ui.send('dr.pick')
  assert.equal((ui.html().match(/data-do="dr.target:/g) || []).length, 8)
  assert.doesNotMatch(ui.html(), /class="drTrend"/)
  await ui.send('dr.target:bet-0.75')
  assert.match(ui.html(), /data-do="dr.pick"[^>]*>回到比較/)
  await ui.send('dr.answer:0')
  assert.equal(db.entries.at(-1).q.role, 'bet')
  await ui.send('dr.mode:mix')
  assert.doesNotMatch(ui.html(), /連練 ·/)
  assert.deepEqual(ui.game(), game)
  const reload = app(store, db)
  await reload.send('nav:drill')
  await reload.send('dr.progress')
  assert.match(reload.html(), /本期 · 2 手/)
  assert.match(reload.html(), /本期 · 1 手/)
  assert.deepEqual(await reload.drillDownload(), db.entries.slice().reverse())
})

test('target training survives a delayed review and reports the first review separately', async () => {
  const db = drillDB(), D = require('../drill')
  const q = D.deal('bet', Math.random, 1.5)
  const miss = { ...D.grade(q, 0), loss: 1, at: Date.now() - 10 * 86400000 }
  db.entries.push(miss)
  const ui = app(new Map(), db)
  await ui.send('nav:drill')
  await ui.send('dr.progress')
  assert.match(ui.html(), /已到期 1 手/)
  await ui.send('dr.target:call-0.5')
  const board = ui.html().split('class="drFelt"')[1].split('class="drMoves"')[0]
  await ui.send('dr.scenes')
  await ui.send('dr.due')
  assert.doesNotMatch(ui.html(), /連練 ·/)
  const [a, b] = miss.ev
  await ui.send('dr.answer:' + (a >= b ? 0 : 1))
  await ui.send('dr.next')
  assert.match(ui.html(), /初次複習通過 <b>1 \/ 1/)
  assert.match(ui.html(), /前期 · 1 手/)
  await ui.send('dr.train')
  assert.ok(ui.html().includes(board))
  await ui.send('dr.answer:0')
  assert.equal(db.entries.at(-1).mode, 'target')
  assert.equal(db.entries.at(-1).q.role, 'call')
  assert.equal(db.entries.at(-1).q.bet / db.entries.at(-1).q.pot, 0.5)
})

test('offline build embeds exactly the tested scripts and styles without external assets', () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'riverlab-build-'))
  try {
    const html = read('index.html')
    const scripts = Array.from(html.matchAll(/<script src="([^"?]+)/g), (m) => m[1])
    for (const f of ['index.html', 'style.css', 'build.js', ...scripts]) {
      fs.writeFileSync(path.join(dir, f), read(f))
    }
    require('node:child_process').execFileSync(process.execPath, ['build.js'], { cwd: dir })
    const result = fs.readFileSync(path.join(dir, 'Riverlab.html'), 'utf8')
    assert.equal(result.includes('<script src='), false)
    assert.equal(result.includes('<style>' + read('style.css') + '</style>'), true)
    const inline = Array.from(result.matchAll(/<script>([\s\S]*?)<\/script>/g), (m) => m[1])
    assert.deepEqual(inline, scripts.map(read))
    for (const code of inline) new vm.Script(code)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('auto deal replaces one timer on speed changes and stops on navigation', async () => {
  const timers = new Map(),
    db = drillDB(),
    ui = app(new Map(), db, timers)
  await ui.send('nav:drill')
  assert.doesNotMatch(ui.html(), /data-do="dr.speed:/)
  await ui.send('dr.auto')
  assert.deepEqual(
    Array.from(ui.html().matchAll(/data-do="dr.speed:(\d+)"/g), (m) => +m[1]),
    [1, 3, 5],
  )
  const saving = ui.send('dr.answer:0')
  assert.equal(timers.size, 0)
  await saving
  assert.deepEqual([...timers.values()], [3000])
  for (const seconds of [1, 3, 5]) {
    await ui.send('dr.speed:' + seconds)
    assert.deepEqual([...timers.values()], [seconds * 1000])
    assert.match(ui.html(), new RegExp('data-do="dr.speed:' + seconds + '"[^>]*aria-pressed="true"'))
  }
  const [next] = timers.keys()
  await ui.send('dr.speed:2')
  assert.deepEqual([...timers], [[next, 5000]])
  timers.delete(next)
  await next()
  assert.match(ui.html(), /data-do="dr.answer:0"/)
  assert.equal(timers.size, 0)
  assert.equal(db.entries.length, 1)
  await ui.send('dr.answer:1')
  assert.deepEqual([...timers.values()], [5000])
  await ui.send('dr.next')
  assert.equal(timers.size, 0)
  await ui.send('dr.answer:0')
  assert.equal(timers.size, 1)
  await ui.send('dr.progress')
  assert.equal(timers.size, 0)
  await ui.send('dr.train')
  assert.equal(timers.size, 0)
  await ui.send('dr.auto')
  assert.equal(timers.size, 1)
  await ui.send('dr.auto')
  assert.equal(timers.size, 0)
  await ui.send('dr.auto')
  assert.equal(timers.size, 1)
  ui.visibility(true)
  ui.visibility(false)
  assert.equal(timers.size, 0)
  assert.match(ui.html(), /所選動作頻率/)
  await ui.send('dr.auto')
  assert.equal(timers.size, 1)
  await ui.send('nav:play')
  assert.equal(timers.size, 0)
})

test('scenario archive combines role, size, loss and retry across pages without narrowing full export', async () => {
  const db = drillDB(), D = require('../drill')
  const row = (role, size, loss = 1, retry = false) => ({
    ...D.grade(D.deal(role, Math.random, size), 1), loss, retry,
  })
  const missed = Array.from({ length: 13 }, () => row('call', 0.75))
  const retry = row('call', 0.75, 1, true)
  db.entries.push(...missed, row('call', 0.75, 0), retry, row('bet', 0.75), row('call', 1))
  const ui = app(new Map(), db)
  await ui.send('nav:drill')
  await ui.send('dr.pick')
  assert.match(ui.html(), /dr.archive:call-0.75/)
  await ui.send('dr.archive:call-0.75')
  assert.match(ui.html(), /匯出篩選 15 手/)
  await ui.send('dr.filter:loss')
  await ui.send('dr.sample:first')
  assert.match(ui.html(), /匯出篩選 13 手/)
  await ui.send('dr.more')
  assert.equal((ui.html().match(/data-do="dr.open:/g) || []).length, 1)
  assert.deepEqual(await ui.drillDownload(true), missed.slice().reverse())
  await ui.send('dr.open:0')
  assert.match(ui.html(), /重練這手/)
  await ui.send('dr.back')
  assert.match(ui.html(), /2 \/ 2/)
  await ui.send('dr.sample:retry')
  assert.deepEqual(await ui.drillDownload(true), [retry])
  await ui.send('dr.size:1')
  assert.match(ui.html(), /沒有符合的手牌/)
  assert.match(ui.html(), /data-do="dr.exportSet"[^>]*disabled/)
  assert.deepEqual(await ui.drillDownload(), db.entries.slice().reverse())
})

test('delayed reviews and failed writes leave feedback on screen without a timer', async () => {
  const D = require('../drill'),
    timers = new Map(),
    db = drillDB()
  db.entries.push({ ...D.grade(D.deal('bet'), 0), loss: 1, at: Date.now() - 2 * 86400000 })
  const ui = app(new Map(), db, timers)
  await ui.send('nav:drill')
  await ui.send('dr.auto')
  await ui.send('dr.progress')
  await ui.send('dr.due')
  await ui.send('dr.answer:0')
  assert.equal(db.entries.at(-1).mode, 'delayed')
  assert.equal(timers.size, 0)
  await ui.send('dr.auto')
  await ui.send('dr.speed:1')
  assert.equal(timers.size, 0)
  assert.doesNotMatch(ui.html(), /data-do="dr.auto"/)
  assert.match(ui.html(), /所選動作頻率/)

  const failed = app(new Map(), drillDB(true), timers)
  await failed.send('nav:drill')
  await failed.send('dr.auto')
  await failed.send('dr.speed:1')
  await failed.send('dr.answer:0')
  assert.equal(timers.size, 0)
  assert.match(failed.html(), /寫入失敗/)
  assert.match(failed.html(), /所選動作頻率/)
})

test('general journal marks only real player decisions unscored in storage and export', async () => {
  const db = journalDB(),
    store = new Map(),
    ui = app(store, db)
  await ui.send('fold:0')
  await ui.send('fold:1')
  await ui.send('record:1')
  await ui.send('retry:9')
  await ui.send('fold:0')
  await flush()
  const exported = await ui.download()
  assert.equal(db.rows.size, 3)
  assert.equal(exported.length, 3)
  const sources = new Set()
  for (const { journal } of exported) {
    assert.deepEqual(journal, db.rows.get(JSON.stringify(journal.id)))
    assert.equal(journal.actions.filter((a) => a.source === 'player').length, 1)
    for (const action of journal.actions) {
      sources.add(action.source)
      if (action.source === 'player') {
        assert.deepEqual(action.gto, {
          status: 'unscored',
          reason: 'no_matching_benchmark',
          model: null,
          frequency: null,
          lossBB: null,
        })
      } else assert.equal(Object.hasOwn(action, 'gto'), false)
    }
  }
  assert.deepEqual(sources, new Set(['preset', 'bot', 'history', 'player']))

  // Old journal entries have no GTO fields. Reload must preserve them without duplicate writes.
  const legacy = db.rows.values().next().value
  for (const a of legacy.actions) delete a.gto
  const original = structuredClone(legacy)
  const restored = app(store, db)
  await flush()
  assert.equal(db.writes(), 3)
  assert.deepEqual(db.rows.get(JSON.stringify(legacy.id)), original)
  assert.deepEqual(await restored.download(), exported)
})

test('GTO decision samples exclude scripted moves, bots and replay prefixes in each scope', async () => {
  const ui = app()
  await ui.send('fold:0')
  await ui.send('nav:stats')
  assert.match(ui.html(), /這組還沒有完成的手牌/)
  assert.doesNotMatch(ui.html(), /GTO 未評分 · [1-9]/)
  await ui.send('scope:preset')
  assert.match(ui.html(), /GTO 未評分 · 1 次決策/)
  assert.match(ui.html(), /翻牌前親自決策的 0 手/)
  assert.match(ui.html(), /VPIP 入池率<b>—/)
  assert.match(ui.html(), /PFR 加注率<b>—/)
  await ui.send('nav:play')
  await ui.send('fold:1')
  await ui.send('nav:stats')
  assert.match(ui.html(), /翻牌前親自決策的 1 手/)
  assert.match(ui.html(), /VPIP 入池率<b>0.0%/)
  await ui.send('record:1')
  await ui.send('retry:9')
  await ui.send('fold:0')
  await ui.send('nav:stats')
  await ui.send('scope:retry')
  assert.match(ui.html(), /GTO 未評分 · 1 次決策/)
  await ui.send('scope:preset')
  assert.match(ui.html(), /GTO 未評分 · 2 次決策/)
  await ui.send('scope:all')
  assert.match(ui.html(), /GTO 未評分 · 3 次決策/)
})

test('street mix splits checks from calls and counts multiple decisions per street', async () => {
  const store = new Map(), ui = app(store)
  await ui.send('fold:0')
  const state = ui.game(), t = state.records[0]
  t.exercise = false
  t.scriptedCount = 0
  const action = (s, action, amount) => ({ i: 0, s, action, amount, at: Date.now() })
  t.log = [
    action(0, 'raise', 3), action(0, 'call', 6),
    action(1, 'call', 0), action(1, 'fold', 0),
  ]
  store.set('riverlab2', JSON.stringify(state))
  const restored = app(store)
  await restored.send('nav:stats')
  const html = restored.html()
  assert.match(html, /GTO 未評分 · 4 次決策/)
  assert.match(html, /翻牌前親自決策的 1 手/)
  assert.match(html, /VPIP 入池率<b>100.0%/)
  assert.match(html, /PFR 加注率<b>100.0%/)
  const table = html.match(/<tbody>(.*?)<\/tbody>/s)[1]
  const rates = [...table.matchAll(/<td>([\d.%—]+)/g)].map(m => m[1])
  assert.deepEqual(rates.slice(0, 8), ['0.0%', '0.0%', '50.0%', '50.0%', '50.0%', '50.0%', '0.0%', '0.0%'])
  assert.deepEqual(rates.slice(8), Array(8).fill('—'))
})

test('general archive: migrate 500, resume, page, filter, retry and export all public actions', async () => {
  const store = new Map(), db = journalDB()
  const first = app(store)
  await first.send('fold:0')
  const saved = first.game()
  saved.records = Array.from({ length: 500 }, (_, i) => ({
    ...saved.records[0], num: 501 - i, completedAt: 5000 - i,
  }))
  store.set('riverlab2', JSON.stringify(saved))
  const ui = app(store, db)
  await flush()
  assert.equal(db.replays.size, 500)
  await ui.send('fold:1')
  await ui.send('nav:history')
  await ui.send('library:all')
  assert.equal(db.replays.size, 501)
  assert.equal(ui.game().records.length, 500)
  assert.match(ui.html(), /1–25 \/ 501 手/)
  assert.equal(ui.html().match(/class="entry"/g).length, 25)
  const restored = app(store, db)
  await restored.send('nav:history')
  await restored.send('library:all')
  await restored.send('handPage:500')
  assert.match(restored.html(), /501–501 \/ 501 手/)
  assert.match(restored.html(), /#2</)
  const all = await restored.download('exportArchive')
  assert.equal(all.length, 501)
  assert.equal(new Set(all.map(r => JSON.stringify(r.journal.id))).size, 501)
  assert.equal(all[500].number, 2)
  assert.equal(all[500].journal.actions.length, saved.records[0].log.length)
  assert.doesNotMatch(JSON.stringify(all), /"(deck|hole|p|account|token)"/)
  assert.equal((await restored.download()).length, 500)
  await restored.send('library:random')
  assert.match(restored.html(), /0–0 \/ 0 手/)
  await restored.send('library:' + all[500].position)
  const position = await restored.download('exportArchive')
  assert.deepEqual(position, all.filter(r => r.position === all[500].position))
  await restored.send('library:exercise')
  await restored.send('handPage:500')
  await restored.send('archived:0')
  await restored.send('frame:0')
  await restored.send('retry:9')
  assert.equal(restored.game().tables[0].replay, true)
  assert.deepEqual(restored.game().tables[0].p[0].hole, all[500].hero)
})

test('archive read failure leaves recent export and bookmark pagination usable', async () => {
  const ui = app(new Map(), journalDB(true))
  await ui.send('fold:0')
  await ui.send('nav:history')
  await ui.send('library:all')
  assert.match(ui.html(), /無法開啟完整紀錄/)
  await ui.send('recent')
  await ui.send('mark:0')
  await ui.send('filter')
  assert.match(ui.html(), /1–1 \/ 1 手/)
  assert.equal((await ui.download()).length, 1)
})

test('combined archive filters use inclusive local days, page matching hands and export the whole selection', async () => {
  const store = new Map(), first = app(store)
  await first.send('fold:0')
  const state = first.game(), sample = state.records[0]
  // The spring-forward day is shorter than 24 h in America/New_York.
  const start = +new Date(2027, 2, 14), end = +new Date(2027, 2, 15)
  const day = '2027-03-14'
  const matches = Array.from({ length: 28 }, (_, i) => ({
    ...sample, num: i + 1, completedAt: i === 27 ? end - 1 : start + i,
  }))
  const excluded = [
    { completedAt: start - 1 }, { completedAt: end }, { completedAt: null },
    { depth: 50 }, { btn: 4 }, { replay: true, sourceStep: sample.scriptedCount },
    { log: sample.log.slice(0, sample.scriptedCount) },
  ]
  state.records = matches.concat(excluded.map((change, i) => ({
    ...sample, num: 100 + i, completedAt: start + 100 + i, ...change,
  })))
  store.set('riverlab2', JSON.stringify(state))
  const ui = app(store)
  await ui.send('nav:history')
  await ui.send('library:all')
  assert.match(ui.html(), /1–25 \/ 35 手/)
  const criteria = { source: 'exercise', position: 'BTN', depth: 100, street: 1, from: day, to: day }
  ui.archiveFields(criteria)
  await ui.send('archiveApply')
  assert.match(ui.html(), /1–25 \/ 28 手/)
  assert.match(ui.html(), /#28</)
  await ui.send('archiveAnalyze')
  assert.match(ui.html(), /翻牌 · 28 手 · 28 次決策/)
  assert.match(ui.html(), /100\.0%<small>28 次/)
  await ui.send('handPage:25')
  assert.match(ui.html(), /26–28 \/ 28 手/)
  assert.match(ui.html(), /翻牌 · 28 手 · 28 次決策/)
  assert.equal(ui.html().match(/class="entry"/g).length, 3)
  assert.match(ui.html(), /#1</)
  const exported = await ui.download('exportArchive')
  assert.deepEqual(exported.map(r => r.number), matches.map(r => r.num).reverse())
  assert.ok(exported.every(r => r.journal.id[1] === state.started))
  assert.doesNotMatch(JSON.stringify(exported), /"(deck|hole|p|token|account)"/)
  assert.equal((await ui.queryArchive({ from: day })).total, 33)
  assert.equal((await ui.queryArchive({ to: day })).total, 33)
  await ui.send('library:all')
  assert.match(ui.html(), /1–25 \/ 35 手/)
})

test('archive rejects invalid dates and failed serialization without returning partial results', async () => {
  const ui = app()
  await ui.send('fold:0')
  await ui.send('fold:1')
  await ui.send('nav:history')
  await ui.send('library:all')
  const original = ui.html()
  const reversed = { from: '2027-03-15', to: '2027-03-14' }
  ui.archiveFields(reversed)
  await ui.send('archiveApply')
  assert.equal(ui.html(), original)
  await assert.rejects(ui.queryArchive(reversed), /Invalid archive date/)
  await assert.rejects(ui.queryArchive({ from: '2027-02-29' }), /Invalid archive date/)
  let visited = 0
  await assert.rejects(ui.queryArchive({}, 0, t => {
    if (++visited === 2) throw Error('serialization failed')
    return t.num
  }), /serialization failed/)
  assert.equal((await ui.queryArchive({})).total, 2)
})

test('position analysis counts only fresh actions on the chosen street, including preflop index zero', async () => {
  const store = new Map(), first = app(store)
  await first.send('fold:0')
  const state = first.game(), sample = state.records[0]
  const move = (s, action, amount, i = 0) => ({ i, s, action, amount, at: 150 })
  const raise = move(0, 'raise', 3), call = move(0, 'call', 6)
  const check = move(1, 'call', 0), fold = move(1, 'fold', 0)
  state.records = [
    { exercise: false, log: [raise, move(0, 'raise', 9, 2), call, check, fold] },
    { scriptedCount: 1, log: [raise, check] },
    { replay: true, sourceStep: 2, log: [raise, call, fold] },
    { btn: 4, exercise: false, log: [move(0, 'call', 0), move(1, 'raise', 4)] },
    { scriptedCount: 0, log: [{ ...call, at: null }] },
  ].map((change, i) => ({ ...sample, num: 10 + i, completedAt: 500 + i, ...change }))
  store.set('riverlab2', JSON.stringify(state))
  const ui = app(store)
  await flush()
  const analyze = async filters => structuredClone(await ui.queryArchive(filters, 0, undefined, true))
  const pre = await analyze({ street: 0 })
  assert.equal(pre.total, 2)
  assert.deepEqual(pre.stats.BTN, { hands: 1, counts: [0, 0, 1, 1] })
  assert.deepEqual(pre.stats.BB, { hands: 1, counts: [0, 1, 0, 0] })
  const flop = await analyze({ street: 1, position: 'BTN' })
  assert.equal(flop.total, 3)
  assert.deepEqual(flop.stats.BTN, { hands: 3, counts: [2, 2, 0, 0] })
  assert.equal((await analyze({ street: 0, source: 'retry' })).total, 0)
  const all = await analyze({ street: '', depth: '', from: '', to: '' })
  assert.equal(all.total, 5)
  assert.deepEqual(all.stats.BTN, { hands: 4, counts: [2, 2, 1, 1] })
  assert.deepEqual(all.stats.BB, { hands: 1, counts: [0, 1, 0, 1] })
})

test('10,000 archived hands keep a 25-hand page and export once in descending order', async () => {
  const db = journalDB(), ui = app(new Map(), db)
  const log = [{ i: 0, s: 0, action: 'fold', amount: 0, at: 1 }]
  for (let n = 1; n <= 10000; n++) {
    const id = [10000 + n, n % 3, 1, n]
    const hand = { id: 0, num: n, btn: 0, depth: n % 2 ? 50 : 100, completedAt: id[0], log }
    db.replays.set(JSON.stringify(id), { id, hand, source: 'random', position: 'BTN' })
  }
  const criteria = { depth: 100, street: 0 }
  const page = await ui.queryArchive(criteria, 4975, undefined, true)
  assert.equal(page.total, 5000)
  assert.equal(page.rows.length, 25)
  assert.equal(page.rows[0].num, 50)
  assert.equal(page.rows.at(-1).num, 2)
  assert.equal(page.stats.BTN.hands, 5000)
  assert.equal(page.stats.BTN.counts[0], 5000)
  const result = await ui.queryArchive({}, 0, (hand, session) => [hand.num, session])
  assert.equal(result.total, 10000)
  assert.equal(result.rows.length, 10000)
  assert.ok(result.rows.every(([num, session], i) => num === 10000 - i && session === num % 3))
})

test('archive resumes in the same tab after failed writes without skipping or duplicating buffered hands', async () => {
  const db = journalDB(), store = new Map(), ui = app(store, db)
  await ui.send('fold:0')
  await flush()
  db.setAborted(true)
  await ui.send('fold:1')
  await ui.send('fold:2')
  await flush()
  assert.match(ui.warning(), /決策紀錄/)
  assert.equal(db.replays.size, 1)
  assert.equal((await ui.download()).length, 3)
  db.setAborted(false)
  await ui.send('fold:3')
  await flush()
  assert.equal(ui.warning(), '')
  assert.equal(db.writes(), 4)
  assert.equal(db.replays.size, 4)
  const restored = app(store, db)
  await restored.send('nav:history')
  await restored.send('library:all')
  assert.equal(db.writes(), 4)
  assert.deepEqual((await restored.download('exportArchive')).map(r => r.table).sort(), [1, 2, 3, 4])
})

test('continuous retry freezes filtered first misses across pages and restores the unfinished target', async () => {
  const D = require('../drill'), db = drillDB(), ui = app(new Map(), db)
  const now = Date.now() - 3 * 86400000
  while (db.entries.length < 14) {
    const q = D.deal('bet', Math.random, 0.5)
    const miss = [D.grade(q, 0), D.grade(q, 1)].find(r => r.loss > 0)
    if (miss) db.entries.push({ ...miss, at: now + db.entries.length })
  }
  const expected = db.entries.slice().reverse()
  db.entries.push({ ...expected[0], retry: true })
  db.entries.push({ ...D.grade(D.deal('call', Math.random, 0.5), 1), loss: 1 })
  db.entries.push({ ...D.grade(D.deal('bet', Math.random, 1), 1), loss: 1 })
  db.entries.push(D.grade(expected[0].q, 1 - expected[0].choice))
  const before = D.reviews(db.entries.slice().reverse())
  await ui.send('nav:drill')
  await ui.send('dr.pick')
  await ui.send('dr.target:call-1.5')
  const felt = () => ui.html().split('class="drFelt"')[1].split('class="drMoves"')[0]
  const original = felt()
  await ui.send('dr.history')
  await ui.send('dr.filter:bet')
  await ui.send('dr.size:0.5')
  await ui.send('dr.more')
  assert.match(ui.html(), /連續重練 14 手/)
  await ui.send('dr.batch')
  for (const [i, row] of expected.entries()) {
    assert.ok(ui.html().includes('重練 ' + (i + 1) + ' / 14'))
    assert.doesNotMatch(ui.html(), /所選動作頻率|連練 · BB|data-do="dr.auto"/)
    await ui.send('dr.answer:' + (1 - row.choice))
    const saved = db.entries.at(-1)
    assert.deepEqual(saved.q, row.q)
    assert.equal(saved.retryOf, row.at)
    assert.equal(saved.mode, 'manual')
    assert.equal(saved.retry, true)
    if (i === 13) assert.match(ui.html(), /已答 14 手 · 零損失 14 手/)
    await ui.send('dr.next')
  }
  assert.equal(felt(), original)
  assert.match(ui.html(), /連練 · BB 防守 · 150%/)
  assert.deepEqual(D.reviews(db.entries.slice().reverse()), before)
  assert.equal((await ui.drillDownload())[0].retryOf, expected.at(-1).at)
  await ui.send('dr.history')
  await ui.send('dr.sample:retry')
  assert.doesNotMatch(ui.html(), /連續重練/)
})

test('leaving manual retry before answering restores the original hand without recording a decision', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const D = require('../drill')
  db.entries.push(D.grade(D.deal('call'), 0))
  await ui.send('nav:drill')
  await ui.send('dr.mode:bet')
  const original = ui.html()
  await ui.send('dr.history')
  await ui.send('dr.open:0')
  await ui.send('dr.retry')
  assert.match(ui.html(), /重練 1 \/ 1/)
  await ui.send('dr.auto')
  await ui.send('dr.mode:call')
  await ui.send('dr.train')
  assert.equal(ui.html(), original)
  assert.equal(db.entries.length, 1)
})

test('preflop and river isolate pending deals, timers, samples, filters and exports', async () => {
  const db = drillDB(), timers = new Map(), store = new Map(), ui = app(store, db, timers)
  const game = ui.game()
  await ui.send('nav:drill')
  const river = ui.html()
  await ui.send('street:push')
  await ui.send('dr.pick')
  assert.equal((ui.html().match(/data-do="dr.target:/g)||[]).length,8)
  await ui.send('dr.target:call-12')
  assert.match(ui.html(), /跟注 11 BB/)
  assert.match(ui.html(), /跟注需要 45.8%/)
  assert.match(ui.html(), /底池 <strong>13 BB/)
  assert.doesNotMatch(ui.html(), /所選動作頻率|對推牌範圍權益/)
  await ui.send('dr.auto')
  await Promise.all([ui.send('dr.answer:0'),ui.send('dr.answer:1')])
  assert.equal(db.pushes.length,1)
  assert.match(ui.html(),/對推牌範圍權益/)
  assert.equal(timers.size,1)
  await ui.send('street:river')
  assert.equal(timers.size,0)
  assert.equal(ui.html(),river)
  await ui.send('dr.answer:1')
  await ui.send('street:push')
  await ui.send('dr.next')
  await ui.send('dr.pick')
  await ui.send('dr.target:bet-5')
  assert.match(ui.html(),/全下至 5 BB/)
  assert.match(ui.html(),/剩餘 4.5 BB/)
  await ui.send('dr.answer:1')
  assert.equal(db.pushes[1].additionalBB,4.5)
  assert.equal(db.entries.length,1)
  const restored=app(store,db)
  await restored.send('street:push')
  await restored.send('dr.progress')
  assert.match(restored.html(),/近 7 天 · 2 手/)
  await restored.send('dr.ratio:12')
  assert.match(restored.html(),/近 7 天 · 1 手/)
  await restored.send('dr.archive:call-12')
  assert.deepEqual(await restored.drillDownload(true), [db.pushes[0]])
  assert.equal((await restored.drillDownload()).length,2)
  await restored.send('dr.open:1')
  await restored.send('dr.retry')
  await restored.send('dr.answer:1')
  assert.equal(db.pushes[2].retry,true)
  assert.deepEqual(db.pushes[2].q,db.pushes[0].q)
  await restored.send('street:river')
  assert.deepEqual(await restored.drillDownload(),db.entries)
  assert.deepEqual(restored.game(),game)
})

test('preflop delayed review retains exact equity after suit rotation and never enters river queue', async () => {
  const db=drillDB(), P=require('../push'), ui=app(new Map(),db)
  const q=P.deal('call',Math.random,8)
  const miss={...P.grade(q,0),at:Date.now()-2*86400000,loss:1}
  db.pushes.push(miss)
  await ui.send('street:push')
  await ui.send('dr.progress')
  assert.match(ui.html(),/已到期 1 手/)
  await ui.send('dr.due')
  await ui.send('dr.answer:1')
  const r=db.pushes[1]
  assert.deepEqual(r.ev,miss.ev)
  assert.equal(r.reviewStage,1)
  assert.notDeepEqual(r.q.btn,q.btn)
  await ui.send('street:river')
  await ui.send('dr.progress')
  assert.doesNotMatch(ui.html(),/已到期 1 手/)
})

test('legacy river grading keeps the raw ledger and excludes unreachable defense from averages', async () => {
  const db=drillDB(), D=require('../drill')
  const q=D.deal('bet')
  const old={...D.grade(q,0),loss:99}
  delete old.evaluator
  const dead=structuredClone(old)
  dead.q.role='call'
  // BTN can win every pair by checking, so the BB call is unreachable.
  dead.q.board=['Ac','Ah','Ad','As','2s']
  dead.q.btn=['KsKd','KhKc','QsQd','QhQc','JsJd','JhJc'].map(s=>s.match(/../g))
  dead.q.bb=['3s3d','3h3c','4s4d','4h4c','5s5d','5h5c'].map(s=>s.match(/../g))
  db.entries.push(old,dead)
  const ui=app(new Map(),db)
  await ui.send('nav:drill')
  const [unscored,corrected]=await ui.drillDownload()
  assert.equal(corrected.loss,D.grade(q,0).loss)
  assert.equal(corrected.at,old.at)
  assert.equal(corrected.originalGrade.loss,99)
  assert.equal(db.entries[0].loss,99)
  assert.equal(unscored.status,'unscored')
  assert.equal(unscored.loss,null)
  await ui.send('dr.history')
  await ui.send('dr.open:0')
  assert.match(ui.html(),/GTO 未評分/)
  assert.doesNotMatch(ui.html(),/重練這手/)
  await ui.send('dr.progress')
  assert.match(ui.html(),/近 7 天 · 1 手/)
})

test('push/fold storage failure pauses automation and still exports the unsaved hand', async () => {
  const timers = new Map(), db = drillDB(true), ui = app(new Map(),db,timers)
  await ui.send('street:push')
  await ui.send('dr.auto')
  await ui.send('dr.answer:1')
  assert.match(ui.html(), /寫入失敗/)
  assert.equal(timers.size,0)
  assert.equal(db.pushes.length,0)
  assert.equal((await ui.drillDownload())[0].q.model,'push-lp-1')
})

test('turn drills preserve unfinished deals and keep auto-deal, records and exports isolated by street', async () => {
  const db = drillDB(), timers = new Map(), store = new Map(), ui = app(store, db, timers)
  const before = ui.game()
  await ui.send('street:river')
  const river = ui.html()
  await ui.send('street:push')
  const push = ui.html()
  await ui.send('street:turn')
  assert.match(ui.html(), /data-do="street:turn"[^>]*aria-pressed="true"/)
  assert.match(ui.html(), /turn-lp-1/)
  await ui.send('dr.pick')
  assert.equal((ui.html().match(/data-do="dr.target:/g) || []).length, 8)
  await ui.send('dr.target:call-0.75')
  const turn = ui.html()
  const board = turn.match(/<div class="cards">([\s\S]*?)<\/div>/)[1]
  assert.equal((board.match(/class="card [shdc]"/g) || []).length, 4)
  assert.match(board, /待發河牌/)
  assert.match(turn, /跟注需要 30%/)
  assert.match(turn, /BB 防守 · 75%/)
  assert.doesNotMatch(turn, /所選動作頻率|class="drFeedback"|turnRivers|對全下範圍權益/)
  await ui.send('street:push')
  assert.equal(ui.html(), push)
  await ui.send('dr.answer:1')
  await ui.send('street:turn')
  assert.equal(ui.html(), turn)
  await ui.send('dr.auto')
  await ui.send('dr.speed:5')
  await Promise.all([ui.send('dr.answer:1'), ui.send('dr.answer:0')])
  assert.deepEqual([...timers.values()], [5000])
  assert.match(ui.html(), /所選動作頻率/)
  assert.match(ui.html(), /對全下範圍權益/)
  assert.match(ui.html(), /跟注門檻 30%/)
  assert.match(ui.html(), /哪張河牌對我有利/)
  assert.doesNotMatch(ui.html(), /NaN|Infinity/)
  assert.equal(db.turns.length, 1)
  const first = db.turns[0]
  assert.equal(first.q.model, 'turn-lp-1')
  assert.equal(first.q.board.length, 4)
  assert.equal(first.q.bet / first.q.pot, 0.75)
  assert.equal(first.choice, 1)
  assert.equal(first.action, 'call')
  assert.equal(first.mode, 'target')
  assert.ok(first.ev.every(Number.isFinite))
  assert.ok(first.gap <= first.q.pot * 1e-8)
  await ui.send('street:river')
  assert.equal(timers.size, 0)
  assert.equal(ui.html(), river)
  await ui.send('dr.answer:0')
  await ui.send('street:turn')
  await ui.send('dr.next')
  await ui.send('dr.pick')
  await ui.send('dr.target:bet-1.5')
  assert.match(ui.html(), /BTN 進攻 · 150%/)
  await ui.send('dr.answer:0')
  assert.match(ui.html(), /過牌到底權益/)
  assert.match(ui.html(), /對手棄牌率/)
  assert.equal(db.turns[1].action, 'check')
  assert.equal(timers.size, 0)
  assert.deepEqual([db.entries.length, db.pushes.length, db.turns.length], [1, 1, 2])

  const restored = app(store, db)
  await restored.send('street:turn')
  await restored.send('dr.progress')
  assert.match(restored.html(), /近 7 天 · 2 手/)
  await restored.send('dr.ratio:0.75')
  assert.match(restored.html(), /近 7 天 · 1 手/)
  await restored.send('dr.archive:call-0.75')
  assert.deepEqual(await restored.drillDownload(true), [first])
  assert.deepEqual(await restored.drillDownload(), db.turns.slice().reverse())
  await restored.send('dr.open:1')
  await restored.send('dr.retry')
  await restored.send('dr.answer:0')
  assert.deepEqual(db.turns[2].q, first.q)
  assert.equal(db.turns[2].retry, true)
  assert.equal(db.turns[2].retryOf, first.at)
  await restored.send('street:river')
  assert.deepEqual(await restored.drillDownload(), db.entries)
  await restored.send('street:push')
  assert.deepEqual(await restored.drillDownload(), db.pushes)
  assert.deepEqual(restored.game(), before)
})

test('turn review rotates suits, preserves both EVs and restores the original unplayed question', async () => {
  const T = require('../turn'), db = drillDB(), ui = app(new Map(), db)
  // Select a genuine missed action, not an invented EV loss.
  let seed = 1729, miss
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32)
  for (let i = 0; i < 12 && !miss; i++) {
    const q = T.deal('call', random, 1)
    miss = [T.grade(q, 0), T.grade(q, 1)].find(r => r.loss > 0)
  }
  assert.ok(miss)
  db.turns.push({ ...miss, at: Date.now() - 2 * 86400000 })
  await ui.send('street:turn')
  const felt = () => ui.html().split('class="drFelt"')[1].split('class="drMoves"')[0]
  const pending = felt()
  await ui.send('dr.progress')
  assert.match(ui.html(), /已到期 1 手/)
  await ui.send('dr.due')
  await ui.send('dr.answer:' + (1 - miss.choice))
  const retry = db.turns[1]
  assert.equal(retry.mode, 'delayed')
  assert.equal(retry.reviewStage, 1)
  assert.equal(retry.loss, 0)
  assert.deepEqual(retry.ev, miss.ev)
  assert.notDeepEqual(retry.q.board, miss.q.board)
  await ui.send('dr.next')
  assert.match(ui.html(), /累計通過 1 \/ 1 次/)
  assert.match(ui.html(), /近 7 天 · 1 手/)
  await ui.send('dr.train')
  assert.equal(felt(), pending)
  for (const street of ['river', 'push']) {
    await ui.send('street:' + street)
    await ui.send('dr.progress')
    assert.match(ui.html(), /目前沒有待複習手牌/)
    assert.match(ui.html(), /累計通過 0 \/ 0 次/)
  }
})

test('turn history retains unscored decisions, skips foreign models and excludes both from trends', async () => {
  const T = require('../turn'), D = require('../drill'), db = drillDB()
  const record = T.grade(T.deal('bet'), 0)
  const unscored = { ...record, status: 'unscored', freq: null, frequency: null,
    ev: null, loss: null, gap: null, deviationPP: null }
  db.turns.push(unscored, D.grade(D.deal('bet'), 0))
  const ui = app(new Map(), db)
  await ui.send('street:turn')
  await ui.send('dr.history')
  assert.deepEqual(await ui.drillDownload(), [unscored])
  assert.equal(db.turns.length, 2)
  await ui.send('dr.open:0')
  assert.match(ui.html(), /GTO 未評分/)
  assert.doesNotMatch(ui.html(), /重練這手|所選動作頻率/)
  await ui.send('dr.progress')
  assert.match(ui.html(), /近 7 天 · 0 手/)
  assert.match(ui.html(), /目前沒有待複習手牌/)
})

test('failed turn writes cancel auto-deal and keep the unsaved action available for export', async () => {
  const timers = new Map(), db = drillDB(true), ui = app(new Map(), db, timers)
  await ui.send('street:turn')
  await ui.send('dr.auto')
  await ui.send('dr.answer:1')
  assert.match(ui.html(), /寫入失敗/)
  assert.equal(timers.size, 0)
  assert.equal(db.turns.length, 0)
  const exported = await ui.drillDownload()
  assert.equal(exported.length, 1)
  assert.equal(exported[0].q.model, 'turn-lp-1')
  assert.equal(exported[0].choice, 1)
})

test('turn breakdown is opt-in, pauses automatic dealing and resets for the next decision', async () => {
  const timers = new Map(), db = drillDB(), ui = app(new Map(), db, timers)
  await ui.send('street:turn')
  await ui.send('dr.auto')
  await ui.send('dr.rivers')
  assert.doesNotMatch(ui.html(), /runoutGrid|riverToggle/)
  await ui.send('dr.answer:0')
  assert.equal(timers.size, 1)
  assert.doesNotMatch(ui.html(), /runoutGrid/)
  await ui.send('dr.rivers')
  assert.equal(timers.size, 0)
  assert.match(ui.html(), /runoutGrid/)
  assert.equal(ui.html().split('class="runoutGrid"')[1].split('</div>\n')[0].match(/<b>/g).length, 13)
  await ui.send('dr.next')
  assert.doesNotMatch(ui.html(), /runoutGrid|riverToggle/)
  await ui.send('dr.answer:1')
  assert.doesNotMatch(ui.html(), /runoutGrid/)
  assert.equal(db.turns.length, 2)
})

test('flop: hidden feedback, turn breakdown, auto pause, filtered backup and retry across reload', async () => {
  const db = drillDB(), timers = new Map(), ui = app(new Map(), db, timers)
  await ui.send('street:flop')
  await ui.send('dr.pick')
  assert.equal((ui.html().match(/data-do="dr.target:/g) || []).length, 8)
  await ui.send('dr.target:call-0.75')
  assert.match(ui.html(), /待發轉牌.*待發河牌/)
  assert.doesNotMatch(ui.html(), /drFeedback|riverToggle/)
  await ui.send('dr.auto')
  await ui.send('dr.answer:1')
  assert.equal(timers.size, 1)
  assert.match(ui.html(), /哪張轉牌對我有利/)
  await ui.send('dr.rivers')
  assert.equal(timers.size, 0)
  assert.match(ui.html(), /runoutGrid/)
  await ui.send('dr.next')
  assert.doesNotMatch(ui.html(), /runoutGrid/)
  await ui.send('dr.answer:0')
  assert.equal(db.flops.length, 2)
  assert.equal(db.flops[0].boardsPerPair, 990)
  assert.equal(db.flops[1].q.model, 'flop-lp-1')
  assert.equal(db.turns.length, 0)
  const next = app(new Map(), db)
  await next.send('street:flop')
  await next.send('dr.progress')
  assert.match(next.html(), /近 7 天 · 2 手/)
  await next.send('dr.archive:call-0.75')
  assert.deepEqual(await next.drillDownload(true), db.flops.slice().reverse())
  await next.send('dr.open:1')
  await next.send('dr.retry')
  await next.send('dr.answer:0')
  assert.equal(db.flops[2].retryOf, db.flops[0].at)
  assert.deepEqual(db.flops[2].ev, db.flops[0].ev)
})

test('four-street comparison loads other journals, excludes retries and launches the selected weak spot', async () => {
  const db = drillDB(), ui = app(new Map(), db), F = require('../turn').Flop
  const q = F.deal('call', Math.random, 0.75)
  const row = F.grade(q, 0)
  db.flops.push({ ...row, loss: 2, freq: 0.3 }, { ...row, retry: true, loss: 100 },
    { ...row, status: 'unscored', loss: null, ev: null })
  await ui.send('street:river')
  await ui.send('dr.pick')
  await ui.send('dr.compare')
  assert.match(ui.html(), /翻牌 · 1 手首答/)
  assert.match(ui.html(), /轉牌 · 0 手首答/)
  assert.match(ui.html(), /BB · 75% · 1 手（樣本少）/)
  assert.match(ui.html(), /平均損失 2 BB/)
  assert.match(ui.html(), /跟注率偏差 .30 百分點/)
  await ui.send('dr.practice:flop')
  assert.match(ui.html(), /連練 · BB 防守 · 75%/)
  await ui.send('dr.answer:1')
  assert.equal(db.flops.length, 4)
  assert.equal(db.flops[3].mode, 'target')
  assert.equal(db.flops[3].retry, false)
  assert.equal(db.entries.length, 0)
})

test('failed writes queue in order, pause dealing and survive repeated manual recovery without duplicates', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('street:flop')
  db.setAbort(true)
  await ui.send('dr.answer:1')
  await ui.send('dr.next')
  await ui.send('dr.answer:0')
  await ui.send('dr.flush')
  assert.match(ui.html(), /2 手只保留在本頁/)
  assert.equal(db.flops.length, 0)
  const before = await ui.drillDownload()
  db.setAbort(false)
  await Promise.all([ui.send('dr.flush'), ui.send('dr.flush')])
  await ui.send('dr.flush')
  assert.doesNotMatch(ui.html(), /寫入失敗/)
  assert.deepEqual(db.flops, before.slice().reverse())
  const restored = app(new Map(), db)
  await restored.send('street:flop')
  assert.deepEqual(await restored.drillDownload(), before)
})

test('next decision automatically retries the previous failed write in the original street', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('street:turn')
  db.setAbort(true)
  await ui.send('dr.answer:0')
  db.setAbort(false)
  await ui.send('street:river')
  await ui.send('dr.answer:0')
  assert.equal(db.turns.length, 0)
  await ui.send('street:turn')
  await ui.send('dr.next')
  await ui.send('dr.answer:1')
  assert.deepEqual(db.turns.map(r => r.choice), [0, 1])
  assert.equal(db.entries.length, 1)
})

test('a late open after a blocked write cannot append the same decision twice', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('street:river')
  const normal = db.open
  let request, closed = false
  db.open = () => {
    request = { result: { close() { closed = true }, transaction() { throw Error('late write') } } }
    queueMicrotask(() => request.onblocked())
    return request
  }
  await ui.send('dr.answer:0')
  db.open = normal
  await ui.send('dr.flush')
  request.onsuccess()
  assert.equal(closed, true)
  assert.equal(db.entries.length, 1)
})

test('one download preserves 10,000 drills, unscored hands, review links and the order within each street', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const grouped = { push: db.pushes, flop: db.flops, turn: db.turns, river: db.entries }
  const models = [require('../push'), require('../turn').Flop, require('../turn'), require('../drill')]
  const now = Date.now()
  for (const [i, list] of Object.values(grouped).entries()) {
    const D = models[i], decision = D.grade(D.deal('bet'), 0)
    for (let j = 0; j < 2500; j++) {
      const answer = { ...decision, at: now - 2500 + j, mode: 'mix', retry: false }
      if (j === 1) Object.assign(answer, { retry: true, mode: 'delayed', reviewKey: 'review-1', reviewStage: 1 })
      if (j === 2) Object.assign(answer, { retry: true, mode: 'manual', retryOf: now - 2500 })
      list.push(j === 3 ? require('../drill').unscored(answer) : answer)
    }
  }
  await ui.send('street:turn')
  await ui.send('dr.history')
  await ui.send('dr.filter:call')
  assert.match(ui.html(), /四街一鍵備份/)
  const result = await ui.download('dr.backup')
  assert.equal(result.format, 'riverlab-drills')
  assert.equal(result.schemaVersion, 1)
  assert.equal(result.appVersion, require('../package.json').version)
  assert.ok(Number.isFinite(Date.parse(result.exportedAt)))
  assert.equal(result.complete, true)
  assert.equal(result.total, 10000)
  assert.equal(result.pending, 0)
  assert.equal(result.unscored, 4)
  assert.equal(result.skipped, 0)
  for (const [id, list] of Object.entries(grouped)) {
    const section = result.streets[id]
    assert.equal(section.readStatus, 'ok')
    assert.equal(section.count, 2500)
    assert.equal(section.unscored, 1)
    assert.equal(section.model, id + '-lp-1')
    assert.deepEqual(section.rows, list.slice().reverse())
  }
  assert.match(ui.html(), /下載 10000 手/)
})

test('backup reads other-tab writes, keeps pending hands once and reports partial data without exposing unknown fields', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('street:flop')
  await ui.send('dr.answer:0')
  const good = db.flops[0]
  db.flops.push({ ...good, at: good.at + 1, token: 'PRIVATE', q: { ...good.q, account: 'PRIVATE' } })
  db.turns.push(good)
  db.setAbort(true)
  await ui.send('dr.next')
  await ui.send('dr.answer:1')
  await ui.send('dr.history')
  const failed = await ui.download('dr.backup')
  assert.equal(failed.complete, false)
  assert.equal(failed.pending, 1)
  assert.equal(failed.total, 2)
  assert.equal(failed.streets.flop.readStatus, 'memory-only')
  assert.equal(failed.streets.push.readStatus, 'unavailable')
  assert.match(ui.html(), /部分備份/)
  db.setAbort(false)
  const mixed = await ui.download('dr.backup')
  assert.equal(mixed.complete, false)
  assert.equal(mixed.skipped, 1)
  assert.equal(mixed.streets.turn.readStatus, 'skipped')
  assert.equal(mixed.total, 3)
  assert.equal(mixed.pending, 1)
  assert.equal(mixed.streets.flop.rows[0].choice, 1)
  assert.doesNotMatch(JSON.stringify(mixed), /PRIVATE|token|account|deck/)
  assert.equal(db.flops.length, 2)
  await ui.send('dr.flush')
  assert.equal(db.flops.length, 3)
  const saved = await ui.download('dr.backup')
  assert.deepEqual(saved.streets.flop.rows, mixed.streets.flop.rows)
  assert.equal(saved.pending, 0)
  assert.equal(db.turns.length, 1)
})

test('four-street date filter selects only its own fresh questions for a focused drill', async () => {
  const db = drillDB(), ui = app(new Map(), db), F = require('../turn').Flop
  const old = F.grade(F.deal('bet', Math.random, 1.5), 0)
  const recent = F.grade(F.deal('call', Math.random, 0.5), 1)
  db.flops.push({ ...old, loss: old.q.pot, at: Date.now() - 12 * 86400000 },
    { ...recent, loss: 0.1 }, { ...recent, retry: true, loss: 12 })
  await ui.send('street:push')
  await ui.send('dr.pick')
  await ui.send('dr.compare')
  for (const days of [0, 30, 7]) {
    await ui.send('dr.window:' + days)
    assert.match(ui.html(), days === 7 ? /翻牌 · 1 手首答/ : /翻牌 · 2 手首答/)
    assert.match(ui.html(), days === 7 ? /BB · 50% · 1 手/ : /BTN · 150% · 1 手/)
  }
  await ui.send('dr.practice:flop')
  assert.match(ui.html(), /連練 · BB 防守 · 50%/)
  assert.equal(db.flops.length, 3)
})

test('coach: a five-hand lesson grades each river choice once without replacing the ordinary drill or tables', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const tables = ui.game().tables
  await ui.send('street:river')
  const felt = () => ui.html().split('class="drFelt"')[1].split('class="drMoves"')[0]
  const waiting = felt()
  await ui.send('nav:coach')
  await ui.send('coach.start')
  for (let i = 0; i < 5; i++) {
    assert.match(ui.html(), /data-do="coach.answer:0"/)
    assert.match(ui.html(), /data-do="coach.answer:1"/)
    assert.doesNotMatch(ui.html(), /所選動作頻率|對全下範圍權益|跟注 EV ≈|權益足夠，跟注較好|權益不足，棄牌較好/)
    await Promise.all([ui.send('coach.answer:' + (i % 2)), ui.send('coach.answer:' + (1 - i % 2))])
    assert.equal(db.entries.length, i + 1)
    const row = db.entries[i]
    assert.equal(row.q.model, 'river-lp-1')
    assert.equal(row.q.role, 'call')
    assert.equal(row.q.bet / row.q.pot, 0.5)
    assert.equal(row.choice, i % 2)
    assert.equal(row.mode, 'coach')
    assert.equal(row.retry, false)
    assert.ok(row.coachId)
    assert.equal(row.coachId, db.entries[0].coachId)
    assert.equal(row.coachIndex, i)
    assert.deepEqual(row.ev, require('../drill').grade(row.q, row.choice).ev)
    await ui.send('coach.next')
  }
  assert.match(ui.html(), /本組回顧/)
  await ui.send('coach.home')
  await ui.send('coach.resume')
  assert.match(ui.html(), /本組回顧/)
  await ui.send('street:river')
  assert.equal(felt(), waiting)
  assert.deepEqual(await ui.drillDownload(), db.entries.slice().reverse())
  assert.deepEqual(ui.game().tables, tables)
  assert.equal(db.flops.length + db.turns.length + db.pushes.length, 0)
})

test('coach: a reload resumes the same unfinished lesson and keeps the completed review available', async () => {
  const store = new Map(), db = drillDB()
  let ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.start:turn')
  await ui.send('coach.answer:1')
  await ui.send('coach.next')
  const cards = () => [...ui.html().matchAll(/class="card [shdc]" aria-label="([^"]+)"/g)].map(m => m[1])
  const waiting = cards()
  assert.ok(waiting.length >= 6)
  const first = structuredClone(db.turns[0])
  ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.resume')
  assert.deepEqual(cards(), waiting)
  for (let i = 1; i < 5; i++) {
    await ui.send('coach.answer:0')
    await ui.send('coach.next')
  }
  assert.match(ui.html(), /本組回顧/)
  assert.deepEqual(db.turns[0], first)
  assert.deepEqual(db.turns.map(r => r.coachIndex), [0, 1, 2, 3, 4])
  assert.ok(db.turns.every(r => r.coachId === first.coachId))
  ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.resume')
  assert.match(ui.html(), /本組回顧/)
  assert.equal(db.turns.length, 5)
})

test('coach: a failed write blocks the next hand, then repeated flushes commit the original answer once', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('nav:coach')
  await ui.send('coach.start:flop')
  db.setAbort(true)
  await ui.send('coach.answer:1')
  await ui.send('coach.next')
  await ui.send('coach.answer:0')
  await ui.send('coach.flush:flop')
  assert.match(ui.html(), /data-do="coach.flush:flop"/)
  assert.equal(db.flops.length, 0)
  db.setAbort(false)
  await Promise.all([ui.send('coach.flush:flop'), ui.send('coach.flush:flop')])
  await ui.send('coach.flush:flop')
  assert.equal(db.flops.length, 1)
  assert.equal(db.flops[0].choice, 1)
  assert.equal(db.flops[0].coachIndex, 0)
  await ui.send('coach.next')
  await ui.send('coach.answer:0')
  assert.deepEqual(db.flops.map(r => r.coachIndex), [0, 1])
  assert.equal(db.flops[1].coachId, db.flops[0].coachId)
  assert.equal(db.flops[1].choice, 0)
})

test('coach: each starter writes to its own street and the joint backup retains lesson IDs and indices', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const journals = { push: db.pushes, flop: db.flops, turn: db.turns, river: db.entries }
  await ui.send('nav:coach')
  for (const [street, rows] of Object.entries(journals)) {
    await ui.send('coach.start:' + street)
    for (let i = 0; i < 5; i++) {
      await ui.send('coach.answer:1')
      await ui.send('coach.next')
    }
    assert.equal(rows.length, 5)
    assert.ok(rows.every(r => r.mode === 'coach' && !r.retry && r.q.model === street + '-lp-1'))
    await ui.send('coach.home')
  }
  await ui.send('street:push')
  await ui.send('dr.history')
  const backup = await ui.download('dr.backup')
  assert.equal(backup.complete, true)
  assert.equal(backup.total, 20)
  assert.equal(backup.pending, 0)
  for (const [street, rows] of Object.entries(journals)) {
    assert.deepEqual(backup.streets[street].rows, rows.slice().reverse())
    assert.deepEqual(backup.streets[street].rows.map(r => r.coachIndex), [4, 3, 2, 1, 0])
  }
})

test('coach: blind answers stay hidden through five hands, then individual analysis and manual retry preserve the score', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('nav:coach')
  await ui.send('coach.blind')
  const hidden = /跟注需要|跟注門檻|全下頻率|跟注頻率|所選動作頻率|EV 損失|drFeedback|coachTip|coachReason/
  for (let i = 0; i < 5; i++) {
    assert.match(ui.html(), /盲測中/)
    assert.doesNotMatch(ui.html(), hidden)
    await ui.send('coach.answer:1')
    assert.match(ui.html(), /已選擇跟注/)
    assert.doesNotMatch(ui.html(), hidden)
    assert.equal(db.entries[i].blind, true)
    await ui.send('coach.next')
  }
  assert.match(ui.html(), /本組回顧/)
  assert.match(ui.html(), /本組 5 手/)
  assert.equal((ui.html().match(/data-do="coach.open:/g) || []).length, 5)
  await ui.send('coach.open:0')
  assert.match(ui.html(), /回看 · 1 \/ 5/)
  assert.match(ui.html(), /所選動作頻率/)
  assert.match(ui.html(), /對全下範圍權益/)
  await ui.send('coach.report')
  assert.match(ui.html(), /本組回顧/)
  await ui.send('coach.open:0')
  await ui.send('coach.retry:0')
  assert.match(ui.html(), /重練 1 \/ 1/)
  await ui.send('dr.answer:0')
  assert.equal(db.entries.length, 6)
  const retry = db.entries[5]
  assert.deepEqual(retry.q, db.entries[0].q)
  assert.equal(retry.retry, true)
  assert.equal(retry.mode, 'manual')
  assert.equal(retry.retryOf, db.entries[0].at)
  await ui.send('dr.next')
  await ui.send('dr.progress')
  assert.match(ui.html(), /近 7 天 · 5 手/)
  await ui.send('nav:coach')
  await ui.send('coach.resume')
  assert.match(ui.html(), /本組 5 手/)
})

test('coach: opening a due river hand starts spaced review exactly once, never a new first attempt', async () => {
  const D = require('../drill'), db = drillDB()
  let seed = 20271217, missed
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32)
  for (let i = 0; i < 12 && !missed; i++) {
    const q = D.deal('call', random, 0.5)
    missed = [D.grade(q, 0), D.grade(q, 1)].find(r => r.loss > 0)
  }
  assert.ok(missed)
  db.entries.push({ ...missed, at: Date.now() - 2 * 86400000,
    mode: 'coach', retry: false, blind: false, coachId: 'old-group', coachIndex: 0 })
  const due = D.reviews(db.entries).due[0], ui = app(new Map(), db)
  await ui.send('nav:coach')
  assert.match(ui.html(), /data-do="coach.due:river"/)
  await ui.send('coach.due:river')
  assert.match(ui.html(), /間隔複習 · 第 1 階段/)
  const answer = 'dr.answer:' + (1 - missed.choice)
  await Promise.all([ui.send(answer), ui.send(answer)])
  assert.equal(db.entries.length, 2)
  const reviewed = db.entries[1]
  assert.equal(reviewed.retry, true)
  assert.equal(reviewed.mode, 'delayed')
  assert.equal(reviewed.reviewKey, due.key)
  assert.equal(reviewed.reviewStage, 1)
  assert.equal(reviewed.loss, 0)
  assert.deepEqual(reviewed.q, D.remix(missed.q, 0))
  await ui.send('dr.next')
  assert.match(ui.html(), /近 7 天 · 1 手/)
  assert.match(ui.html(), /累計通過 1 \/ 1 次/)
  await ui.send('nav:coach')
  assert.doesNotMatch(ui.html(), /data-do="coach.due:river"/)
  await ui.send('coach.due:river')
  assert.equal(db.entries.length, 2)
  assert.match(ui.html(), /下次複習/)
})

test('coach: an unsaved fifth answer cannot be replaced by another course, and recovery unlocks the report', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.blind')
  for (let i = 0; i < 4; i++) {
    await ui.send('coach.answer:0')
    await ui.send('coach.next')
  }
  const lessonId = db.entries[0].coachId
  db.setAbort(true)
  await ui.send('coach.answer:1')
  assert.equal(db.entries.length, 4)
  await ui.send('coach.home')
  // Send commands directly so a disabled or hidden button alone cannot pass.
  await ui.send('coach.start:turn')
  assert.equal(JSON.parse(store.get('riverlab-coach-1')).id, lessonId)
  await ui.send('coach.resume')
  assert.doesNotMatch(ui.html(), /class="coachReport"/)
  await ui.send('coach.next')
  assert.doesNotMatch(ui.html(), /class="coachReport"/)
  db.setAbort(false)
  await ui.send('coach.flush:river')
  assert.equal(db.entries.length, 5)
  assert.equal(db.entries[4].coachId, lessonId)
  assert.equal(db.entries[4].coachIndex, 4)
  assert.equal(db.entries[4].choice, 1)
  await ui.send('coach.home')
  await ui.send('coach.resume')
  assert.match(ui.html(), /class="coachReport"/)
  assert.match(ui.html(), /本組 5 手/)
  assert.equal(db.turns.length, 0)
})

test('coach: stale-tab commands cannot answer or advance the same saved question again', async () => {
  const store = new Map(), db = drillDB(), active = app(store, db)
  await active.send('nav:coach')
  await active.send('coach.start:push')
  const stale = app(store, db)
  await stale.send('nav:coach')
  await stale.send('coach.resume')
  assert.match(stale.html(), /data-do="coach.answer:1"/)
  await active.send('coach.answer:0')
  const saved = store.get('riverlab-coach-1')
  await stale.send('coach.answer:1')
  await stale.send('coach.next')
  assert.equal(store.get('riverlab-coach-1'), saved)
  assert.deepEqual(db.pushes.map(r => r.choice), [0])
  await active.send('coach.next')
  await active.send('coach.answer:1')
  assert.deepEqual(db.pushes.map(r => r.coachIndex), [0, 1])
  assert.equal(db.pushes[0].coachId, db.pushes[1].coachId)
})

test('coach: ending an unfinished group keeps its first attempt and starts a distinct new group', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.start:river')
  await ui.send('coach.answer:1')
  await ui.send('coach.next')
  const saved = structuredClone(db.entries[0])
  await ui.send('coach.home')
  await ui.send('coach.stop')
  assert.match(ui.html(), /data-do="coach.end"/)
  await ui.send('coach.end')
  const restored = app(store, db)
  await restored.send('nav:coach')
  assert.doesNotMatch(restored.html(), /data-do="coach.resume"/)
  await restored.send('coach.start:river')
  await restored.send('coach.answer:0')
  assert.equal(db.entries.length, 2)
  assert.deepEqual(db.entries[0], saved)
  assert.notEqual(db.entries[1].coachId, saved.coachId)
  assert.deepEqual(db.entries.map(r => r.coachIndex), [0, 0])
  assert.ok(db.entries.every(r => !r.retry))
  await restored.send('street:river')
  await restored.send('dr.progress')
  assert.match(restored.html(), /近 7 天 · 2 手/)
})

test('coach: a stale cursor after a quota error resumes at the latest committed result', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.start:river')
  const key = 'riverlab-coach-1', saved = store.get(key)
  store.set = function (k, value) {
    if (k === key) throw new DOMException('Storage full', 'QuotaExceededError')
    return Map.prototype.set.call(this, k, value)
  }
  await ui.send('coach.answer:1')
  await ui.send('coach.next')
  await ui.send('coach.answer:0')
  assert.equal(store.get(key), saved)
  assert.deepEqual(db.entries.map(r => r.coachIndex), [0, 1])
  delete store.set
  const restored = app(store, db)
  await restored.send('nav:coach')
  await restored.send('coach.resume')
  assert.match(restored.html(), /練習 · 2 \/ 5/)
  assert.match(restored.html(), /drFeedback/)
  await restored.send('coach.answer:1')
  await restored.send('coach.next')
  await restored.send('coach.answer:1')
  assert.deepEqual(db.entries.map(r => [r.coachIndex, r.choice]), [[0, 1], [1, 0], [2, 1]])
  assert.ok(db.entries.every(r => r.coachId === JSON.parse(saved).id))
})

for (const flush of ['coach.flush:river', 'dr.flush']) {
  test('coach: another tab already saved this hand before ' + flush, async () => {
    const store = new Map(), db = drillDB(), first = app(store, db)
    await first.send('nav:coach')
    await first.send('coach.start:river')
    db.setAbort(true)
    await first.send('coach.answer:1')
    assert.equal(db.entries.length, 0)
    db.setAbort(false)
    const second = app(store, db)
    await second.send('nav:coach')
    await second.send('coach.resume')
    await second.send('coach.answer:0')
    const saved = store.get('riverlab-coach-1')
    if (flush === 'dr.flush') await first.send('street:river')
    await first.send(flush)
    assert.equal(store.get('riverlab-coach-1'), saved)
    assert.deepEqual(db.entries.map(r => r.choice), [0])
    const restored = app(store, db)
    await restored.send('nav:coach')
    await restored.send('coach.resume')
    await restored.send('coach.next')
    await restored.send('coach.answer:1')
    assert.deepEqual(db.entries.map(r => [r.coachIndex, r.choice]), [[0, 0], [1, 1]])
  })
}

test('coach: a genuine gap can be dismissed without deleting any remaining hands', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.start:river')
  for (let i = 0; i < 3; i++) {
    await ui.send('coach.answer:1')
    await ui.send('coach.next')
  }
  db.entries.splice(1, 1)
  const kept = structuredClone(db.entries)
  const broken = app(store, db)
  await broken.send('nav:coach')
  assert.match(broken.html(), /data-do="coach.discard"/)
  await broken.send('coach.discard')
  const fresh = app(store, db)
  await fresh.send('nav:coach')
  assert.doesNotMatch(fresh.html(), /data-do="coach.discard"|data-do="coach.resume"/)
  assert.deepEqual(db.entries, kept)
  await fresh.send('coach.start:river')
  await fresh.send('coach.answer:0')
  assert.deepEqual(db.entries.slice(0, 2), kept)
  assert.notEqual(db.entries[2].coachId, kept[0].coachId)
  assert.equal(db.entries[2].coachIndex, 0)
})

test('coach: mixed drill and lesson entries reload and back up in time order across different key types', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  const at = Date.UTC(2026, 2, 11, 7)
  ui.setTime(at)
  await ui.send('street:river')
  await ui.send('dr.answer:0')
  ui.setTime(at + 1000)
  await ui.send('nav:coach')
  await ui.send('coach.start:river')
  await ui.send('coach.answer:1')
  ui.setTime(at + 2000)
  await ui.send('street:river')
  await ui.send('dr.next')
  await ui.send('dr.answer:1')
  const fresh = app(store, db)
  fresh.setTime(at + 3000)
  await fresh.send('street:river')
  await fresh.send('dr.history')
  const times = [at + 2000, at + 1000, at]
  assert.deepEqual((await fresh.drillDownload()).map(r => r.at), times)
  const backup = await fresh.download('dr.backup')
  assert.deepEqual(backup.streets.river.rows.map(r => r.at), times)
})

test('coach: pausing or reloading an unfinished blind test hides results from regular drills but not backup', async () => {
  const store = new Map(), db = drillDB()
  let ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.blind:river')
  await ui.send('coach.answer:0')
  await ui.send('coach.home')
  assert.doesNotMatch(ui.html(), /coachQueue|待複習|下次複習/)
  for (let i = 0; i < 2; i++) {
    if (i) ui = app(store, db)
    await ui.send('street:river')
    await ui.send('dr.history')
    assert.match(ui.html(), /進行中的盲測暫時隱藏/)
    assert.doesNotMatch(ui.html(), /data-do="dr.open:/)
    const backup = await ui.download('dr.backup')
    assert.equal(backup.total, 1)
    assert.equal(backup.streets.river.rows[0].blind, true)
    await ui.send('dr.progress')
    assert.match(ui.html(), /近 7 天 · 0 手/)
  }
  await ui.send('nav:coach')
  await ui.send('coach.resume')
  assert.match(ui.html(), /已選擇棄牌/)
  assert.doesNotMatch(ui.html(), /coachTip|coachExperiment/)
  await ui.send('coach.next')
  for (let i = 1; i < 5; i++) {
    await ui.send('coach.answer:1')
    await ui.send('coach.next')
  }
  await ui.send('street:river')
  await ui.send('dr.history')
  assert.equal((ui.html().match(/data-do="dr.open:/g) || []).length, 5)
  await ui.send('dr.open:0')
  assert.match(ui.html(), /class="coachReason coachExperiment"/)
})

test('coach: a new blind group freezes only the previous matching spot as its baseline', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  await ui.send('nav:coach')
  await ui.send('coach.start:turn')
  for (let i = 0; i < 5; i++) {
    await ui.send('coach.answer:0')
    await ui.send('coach.next')
  }
  const base = require('../coach-plan').score(db.turns.slice().reverse())
  await ui.send('coach.test')
  const lesson = () => JSON.parse(store.get('riverlab-coach-1'))
  assert.deepEqual(lesson().baseline, base)
  assert.notEqual(lesson().id, db.turns[0].coachId)
  assert.equal(lesson().blind, true)
  for (let i = 0; i < 5; i++) {
    await ui.send('coach.answer:1')
    await ui.send('coach.next')
    assert.deepEqual(lesson().baseline, base)
  }
  assert.match(ui.html(), /先前 5 手/)
  assert.match(ui.html(), /本組 5 手/)
  assert.equal(db.turns.length, 10)
  assert.equal(new Set(db.turns.map(r => JSON.stringify(r.q))).size, 10)
})

// Keep each block on one local date and give every decision its own timestamp.
// The two blocks straddle midnight by seconds, not a rolling 24-hour interval.
async function completeCoachBlock(ui, start, at) {
  ui.setTime(at)
  await ui.send(start)
  for (let i = 0; i < 5; i++) {
    ui.setTime(at + 1000 * (i + 1))
    await ui.send('coach.answer:' + (i % 2))
    await ui.send('coach.next')
  }
  assert.match(ui.html(), /本組回顧/)
}

test('coach: a local midnight makes a practiced spot due and a fresh blind block clears it across reloads', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  const before = +new Date(2027, 2, 14, 23, 59, 50)
  const after = +new Date(2027, 2, 15, 0, 0, 1)
  ui.setTime(before)
  await ui.send('nav:coach')
  await completeCoachBlock(ui, 'coach.start:river', before)
  await ui.send('coach.home')
  assert.match(ui.html(), /學習紀錄/)
  assert.match(ui.html(), /data-do="coach.retest:river-call-0.5"/)
  assert.doesNotMatch(ui.html(), /隔日驗收 ·/)
  assert.equal(db.entries.length, 5)
  const original = structuredClone(db.entries)
  const first = original[0].coachId
  assert.ok(original.every(r => r.coachId === first && !r.blind))
  ui.setTime(after)
  await ui.send('nav:coach')
  assert.match(ui.html(), /隔日驗收 ·/)
  await completeCoachBlock(ui, 'coach.retest:river-call-0.5', after)
  assert.match(ui.html(), /盲測比較/)
  assert.match(ui.html(), /先前 5 手/)
  assert.deepEqual(db.entries.slice(0, 5), original)
  const fresh = db.entries.slice(5)
  assert.deepEqual(fresh.map(r => r.coachIndex), [0, 1, 2, 3, 4])
  assert.ok(fresh.every(r => r.blind && !r.retry && r.coachId === fresh[0].coachId &&
    r.coachId !== first && r.q.role === 'call' && r.q.bet / r.q.pot === 0.5))
  assert.equal(new Set(db.entries.map(r => JSON.stringify(r.q))).size, 10)
  await ui.send('coach.home')
  assert.match(ui.html(), /學習紀錄/)
  assert.doesNotMatch(ui.html(), /隔日驗收 ·/)
  const restored = app(store, db)
  restored.setTime(after + 10000)
  await restored.send('nav:coach')
  assert.match(restored.html(), /學習紀錄/)
  assert.match(restored.html(), /逐手練習 · 1 組/)
  assert.match(restored.html(), /盲測 · 1 組/)
  assert.doesNotMatch(restored.html(), /隔日驗收 ·|待驗收/)
  await restored.send('coach.resume')
  assert.match(restored.html(), /盲測比較/)
  assert.equal(db.entries.length, 10)
})

test('coach: a retest requires a completed matching spot and cannot replace an unfinished lesson', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  const at = +new Date(2027, 10, 7, 10)
  ui.setTime(at)
  await ui.send('nav:coach')
  await completeCoachBlock(ui, 'coach.start:river', at)
  await ui.send('coach.home')
  const saved = () => store.get('riverlab-coach-1')
  const done = saved()
  for (const id of ['river-call-0.75', 'river-bet-0.5', 'flop-bet-1', 'river-call-0.5-extra', 'no-such-spot']) {
    await ui.send('coach.retest:' + id)
    assert.equal(saved(), done)
  }
  ui.setTime(at + 10000)
  await ui.send('coach.start:turn')
  await ui.send('coach.answer:0')
  await ui.send('coach.next')
  await ui.send('coach.home')
  const pending = saved()
  assert.match(ui.html(), /data-do="coach.resume"/)
  assert.doesNotMatch(ui.html(), /data-do="coach\.(start|retest|blind)(:|")/)
  for (const command of ['coach.retest:river-call-0.5', 'coach.start:push', 'coach.blind']) {
    await ui.send(command)
    assert.equal(saved(), pending)
  }
  await ui.send('coach.resume')
  await ui.send('coach.answer:1')
  assert.equal(db.entries.length, 5)
  assert.deepEqual(db.turns.map(r => r.coachIndex), [0, 1])
  assert.equal(db.turns[0].coachId, db.turns[1].coachId)
})

test('coach: a manual retry cannot satisfy tomorrow’s blind retest or increase the comparison baseline', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  const day = +new Date(2027, 10, 6, 12), next = +new Date(2027, 10, 7, 12)
  ui.setTime(day)
  await ui.send('nav:coach')
  await completeCoachBlock(ui, 'coach.start:river', day)
  const base = require('../coach-plan').score(db.entries.slice().reverse(), day + 6000)
  ui.setTime(next)
  await ui.send('coach.retry:0')
  await ui.send('dr.answer:1')
  await ui.send('dr.next')
  assert.equal(db.entries[5].mode, 'manual')
  assert.equal(db.entries[5].retry, true)
  await ui.send('nav:coach')
  assert.match(ui.html(), /隔日驗收 ·/)
  await ui.send('coach.retest:river-call-0.5')
  assert.match(ui.html(), /盲測中/)
  const cursor = JSON.parse(store.get('riverlab-coach-1'))
  assert.equal(cursor.blind, true)
  assert.deepEqual(cursor.baseline, base)
  assert.equal(cursor.baseline.n, 5)
})

test('coach: direction-specific reminders require missed EV in two distinct blind groups', async () => {
  const D = require('../drill'), db = drillDB(), at = Date.now() - 60000
  let seed = 40266
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const block = (id, blind, count) => {
    let index = 0
    for (let n = 0; n < 200 && index < 5; n++) {
      const row = D.grade(D.deal('call', rng, 0.5), 1)
      if ((row.loss > 0) !== (index < count)) continue
      db.entries.push({ ...row, at: at + db.entries.length * 50, mode: 'coach', retry: false,
        coachId: id, coachIndex: index++, blind })
    }
    assert.equal(index, 5)
  }
  block('lesson-1', true, 2)
  block('lesson-2', false, 3)
  const ui = app(new Map(), db)
  await ui.send('nav:coach')
  assert.doesNotMatch(ui.html(), /手選了跟注而損失/)
  block('lesson-3', true, 1)
  const next = app(new Map(), db)
  await next.send('nav:coach')
  assert.match(next.html(), /最近 2 組盲測的 10 手已評分決策中，有 3 手選了跟注而損失 EV/)
  assert.match(next.html(), /先排除對手不會全下的牌/)
})

function headsUpRiver(cards='Ts Th 2h 4d 6c 8s 9d') {
  const { deal, act } = require('../engine')
  const t = deal(4, 42, 100, 0, cards.split(' '))
  for (const a of ['fold','fold','fold','call','fold','call','call','call','call','call'])
    act(t, a)
  act(t, 'raise', 2)
  act(t, 'call')
  return t
}

test('river workshop: public replay, range counterexample and separate practice with no table writes', async () => {
  const db = drillDB(), ui = app(new Map(), db), before = ui.game()
  const t = headsUpRiver(), original = structuredClone(t)
  ui.inspect(t)
  assert.match(ui.dialog(), /workshop:11/)
  await ui.send('workshop:11')
  assert.match(ui.dialog(), /BTN · BB 下注 2 BB/)
  assert.match(ui.dialog(), /2 ÷ \(4.5 \+ 2\) = 30.8%/)
  assert.doesNotMatch(ui.dialog(), /跟注 EV|跟注較高|棄牌較高|workshop:11-0-call/)
  await ui.send('workshop:11-0')
  assert.match(ui.dialog(), /workshop:11-0-call/)
  await ui.send('workshop:11-0-call')
  const result = ui.dialog()
  assert.match(result, /18 組中贏 0、平 0、輸 18/)
  assert.match(result, /34 組中贏 16、平 0、輸 18/)
  assert.match(result, /-2 BB.*棄牌較高/s)
  assert.match(result, /\+1.06 BB.*跟注較高/s)
  assert.match(result, /GTO 未評分/)
  assert.deepEqual(t, original)
  ;[t.p[2].hole, t.p[1].hole] = [t.p[1].hole, t.p[2].hole]
  ui.inspect(t)
  await ui.send('workshop:11-0-call')
  assert.equal(ui.dialog(), result)
  assert.deepEqual(ui.game(), before)
  assert.equal(db.entries.length, 0)
  await ui.send('riverCourse')
  await ui.send('coach.answer:1')
  assert.equal(db.entries[0].q.role, 'call')
  assert.equal(db.entries[0].q.model, 'river-lp-1')
  assert.deepEqual(ui.game().tables, before.tables)
})

test('river workshop excludes inconsistent amounts, hidden replay prefixes and unsupported spots', () => {
  const ui = app()
  for (const alter of [
    t => t.log[11].before++,
    t => t.log[11].call++,
    t => t.log[10].amount++,
    t => t.log[2].i++,
    t => { t.replay = true; t.sourceStep = 12 },
    t => { t.exercise = true; t.scriptedCount = 12 },
    t => { t.board[0] = t.p[0].hole[0] },
    t => { t.log[4].action = 'call' },
  ]) {
    const t = headsUpRiver()
    alter(t)
    ui.inspect(t)
    assert.doesNotMatch(ui.dialog(), /workshop:/)
  }
})

test('short courses: jump ahead, withhold unfinished lessons and recommend the next missing guided spot', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  const at = +new Date(2026, 11, 10, 18)
  ui.setTime(at)
  await ui.send('nav:coach')
  assert.match(ui.html(), /循序短課 · 0 \/ 4/)
  assert.equal(ui.html().match(/看解法與反例/g).length, 4)
  assert.match(ui.html(), /底池賠率<small>建議下一課/)
  await completeCoachBlock(ui, 'coach.blind:push', at)
  await ui.send('coach.home')
  assert.match(ui.html(), /循序短課 · 0 \/ 4/)
  await completeCoachBlock(ui, 'coach.start:river', at + 10000)
  const restored = app(store, db)
  restored.setTime(at + 86400000)
  await restored.send('nav:coach')
  assert.match(restored.html(), /循序短課 · 1 \/ 4/)
  assert.match(restored.html(), /範圍與權益<small>建議下一課/)
  assert.match(restored.html(), /底池賠率<small>待驗收/)
  await restored.send('coach.blind:river')
  await restored.send('coach.home')
  assert.doesNotMatch(restored.html(), /循序短課|看解法與反例|coach.miss:/)
  assert.equal(db.entries.length, 5)
})

test('short courses: inspect a completed mistake without adding a first attempt or revealing a partial block', async () => {
  const db = drillDB(), D = require('../drill')
  let seed = 40266
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const at = Date.now() - 60000
  for (let i = 0; i < 6; i++) {
    const q = D.deal('call', rng, 0.5)
    const row = D.grade(q, 0)
    db.entries.push({ ...(row.loss > 0 ? row : D.grade(q, 1)), at: at + i, mode: 'coach',
      retry: false, blind: true, coachId: i === 5 ? 'partial' : 'full', coachIndex: i % 5 })
  }
  const ui = app(new Map(), db)
  await ui.send('nav:coach')
  assert.match(ui.html(), /coach.miss:river/)
  await ui.send('coach.miss:river')
  assert.match(ui.html(), /dr.retry/)
  assert.match(ui.html(), /drFeedback/)
  assert.equal(db.entries.length, 6)
})

test('preview only: local and file duplicates, bad rows, missing streets and partial reads cannot write', async () => {
  const db = drillDB(), D = require('../drill'), store = new Map(), ui = app(store, db)
  const row = D.grade(D.deal('bet'), 1)
  const other = D.unscored({ ...row, at: row.at + 1 })
  db.entries.push(row)
  const saved = [...store]
  const legacy = await ui.preview([row, other, other])
  assert.equal(legacy.river.duplicate, 2)
  assert.equal(legacy.river.fresh, 1)
  assert.equal(legacy.river.unscored, 2)
  const lesson = { ...row, mode: 'coach', coachId: 'a', coachIndex: 0, blind: true }
  const file = { format: 'riverlab-drills', schemaVersion: 1, complete: false,
    streets: { river: { model: 'river-lp-1', readStatus: 'skipped', count: 6, pending: 1,
      skipped: 2, rows: [row, lesson, { ...lesson, choice: 0 }, null, { ...row, q: {} }] } } }
  const report = await ui.preview(file)
  assert.equal(report.turn, null)
  assert.equal(report.river.missing, 3)
  assert.equal(report.river.partial, true)
  assert.equal(report.river.pending, 1)
  assert.equal(report.river.unresolved, 3)
  assert.equal(report.river.duplicate, 1)
  assert.equal(report.river.fresh, 1)
  db.setAbort(true)
  const failed = await ui.preview([row])
  assert.equal(failed.river.unreadable, true)
  assert.equal(failed.river.unresolved, 1)
  assert.equal(failed.river.fresh, 0)
  for (const bad of [null, [], {}, [null], [row, other, {}], { ...file, schemaVersion: 2 }])
    await assert.rejects(ui.preview(bad))
  await ui.send('preview')
  await ui.send('close')
  assert.deepEqual([...store], saved)
  assert.deepEqual(db.entries, [row])
})

function seedBlind(db, n = 53) {
  const valid = headsUpRiver(), base = +new Date(2026, 11, 10, 12)
  for (let i = 1; i <= n + 3; i++) {
    const hand = structuredClone(valid)
    hand.completedAt = base + i
    hand.num = i
    if (i === n + 1) hand.log[11].call++
    if (i === n + 2) hand.log[10].before++
    if (i === n + 3) hand.depth = 50
    const id = [hand.completedAt, 123, 5, i]
    db.replays.set(JSON.stringify(id), { id, hand, source: 'random', position: 'BTN' })
  }
}
async function openBlind(ui) {
  await ui.send('nav:history')
  await ui.send('library:all')
  ui.archiveFields({ source: 'random', position: 'BTN', depth: 100, street: 'blind',
    from: '2026-12-10', to: '2026-12-10' })
  await ui.send('archiveApply')
}
test('blind river: same filters across pages and export, no spoilers, carry range and preserve original page', async () => {
  const db = journalDB(), ui = app(new Map(), db)
  seedBlind(db)
  await openBlind(ui)
  assert.match(ui.html(), /1–25 \/ 53 手/)
  assert.doesNotMatch(ui.html(), /class="red"|class="green"|archived:|archiveAnalyze|aria-label="T♠"/)
  await ui.send('handPage:25')
  assert.match(ui.html(), /26–50 \/ 53 手/)
  const page = ui.html()
  const exported = await ui.download('exportArchive')
  assert.deepEqual(exported.map(x => x.number), Array.from({ length: 53 }, (_, i) => 53 - i))
  await ui.send('blindStart:24')
  assert.match(ui.dialog(), /河牌盲練 · 50 \/ 53/)
  assert.doesNotMatch(ui.dialog(), /原牌動作|跟注門檻|跟注 EV|勝出|重打|summary|blindNext|Milo|Kira/)
  await ui.send('blindNext')
  await ui.send('workshop:11-1')
  assert.match(ui.dialog(), /河牌盲練 · 50 \/ 53/)
  await ui.send('workshop:11-1-fold')
  assert.match(ui.dialog(), /原牌動作 · 跟注/)
  assert.match(ui.dialog(), /30.8%/)
  for (let i = 51; i <= 53; i++) {
    await ui.send('blindNext')
    assert.match(ui.dialog(), new RegExp('河牌盲練 · ' + i + ' / 53'))
    assert.match(ui.dialog(), /workshop:11-1-call/)
    assert.doesNotMatch(ui.dialog(), /原牌動作|跟注門檻|跟注 EV|勝出|重打|summary/)
    await ui.send('workshop:11-1-call')
  }
  assert.match(ui.dialog(), /完成 · 回原清單/)
  await ui.send('blindNext')
  assert.equal(ui.html(), page)
  assert.equal(db.writes(), 0)
})
test('blind river: archive changes or interrupted reads stop at the page boundary', async () => {
  for (const abort of [false, true]) {
    const db = journalDB(), ui = app(new Map(), db)
    seedBlind(db)
    await openBlind(ui)
    await ui.send('blindStart:24')
    await ui.send('workshop:11-0-fold')
    if (abort) db.setAborted(true)
    else db.replays.delete(db.replays.keys().next().value)
    await ui.send('blindNext')
    assert.match(ui.dialog(), /暫停連練/)
    assert.match(ui.html(), /1–25 \/ 53 手/)
  }
})
test('blind journal: first answers per hand, immediate retries and repeat visits stay separate from GTO', async () => {
  const db = drillDB(), store = new Map(), ui = app(store, db)
  seedBlind(db, 3)
  await openBlind(ui)
  await ui.send('blindStart:0')
  await Promise.all([ui.send('workshop:11-0-call'), ui.send('workshop:11-0-call')])
  await ui.send('workshop:11-1')
  await ui.send('workshop:11-1-fold')
  await ui.send('blindNext')
  await ui.send('workshop:11-1-fold')
  await ui.send('close')
  await ui.send('blindStart:0')
  await ui.send('workshop:11-0-fold')
  await ui.send('close')
  assert.equal(db.entries.length, 0)
  assert.deepEqual(db.blind.map(r => r.retry), [false, true, false, false])
  assert.deepEqual(db.blind.map(r => r.id[3]), [3, 3, 2, 3])
  assert.ok(db.blind.every(r => r.status === 'unscored' && r.model === 'river-range-1'))
  assert.equal(db.blind[0].callEV, -2)
  assert.ok(Math.abs(db.blind[1].callEV - 18 / 17) < 1e-8)
  const restored = app(store, db)
  await restored.send('blindLibrary')
  await restored.send('blindHistory')
  assert.match(restored.dialog(), /共 4 次作答.*最近 2 手/)
  assert.match(restored.dialog(), /負仍跟注 1 次/)
  assert.match(restored.dialog(), /為正卻棄牌 1 次/)
  const exported = await restored.download('blindExport')
  assert.deepEqual(exported, db.blind)
  assert.doesNotMatch(JSON.stringify(exported), /"deck"|"winners"|"net"|"log"|"account"/)
})
test('blind journal: interruption retains queue, partial export, unload protection and ordered recovery', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  seedBlind(db, 3)
  await openBlind(ui)
  db.setAbort(true)
  await ui.send('blindStart:0')
  await ui.send('workshop:11-0-call')
  await ui.send('blindNext')
  await ui.send('workshop:11-0-fold')
  assert.equal(ui.warnsOnClose(), true)
  assert.match(ui.warning(), /盲練有 2 筆/)
  assert.equal(db.blind.length, 0)
  const partial = await ui.download('blindExport')
  assert.deepEqual(partial.map(r => r.choice), ['call', 'fold'])
  db.setAbort(false)
  await ui.send('blindFlush')
  await ui.send('blindFlush')
  assert.equal(ui.warnsOnClose(), false)
  assert.deepEqual(db.blind, partial)
  assert.equal(ui.warning(), '')
})
test('blind spacing: local midnight, 3/7 days, repeat error resets, original hypothesis stays fixed across reloads', async () => {
  const db = drillDB(), store = new Map()
  seedBlind(db, 1)
  const ui = app(store, db)
  const day = n => +new Date(2027, 2, 13 + n)
  ui.setTime(day(1) - 1000)
  await openBlind(ui)
  await ui.send('blindStart:0')
  await ui.send('workshop:11-0-call')
  await ui.send('workshop:11-1')
  await ui.send('workshop:11-1-call')
  await ui.send('close')
  await ui.send('blindHistory')
  assert.match(ui.dialog(), /今天沒有到期題/)
  for (const [n, choice, stage] of [[1,'fold',0], [4,'call',1], [5,'fold',0], [8,'fold',1], [15,'fold',2]]) {
    const restored = app(store, db)
    restored.setTime(day(n) - 1)
    await restored.send('blindLibrary')
    await restored.send('blindHistory')
    assert.doesNotMatch(restored.dialog(), /blindDue/)
    restored.setTime(day(n))
    await restored.send('blindHistory')
    assert.match(restored.dialog(), /練到期題 · 1 手/)
    await restored.send('blindDue')
    assert.match(restored.dialog(), /間隔複習 · 1 \/ 1/)
    assert.doesNotMatch(restored.dialog(), /首答 ·|原牌動作|門檻|跟注 EV|workshop:11-1|重打/)
    const count = db.blind.length
    await restored.send('workshop:11-1-call')
    assert.equal(db.blind.length, count)
    await restored.send('workshop:11-0-' + choice)
    assert.match(restored.dialog(), /首答 · 跟注/)
    const r = db.blind.at(-1)
    assert.equal(r.stage, stage)
    assert.equal(r.reviewOf, db.blind[0].at)
    assert.ok(r.delayed && r.retry)
    await restored.send('blindNext')
    assert.match(restored.dialog(), /最近 1 手/)
    assert.doesNotMatch(restored.dialog(), /blindDue/)
  }
  ui.setTime(day(50))
  await ui.send('blindHistory')
  assert.doesNotMatch(ui.dialog(), /排程中|blindDue/)
  assert.deepEqual(await ui.download('blindExport'), db.blind)
})
test('audit recomputes all four model grades, rejects changed numbers and leaves journals untouched', async () => {
  const db = drillDB(), ui = app(new Map(), db), D = require('../drill')
  const file = { format: 'riverlab-drills', schemaVersion: 1, streets: {} }
  const models = { push: require('../push'), flop: require('../turn').Flop, turn: require('../turn'), river: D }
  for (const [id, model] of Object.entries(models)) {
    const r = model.grade(model.deal('bet'), 1)
    const rows = [r, { ...r, loss: r.loss + 0.5 }, { ...r, freq: r.freq + 0.1 },
      { ...r, ev: [r.ev[0] + 1, r.ev[1]] }, D.unscored(r), null, { ...r, q: { model: 'future' } }]
    file.streets[id] = { model: r.q.model, rows }
  }
  const before = JSON.stringify(file)
  const result = await ui.audit(file)
  for (const id of Object.keys(models)) assert.deepEqual({ ...result[id] },
    { match: 1, mismatch: 3, unscored: 1, invalid: 2 })
  assert.equal(JSON.stringify(file), before)
  assert.equal((await ui.audit([file.streets.river.rows[0]])).river.match, 1)
  assert.equal(await ui.audit(file, () => false), null)
  await assert.rejects(ui.audit({ ...file, schemaVersion: 2 }))
  assert.equal(db.entries.length + db.pushes.length + db.flops.length + db.turns.length, 0)
})

function buttonRiver(size) {
  const { deal, act } = require('../engine')
  const t = deal(2, 18, 100, 4, 'Ts Th 2h 4d 6c 8s 9d'.split(' '))
  for (const a of ['fold','fold','fold','call','fold','call','call','call','call','call','call'])
    act(t, a)
  act(t, 'raise', size)
  act(t, 'call')
  return t
}
test('river transfer matches both seats and exact size, hides the assumption during a blind and keeps model results separate', async () => {
  const db = drillDB(), store = new Map(), ui = app(store, db)
  for (const hand of [headsUpRiver(), buttonRiver(2)]) {
    ui.inspect(hand)
    await ui.send('workshop:' + (hand.log.length - 1) + '-0-call')
    assert.doesNotMatch(ui.dialog(), /paired:/)
    assert.match(ui.dialog(), /獨立練習/)
  }
  ui.inspect(buttonRiver(2.5))
  await ui.send('workshop:12-0-call')
  assert.match(ui.dialog(), /BB 對 BTN · 100%/)
  await ui.send('paired:test')
  for (let i = 0; i < 5; i++) {
    assert.doesNotMatch(ui.html(), /原牌試算|AA、KK、QQ|跟注 EV/)
    await ui.send('coach.answer:1')
    await ui.send('coach.next')
  }
  assert.match(ui.html(), /原牌試算 · GTO 未評分/)
  assert.match(ui.html(), /等權，跟注 EV -2\.5 BB/)
  assert.equal(db.blind.length, 0)
  assert.equal(db.entries.length, 5)
  assert.ok(db.entries.every(r => r.blind && !r.retry && r.q.role === 'call' && r.q.bet === r.q.pot && !r.source))
  await ui.send('coach.retry:0')
  await ui.send('dr.answer:0')
  assert.equal(db.entries[5].retryOf, db.entries[0].at)
})

function backupFixture(streets) {
  const file = { format: 'riverlab-drills', schemaVersion: 1, complete: true, total: 0, streets: {} }
  for (const id of ['river','turn','push','flop']) {
    const rows = streets[id] || []
    file.total += rows.length
    file.streets[id] = { rows, model: id + '-lp-1', count: rows.length, skipped: 0, pending: 0,
      unscored: rows.filter(r => r.status === 'unscored').length, readStatus: 'ok' }
  }
  return file
}
function importRow(D, at, extra = {}) {
  return { ...D.grade(D.deal('bet'), 1), at, mode: 'mix', retry: false, ...extra }
}
test('import: atomic rollback, four-street reload, no duplicate, original records survive undo and subsequent practice', async () => {
  const db = drillDB(), ui = app(new Map(), db), D = require('../drill')
  const at = Date.now() - 50000
  const original = importRow(D, at)
  db.entries.push(original)
  const river = Array.from({ length: 28 }, (_,i) => importRow(D, at + i + 1))
  const file = backupFixture({ river: [original, ...river], turn: [importRow(require('../turn'), at)],
    push: [importRow(require('../push'), at)], flop: [importRow(require('../turn').Flop, at)] })
  file.streets.river.rows[1].privateField = 'not-for-import'
  file.streets.river.rows[1].q.email = 'not-for-import'
  const plan = await ui.restore.inspect(file)
  assert.deepEqual([...plan.issues], [])
  assert.equal(plan.count, 31)
  assert.equal(db.imports.length, 0)
  db.failImport(true)
  await assert.rejects(ui.restore.commit(plan))
  assert.equal(db.imports.length, 0)
  db.failImport(false)
  await ui.restore.commit(plan)
  await assert.rejects(ui.restore.commit(plan))
  assert.doesNotMatch(JSON.stringify(db.imports), /not-for-import/)
  const restored = app(new Map(), db)
  const second = await restored.restore.inspect(file)
  assert.equal(second.count, 0)
  assert.equal(second.issues.length, 0)
  await restored.send('street:river')
  await restored.send('dr.history')
  const saved = await restored.download('dr.backup')
  assert.equal(saved.total, 32)
  assert.deepEqual(saved.streets.river.rows.map(r => r.at), [original, ...river].reverse().map(r => r.at))
  assert.deepEqual(db.entries, [original])
  await restored.send('dr.train')
  await restored.send('dr.answer:0')
  const later = structuredClone(db.entries)
  assert.equal(later.length, 2)
  await assert.rejects(restored.restore.commit(second, true))
  await restored.restore.commit(await restored.restore.undoPreview(), true)
  assert.deepEqual(db.entries, later)
  const undone = app(new Map(), db)
  await undone.send('street:river')
  await undone.send('dr.history')
  assert.equal((await undone.download('dr.backup')).total, 2)
})
test('import: incomplete blind, mixed street, conflicting answer, bad model and missing retry parent quarantine the whole file', async () => {
  const db = drillDB(), ui = app(new Map(), db), D = require('../drill')
  const at = Date.now() - 60000
  const group = { mode: 'coach', coachId: 'abc-123', blind: true, coachIndex: 0 }
  const row = importRow(D, at, group)
  const conflict = { ...D.grade(row.q, 0), ...group, retry: false, at }
  const file = backupFixture({
    river: [row, conflict, importRow(D, at + 3, {mode: 'manual', retry: true, retryOf: at - 1}),
      { q: { model: 'unknown' } }],
    turn: [importRow(require('../turn'), at + 1, { ...group, coachIndex: 1 })],
  })
  const plan = await ui.restore.inspect(file)
  for (const text of ['同課混用', '盲測未完成', '同題紀錄衝突', '未知模型', '重練來源'])
    assert.ok(plan.issues.some(s => s.includes(text)), text)
  await assert.rejects(ui.restore.commit(plan))
  assert.equal(db.imports.length, 0)
})
test('import: delayed review must match the original, due time, stage and exact suit permutation', async () => {
  const D = require('../drill'), db = drillDB(), ui = app(new Map(), db)
  const at = Date.now() - 3 * 86400000
  let row
  for (let i = 0; i < 200 && !row?.loss; i++) row = importRow(D, at)
  assert.ok(row.loss > 0)
  const due = { ...D.grade(D.remix(row.q, 0), 0), at: at + 86400000, mode: 'delayed',
    retry: true, reviewStage: 1, reviewKey: D.reviewKey(row) }
  const manual = { ...D.grade(row.q, 0), at: at + 1, mode: 'manual', retry: true, retryOf: at }
  for (const changed of [{ reviewStage: 2 }, { at: at + 1 }, { reviewKey: 'wrong' }, { q: D.remix(row.q, 1) }]) {
    const bad = await ui.restore.inspect([{...due,...changed}, manual, row])
    assert.ok(bad.issues.length)
  }
  const plan = await ui.restore.inspect([due, manual, row])
  assert.deepEqual([...plan.issues], [])
  await ui.restore.commit(plan)
  const next = app(new Map(), db)
  await next.send('street:river')
  await next.send('dr.history')
  const rows = await next.drillDownload()
  assert.equal(rows.length, 3)
  assert.deepEqual(D.reviews(rows), D.reviews([due, manual, row]))
  assert.deepEqual(D.trend(rows, 7), D.trend([due, manual, row], 7))
})

test('import: completed course can be restored but cannot fill in an open blind lesson or publish after another tab writes', async () => {
  const store = new Map(), db = drillDB(), ui = app(store, db)
  const src = app(new Map(), drillDB()), now = Date.now() - 100000
  await src.send('nav:coach')
  await completeCoachBlock(src, 'coach.blind:river', now)
  await src.send('street:river')
  await src.send('dr.history')
  const file = await src.download('dr.backup')
  const before = await ui.restore.inspect(file)
  assert.equal(before.count, 5)
  assert.deepEqual([...before.issues], [])
  await ui.send('nav:coach')
  await ui.send('coach.blind:river')
  const saved = store.get('riverlab-coach-1')
  const replacement = structuredClone(file)
  replacement.streets.river.rows.forEach(r => r.coachId = JSON.parse(saved).id)
  const bad = await ui.restore.inspect(replacement)
  assert.ok(bad.issues.some(s => s.includes('進行中')))
  await assert.rejects(ui.restore.commit(bad))
  assert.equal(store.get('riverlab-coach-1'), saved)
  await ui.send('coach.answer:1')
  await assert.rejects(ui.restore.commit(before))
  const ok = await ui.restore.inspect(file)
  await ui.restore.commit(ok)
  const reloaded = app(store, db)
  await reloaded.send('nav:coach')
  await reloaded.send('coach.resume')
  assert.doesNotMatch(reloaded.html(), /課程和作答紀錄不一致|drFeedback/)
  await reloaded.send('street:river')
  await reloaded.send('dr.history')
  assert.equal((await reloaded.drillDownload()).length, 5)
  assert.equal((await reloaded.download('dr.backup')).total, 6)
})

test('river transfer recommendations require repeated first misses within one exact size and assumption', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const t = buttonRiver(2.5)
  const r = { model: 'river-range-1', status: 'unscored', at: Date.now() - 5000,
    index: 12, hero: 'BB', opponent: 'BTN', before: 5, call: 2.5, board: t.board,
    hole: t.p[0].hole, range: 0, choice: 'call', retry: false, callEV: -2.5 }
  const append = (i, more = {}) => db.blind.push({ ...r, id: [i,1,1,i], ...more })
  append(1)
  append(1)
  append(2, { retry: true })
  append(3, { range: 1 })
  append(4, { before: 7.5 })
  append(5, { hero: 'SB' })
  await ui.send('blindHistory')
  assert.doesNotMatch(ui.dialog(), /paired:guide/)
  append(6)
  await ui.send('blindHistory')
  assert.match(ui.dialog(), /2 手首答有 2 次/)
  assert.match(ui.dialog(), /paired:guide/)
  for (let i = 7; i < 12; i++) append(i, { choice: 'fold' })
  await ui.send('blindHistory')
  assert.doesNotMatch(ui.dialog(), /paired:guide/)
})

test('import: undo affects only the last batch, keeps unscored rows isolated and rejects a stale undo', async () => {
  const db = drillDB(), ui = app(new Map(), db), D = require('../drill')
  const a = D.unscored(importRow(D, Date.now() - 100))
  const b = importRow(D, Date.now() - 80)
  const first = await ui.restore.commit(await ui.restore.inspect([a]))
  const second = await ui.restore.commit(await ui.restore.inspect([a,b]))
  assert.equal(second.batches[1].count, 1)
  await assert.rejects(ui.restore.commit(first, true))
  db.failImport(true)
  await assert.rejects(ui.restore.commit(second, true))
  assert.equal(db.imports[0].batches.length, 2)
  db.failImport(false)
  await ui.restore.commit(second, true)
  const restored = app(new Map(), db)
  await restored.send('street:river')
  await restored.send('dr.history')
  const file = await restored.download('dr.backup')
  assert.equal(file.total, 1)
  assert.equal(file.unscored, 1)
  assert.equal(file.streets.river.rows[0].loss, null)
  assert.equal(file.streets.river.rows[0].at, a.at)
  assert.equal(db.entries.length, 0)
})

test('coach home counts all due originals, serves ten at once, and refreshes after a review', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('nav:coach')
  assert.match(await ui.blindCard(), /挑選手牌/)
  assert.doesNotMatch(await ui.blindCard(), /homeRiver:/)
  const t = buttonRiver(2.5)
  for (let i = 0; i < 12; i++) db.blind.push({
    model: 'river-range-1', at: Date.now() - 172800000 + i, id: [i,1,1,i],
    index: 12, hero: 'BB', opponent: 'BTN', before: 5, call: 2.5, board: t.board,
    hole: t.p[0].hole, range: 0, choice: 'call', retry: false, callEV: -2.5,
  })
  assert.match(await ui.blindCard(), /到期 12 手[\s\S]*複習 10 手[\s\S]*12 手首答有 12 次/)
  await ui.send('homeRiver:due')
  assert.match(ui.dialog(), /間隔複習 · 1 \/ 10/)
  assert.doesNotMatch(ui.dialog(), /跟注門檻|首答 ·/)
  await ui.send('workshop:12-0-fold')
  await ui.send('close')
  assert.match(await ui.blindCard(), /到期 11 手 · 最近 12 手首答/)
  await ui.send('homeRiver:test')
  assert.doesNotMatch(ui.html(), /blindHome|為什麼練這組|原牌試算/)
  await ui.send('coach.answer:1')
  await ui.send('coach.home')
  assert.match(ui.html(), /繼續盲測 · 已答 1/)
  assert.doesNotMatch(ui.html(), /blindHome|為什麼練這組|原牌試算/)
})

test('undo preview counts only retained dependents, allows backup and relinks on reimport', async () => {
  const D = require('../drill'), db = drillDB(), ui = app(new Map(), db)
  const at = Date.now() - 3 * 86400000
  let row
  for (let i = 0; i < 200 && !row?.loss; i++) row = importRow(D, at)
  assert.ok(row.loss > 0)
  const retry = { ...D.grade(row.q, 0), at: at + 1, mode: 'manual', retry: true, retryOf: at }
  await ui.restore.commit(await ui.restore.inspect([row, retry]))
  db.entries.push({ ...retry, at: at + 2 }, { ...D.grade(D.remix(row.q, 0), 0), at: at + 86400000,
    mode: 'delayed', retry: true, reviewStage: 1, reviewKey: D.reviewKey(row) })
  await ui.send('street:river')
  await ui.send('dr.history')
  await ui.send('importHistory')
  assert.match(ui.dialog(), /1 手重練會失去直接來源，1 手間隔作答/)
  const backup = await ui.download('backupBeforeUndo')
  assert.equal(backup.total, 4)
  await ui.send('undoImport:1')
  assert.equal(db.entries.length, 2)
  assert.equal(db.imports[0].batches.length, 0)
  const plan = await ui.restore.inspect(backup)
  assert.equal(plan.count, 2)
  await ui.restore.commit(plan)
  const restored = await ui.download('dr.backup')
  assert.deepEqual(D.reviews(restored.streets.river.rows), D.reviews(backup.streets.river.rows))
  assert.equal(restored.streets.river.rows.filter(r => !r.retry).length, 1)
  const stale = await ui.restore.undoPreview()
  db.entries.push({ ...retry, at: at + 3 })
  await assert.rejects(ui.restore.commit(stale, true))
})

test('standalone blind check replays EV and due links without writing, including cancel and duplicate files', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  seedBlind(db, 1)
  await openBlind(ui)
  const at = Date.now() - 3 * 86400000
  ui.setTime(at)
  await ui.send('blindStart:0')
  await ui.send('workshop:11-0-call')
  ui.setTime(at + 86400000)
  await ui.send('blindHistory')
  await ui.send('blindDue')
  await ui.send('workshop:11-0-fold')
  const rows = await ui.download('blindExport')
  assert.equal(rows.length, 2)
  const other = drillDB(), target = app(new Map(), other)
  assert.equal((await target.auditBlind(rows)).fresh, 2)
  assert.equal((await ui.auditBlind(rows.concat(rows))).duplicate, 4)
  const [r, review] = rows
  assert.equal((await target.auditBlind([review])).missing, 1)
  assert.equal((await target.auditBlind([r, {...review, stage: 2}])).missing, 1)
  assert.equal((await target.auditBlind([r, {...r, choice: 'fold'}])).conflict, 1)
  for (const changes of [{ callEV: 2 }, { hole: r.board.slice(0, 2) }, { wins: 99 },
    { assumption: ['AA'] }, { status: 'scored' }, { version: 'future' }, { privateField: 1 }])
    assert.equal((await target.auditBlind([{...r, ...changes}])).invalid, 1)
  let active = true
  assert.equal(await target.auditBlind(Array(200).fill(r), () => active, () => { active = false }), null)
  assert.deepEqual(db.blind, rows)
  assert.equal(other.blind.length, 0)
})

test('weight class: blank first view, exact crossing sides, no model scores, retries and recovery', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  await ui.send('nav:coach')
  await ui.send('weight:start')
  const spot = { hole: ['Ts','Th'], board: ['2h','4d','6c','8s','9d'], before: 6, call: 2 }
  ui.weight.prepare({ ...spot, secret: 'never' })
  await ui.send('weight:table')
  assert.doesNotMatch(ui.round(), /打平|反例|跟注較高|棄牌較高/)
  await Promise.all([ui.send('weight:fold'), ui.send('weight:call')])
  assert.match(ui.round(), /打平權重約 0.375/)
  assert.equal(db.weights.length, 1)
  await ui.send('weight:other')
  assert.doesNotMatch(ui.round(), /打平權重/)
  await ui.send('weight:call')
  assert.ok(db.weights[0].ev * db.weights[1].ev < 0)
  await ui.send('weight:retry')
  db.setAbort(true)
  await ui.send('weight:fold')
  assert.ok(ui.warnsOnClose())
  assert.equal(db.weights.length, 2)
  db.setAbort(false)
  await ui.send('weight:flush')
  assert.equal(ui.warnsOnClose(), false)
  const rows = await app(new Map(), db).download('weight:export')
  assert.deepEqual(rows.map(r => r.retry), [false, true, true])
  assert.equal(rows[2].weight, rows[1].weight)
  assert.ok(rows.every(r => r.status === 'unscored' && !r.secret))
  assert.equal(db.blind.length + db.entries.length, 0)
  await ui.send('weight:all')
  assert.match(ui.round(), /初次作答 1 筆/)
  await ui.send('weight:open-0')
  assert.match(ui.round(), /回看已存作答/)
  assert.equal(db.weights.length, 3)
  await ui.send('weight:retry')
  assert.doesNotMatch(ui.round(), /打平權重/)
  assert.equal(ui.weight.question({...spot, call: 4}, 'practice', false, 75).result.ev, 0)
  const blocked = ui.weight.question({...spot, hole: ['As','Ah'], board: ['Ac','Ad','7s','9d','3h']}, 'practice')
  assert.equal(blocked.data.ak.n, 0)
  assert.equal(blocked.result.crossing, null)
})

test('blind v1 backup: reject truncation, roll back failures, retain native answers and undo latest batch only', async () => {
  const db = drillDB(), src = app(new Map(), db)
  seedBlind(db, 2)
  await openBlind(src)
  src.setTime(Date.now() - 2 * 86400000)
  await src.send('blindStart:0')
  await src.send('workshop:11-0-call')
  await src.send('blindNext')
  await src.send('workshop:11-0-fold')
  const file = await src.download('blindBackup')
  assert.equal(file.total, 2)
  assert.equal(file.pending, 0)
  assert.equal(file.model, 'river-range-1')
  assert.ok(file.rows.every(r => r.day && Number.isInteger(r.offset)))
  const fresh = drillDB(), ui = app(new Map(), fresh)
  for (const bad of [{ total: 3 }, { rows: file.rows.slice(1) }, { complete: false },
    { pending: 3 }, { schemaVersion: 2 }, { model: 'unknown' }])
    await assert.rejects(ui.auditBlind({...file, ...bad}))
  const report = await ui.auditBlind(file)
  assert.equal(report.plan.before, 0)
  assert.equal(report.plan.after, 1)
  fresh.failImport(true)
  await assert.rejects(ui.blindImport.commit(report.plan))
  assert.equal(fresh.blind.length, 0)
  fresh.failImport(false)
  fresh.blind.push(file.rows[1])
  await assert.rejects(ui.blindImport.commit(report.plan))
  const second = await ui.auditBlind(file)
  assert.equal(second.duplicate, 1)
  await ui.blindImport.commit(second.plan)
  const reload = app(new Map(), fresh)
  assert.equal((await reload.auditBlind(file)).duplicate, 2)
  assert.doesNotMatch(JSON.stringify(await reload.download('blindBackup')), /importBatch|deck|winners|account/)
  await reload.send('blindHistory')
  const undo = await reload.undoBlind()
  assert.equal(undo.after, 0)
  await reload.send('undoBlind')
  assert.deepEqual(fresh.blind, [file.rows[1]])
  await reload.blindImport.commit((await reload.auditBlind(file)).plan)
  assert.match(await reload.blindCard(), /最近 2 手首答/)
  await reload.send('blindHistory')
  await reload.send('blindDue')
  await reload.send('workshop:11-0-fold')
  await reload.send('blindHistory')
  assert.match((await reload.undoBlind()).issue, /失去來源/)
  assert.equal(fresh.blind.length, 3)
})
test('blind v1 uses original local dates across zones and refuses a conflicting first answer', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  seedBlind(db, 1)
  await openBlind(ui)
  await ui.send('blindStart:0')
  await ui.send('workshop:11-0-call')
  const [r] = await ui.download('blindExport')
  const t = Date.UTC(2025,9,8,15,59)
  const earlier = {...r, at:t, offset:-480, day:'2025-10-08'}
  const next = {...earlier, at:t+120000, day:'2025-10-09', retry:true,
    delayed:true, reviewOf:t, stage:0, choice:'fold'}
  const empty = app(new Map(), drillDB())
  assert.equal((await empty.auditBlind([earlier,next])).fresh, 2)
  assert.equal((await empty.auditBlind([{...earlier,day:'2025-10-09'}])).invalid, 1)
  assert.equal((await empty.auditBlind([earlier,{...next,day:'2025-10-08',offset:0}])).missing, 1)
  assert.match((await ui.auditBlind([earlier])).plan.issue, /替換/)
  const old = {...earlier,version:'1.3.9'}
  delete old.day
  delete old.offset
  assert.equal((await empty.auditBlind([old])).legacy, true)
})

test('weight recommendation excludes repeats, requires a recent miss and transfers only the bet size', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const add = (card, extra = {}) => db.weights.push({ model:'river-weight-1', weight:37,
    before:6, call:2, choice:'call', expected:'fold', at:Date.now(),
    hole:['Ts','Th'], board:['2h','4d','6c','8s',card], retry:false, ...extra })
  add('9d')
  add('9d')
  add('9c', {retry:true})
  await ui.send('weight:start')
  await ui.send('weight:all')
  assert.doesNotMatch(ui.round(), /weight:target/)
  add('9s')
  await ui.send('weight:miss')
  assert.match(ui.round(), /2 手有 2 手判斷不符/)
  await ui.send('weight:target')
  assert.match(ui.round(), /同尺度新題[\s\S]*下注前 4 BB，對手下注 2 BB/)
  assert.doesNotMatch(ui.round(), /打平權重|判斷不符/)
  for (const c of ['9c','9h','5d','5c','5s']) add(c, {choice:'fold'})
  await ui.send('weight:all')
  assert.doesNotMatch(ui.round(), /weight:target/)
})

async function weightMisses(ui, time) {
  await ui.send('weight:start')
  for (const [i, card] of ['9d','9c'].entries()) {
    ui.setTime(time + i)
    ui.weight.prepare({ hole: ['Ts','Th'], board:['2h','4d','6c','8s',card], before:6, call:2 })
    await ui.send('weight:table')
    await ui.send('weight:tie')
  }
  await ui.send('weight:all')
}
test('weight quiz resumes on another day, rejects stale tabs, and hides all five until commit', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const today = +new Date(2026,5,7,12)
  await weightMisses(ui, today)
  assert.match(ui.round(), /同尺度盲測 5 手/)
  await ui.send('weight:blind')
  assert.doesNotMatch(ui.round(), /權益|算式|判斷不符|吻合|打平|EV/)
  const other = app(new Map(), db)
  other.setTime(today + 100)
  await other.send('weight:blind')
  await Promise.all([ui.send('weight:q-0-fold'),ui.send('weight:q-0-call')])
  await other.send('weight:q-0-call')
  assert.match(other.round(), /未寫入/)
  assert.equal(db.weights.at(-1).answers.length, 1)
  assert.equal((await ui.download('weight:export')).length, 2)
  await ui.send('close')
  const next = app(new Map(), db)
  next.setTime(today+86400000)
  await next.send('weight:blind')
  assert.match(next.round(), /2 \/ 5/)
  for (let i = 1; i < 4; i++) {
    await next.send('weight:q-'+i+'-call')
    assert.doesNotMatch(next.round(), /權益|吻合|打平|EV/)
  }
  db.failImport(true)
  await next.send('weight:q-4-fold')
  assert.equal(db.weights.length, 3)
  assert.equal(db.weights.at(-1).answers.length, 4)
  db.failImport(false)
  await next.send('weight:q-4-fold')
  assert.match(next.round(), /同日盲測 · 本組吻合/)
  const entries = db.weights.filter(r=>r.quiz)
  assert.equal(new Set(entries.map(r=>r.board.slice().sort().join())).size,5)
  assert.ok(entries.every(r=>r.before===6 && r.call===2 && r.status==='unscored'))
  await next.send('weight:all')
  assert.match(next.round(), /初次作答 2 筆/)
  assert.match(next.round(), /隔日驗收/)
  await next.send('weight:blind')
  for (let i=0;i<5;i++) await next.send('weight:q-'+i+'-tie')
  assert.match(next.round(), /跨日盲測 · 本組吻合/)
  await next.send('weight:open-0')
  assert.match(next.round(), /回看已存作答/)
  await next.send('weight:following')
  assert.match(next.round(), /盲測解析 2 \/ 5/)
  await next.send('weight:report')
  assert.match(next.round(), /跨日盲測 · 本組吻合/)
  await next.send('weight:open-0')
  await next.send('weight:retry')
  await next.send('weight:fold')
  assert.equal(db.weights.at(-1).retry,true)
  assert.equal(db.weights.at(-1).parent,db.weights.at(-6).id)
  await next.send('weight:all')
  assert.doesNotMatch(next.round(), /隔日驗收/)
  assert.equal(db.blind.length+db.entries.length,0)
})

test('weight backup validates five-question sources and scores, atomically merges and protects later retries', async () => {
  const src = app(new Map(),drillDB())
  const at = Date.now() - 86400000
  await weightMisses(src,at)
  src.setTime(at+100)
  await src.send('weight:blind')
  await src.send('weight:q-0-fold')
  const active = await src.download('weight:backup')
  assert.equal(active.total, 2)
  assert.equal(active.excludedActive, true)
  for (let i=1;i<5;i++) await src.send('weight:q-'+i+'-call')
  await src.send('weight:open-0')
  await src.send('weight:retry')
  await src.send('weight:call')
  const file = await src.download('weight:backup')
  assert.equal(file.total,8)
  assert.equal(file.excludedActive,false)
  const db = drillDB(), dest = app(new Map(),db)
  const { inspect, commit, undoPreview } = dest.weight
  for (const bad of [{total:7},{complete:false},{schemaVersion:3},{pending:10},{model:'unknown'}])
    await assert.rejects(inspect({...file,...bad}))
  for (const patch of [{ev:999}, {crossing:1}, {parent:'oops'}, {weight:-2}, {source:'invalid'},
    {day:'2021-01-01'}, {hole:['Ts','Ts']}, {hidden:'private'}]) {
    const corrupted = structuredClone(file)
    Object.assign(corrupted.rows.at(-1),patch)
    assert.ok((await inspect(corrupted)).issue)
  }
  assert.match((await inspect(file.rows.slice(0,6))).issue,/盲測/)
  assert.match((await inspect(file.rows.slice(2))).issue,/初答/)
  assert.match((await inspect([file.rows.at(-1)])).issue,/來源/)
  const plan = await inspect(file)
  assert.equal(plan.issue,'')
  db.failImport(true)
  await assert.rejects(commit(plan))
  assert.equal(db.weights.length,0)
  db.failImport(false)
  await commit(plan)
  await assert.rejects(commit(plan))
  assert.equal((await inspect(file)).duplicate,8)
  const reloaded = app(new Map(),db)
  assert.deepEqual(await reloaded.download('weight:backup'),file)
  await commit(undoPreview(db.weights))
  assert.equal(db.weights.length,0)
  await commit(await inspect(file))
  await reloaded.send('weight:start')
  await reloaded.send('weight:exams')
  await reloaded.send('weight:open-0')
  await reloaded.send('weight:retry')
  await reloaded.send('weight:fold')
  const undo = undoPreview(db.weights)
  assert.match(undo.issue,/來源/)
  await assert.rejects(commit(undo))
  assert.equal(db.weights.length,9)
})
test('legacy weight rows require unambiguous source and cancellation is read-only', async () => {
  const ui = app(new Map(), drillDB())
  await weightMisses(ui,Date.now()-5000)
  const [r] = await ui.download('weight:export')
  for (const k of ['id','day','offset']) delete r[k]
  r.version='1.3.10'
  const retry = {...r, retry:true, at:r.at+2}
  const target = app(new Map(),drillDB())
  const plan = await target.weight.inspect([r,retry])
  assert.ok(plan.legacy && !plan.issue)
  assert.match((await target.weight.inspect([r,{...r,at:r.at+1},retry])).issue,/唯一來源/)
  let active=true
  assert.equal(await target.weight.inspect(Array(200).fill(r),()=>active,()=>{ active=false }),null)
  assert.equal((await ui.download('weight:export')).length,2)
})

test('two weight reviews preserve separate progress and require a later start for cross-day credit', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const today = +new Date(2026,5,7,12)
  await weightMisses(ui,today)
  await ui.send('weight:blind')
  await ui.send('weight:q-0-fold')
  await ui.send('close')
  await ui.send('weight:start')
  for (const card of ['9d','9c']) {
    ui.setTime(today+200)
    ui.weight.prepare({hole:['Ts','Th'],board:['2h','4d','6c','8s',card],before:8,call:4})
    await ui.send('weight:table')
    await ui.send('weight:tie')
  }
  await ui.send('weight:all')
  assert.match(ui.round(), /個人複習 · 2 種尺度/)
  assert.match(ui.round(), /最近失誤 2026-06-07/)
  assert.match(ui.round(), /weight:blind-0.5/)
  assert.match(ui.round(), /weight:blind-1"/)
  ui.setTime(today+86400000)
  await ui.send('weight:blind-1')
  await ui.send('weight:q-0-call')
  await ui.send('weight:q-1-fold')
  await ui.send('close')
  const next = app(new Map(),db)
  next.setTime(today+86400100)
  await next.send('weight:start')
  await next.send('weight:all')
  assert.match(next.round(), /待跨日驗收 3 手 · 本組尚餘 3 手/)
  assert.match(next.round(), /待跨日驗收 5 手 · 本組尚餘 4 手/)
  await next.send('weight:blind-0.5')
  assert.match(next.round(), /2 \/ 5[\s\S]*對手下注 2 BB/)
  for (let i=1;i<5;i++) await next.send('weight:q-'+i+'-call')
  await next.send('weight:all')
  assert.match(next.round(), /隔日驗收/)
  await next.send('weight:blind-1')
  assert.match(next.round(), /3 \/ 5[\s\S]*對手下注 4 BB/)
  for (let i=2;i<5;i++) await next.send('weight:q-'+i+'-call')
  await next.send('weight:all')
  assert.match(next.round(), /已完成跨日驗收/)
  assert.equal(db.weights.filter(r=>r.quiz).length,10)
  assert.equal((await next.weight.inspect(await next.download('weight:backup'))).issue,'')
})

test('weight recap uses recorded days, first ever and latest per category with drill-down', async () => {
  const db = drillDB(), ui = app(new Map(), db)
  const now = +new Date(2026,5,30,12)
  ui.setTime(now)
  const add = (card,age,extra) => db.weights.push({model:'river-weight-1',weight:50,
    before:6,call:2,choice:'call',expected:'fold',at:now-age*86400000,
    hole:['Ts','Th'],board:['2h','4d','6c','8s',card],retry:false,...extra})
  add('9c',30)
  add('9c',1)
  add('9d',29)
  add('9h',7)
  add('9s',6)
  add('5c',1,{day:'2026-06-23'})
  add('5s',1,{before:8,call:4})
  add('9s',2,{retry:true})
  add('9s',1,{retry:true,choice:'fold'})
  add('5d',1,{quiz:'blind'})
  await ui.send('weight:history')
  await ui.send('weight:days7')
  assert.match(ui.round(), /days7_first_0.5"[^>]*>首答 0 \/ 1/)
  assert.match(ui.round(), /days7_first_1"[^>]*>首答 0 \/ 1/)
  assert.match(ui.round(), /重試 1 \/ 1/)
  assert.match(ui.round(), /盲測 0 \/ 1/)
  await ui.send('weight:days30')
  assert.match(ui.round(), /days30_first_0.5"[^>]*>首答 0 \/ 4/)
  await ui.send('weight:days7_retry_0.5')
  assert.match(ui.round(), /50% 底池 · 重試 1 手/)
  assert.equal(ui.round().match(/weight:open-/g).length,1)
  await ui.send('weight:open-0')
  assert.match(ui.round(), /回看已存作答/)
})

test('range lesson conceals results, handles blockers and ties, retries unchanged and separates grades', async () => {
  const db = drillDB(), ui = app(new Map(),db)
  await ui.send('weight:range')
  ui.weight.prepare({hole:['2s','3d'],board:['As','Ks','Qs','Js','Ts'],before:6,call:2,private:'hidden'})
  await ui.send('weight:compare')
  assert.doesNotMatch(ui.round(),/EV 差值|佔比|反例|勝率|權益|hidden/)
  await Promise.all([ui.send('weight:pick-tie'),ui.send('weight:pick-b')])
  assert.match(ui.round(),/判斷吻合 · 你選等值/)
  assert.match(ui.round(),/EV 差值 B − A = 0 BB/)
  assert.match(ui.round(),/反例檢查/)
  assert.equal(db.weights.length,1)
  assert.equal(db.weights[0].status,'unscored')
  assert.equal(db.weights[0].private,undefined)
  await ui.send('weight:rangeRetry')
  assert.doesNotMatch(ui.round(),/EV 差值|佔比|反例/)
  await ui.send('weight:pick-a')
  assert.equal(db.weights[1].parent,db.weights[0].id)
  assert.deepEqual(db.weights[1].a,db.weights[0].a)
  assert.deepEqual(db.weights[1].b,db.weights[0].b)
  await ui.send('weight:rangeNext')
  assert.match(ui.round(),/下注前 4 BB，對手下注 2 BB/)
  await ui.send('weight:pick-b')
  assert.notDeepEqual(db.weights[2].board,db.weights[0].board)
  ui.weight.prepare({hole:['Ac','Ad'],board:['Ah','As','3c','7d','9s'],before:8,call:4})
  await ui.send('weight:compare')
  await ui.send('weight:pick-tie')
  assert.match(ui.round(),/AA · 6 → 0 組 · 全被阻擋/)
  await ui.send('weight:all')
  assert.match(ui.round(),/權重短課 · 共 0 筆/)
  assert.doesNotMatch(ui.round(),/個人複習/)
  await ui.send('weight:ranges')
  assert.match(ui.round(),/範圍短課 · 共 4 筆/)
  await ui.send('weight:open-0')
  assert.match(ui.round(),/回看已存作答/)
  assert.equal(db.entries.length+db.blind.length,0)
})

test('range backup recomputes both EVs, checks zero support and parent weights, merges and undoes', async () => {
  const db = drillDB(), ui = app(new Map(),db)
  await ui.send('weight:start')
  await ui.send('weight:fold')
  ui.weight.prepare({hole:['Ts','Th'],board:['2h','4d','6c','8s','9d'],before:6,call:2})
  await ui.send('weight:compare')
  await ui.send('weight:pick-b')
  assert.match(ui.round(),/反例 · A 不變/)
  await ui.send('weight:rangeRetry')
  await ui.send('weight:pick-a')
  const file = await ui.download('weight:backup')
  assert.equal(file.schemaVersion,2)
  assert.equal(file.total,3)
  const copy = drillDB(), dest = app(new Map(),copy)
  const plan = await dest.weight.inspect(file)
  assert.equal(plan.issue,'')
  for (const change of [{delta:100},{evA:999},{evB:999},{a:[0,0,0,0,0]},
    {b:[1,2,3,4,201]},{a:[1]},{status:'scored'},{weight:1},{choice:'call'},{private:true}]) {
    const altered = structuredClone(file)
    Object.assign(altered.rows[1],change)
    assert.ok((await dest.weight.inspect(altered)).issue)
  }
  const altered = structuredClone(file)
  const retry = altered.rows[2]
  Object.assign(retry,{a:[100,100,100,0,0],b:[0,0,0,100,100],evA:-2,evB:6,delta:8,expected:'b'})
  assert.match((await dest.weight.inspect(altered)).issue,/範圍重試/)
  await dest.weight.commit(plan)
  assert.equal((await dest.weight.inspect(file)).duplicate,3)
  await dest.weight.commit(dest.weight.undoPreview(copy.weights))
  assert.equal(copy.weights.length,0)
})

test('range answer lists all 34 pairs with both blockers or a public showdown result', async () => {
  const ui = app(new Map(),drillDB())
  await ui.send('weight:start')
  ui.weight.prepare({hole:['Ac','Kd'],board:['Ts','Js','Qs','Ks','As'],before:6,call:2})
  await ui.send('weight:compare')
  assert.doesNotMatch(ui.round(), /comboList/)
  await ui.send('weight:pick-tie')
  const html = ui.round()
  assert.equal(html.match(/<li>/g).length,34)
  assert.equal(html.match(/<span>平分<\/span>/g).length,9)
  assert.match(html,/A♠ A♣<\/b><span>公牌 A♠、手牌 A♣/)
  assert.match(html,/A♣ K♦<\/b><span>手牌 A♣、手牌 K♦/)
  assert.match(html,/AKs · 剩 1 \/ 4 組/)
})

test('range plan uses first distinct spots, explains errors, opens evidence and transfers only sizing', async () => {
  const db = drillDB(), ui = app(new Map(),db)
  await ui.send('weight:rangeLog')
  assert.match(ui.round(),/入門題/)
  await ui.send('weight:starter')
  assert.doesNotMatch(ui.round(),/EV 差值/)
  await ui.send('weight:pick-a')
  assert.equal(db.weights[0].expected,'b')
  assert.match(ui.round(),/為什麼是B 較高/)
  assert.match(ui.round(),/0 ÷ 18<br>&lt; B　16 ÷ 34/)
  assert.match(ui.round(),/權益 × 8 − 2 BB/)
  await ui.send('weight:rangeRetry')
  await ui.send('weight:pick-a')
  await ui.send('weight:starter')
  await ui.send('weight:pick-tie')
  ui.weight.prepare({hole:['2c','3d'],board:['As','Ks','Qs','Js','Ts'],before:6,call:2})
  await ui.send('weight:compare')
  await ui.send('weight:pick-b')
  assert.match(ui.round(),/兩邊權益相等/)
  await ui.send('weight:ranges')
  assert.match(ui.round(),/50% 底池 · 2 \/ 2 手不符/)
  assert.match(ui.round(),/等值誤判 1 手 · 方向相反 1 手/)
  await ui.send('weight:examples_0.5')
  assert.equal(ui.round().match(/weight:open-/g).length,2)
  await ui.send('weight:open-0')
  assert.match(ui.round(),/回看已存作答/)
  await ui.send('weight:focus-0.5')
  assert.match(ui.round(),/下注前 4 BB，對手下注 2 BB/)
  assert.doesNotMatch(ui.round(),/EV 差值|方向相反/)
  await ui.send('weight:pick-tie')
  assert.equal(ui.weight.rangePlan(db.weights).count,3)
  const lots = Array.from({length:31},(_,i)=>({...db.weights[0],id:'row-'+i,at:i,
    before:i+4,choice:i?'b':'a'}))
  const plan = ui.weight.rangePlan(lots.concat({...lots[0],at:40,choice:'a'}))
  assert.equal(plan.count,30)
  assert.equal(plan.topics.length,0)
})

test('range interval reviews rotate all suits, persist the 1/3/7 schedule and isolate manual retries', async () => {
  const db = drillDB(), ui = app(new Map(),db)
  const day = n => +new Date(2026,5,1+n,12)
  ui.setTime(day(0))
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  await ui.send('weight:rangeRetry')
  await ui.send('weight:pick-b')
  await ui.send('weight:ranges')
  assert.match(ui.round(), /下次範圍複習 2026-06-02/)
  assert.doesNotMatch(ui.round(), /weight:rangeDue/)
  const other = app(new Map(),db)
  other.setTime(day(1))
  await other.send('weight:rangeDue')
  for (const [d,gap] of [[1,1],[4,3],[11,7]]) {
    const next = app(new Map(),db)
    next.setTime(day(d))
    await next.send('weight:rangeDue')
    assert.match(next.round(), /間隔複習/)
    assert.doesNotMatch(next.round(),/結果|EV 差值|誤判|同題對照|首次 ·/)
    if (d===1) {
      db.failImport(true)
      await next.send('weight:pick-b')
      assert.equal(db.weights.length,2)
      db.failImport(false)
    }
    await next.send('weight:pick-b')
    const r = db.weights.at(-1)
    assert.match(next.round(),/首次 · 2026-06-01 · A 較高/)
    assert.match(next.round(),/這次複習 .*B 較高/)
    assert.equal(r.interval,gap)
    assert.equal(r.parent,db.weights[0].id)
    assert.equal(r.delta,db.weights[0].delta)
    assert.ok(r.hole.concat(r.board).every((c,i)=>c!==db.weights[0].hole.concat(db.weights[0].board)[i]))
    if (d===1) {
      await other.send('weight:pick-b')
      assert.equal(db.weights.length,3)
      await next.send('weight:rangeRetry')
      await next.send('weight:pick-a')
      assert.equal(db.weights.at(-1).parent,r.id)
    }
    assert.equal(next.weight.rangePlan(db.weights).due.length,0)
    if (d===11) assert.match(next.round(),/完成三次/)
  }
  const file = await ui.download('weight:backup')
  const copy = drillDB(), dest = app(new Map(),copy)
  dest.setTime(day(12))
  const plan = await dest.weight.inspect(file)
  assert.equal(plan.issue,'')
  await dest.weight.commit(plan)
  assert.equal(dest.weight.rangePlan(copy.weights).pending.length,0)
  await dest.send('weight:rangeLog')
  await dest.send('weight:open-0')
  assert.match(dest.round(),/上次複習 · 2026-06-05 · B 較高/)
  assert.match(dest.round(),/同題對照 · 7 天間隔/)
  const damaged = structuredClone(file)
  damaged.rows.at(-1).interval=1
  assert.match((await app(new Map(),drillDB()).weight.inspect(damaged)).issue,/間隔複習/)
})

test('range review misses restart tomorrow and merging conflicting days cannot skip an interval',async()=>{
  const db = drillDB(), ui = app(new Map(),db)
  ui.setTime(+new Date(2026,5,1,12))
  await ui.send('weight:starter')
  await ui.send('weight:pick-tie')
  ui.setTime(+new Date(2026,5,8,12))
  await ui.send('weight:rangeDue')
  await ui.send('weight:pick-a')
  assert.equal(ui.weight.rangePlan(db.weights).pending[0].date,'2026-06-09')
  const rows = await ui.download('weight:export')
  rows.push({...rows[1],id:'duplicate-review'})
  assert.match((await ui.weight.inspect(rows)).issue,/間隔複習/)
})

test('v3 portable quizzes verify order, conflict, duplicate, atomic transfer and resumption',async()=>{
  const start = +new Date(2026,5,7,12)
  const source = app(new Map(),drillDB())
  await weightMisses(source,start)
  source.setTime(start+500)
  await source.send('weight:blind')
  await source.send('weight:q-0-call')
  source.setTime(start+900)
  await source.send('weight:q-1-fold')
  const file = await source.download('weight:transfer')
  assert.equal(file.activeCount,1)
  assert.equal(file.sessions[0].answered,2)
  assert.doesNotMatch(JSON.stringify(file.sessions),/expected|evA|importBatch|equity/)
  const db = drillDB(), dest = app(new Map(),db)
  dest.setTime(start+1500)
  await assert.rejects(dest.weight.inspect({...file,activeCount:2}))
  for (const edit of [
    s=>s.questions.reverse(),s=>s.questions.pop(),s=>s.answers.reverse(),
    s=>s.answers[1].at=s.answers[0].at-1,s=>s.questions[2].weight=300,s=>s.answers[0].hidden=true,
    s=>s.questions[1]={...s.questions[0],step:1},s=>s.answered=1,s=>s.basis='2020-02-02',
    s=>s.questions[1].before=10,s=>s.answers[0].choice='invalid'
  ]) {
    const bad = structuredClone(file)
    edit(bad.sessions[0])
    assert.ok((await dest.weight.inspect(bad)).issue)
  }
  const plan = await dest.weight.inspect(file)
  assert.equal(plan.issue,'')
  assert.equal(plan.count,3)
  assert.match(plan.progress[0],/已答 2/)
  db.failImport(true)
  await assert.rejects(dest.weight.commit(plan))
  assert.equal(db.weights.length,0)
  db.failImport(false)
  await dest.weight.commit(plan)
  const copy = app(new Map(),db)
  copy.setTime(start+3000)
  assert.deepEqual(await copy.download('weight:transfer'),file)
  const duplicate = await copy.weight.inspect(file)
  assert.equal(duplicate.duplicate,3)
  assert.equal(duplicate.count,0)
  await copy.send('weight:blind')
  assert.match(copy.round(), /3 \/ 5/)
  assert.doesNotMatch(copy.round(), /權益|結果|吻合/)
  await copy.send('weight:q-2-call')
  const conflict = await copy.weight.inspect(file)
  assert.match(conflict.issue,/不同進度/)
  await assert.rejects(copy.weight.commit(conflict))
  await copy.send('weight:q-3-fold')
  await copy.send('weight:q-4-fold')
  assert.match(copy.round(),/本組吻合/)
  assert.deepEqual(db.weights.filter(r=>r.quiz).map(r=>r.choice),['call','fold','call','fold','fold'])
  assert.ok((await copy.weight.inspect(file)).issue)
  assert.ok(copy.weight.undoPreview(db.weights).issue)
})

test('range blind saves five unseen spots, resumes, resists stale tabs and keeps review and first samples separate', async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  const at=+new Date(2026,6,2,12)
  ui.setTime(at)
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  await ui.send('weight:ranges')
  assert.match(ui.round(), /weight:rangeQuiz-0.5/)
  await ui.send('weight:rangeQuiz-0.5')
  const session=db.weights.at(-1)
  assert.equal(session.kind,'range-quiz')
  assert.equal(new Set([db.weights[0],...session.questions].map(q=>[...q.hole].sort()+'-'+[...q.board].sort())).size,6)
  assert.ok(session.questions.every(q=>q.before===6&&q.call===2))
  const stale=app(new Map(),db)
  stale.setTime(at+1)
  await stale.send('weight:rangeQuiz-0.5')
  await ui.send('weight:q-0-a')
  await stale.send('weight:q-0-b')
  assert.match(stale.round(), /未寫入/)
  assert.equal(db.weights.at(-1).answers.length,1)
  assert.equal((await ui.download('weight:export')).length,1)
  const next=app(new Map(),db)
  next.setTime(at+86400000)
  await next.send('weight:rangeQuiz-0.5')
  for(let i=1;i<5;i++){
    assert.ok(next.round().includes('範圍盲測 · '+(i+1)+' / 5'))
    assert.doesNotMatch(next.round(),/權益|反例|EV 差值|吻合|答案|原題重試|方向相反/)
    if(i===4){
      db.failImport(true)
      await next.send('weight:q-4-a')
      assert.equal(db.weights.at(-1).answers.length,4)
      db.failImport(false)
    }
    await next.send('weight:q-'+i+'-tie')
  }
  assert.match(next.round(), /範圍盲測 · 吻合/)
  assert.equal(db.weights.filter(r=>r.quiz&&r.status==='unscored').length,5)
  const plan=next.weight.rangePlan(db.weights)
  assert.equal(plan.count,1)
  assert.equal(plan.due.length,1)
  await next.send('weight:open-0')
  assert.match(next.round(),/權益[\s\S]*EV 差值[\s\S]*反例/)
  await next.send('weight:following')
  assert.match(next.round(),/範圍盲測解析 · 2 \/ 5/)
  await next.send('weight:report')
  assert.match(next.round(),/本組|單組結果/)
  await next.send('weight:open-2')
  await next.send('weight:rangeRetry')
  await next.send('weight:pick-b')
  assert.equal(db.weights.at(-1).parent,db.weights[3].id)
  const file=await next.download('weight:backup')
  assert.equal((await next.weight.inspect(file)).issue,'')
  assert.ok((await next.weight.inspect(file.rows.slice(0,5))).issue)
  assert.ok((await next.weight.inspect(file.rows.slice(1))).issue)
})

test('v4 restores parallel range and weight quizzes at the same size, rejects collisions and invalid weights',async()=>{
  const src=app(new Map(),drillDB()), at=+new Date(2026,6,2,12)
  await weightMisses(src,at)
  await src.send('weight:blind')
  await src.send('weight:q-0-call')
  await src.send('close')
  await src.send('weight:starter')
  await src.send('weight:pick-a')
  await src.send('weight:rangeQuiz-0.5')
  await src.send('weight:q-0-b')
  await src.send('weight:q-1-tie')
  const file=await src.download('weight:transfer')
  assert.equal(file.schemaVersion,4)
  assert.equal(file.activeCount,2)
  assert.equal(file.total,3)
  const db=drillDB(), dest=app(new Map(),db)
  dest.setTime(at+100)
  for(const edit of [
    s=>s.questions[0].a.fill(0),s=>s.questions[1].b[2]=-1,s=>s.answers[0].choice='fold',
    s=>s.questions[0].weight=0,s=>s.questions[1].private='hidden',s=>s.questions.reverse()
  ]){
    const bad=structuredClone(file)
    edit(bad.sessions.find(s=>s.range))
    assert.ok((await dest.weight.inspect(bad)).issue)
  }
  const plan=await dest.weight.inspect(file)
  assert.equal(plan.issue,'')
  await dest.weight.commit(plan)
  assert.equal((await dest.weight.inspect(file)).duplicate,5)
  assert.deepEqual(await dest.download('weight:transfer'),file)
  await dest.send('weight:rangeQuiz-0.5')
  assert.match(dest.round(),/範圍盲測 · 3 \/ 5/)
  await dest.send('weight:q-2-a')
  assert.ok((await dest.weight.inspect(file)).issue)
  await dest.send('close')
  await dest.send('weight:blind')
  assert.match(dest.round(),/權重盲測 · 2 \/ 5/)
  assert.equal(db.weights.length,5)
})

test('range windows filter original days, count one first and one latest per category, retain the drill-down',async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  const day=d=>ui.setTime(+new Date(2026,6,d,12))
  day(1)
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  day(24)
  await ui.send('weight:rangeDue')
  await ui.send('weight:pick-a')
  day(25)
  await ui.send('weight:rangeDue')
  await ui.send('weight:pick-b')
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  for (const choice of ['a','b']){
    await ui.send('weight:rangeRetry')
    await ui.send('weight:pick-'+choice)
  }
  await ui.send('weight:rangeQuiz-0.5')
  for(let i=0;i<5;i++) await ui.send('weight:q-'+i+'-a')
  day(30)
  await ui.send('weight:ranges')
  await ui.send('weight:window7')
  assert.doesNotMatch(ui.round(),/window7_first/)
  assert.match(ui.round(),/間隔複習 1 \/ 1/)
  assert.match(ui.round(),/重試 1 \/ 1/)
  assert.match(ui.round(),/新牌盲測 \d \/ 5/)
  await ui.send('weight:window7_interval_0.5')
  assert.equal(ui.round().match(/weight:open-/g).length,1)
  assert.match(ui.round(),/2026-07-25/)
  await ui.send('weight:open-0')
  assert.match(ui.round(),/weight:window7_interval_0.5-0/)
  await ui.send('weight:window7_interval_0.5-0')
  await ui.send('weight:window30')
  assert.match(ui.round(),/首答 0 \/ 1/)
  await ui.send('weight:window30_exam_0.5')
  assert.equal(ui.round().match(/weight:open-/g).length,5)
  day(31)
  await ui.send('weight:window30')
  assert.doesNotMatch(ui.round(),/window30_first/)
})

test('river range links only a unique local public decision and tolerates missing or duplicate replays',async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  const hand=headsUpRiver()
  hand.log[11].label='FUTURE'
  const seed = n => db.replays.set(n,{id:[n,100,5,42],position:'BTN',source:'random',hand})
  seed(1)
  ui.inspect(hand)
  await ui.send('workshop:11-0-call')
  await ui.send('weight:compare')
  await ui.send('weight:pick-b')
  const row=db.weights[0]
  assert.equal(row.tableNo,5)
  assert.equal(row.heroPos,'BTN')
  assert.equal(row.decision,12)
  assert.match(ui.round(),/回查 第 5 桌/)
  await ui.send('weight:trace')
  assert.match(ui.round(),/公開行動[\s\S]*河牌 · BB[\s\S]*輪到你 · 底池 4.5 BB/)
  assert.doesNotMatch(ui.round(),/FUTURE/)
  const file=await ui.download('weight:backup')
  assert.equal((await ui.weight.inspect(file)).issue,'')
  assert.doesNotMatch(JSON.stringify(file),/FUTURE|session|opponent|winners|deck|log/)
  for (const change of [{tableNo:6},{decision:-1},{heroPos:'x'},{private:'x'}]) {
    const bad=structuredClone(file)
    Object.assign(bad.rows[0],change)
    assert.ok((await ui.weight.inspect(bad)).issue)
  }
  seed(2)
  await ui.send('weight:ranges')
  await ui.send('weight:open-0')
  await ui.send('weight:trace')
  assert.match(ui.round(),/有多手符合/)
  db.replays.clear()
  await ui.send('weight:trace')
  assert.match(ui.round(),/找不到相符的原局/)
  await ui.send('weight:rangeRetry')
  await ui.send('weight:pick-a')
  assert.equal(db.weights[1].parent,row.id)
  assert.equal(db.weights[1].tableNo,undefined)
})

test('range sample captures the selected scope across pages with choice counts and no private data',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  ui.setTime(+new Date(2026,6,10,12))
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  for(const c of ['2s','3s','4s','5s','6s','7s','8c','9s','Jd','Qh']){
    ui.weight.prepare({hole:['Ts','Th'],board:['2h','4d','6c','8s',c],before:6,call:2})
    await ui.send('weight:compare')
    await ui.send('weight:pick-tie')
  }
  db.weights[0].private='unknown'
  await ui.send('weight:rangeRetry')
  await ui.send('weight:pick-b')
  await ui.send('weight:window7_first_0.5-8')
  assert.equal(ui.round().match(/weight:open-/g).length,3)
  const file=await ui.download('weight:sample')
  assert.deepEqual(file.choices,{a:1,b:0,tie:10})
  assert.equal(file.total,11)
  assert.equal(file.matched+file.directionErrors+file.tieErrors,11)
  assert.equal(file.directionErrors,1)
  assert.equal(file.days,7)
  assert.equal(file.betToPot,0.5)
  assert.ok(file.rows.every(r=>!r.retry && !r.private && r.status==='unscored'))
  await assert.rejects(ui.weight.inspect(file))
})

test('range debrief handles ties, perfect groups and missing evidence without counting retries',()=>{
  const {debrief}=app(new Map(),drillDB()).range
  const rows=Array.from({length:5},(_,step)=>({quiz:'set',step,choice:'a',expected:'a'}))
  assert.match(debrief(rows.slice(1)).message,/未滿/)
  assert.match(debrief(rows).message,/全對/)
  rows[2].choice='b'
  assert.match(debrief(rows).message,/先練方向/)
  rows[1].expected='tie'
  const tied=debrief([...rows,{...rows[2],retry:true}])
  assert.match(tied.message,/並列/)
  assert.equal(tied.tie,1)
  assert.equal(tied.direction,1)
  assert.equal(tied.examples.length,2)
  rows[4].choice='tie'
  assert.match(debrief(rows).message,/先練等值/)
})

test('range lesson uses public arithmetic, preserves the first five and starts a fresh same-size group',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  await ui.send('weight:rangeQuiz-0.5')
  for(let i=0;i<5;i++)await ui.send('weight:q-'+i+'-a')
  assert.match(ui.round(),/等值誤判.*方向相反[\s\S]*加權勝數[\s\S]*反例/)
  const old=structuredClone(db.weights)
  await ui.send('weight:repeatQuiz')
  assert.match(ui.round(),/範圍盲測 · 1 \/ 5/)
  const session=db.weights.at(-1)
  assert.equal(session.questions.length,5)
  assert.ok(session.questions.every(q=>q.before===6&&q.call===2&&!old.some(r=>r.board.join()===q.board.join())))
  assert.deepEqual(db.weights.slice(0,-1),old)
  assert.equal((await ui.weight.inspect(await ui.download('weight:transfer'))).issue,'')
})

test('river routes count all pages by public action order without disclosing a response in blind mode', async () => {
  const db = journalDB(), ui = app(new Map(), db)
  seedBlind(db)
  const scan = async () => structuredClone((await ui.queryArchive({street:'blind',routes:true,depth:100})).routes)
  const routes = await scan()
  assert.equal(routes.length,1)
  const [row] = routes
  assert.deepEqual([row.hero,row.opponent,row.n,row.call,row.fold,row.raise],['BTN','BB',53,53,0,0])
  assert.deepEqual(row.line.slice(1),['BB過 → BTN過','BB過 → BTN過','BB下注'])
  for (const {hand} of db.replays.values()) {
    ;[hand.p[1].hole,hand.p[2].hole] = [hand.p[2].hole,hand.p[1].hole]
    hand.net = 999
    hand.winners = []
  }
  assert.deepEqual(await scan(), routes)
  await openBlind(ui)
  assert.doesNotMatch(ui.html(), /routeCounts/)
  await ui.send('riverRoutes')
  assert.match(ui.html(), /跟注 53 手（100/)
  assert.match(ui.html(), /GTO 未評分/)
  await ui.send('riverLine:0')
  assert.doesNotMatch(ui.html(), /routeCounts|原牌動作/)
  await ui.send('handPage:25')
  assert.match(ui.html(), /26–50 \/ 53 手/)
  assert.equal((await ui.download('exportArchive')).length,53)
  await ui.send('blindStart:24')
  assert.doesNotMatch(ui.dialog(), /原牌動作|跟注門檻/)
  await ui.send('workshop:11-0-fold')
  assert.match(ui.dialog(), /原牌動作 · 跟注/)
})

test('river routes split positions and earlier bets, exclude replay prefixes, corrupted amounts and multiway flops', async () => {
  const db = journalDB(), ui = app(new Map(), db)
  const { act,handFrame,deal } = require('../engine')
  let n=0
  function add(hand) {
    const id = [1000,123,5,++n]
    db.replays.set(JSON.stringify(id), { id,hand,source:'random',position:hand.btn===0?'BTN':'BB' })
  }
  add(headsUpRiver())
  add(buttonRiver(2))
  add(buttonRiver(4))
  for (const choice of ['raise','fold']) {
    const t = handFrame(headsUpRiver(),11)
    delete t.replay
    act(t,choice,4)
    if (!t.done) act(t,'call')
    add(t)
  }
  const prefix = headsUpRiver()
  add({...prefix,replay:true,sourceStep:12})
  const bad = headsUpRiver()
  bad.log[11].amount++
  add(bad)
  for (const multi of [true,false]) {
    const t = deal(4,42,100,0)
    for (const a of ['fold','fold','fold','call',multi?'call':'fold','call']) act(t,a)
    if (multi) act(t,'fold')
    if (multi) act(t,'call')
    else act(t,'raise',2)
    for (let i=0;i<3;i++) act(t,'call')
    act(t,'raise',2)
    act(t,'call')
    add(t)
  }
  const result = await ui.queryArchive({street:'blind',routes:true})
  assert.equal(result.total,7)
  assert.equal(result.routes.length,3)
  const common = result.routes.find(r=>r.n===3)
  assert.deepEqual([common.call,common.fold,common.raise],[1,1,1])
  assert.equal(result.routes.find(r=>r.hero==='BB').n,2)
  assert.equal((await ui.queryArchive({street:'blind',line:common.key})).total,3)
})

test('six-1 skips empty seats, caps short blinds, rotates heads-up blinds and switches postflop order', () => {
  const {sixHand,sixNext,act,limits} = require('../engine')
  const t = sixHand(42,1,[10,0,0,5,0,0.5],5)
  assert.deepEqual([t.btn,t.sb,t.bb,t.turn,t.p[5].bet,limits(t).call],[0,3,5,0,0.5,1])
  assert.deepEqual(t.p.map(p=>p.role),['BTN','','','SB','','BB'])
  assert.equal(new Set([...t.p.flatMap(p=>p.hole),...t.deck]).size,52)
  act(t,'fold')
  act(t,'call')
  assert.ok(t.done)
  assert.equal(t.p.reduce((v,p)=>v+p.stack,0),15.5)
  const hu = sixHand(42,3,[10,0,0,0,5,0],3,0)
  assert.deepEqual([hu.btn,hu.sb,hu.bb,hu.turn],[0,0,4,0])
  act(hu,'call')
  act(hu,'call')
  assert.equal(hu.street,1)
  assert.equal(hu.turn,4)
  act(hu,'fold')
  const next = sixNext(hu)
  assert.deepEqual([next.btn,next.sb,next.bb,next.turn],[4,4,0,4])
  for (const stacks of [[10,0,0,0,0.5,0],[0.5,0,0,0,10,0]]) {
    const short = sixHand(123,2,stacks,5)
    assert.ok(short.done)
    assert.equal(short.log.length,0)
    assert.equal(short.p.reduce((v,p)=>v+p.stack,0),10.5)
  }
})

test('six-1 reconstructs deterministic hands and decisions, conserving chips through eliminations', () => {
  const {sixHand,sixNext,sixRestore,sixBots,act,limits} = require('../engine')
  let eliminations = 0, played = 0
  for (const depth of [20,50,100]) {
    const data = {model:'six-1',seed:12345,depth,hands:[]}
    let t = sixHand(data.seed,1,Array(6).fill(depth),5)
    for (let n=1;n<=30;n++) {
      played++
      sixBots(t)
      while (!t.done) {
        assert.equal(t.turn,0)
        data.hands[n-1]=t.log.map(a=>[a.i,a.action,a.amount])
        const copy = sixRestore(structuredClone(data))
        assert.deepEqual(copy,t)
        const {call,raise,max} = limits(t)
        const move = n>12 && raise ? 'raise' : n<=12 && call ? 'fold' : 'call'
        act(copy,move,max)
        act(t,move,max)
        assert.deepEqual(sixBots(t),sixBots(copy))
      }
      data.hands[n-1]=t.log.map(a=>[a.i,a.action,a.amount])
      assert.equal(t.p.reduce((v,p)=>v+p.stack,0),6*depth)
      assert.deepEqual(sixRestore(data),t)
      eliminations += t.p.filter(p=>p.initial && !p.stack).length
      if (!t.p[0].stack || t.p[0].stack===6*depth) break
      const next = sixNext(t)
      assert.deepEqual(next,sixNext(sixRestore(data)))
      assert.deepEqual(next.p.map(p=>p.initial),t.p.map(p=>p.stack))
      t=next
    }
    const invalid=structuredClone(data)
    invalid.hands[0][0][2]++
    assert.throws(()=>sixRestore(invalid))
  }
  assert.ok(played>=30 && eliminations>=3)
})

test('six-1 autosaves apart from five tables, resumes exactly, redacts export and refuses stale writes', async () => {
  const store = new Map(), ui = app(store)
  await ui.send('nav:lab')
  await ui.send('lab.tab:icm')
  assert.match(ui.html(),/six:open/)
  const original=ui.game()
  await ui.send('six:open')
  await ui.send('six:start-50')
  const one = ui.dialog(), key = 'riverlab-six-1'
  assert.match(one,/第 1 手/)
  assert.match(one,/GTO 未評分/)
  const other=app(store)
  await other.send('six:open')
  assert.equal(other.dialog(),one)
  const step = one.includes('six:next')?'six:next':'six:call'
  await ui.send(step)
  const saved = store.get(key)
  await other.send(step)
  assert.match(other.dialog(),/其他分頁/)
  assert.equal(store.get(key),saved)
  const fresh=app(store)
  await fresh.send('six:open')
  assert.equal(fresh.dialog(),ui.dialog())
  const file=await fresh.download('six:export')
  assert.equal(file.model,'six-1')
  assert.equal(file.rows.length,JSON.parse(saved).hands.length)
  assert.equal(file.rows[0].hole.length,2)
  assert.doesNotMatch(JSON.stringify(file),/"seed"|"deck"|"p":|"at":/)
  assert.deepEqual(ui.game(),original)
})

test('six-1 quota failure does not advance and corrupt saves are never overwritten', async () => {
  const store=new Map(), key='riverlab-six-1', ui=app(store)
  const write=store.set.bind(store)
  store.set=(k,v)=>{ if(k===key) throw Error('quota'); return write(k,v) }
  await ui.send('six:open')
  await ui.send('six:start-100')
  assert.match(ui.dialog(),/未生效/)
  assert.equal(store.has(key),false)
  store.set=write
  await ui.send('six:start-100')
  assert.match(ui.dialog(),/第 1 手/)
  store.set(key,'{}')
  const fresh=app(store)
  await fresh.send('six:open')
  await fresh.send('six:start-20')
  assert.equal(store.get(key),'{}')
  assert.match(fresh.dialog(),/原檔保留/)
})

test('six-1 previous hand is read-only and returns to the same live decision', async () => {
  const {sixHand,sixBots,act} = require('../engine')
  const t = sixBots(sixHand(12345,1,Array(6).fill(50),5))
  if (!t.done) { act(t,'fold'); sixBots(t) }
  const key='riverlab-six-1'
  const store = new Map([[key,JSON.stringify({model:'six-1',depth:50,seed:t.seed,
    hands:[t.log.map(a=>[a.i,a.action,a.amount])]})]])
  const ui=app(store)
  await ui.send('six:open')
  await ui.send('six:next')
  const live=ui.dialog(), saved=store.get(key)
  assert.match(live,/第 2 手/)
  await ui.send('six:view-1')
  assert.match(ui.dialog(),/賽內回看/)
  assert.doesNotMatch(ui.dialog(),/six:call|six:fold|six:next|six:raise/)
  await ui.send('six:open')
  assert.equal(ui.dialog(),live)
  assert.equal(store.get(key),saved)
})

test('popular route uses local 30 days, distinct visible deals, five latest and restores the archive page', async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  const now=+new Date(2026,11,14,12)
  ui.setTime(now)
  seedBlind(db)
  const entries=[...db.replays.values()]
  const {deal,act}=require('../engine')
  for (const [i,c] of ['9s','9h','9c','7s','7d','7h'].entries()) {
    const hand=deal(4,i+1,100,0,['Ts','Th','2h','4d','6c','8s',c])
    for (const a of ['fold','fold','fold','call','fold','call','call','call','call','call']) act(hand,a)
    act(hand,'raise',2)
    act(hand,'call')
    entries[i].hand={...hand,completedAt:entries[i].id[0]}
  }
  for (const date of [new Date(2026,10,15),new Date(2026,10,14,23,59),new Date(2026,11,15)]) {
    const id=[+date,123,3,7]
    db.replays.set(JSON.stringify(id),{id,hand:{...buttonRiver(2),completedAt:+date},position:'BB',source:'random'})
  }
  await openBlind(ui)
  await ui.send('handPage:25')
  const page=ui.html()
  await ui.send('popularRiver')
  assert.match(ui.dialog(),/7 \/ 8 手 · 選題理由/)
  assert.match(ui.dialog(),/2026-11-15 至 2026-12-14/)
  for(let j=1;j<=5;j++) {
    assert.match(ui.dialog(),new RegExp('河牌盲練 · '+j+' / 5'))
    assert.doesNotMatch(ui.dialog(),/原牌動作|跟注門檻|routeCounts|跟注 EV/)
    await ui.send('workshop:11-0-call')
    assert.match(ui.dialog(),/GTO 未評分/)
    await ui.send('blindNext')
  }
  await flush()
  assert.equal(new Set(db.blind.filter(r=>r.model).map(r=>r.board.join())).size,5)
  assert.deepEqual(db.blind.filter(r=>r.model).map(r=>r.id[3]),[56,6,5,4,3])
  assert.equal(ui.html(),page)
})

test('popular route from coach handles no data, one distinct sample and tied routes', async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  ui.setTime(+new Date(2026,11,14,12))
  await ui.send('nav:coach')
  await ui.send('popularRiver')
  assert.match(ui.dialog(),/沒有可重建/)
  await ui.send('close')
  seedBlind(db)
  const id=[+new Date(2026,11,11),1,3,2]
  db.replays.set(JSON.stringify(id),{id,hand:{...buttonRiver(2),completedAt:id[0]},source:'random',position:'BB'})
  await ui.send('popularRiver')
  assert.match(ui.dialog(),/河牌盲練 · 1 \/ 1/)
  assert.match(ui.dialog(),/2 條路線並列/)
  assert.match(ui.dialog(),/BB 對 BTN/)
  await ui.send('workshop:12-0-fold')
  assert.match(ui.dialog(),/完成 · 回教練/)
  assert.match(ui.dialog(),/本組首答 · 1 手/)
  assert.match(ui.dialog(),/你選棄牌。假設 AA、KK、QQ，跟注 EV/)
  await ui.send('workshop:12-1')
  assert.doesNotMatch(ui.dialog(),/本組首答/)
  await ui.send('workshop:12-1-call')
  assert.match(ui.dialog(),/你選棄牌。假設 AA、KK、QQ，跟注 EV/)
  await ui.send('blindNext')
  await flush()
  assert.deepEqual(db.blind.filter(r=>r.model).map(r=>r.retry),[false,true])
})

test('range recheck is due after completion day, ignores same-day restarts, resumes overnight and compares five to five',async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  const day=(n,h=12)=>+new Date(2026,6,n,h)
  ui.setTime(day(1))
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  await ui.send('weight:rangeQuiz-0.5')
  async function reply(app,i,correct) {
    const q=db.weights.at(-1).questions[i]
    const {expected}=app.range.record(app.range.make(q,q),'a')
    await app.send('weight:q-'+i+'-'+(correct?expected:expected==='a'?'b':'a'))
  }
  for(let i=0;i<4;i++) await reply(ui,i,false)
  ui.setTime(day(2))
  await reply(ui,4,false)
  assert.match(ui.round(),/2026-07-03 起/)
  await ui.send('weight:repeatQuiz')
  for(let i=0;i<5;i++) await reply(ui,i,true)
  assert.doesNotMatch(ui.round(),/異日對照/)
  assert.equal(ui.weight.rangePlan(db.weights).checks.due.length,0)
  ui.setTime(day(3,0))
  await ui.send('weight:ranges')
  assert.match(ui.round(),/weight:recheck-0.5/)
  await ui.send('weight:recheck-0.5')
  const session=db.weights.at(-1)
  assert.equal(session.started,'2026-07-03')
  const ids=db.weights.slice(0,-1).concat(session.questions).map(r=>[...r.hole].sort()+'-'+[...r.board].sort())
  assert.equal(new Set(ids).size,16)
  await reply(ui,0,true)
  const transfer=await ui.download('weight:transfer')
  const freshDB=drillDB(), next=app(new Map(),freshDB)
  next.setTime(day(4))
  const preview=await next.weight.inspect(transfer)
  assert.equal(preview.issue,'')
  await next.weight.commit(preview)
  await next.send('weight:rangeQuiz-0.5')
  assert.match(next.round(),/範圍盲測 · 2 \/ 5/)
  for(let i=1;i<5;i++) await next.send('weight:q-'+i+'-a')
  assert.match(next.round(),/首測 · 2026-07-01<\/span><strong>0 \/ 5/)
  assert.match(next.round(),/複測 · 2026-07-03<\/span><strong>\d \/ 5/)
  assert.match(next.round(),/不能據此認定進步/)
  const plan=next.weight.rangePlan(freshDB.weights)
  assert.equal(plan.checks.waiting.length,0)
  assert.equal(plan.checks.pairs.length,1)
  const rows=structuredClone(freshDB.weights)
  rows.at(-1).board=rows[1].board
  rows.at(-1).hole=rows[1].hole
  assert.equal(next.weight.rangePlan(rows).checks.pairs.length,0)
  assert.equal(next.weight.rangePlan(freshDB.weights.slice(0,-1)).checks.pairs.length,0)
})

test('route progress commits atomically, skips no answers and reopens a completed set without disclosing the marker',async()=>{
  const db=drillDB()
  seedBlind(db,2)
  const entry=[...db.replays.values()][0]
  const {deal,act}=require('../engine')
  const hand=deal(4,1,100,0,'Ts Th 2h 4d 6c 8s 9s'.split(' '))
  for(const a of ['fold','fold','fold','call','fold','call','call','call','call','call']) act(hand,a)
  act(hand,'raise',2)
  act(hand,'call')
  entry.hand={...hand,completedAt:entry.id[0]}
  async function open(){
    const ui=app(new Map(),db)
    ui.setTime(+new Date(2026,11,14,12))
    await ui.send('nav:coach')
    await ui.send('popularRiver')
    return ui
  }
  const ui=await open(), other=await open()
  assert.match(ui.dialog(),/1 \/ 2/)
  db.failImport(true)
  await ui.send('workshop:11-0-fold')
  assert.match(ui.routeStatus(),/進度未寫入/)
  assert.doesNotMatch(ui.dialog(),/原牌動作/)
  assert.equal(db.blind.length,1)
  db.failImport(false)
  await ui.send('workshop:11-1-call')
  await other.send('workshop:11-0-fold')
  assert.match(other.routeStatus(),/其他分頁/)
  assert.equal(db.blind.length,2)
  const marker=db.blind.find(r=>r.kind)
  assert.deepEqual(Object.keys(marker).sort(),['ids','kind','times','token'])
  assert.equal(marker.times.length,1)
  db.replays.delete(JSON.stringify(entry.id))
  assert.match((await open()).dialog(),/找不到完整封存/)
  db.replays.set(JSON.stringify(entry.id),entry)
  const next=await open()
  assert.match(next.dialog(),/2 \/ 2/)
  assert.doesNotMatch(next.dialog(),/原牌動作|你選跟注/)
  await next.send('workshop:11-1-fold')
  const review=await open()
  assert.match(review.dialog(),/常見路線 · 首答回看/)
  assert.match(review.dialog(),/第 1 手 · 跟注/)
  assert.match(review.dialog(),/第 2 手 · 棄牌/)
  const file=await review.download('blindBackup')
  assert.equal(file.total,2)
  assert.doesNotMatch(JSON.stringify(file),/token|river-practice-1/)
  await review.send('routeRestart')
  assert.match(review.dialog(),/河牌盲練 · 1 \/ 2/)
  assert.equal((await review.download('blindExport')).length,2)
})

test('paired range details keep the selected date through next hand, retry and missing source',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  ui.setTime(+new Date(2026,6,1,12))
  await ui.send('weight:starter')
  await ui.send('weight:pick-a')
  for (const day of [1,3]) {
    ui.setTime(+new Date(2026,6,day,12))
    await ui.send('weight:rangeQuiz-0.5')
    for(let i=0;i<5;i++) {
      const q=db.weights.at(-1).questions[i]
      const right=ui.range.record(ui.range.make(q,q),'a').expected
      await ui.send('weight:q-'+i+'-'+(day===1?(right==='a'?'b':'a'):right))
    }
  }
  const first=ui.round().match(/weight:pair-[a-z0-9-]+_[a-z0-9-]+_first/)[0]
  const second=first.replace('_first','_second')
  await ui.send(first)
  assert.match(ui.round(),/首測 · 2026-07-01/)
  assert.match(ui.round(),/吻合 0 \/ 5 · 等值誤判 \d 手 · 方向相反 \d 手/)
  assert.equal(ui.round().match(/weight:open-/g).length,5)
  await ui.send('weight:open-1')
  await ui.send('weight:following')
  assert.ok(ui.round().includes(first))
  await ui.send('weight:rangeRetry')
  await ui.send('weight:pick-a')
  assert.match(ui.round(),/返回異日錯因/)
  await ui.send(first)
  assert.match(ui.round(),/吻合 0 \/ 5/)
  await ui.send(second)
  assert.match(ui.round(),/複測 · 2026-07-03/)
  assert.match(ui.round(),/吻合 5 \/ 5/)
  db.weights.splice(2,1)
  await ui.send(first)
  assert.match(ui.round(),/資料不完整/)
  assert.doesNotMatch(ui.round(),/weight:open-/)
})

test('eliminated player can finish, reload standings, export and review the exit without rewriting the result',async()=>{
  const key='riverlab-six-1'
  const initial={model:'six-2',seed:3,depth:20,settings:{every:6,ante:0.5},
    hands:[[[3,'fold',0],[4,'fold',0],[5,'fold',0],[0,'raise',19.5],[1,'fold',0],[2,'call',18.5]]]}
  const store=new Map([[key,JSON.stringify(initial)]])
  const ui=app(store)
  await ui.send('six:open')
  assert.match(ui.dialog(),/模擬至賽事結束/)
  const set=store.set.bind(store)
  store.set=(k,v)=>{if (k===key) throw Error('quota');return set(k,v)}
  await ui.send('six:finish')
  assert.match(ui.dialog(),/儲存失敗/)
  assert.equal(store.get(key),JSON.stringify(initial))
  store.set=set
  await ui.send('six:finish')
  assert.match(ui.dialog(),/最終名次 · 你第 6 名/)
  assert.doesNotMatch(ui.dialog(),/six:finish|six:call|sixICM/)
  const done=store.get(key), resume=app(store)
  await resume.send('six:open')
  assert.equal(resume.dialog(),ui.dialog())
  const file=await resume.download('six:export')
  assert.equal(file.complete,true)
  assert.equal(file.standings.length,6)
  assert.equal(file.standings.reduce((n,r)=>n+r.points,0),100)
  assert.ok(file.rows.slice(1).every(r=>r.hole.length===0))
  await resume.send('six:prices')
  assert.match(resume.dialog(),/1 手 · 1 次/)
  assert.match(resume.dialog(),/1 ÷ \(4.5 ＋ 1\) ≈ 18.2%/)
  assert.doesNotMatch(resume.dialog(),/最終名次|冠軍|亞軍/)
  await resume.send('six:view-1')
  assert.match(resume.dialog(),/你已出局/)
  assert.doesNotMatch(resume.dialog(),/最終名次/)
  assert.equal(done,store.get(key))
})

test('route extras train only a lower-EV first choice, resume, guard stale tabs and export separately',async()=>{
  const db=drillDB()
  seedBlind(db,1)
  async function open() {
    const ui=app(new Map(),db)
    ui.setTime(+new Date(2026,11,14,12))
    await ui.send('nav:coach')
    await ui.send('popularRiver')
    return ui
  }
  const ui=await open()
  await ui.send('workshop:11-0-call')
  assert.match(ui.dialog(),/同尺度加練 5 手/)
  const before=structuredClone(db.blind)
  await ui.send('extra:start')
  assert.match(ui.dialog(),/路線加練 · 1 \/ 5/)
  assert.doesNotMatch(ui.dialog(),/跟注 EV|打平門檻/)
  const row=db.extras[0]
  assert.deepEqual([row.before,row.call,row.range,row.size],[4.5,2,0,1])
  const boards=[...row.questions,db.blind.find(r=>r.model)].map(q=>q.hole.slice().sort()+'-'+q.board.slice().sort())
  assert.equal(new Set(boards).size,6)
  const stale=await open()
  await stale.send('extra:start')
  db.failImport(true)
  await ui.send('extra:fold')
  assert.match(ui.extraStatus(),/未跳題/)
  assert.equal(db.extras[0].questions[0].attempts.length,0)
  db.failImport(false)
  await ui.send('extra:fold')
  assert.match(ui.dialog(),/打平門檻 2 ÷ 6.5/)
  await stale.send('extra:call')
  assert.match(stale.extraStatus(),/其他分頁/)
  await ui.send('extra:retry')
  await ui.send('extra:call')
  const next=await open()
  await next.send('extra:start')
  assert.match(next.dialog(),/路線加練 · 2 \/ 5/)
  for(let i=1;i<5;i++){
    await next.send('extra:call')
    if(i<4) await next.send('extra:next')
  }
  assert.match(next.dialog(),/本組完成/)
  const file=await next.download('extra:export')
  assert.equal(file.rows.length,5)
  assert.deepEqual(file.rows[0].attempts.map(a=>a.retry),[false,true])
  assert.equal(file.status,'unscored')
  assert.doesNotMatch(JSON.stringify(file),/token|seed|deck/)
  await next.send('extra:back')
  assert.match(next.dialog(),/常見路線 · 首答回看/)
  assert.deepEqual(db.blind,before)
})

test('route extras show sample size without inventing mistakes',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  seedBlind(db,1)
  ui.setTime(+new Date(2026,11,14,12))
  await ui.send('nav:coach')
  await ui.send('popularRiver')
  await ui.send('workshop:11-0-fold')
  assert.match(ui.dialog(),/本組 1 手首答未選到較低 EV/)
  assert.doesNotMatch(ui.dialog(),/extra:start/)
})

test('price blind hides the action, validates percentages and resumes pending hands independently of race and five tables',async()=>{
  const E=require('../engine'),db=drillDB(),store=new Map()
  const data={model:'six-1',seed:17,depth:20,hands:[]}
  let t=E.sixHand(17,1,Array(6).fill(20),5)
  for(let i=0;i<3;i++){
    while (!t.done) E.act(t,'fold')
    data.hands.push(t.log.map(a=>[a.i,a.action,a.amount]))
    t=E.sixNext(t)
  }
  const raw=JSON.stringify(data)
  store.set('riverlab-six-1',raw)
  async function open(){
    const ui=app(store,db)
    await ui.send('six:open')
    await ui.send('six:priceTest')
    return ui
  }
  const ui=await open(), stale=await open(), game=ui.game()
  assert.match(ui.dialog(),/門檻盲測 · 1 \/ 3/)
  assert.doesNotMatch(ui.dialog(),/40\.0%|棄牌|1 ÷|原動作/)
  for(const v of ['','-2','NaN','101','0.1111']) {
    ui.priceValue(v)
    await ui.send('six:priceSubmit')
    assert.match(ui.priceStatus(),/請輸入/)
  }
  ui.priceValue('39,95')
  db.failImport(true)
  await ui.send('six:priceSubmit')
  assert.equal(db.prices.length,0)
  db.failImport(false)
  await ui.send('six:priceSubmit')
  assert.match(ui.dialog(),/首答 39.95% · 在容差內/)
  stale.priceValue(0)
  await stale.send('six:priceSubmit')
  assert.match(stale.priceStatus(),/其他分頁/)
  await ui.send('six:priceRetry')
  ui.priceValue('40.051')
  await ui.send('six:priceSubmit')
  assert.match(ui.dialog(),/重試 40.051% · 估得偏高/)
  const fresh=await open()
  assert.match(fresh.dialog(),/門檻盲測 · 2 \/ 3/)
  fresh.priceValue('40')
  await fresh.send('six:priceSubmit')
  await fresh.send('six:priceNext')
  fresh.priceValue('20')
  await fresh.send('six:priceSubmit')
  assert.match(fresh.dialog(),/首答吻合 2 \/ 3 · 重試吻合 0 \/ 1/)
  const file=await fresh.download('six:priceExport')
  assert.equal(file.rows.length,4)
  assert.doesNotMatch(JSON.stringify(file),/seed|deck|hole/)
  assert.equal(store.get('riverlab-six-1'),raw)
  assert.deepEqual(ui.game(),game)
  delete db.prices[0].spots
  await fresh.send('six:archive-6-0-0')
  assert.match(fresh.dialog(),/首答 3 手 · 高估 0 · 低估 1 · 吻合 2/)
  store.delete('riverlab-six-1')
  await fresh.send('six:archive-6-0-0')
  assert.match(fresh.dialog(),/另有 3 手缺少決策快照/)
})

test('nine-player event saves separately, restores after switching and exports only public actions plus hero',async()=>{
  const store=new Map(), ui=app(store)
  await ui.send('nav:lab')
  await ui.send('lab.tab:icm')
  assert.match(ui.html(),/six:open9/)
  await ui.send('six:open')
  await ui.send('six:start-50')
  const six=ui.dialog(), old=store.get('riverlab-six-1')
  await ui.send('close')
  await ui.send('six:open9')
  assert.match(ui.dialog(),/九人單桌賽/)
  await ui.send('six:start-20')
  assert.match(ui.dialog(),/UTG\+2/)
  assert.match(ui.dialog(),/Luna/)
  const nine=ui.dialog(), saved=store.get('riverlab-nine-1')
  await ui.send('close')
  await ui.send('six:open')
  assert.equal(ui.dialog(),six)
  assert.equal(store.get('riverlab-six-1'),old)
  const fresh=app(store)
  await fresh.send('six:open9')
  assert.equal(fresh.dialog(),nine)
  const file=await fresh.download('six:export')
  assert.equal(file.model,'nine-1')
  assert.deepEqual(file.rows[0].stacks,Array(9).fill(20))
  assert.equal(file.rows[0].hole.length,2)
  assert.doesNotMatch(JSON.stringify(file),/"seed"|"deck"|"p":|"at":/)
  assert.equal(store.get('riverlab-nine-1'),saved)
  const bad=app(new Map([['riverlab-nine-1',old]]))
  await bad.send('six:open9')
  assert.match(bad.dialog(),/進度無法讀取/)
})

test('route practice history outlives route replacement and schedules missed hands by local calendar, not immediate retries',async()=>{
  const db=drillDB()
  const hand={hole:['2s','3c'],board:['4h','6h','8s','9s','Td'],attempts:[]}
  db.extras.push({id:'old',started:'2026-12-14',model:'river-range-1',status:'unscored',
    range:0,step:0,size:2,choice:'fold',before:4.5,call:2,
    questions:Array.from({length:5},()=>structuredClone(hand))})
  const ui=app(new Map(),db)
  const day=(n,h=0)=>ui.setTime(+new Date(2026,11,n,h))
  day(14,23)
  await ui.send('blindHistory')
  await ui.send('extra:list-0')
  assert.match(ui.dialog(),/續練 0 \/ 5/)
  await ui.send('extra:resume-0')
  await ui.send('extra:call')
  await ui.send('extra:retry')
  await ui.send('extra:fold')
  await ui.send('extra:list-0')
  assert.match(ui.dialog(),/續練 1 \/ 5/)
  assert.match(ui.dialog(),/下次複習 2026-12-15/)
  assert.doesNotMatch(ui.dialog(),/extra:due/)
  for (const [n,choice,expected] of [[15,'call','2026-12-16'],[16,'fold','2026-12-19'],[19,'fold','2026-12-26'],[26,'fold',null]]) {
    day(n)
    await ui.send('extra:list-0')
    assert.match(ui.dialog(),/到期 1 手/)
    await ui.send('extra:due')
    assert.doesNotMatch(ui.dialog(),/跟注 EV|打平門檻|棄牌較高|重試這手/)
    await ui.send('extra:'+choice)
    assert.match(ui.dialog(),/到期盲測選/)
    await ui.send('extra:list-0')
    assert.match(ui.dialog(),expected?new RegExp('下次複習 '+expected):/排程中 0 手/)
  }
  await ui.send('extra:resume-0')
  assert.match(ui.dialog(),/路線加練 · 2 \/ 5/)
  assert.match(ui.dialog(),/首答 0 \/ 1 · 重試 1 \/ 1 · 到期 3 \/ 4/)
  assert.equal(db.blind.length,0)
})

test('coach lists unfinished and due practice separately, refreshes at local midnight and chains oldest misses',async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  const time=n=>ui.setTime(+new Date(2026,11,n))
  time(14)
  await ui.send('nav:coach')
  assert.match(await ui.home(),/尚無加練紀錄/)
  const question=day=>({hole:['2s','3c'],board:['4h','6h','8s','9s','Td'],
    attempts:day?[{day,match:false,choice:'call'}]:[]})
  for(const n of [13,14]) db.extras.push({id:'r'+n,range:0,step:0,size:1,choice:'call',
    started:'2026-12-'+n,before:4.5,call:2,questions:[question('2026-12-'+n),...Array.from({length:4},()=>question())]})
  assert.match(await ui.home(),/到期 1 手 · 未答 8 手/)
  time(15)
  assert.match(await ui.home(),/已按新日期更新 · 到期 2 手 · 未答 8 手/)
  await ui.send('extra:due')
  assert.doesNotMatch(ui.dialog(),/打平門檻/)
  await ui.send('extra:fold')
  assert.match(ui.dialog(),/下一手到期題 · 剩 1 手/)
  assert.equal(db.extras.at(-1).id,'r13')
  await ui.send('extra:due')
  await ui.send('extra:call')
  assert.match(ui.dialog(),/本次到期題已完成/)
  await ui.send('close')
  assert.match(await ui.home(),/到期 0 手 · 未答 8 手/)
  await ui.send('extra:continue')
  assert.match(ui.dialog(),/路線加練 · 2 \/ 5/)
  assert.equal(db.blind.length,0)
  const open=db.open.bind(db)
  db.open=(name,v)=>{if(name==='riverlab-route-practice') throw Error('offline');return open(name,v)}
  assert.match(await ui.home(),/無法讀取加練紀錄/)
})

test('price archive preserves six and nine seat first answers after replacement, retries blind by street, and redacts downloads',async()=>{
  const E=require('../engine'),db=drillDB(),store=new Map()
  for (const n of [6,9]) {
    const settings={every:6,ante:0}
    const t=E.sixHand(19,1,Array(n).fill(20),n-1,undefined,settings)
    if(n===9) {
      while(!t.street) E.act(t,'call')
      E.act(t,'raise',4)
    }
    while(!t.done) E.act(t,'fold')
    const key=n===9?'riverlab-nine-1':'riverlab-six-1'
    store.set(key,JSON.stringify({model:n===9?'nine-1':'six-2',settings,seed:19,depth:20,
      hands:[t.log.map(a=>[a.i,a.action,a.amount])]}))
    const ui=app(store,db)
    await ui.send(n===9?'six:open9':'six:open')
    await ui.send('six:priceTest')
    ui.priceValue(n===9?10:60)
    await ui.send('six:priceSubmit')
    assert.match(ui.dialog(),/如何算出可爭取/)
    store.delete(key)
  }
  const ui=app(store,db)
  await ui.send('six:archive-0-4-0')
  assert.match(ui.dialog(),/首答 2 手 · 高估 1 · 低估 1 · 吻合 0/)
  await ui.send('six:archive-9-0-0')
  assert.match(ui.dialog(),/沒有符合條件/)
  await ui.send('six:archive-9-1-0')
  assert.match(ui.dialog(),/首答 1 手 · 高估 0 · 低估 1/)
  const file=await ui.download('six:archiveExport')
  assert.equal(file.rows[0].eligible,13)
  assert.equal(file.rows[0].street,1)
  assert.doesNotMatch(JSON.stringify(file),/seed|deck|hole|nine-1|board/)
  await ui.send('six:again-0')
  assert.match(ui.dialog(),/跨賽門檻重練/)
  assert.doesNotMatch(ui.dialog(),/10%|23.5%|首答吻合|低估|4 ÷/)
  ui.priceValue('23.5')
  await ui.send('six:priceSubmit')
  assert.match(ui.dialog(),/在容差內/)
  assert.equal(db.prices.at(-1).answers.length,2)
  assert.equal(store.has('riverlab-nine-1'),false)
  await ui.send('six:archive-9-1-0')
  assert.match(ui.dialog(),/首答 1 手 · 高估 0 · 低估 1/)
  db.prices.at(-1).spots[1].totals[0]=3
  await ui.send('six:archive-9-1-0')
  assert.match(ui.dialog(),/金額不符/)
  assert.doesNotMatch(ui.dialog(),/six:again-/)
})

test('practice backups validate, restore unanswered route questions and price snapshots, reject stale and duplicate merges',async()=>{
  const db=drillDB()
  seedBlind(db,1)
  const event={model:'six-2',seed:3,depth:20,settings:{every:6,ante:0.5},
    hands:[[[3,'fold',0],[4,'fold',0],[5,'fold',0],[0,'raise',19.5],[1,'fold',0],[2,'call',18.5]]]}
  const source=app(new Map([['riverlab-six-1',JSON.stringify(event)]]),db)
  const at=+new Date(2026,11,14,12)
  source.setTime(at)
  await source.send('nav:coach')
  await source.send('popularRiver')
  await source.send('workshop:11-0-call')
  await source.send('extra:start')
  await source.send('extra:fold')
  await source.send('extra:retry')
  await source.send('extra:call')
  await source.send('six:open')
  await source.send('six:priceTest')
  source.priceValue('18.2')
  await source.send('six:priceSubmit')
  for (const kind of ['route','price']) {
    const target=drillDB(),ui=app(new Map(),target)
    ui.setTime(at+1000)
    const entries=kind==='route'?target.extras:target.prices
    await source.send('practice:'+kind)
    const file=await source.download('practice:save')
    assert.doesNotMatch(JSON.stringify(file),/token|seed|deck|"id"|six-2/)
    assert.equal(file.total,1)
    await ui.send('blindHistory')
    await ui.send('practice:'+kind)
    const bad=structuredClone(file)
    if(kind==='route') bad.rows[0].questions[0].attempts[0].ev+=1
    else bad.rows[0].spots[1].totals[0]+=1
    for(const f of [bad,{...file,total:3},{...file,schema:2},{...file,seed:2}])
      assert.match(await ui.practicePreview(f),/無法核對/)
    assert.match(await ui.practicePreview(file),/新增 1 組/)
    target.failImport(true)
    await ui.send('practice:apply')
    assert.match(ui.practiceResult(),/未覆蓋/)
    assert.equal(entries.length,0)
    target.failImport(false)
    await ui.practicePreview(file)
    entries.push({id:'changed'})
    await ui.send('practice:apply')
    assert.equal(entries.length,1)
    entries.pop()
    await ui.practicePreview(file)
    await ui.send('practice:apply')
    assert.match(ui.practiceResult(),/已合併 1 組/)
    assert.match(await ui.practicePreview(file),/重複 1 組/)
    await ui.send('practice:apply')
    assert.equal(entries.length,1)
    if(kind==='route') {
      await ui.send('extra:continue')
      assert.match(ui.dialog(),/路線加練 · 2 \/ 5/)
      assert.match(ui.dialog(),/重試 [01] \/ 1/)
    } else {
      await ui.send('six:archive-6-0-0')
      assert.match(ui.dialog(),/首答 1 手 · 高估 0 · 低估 0 · 吻合 1/)
      await ui.send('six:again-0')
      assert.doesNotMatch(ui.dialog(),/18.2%/)
    }
  }
})

test('coach cross-event missed queue moves within one event without stale retries or overwriting first answers',async()=>{
  const E=require('../engine'),db=drillDB(),store=new Map()
  const event={model:'six-1',seed:73,depth:50,hands:[]}
  let t=E.sixHand(73,1,Array(6).fill(50),5)
  for(let n=0;n<3;n++) {
    while(!t.done) E.act(t,'fold')
    event.hands.push(t.log.map(a=>[a.i,a.action,a.amount]))
    t=E.sixNext(t)
  }
  store.set('riverlab-six-1',JSON.stringify(event))
  const ui=app(store,db)
  await ui.send('six:open')
  await ui.send('six:priceTest')
  ui.setTime(+new Date(2026,11,14,12))
  for (const value of [90,40,0]) {
    ui.priceValue(value)
    await ui.send('six:priceSubmit')
    await ui.send('six:priceNext')
  }
  await ui.send('close')
  await ui.send('nav:coach')
  assert.match(ui.html(),/跨賽紀錄與重練/)
  await ui.send('six:archive-0-4-0')
  assert.match(ui.dialog(),/從最近誤判連練 · 2 手/)
  await ui.send(ui.dialog().match(/six:again-\d+/)[0])
  assert.match(ui.dialog(),/第 3 手/)
  ui.priceValue(40)
  await ui.send('six:priceSubmit')
  assert.match(ui.dialog(),/下一手誤判/)
  const next=ui.dialog().match(/six:again-\d+/)[0]
  await ui.send(next)
  assert.doesNotMatch(ui.dialog(),/首答吻合|下一手誤判/)
  ui.priceValue(40)
  await ui.send('six:priceSubmit')
  assert.doesNotMatch(ui.dialog(),/下一手誤判/)
  assert.deepEqual(db.prices[0].answers.map(r=>r.value),[90,40,0,40,40])
})

test('scheduled route backup restores the due date, rejects early reviews and retains the original answer',async()=>{
  const db=drillDB(), ui=app(new Map(),db)
  ui.setTime(+new Date(2026,11,14,12))
  const questions=['2s','2h','2c','2d','7h'].map(c=>({hole:[c,'3c'],board:['4h','6h','8s','9s','Td'],attempts:[]}))
  db.extras.push({id:'local-only',started:'2026-12-14',model:'river-range-1',version:'1.3.18',
    status:'unscored',range:0,step:0,size:2,choice:'fold',before:4.5,call:2,questions})
  await ui.send('nav:coach')
  await ui.send('extra:continue')
  await ui.send('extra:call')
  await ui.send('close')
  ui.setTime(+new Date(2026,11,15,12))
  await ui.send('extra:due')
  await ui.send('extra:fold')
  await ui.send('practice:route')
  const file=await ui.download('practice:save')
  const target=app(new Map(),drillDB())
  target.setTime(+new Date(2026,11,16,12))
  await target.send('blindHistory')
  await target.send('practice:route')
  const early=structuredClone(file)
  early.rows[0].questions[0].attempts[1].day='2026-12-14'
  assert.match(await target.practicePreview(early),/無法核對/)
  await target.practicePreview(file)
  await target.send('practice:apply')
  await target.send('extra:list-0')
  assert.match(target.dialog(),/下次複習 2026-12-18/)
  target.setTime(+new Date(2026,11,18,12))
  await target.send('extra:due')
  await target.send('extra:fold')
  assert.match(target.dialog(),/首答 0 \/ 1 · 重試 0 \/ 0 · 到期 2 \/ 2/)
})

test('price lesson compares denominator mistakes and persists three separate fresh amounts, including retries and backups',async()=>{
  const db=drillDB(),store=new Map()
  const event={model:'six-2',seed:3,depth:20,settings:{every:6,ante:0.5},
    hands:[[[3,'fold',0],[4,'fold',0],[5,'fold',0],[0,'raise',19.5],[1,'fold',0],[2,'call',18.5]]]}
  store.set('riverlab-six-1',JSON.stringify(event))
  const ui=app(store,db)
  await ui.send('six:open')
  await ui.send('six:priceTest')
  assert.doesNotMatch(ui.dialog(),/短課|漏加|換金額/)
  ui.priceValue(30)
  await ui.send('six:priceSubmit')
  assert.match(ui.dialog(),/高估 11.818 個百分點/)
  assert.match(ui.dialog(),/漏加自己的跟注，1 ÷ 4.5 ≈ 22.222%/)
  assert.match(ui.dialog(),/無權爭取的邊池/)
  await ui.send('six:priceVariant')
  assert.doesNotMatch(ui.dialog(),/11.818|18.2%|門檻 2 ÷/)
  ui.priceValue('26.7')
  db.failImport(true)
  await ui.send('six:priceVariantSubmit')
  assert.equal(db.prices[0].variants,undefined)
  db.failImport(false)
  await ui.send('six:priceVariantSubmit')
  assert.match(ui.dialog(),/新題首答 26.7% · 吻合/)
  await ui.send('six:priceVariantRetry')
  ui.priceValue(0)
  await ui.send('six:priceVariantSubmit')
  const next=app(new Map(),db)
  await next.send('six:archive-6-0-0')
  await next.send('six:change-0')
  assert.match(next.dialog(),/換金額盲練 · 2 \/ 3/)
  for(let i=1;i<=2;i++) {
    next.priceValue(0)
    await next.send('six:priceVariantSubmit')
    if(i===1) await next.send('six:priceVariantNext')
  }
  assert.match(next.dialog(),/新題首答吻合 1 \/ 3 · 重試 0 \/ 1/)
  assert.equal(db.prices[0].answers.length,1)
  assert.equal(new Set(db.prices[0].variants.map(v=>v.exact)).size,3)
  await next.send('practice:price')
  const file=await next.download('practice:save')
  assert.equal(file.rows[0].variants.length,4)
  assert.match(await next.practicePreview(file),/重複 1 組/)
  file.rows[0].variants[0].exact++
  assert.match(await next.practicePreview(file),/無法核對/)
})

test('six and nine seat ICM replays stop before the decision and do not depend on the outcome',async()=>{
  const E=require('../engine')
  for (const n of [6,9]) {
    let prior
    for(const action of ['call','fold']) {
      const settings={every:6,ante:0}
      const t=E.sixHand(21,1,Array(n).fill(20),n-1,undefined,settings)
      while(t.turn) E.act(t,'fold')
      E.act(t,'call')
      E.act(t,'fold')
      E.act(t,'raise',20)
      E.act(t,action)
      assert.ok(t.done)
      const key=n===9?'riverlab-nine-1':'riverlab-six-1'
      const raw=JSON.stringify({model:n===9?'nine-1':'six-2',settings,seed:21,depth:20,hands:[t.log.map(a=>[a.i,a.action,a.amount])]})
      const store=new Map([[key,raw]]),ui=app(store)
      await ui.send(n===9?'six:open9':'six:open')
      await ui.send('six:compareICM')
      assert.match(ui.dialog(),/2 次需要跟注 · 1 次符合/)
      assert.match(ui.dialog(),/19 ÷ \(21.5 ＋ 19\) ≈ 46.9%/)
      assert.match(ui.dialog(),/跟贏　40.5 \/ 19.5 \/ 0/)
      if(prior) assert.equal(prior,ui.dialog())
      prior=ui.dialog()
      ui.field('trialInput0','0')
      await ui.send('six:trial-0-custom')
      assert.match(ui.result('trialResult0'),/−19.000 BB/)
      await ui.send('six:trial-0-mid')
      assert.match(ui.result('trialResult0'),/籌碼期望增加，點數期望卻下降/)
      await ui.send('six:trial-0-points')
      assert.match(ui.result('trialResult0'),/BB　0 點/)
      assert.equal(store.get(key),raw)
    }
  }
})

test('practice merge extends only verified prefixes, preserving native IDs and skipping divergent and older answers',async()=>{
  const event={model:'six-2',seed:3,depth:20,settings:{every:6,ante:0.5},
    hands:[[[3,'fold',0],[4,'fold',0],[5,'fold',0],[0,'raise',19.5],[1,'fold',0],[2,'call',18.5]]]}
  const db=drillDB(),store=new Map([['riverlab-six-1',JSON.stringify(event)]])
  const ui=app(store,db)
  ui.setTime(+new Date(2026,11,14,12))
  seedBlind(db,1)
  for (const kind of ['route','price']) {
    const rows=kind==='route'?db.extras:db.prices
    if(kind==='route') {
      await ui.send('nav:coach')
      await ui.send('popularRiver')
      await ui.send('workshop:11-0-call')
      await ui.send('extra:start')
      await ui.send('extra:fold')
    } else {
      await ui.send('six:open')
      await ui.send('six:priceTest')
      ui.priceValue(80)
      await ui.send('six:priceSubmit')
    }
    const initial=structuredClone(rows[0])
    const backup=async()=>{
      await ui.send('practice:'+kind)
      return ui.download('practice:save')
    }
    const early=await backup()
    if(kind==='route') {
      await ui.send('extra:continue')
      await ui.send('extra:call')
    } else {
      await ui.send('six:archive-6-0-0')
      await ui.send('six:change-0')
      ui.priceValue(90)
      await ui.send('six:priceVariantSubmit')
    }
    const late=await backup()
    const original=structuredClone(rows[0])
    assert.match(await ui.practicePreview(early),/略過較舊 1 組/)
    await ui.send('practice:apply')
    assert.deepEqual(rows[0],original)
    rows[0]=initial
    const fork=structuredClone(late)
    if(kind==='route') {
      const a=fork.rows[0].questions[0].attempts[0]
      a.choice='call'
      a.match=a.expected==='call'||a.expected==='tie'
    } else fork.rows[0].answers[0].value=75
    assert.match(await ui.practicePreview(fork),/分歧 1 組/)
    await ui.send('practice:apply')
    assert.deepEqual(rows[0],initial)
    assert.match(await ui.practicePreview(late),/可接續 1 組，補入 1 次/)
    db.failImport(true)
    await ui.send('practice:apply')
    assert.deepEqual(rows[0],initial)
    db.failImport(false)
    await ui.practicePreview(late)
    const concurrent=structuredClone(original)
    rows[0]=concurrent
    await ui.send('practice:apply')
    assert.match(ui.practiceResult(),/紀錄已變動/)
    rows[0]=initial
    await ui.practicePreview(late)
    await ui.send('practice:apply')
    assert.equal(rows.length,1)
    assert.equal(rows[0].id,initial.id)
    assert.match(await ui.practicePreview(late),/重複 1 組/)
    assert.deepEqual(await backup(),late)
  }
})

test('four-way bubble, three-way final and heads-up keep independent autosaves and restart only after confirmation',async()=>{
  const store=new Map(),ui=app(store,drillDB())
  await ui.send('nav:lab')
  await ui.send('lab.tab:icm')
  assert.match(ui.html(),/四人泡沫.*三人決賽.*單挑/)
  const game=ui.game()
  const raw=[]
  for(const n of [4,3,2]) {
    const key='riverlab-final-'+n
    await ui.send('six:open'+n)
    assert.match(ui.dialog(),/每種起點各存一場/)
    await ui.send('six:preset')
    assert.match(ui.dialog(),/第 1 手/)
    if(n===4) assert.match(ui.dialog(),/距獎金圈還差 1 人出局/)
    if(n===2) assert.match(ui.dialog(),/BTN\/SB/)
    const before=store.get(key)
    await ui.send('six:new')
    assert.match(ui.dialog(),/確認換牌並取代本場/)
    await ui.send('six:open'+n)
    assert.equal(store.get(key),before)
    const fresh=app(store)
    await fresh.send('six:open'+n)
    assert.equal(fresh.dialog(),ui.dialog())
    const file=await fresh.download('six:export')
    assert.deepEqual(file.rows[0].stacks,require('../engine').finalStarts['final-'+n])
    assert.deepEqual(file.awards,n===4?[50,30,20]:[65,35])
    assert.doesNotMatch(JSON.stringify(file),/seed|deck/)
    await ui.send('six:fold')
    assert.match(ui.dialog(),/six:next/)
    await ui.send('six:priceTest')
    ui.priceValue(0)
    await ui.send('six:priceSubmit')
    await ui.send('six:open'+n)
    await ui.send('six:next')
    assert.match(ui.dialog(),/第 2 手/)
    await ui.send('six:new')
    await ui.send('six:preset')
    assert.match(ui.dialog(),/第 1 手/)
    raw.push([key,store.get(key)])
    await ui.send('close')
  }
  for(const [key,value] of raw) assert.equal(store.get(key),value)
  for (const n of [2,3,4]) {
    await ui.send('six:archive-'+n+'-0-0')
    assert.match(ui.dialog(),/首答 1 手/)
  }
  await ui.send('practice:price')
  const file=await ui.download('practice:save')
  assert.deepEqual(file.rows.map(x=>x.size),[4,3,2])
  assert.match(await ui.practicePreview(file),/重複 3 組/)
  assert.deepEqual(ui.game(),game)
  assert.equal(store.has('riverlab-six-1'),false)
  assert.equal(store.has('riverlab-nine-1'),false)
})

test('price variants replay local calendar intervals and restore due dates without counting retries',async()=>{
  const db=drillDB(),event={model:'six-2',seed:3,depth:20,settings:{every:6,ante:0.5},
    hands:[[[3,'fold',0],[4,'fold',0],[5,'fold',0],[0,'raise',19.5],[1,'fold',0],[2,'call',18.5]]]}
  const ui=app(new Map([['riverlab-six-1',JSON.stringify(event)]]),db)
  const date=(n,h=0)=>+new Date(2026,11,n,h)
  ui.setTime(date(14,23))
  await ui.send('six:open')
  await ui.send('six:priceTest')
  ui.priceValue(0)
  await ui.send('six:priceSubmit')
  await ui.send('six:priceVariant')
  for (const cmd of ['','Retry','Next']) {
    if(cmd) await ui.send('six:priceVariant'+cmd)
    ui.priceValue(cmd==='Next'?100:cmd?26.667:0)
    await ui.send('six:priceVariantSubmit')
  }
  await ui.send('nav:coach')
  assert.match(await ui.home(),/到期 0 題.*高估 1 · 低估 1.*重試 1 \/ 1 · 異日 0 \/ 0/s)
  ui.setTime(date(15))
  assert.match(await ui.home(),/到期 2 題/)
  await ui.send('six:due')
  assert.doesNotMatch(ui.dialog(),/26.6|高估|低估/)
  ui.priceValue(26.667)
  db.failImport(true)
  await ui.send('six:dueSubmit')
  assert.equal(db.prices[0].variants.length,3)
  db.failImport(false)
  await ui.send('six:dueSubmit')
  assert.match(ui.dialog(),/下次複習 2026-12-18.*下一題/s)
  await ui.send('six:due')
  ui.priceValue(0)
  await ui.send('six:dueSubmit')
  assert.match(ui.dialog(),/下次複習 2026-12-16.*本輪到期題已完成/s)
  await ui.send('practice:price')
  const file=await ui.download('practice:save')
  const fresh=app(new Map(),drillDB())
  fresh.setTime(date(16))
  await fresh.send("six:archive-0-4-0")
  await fresh.send('practice:price')
  assert.match(await fresh.practicePreview(file),/新增 1 組/)
  await fresh.send('practice:apply')
  assert.match(fresh.practiceResult(),/已合併 1 組/)
  await fresh.send('nav:coach')
  assert.match(await fresh.home(),/到期 1 題.*重試 1 \/ 1 · 異日 1 \/ 2/s)
  file.rows[0].variants[3].day='2026-12-14'
  await ui.send('practice:price')
  assert.match(await ui.practicePreview(file),/無法核對/)
})

test('mixed charts isolate six contexts, survive reload and refuse stale writes or invalid totals',async()=>{
  const store=new Map(),first=app(store),stale=app(store)
  const key='riverlab-mix-1'
  for(const ui of [first,stale]) await ui.send('lab.mix:open')
  const save=async(ui,list)=>{
    list.forEach((v,i)=>ui.field('mix'+i,String(v)))
    await ui.send('lab.mix:save')
  }
  await save(first,[80,21])
  assert.equal(store.has(key),false)
  for (const pos of ['BTN','BB']) for (const depth of [20,50,100]) {
    await first.send('lab.mix:'+pos)
    await first.send('lab.mix:'+depth)
    assert.match(first.dialog(),/涵蓋 0 \/ 1,326/)
    await save(first,pos==='BTN'?[depth,100-depth]:[0,depth,100-depth])
    assert.match(first.dialog(),/涵蓋 6 \/ 1,326/)
  }
  assert.equal(Object.keys(JSON.parse(store.get(key)).charts).length,6)
  const prior=store.get(key)
  await save(stale,[10,90])
  assert.equal(store.get(key),prior)
  const fresh=app(store)
  await fresh.send('lab.mix:open')
  assert.match(fresh.dialog(),/加注 20.00% · 棄牌 80.00%/)
  await fresh.send('lab.mix:BB')
  await fresh.send('lab.mix:50')
  assert.match(fresh.dialog(),/再加注 0.00% · 跟注 50.00% · 棄牌 50.00%/)
  await fresh.send('lab.mix:AKs')
  fresh.field('mix0','25')
  fresh.field('mix1','50')
  await fresh.send('lab.mix:fill')
  await fresh.send('lab.mix:save')
  assert.match(fresh.dialog(),/再加注 10.00% · 跟注 50.00% · 棄牌 40.00%/)
})

test('opening and three-bet responses transfer only new cells after explicit preview',async()=>{
  const source=app(),store=new Map(),target=app(store)
  for(const ui of [source,target]) {
    await ui.send('lab.mix:open')
    for (const spot of ui===source?['vsOpen','vsThree']:['vsOpen']) {
      await ui.send('lab.mix:'+spot)
      const values=ui===source?[20,40,40]:[30,40,30]
      values.forEach((x,i)=>ui.field('mix'+i,String(x)))
      await ui.send('lab.mix:save')
    }
  }
  const file=await source.download('lab.mix:export')
  const key='riverlab-mix-1',original=store.get(key)
  assert.equal(file.total,2)
  assert.match(await target.mixPreview(file),/新增 1 格 · 相同 0 格 · 衝突 1 格/)
  assert.equal(store.get(key),original)
  for(const bad of [{...file,total:1},{...file,extra:true}]) {
    assert.match(await target.mixPreview(bad),/無法核對/)
    await target.send('lab.mix:merge')
    assert.equal(store.get(key),original)
  }
  await target.mixPreview(file)
  await target.send('lab.mix:merge')
  assert.deepEqual(JSON.parse(store.get(key)).charts,{'vsOpen-20':{AA:[30,40,30]},'vsThree-20':{AA:[20,40,40]}})
  assert.match(await target.mixPreview(file),/新增 0 格 · 相同 1 格 · 衝突 1 格/)
  file.rows[0].charts['vsThree-20'].AA=[80,21,0]
  assert.match(await target.mixPreview(file),/無法核對/)
})

function mixHand(line,action,amount,btn=0) {
  const E=require('../engine'),t=E.deal(2,31,50,btn,['As','Kh'])
  for (const v of line) E.act(t,v==='f'?'fold':v==='c'?'call':'raise',v)
  assert.equal(t.turn,0)
  E.act(t,action,amount)
  while(!t.done) E.act(t,'fold')
  t.completedAt=1750000000000
  return t
}
function mixSeed(db,t) {
  const id=[t.completedAt,1,t.id+1,t.num]
  db.replays.set(JSON.stringify(id),{id,source:'random',position:t.btn?'BB':'BTN',hand:t})
}
test('mix coach verifies exact public preflop paths, depths and prices without using private cards or rewriting hands',()=>{
  const ui=app()
  for (const [line,btn,id] of [
    [['f','f','f'],0,'BTN'],[['f','f',2.5],0,'vsOpen'],
    [['f','f','f',2.5,'f'],4,'BB'],[['f','f','f',2.5,'f',7.5],0,'vsSmall'],
    [['f','f','f',2.5,'f',9],0,'vsThree']]) {
    const t=mixHand(line,'fold',0,btn),copy=structuredClone(t)
    const rows=ui.mixScan(t)
    assert.equal(rows.at(-1).id,id+'-50')
    assert.equal(rows.at(-1).k,'AKo')
    assert.deepEqual(t,copy)
    for (const p of t.p.slice(1)) delete p.hole
    assert.deepEqual(ui.mixScan(t),rows)
    t.log[0].before++
    assert.match(ui.mixScan(t).at(-1).reason,/不符/)
  }
  const t=mixHand(['f','f','f',2.5,'f'],'call',0,4)
  t.p[4].initial=19
  assert.match(ui.mixScan(t)[0].reason,/深度/)
  t.p[4].initial=20
  assert.equal(ui.mixScan(t)[0].id,'BB-20')
  delete t.p[4].initial
  assert.match(ui.mixScan(t)[0].reason,/快照/)
  assert.match(ui.mixScan(mixHand(['f',2.5,'c'],'fold'))[0].reason,/多人/)
  assert.match(ui.mixScan(mixHand(['f','f',3],'fold'))[0].reason,/尺度/)
  assert.equal(ui.mixScan({...t,replay:true}).length,0)
})
test('five-table mix comparison reports per-cell denominators, excluded rows and public exports',async()=>{
  const db=drillDB(),store=new Map([['riverlab-mix-1',JSON.stringify({model:'mix-1',charts:{'BTN-50':{AKo:[60,40]}}})]])
  const ui=app(store,db)
  for (let i=0;i<11;i++) {
    const t=mixHand(['f','f','f'],i<5?'fold':'raise',2.5)
    t.num=i+1
    mixSeed(db,t)
  }
  mixSeed(db,mixHand(['f','f',2.5],'call'))
  await ui.send('mixCoach:report')
  assert.match(ui.dialog(),/封存 12 手 · 可比 11 次決策 · 1 格/)
  assert.match(ui.dialog(),/加注　6 \/ 11 ＝ 54.5%.*差 -5.5 個百分點/)
  assert.match(ui.dialog(),/未設定此格 1/)
  await ui.send('mixCoach:cell-0')
  assert.match(ui.dialog(),/下一頁/)
  await ui.send('mixCoach:cell-0-8')
  assert.match(ui.dialog(),/上一頁/)
  const exportData=await ui.download('mixCoach:export')
  assert.equal(exportData.rows.length,11)
  assert.doesNotMatch(JSON.stringify(exportData),/hole|deck|seed|board/)
  await ui.send('mixCoach:edit-1')
  assert.match(ui.dialog(),/儲存 AKo/)
})

test('mix frequency quiz conceals settings until durable save and reuses immutable prior evidence on retry',async()=>{
  const db=drillDB(),store=new Map()
  const set=n=>store.set('riverlab-mix-1',JSON.stringify({model:'mix-1',charts:{'BTN-50':{AKo:[n,100-n]},'BB-50':{AKo:[25,50,25]}}}))
  set(63)
  mixSeed(db,mixHand(['f','f','f'],'fold'))
  const bb=mixHand(['f','f','f',2.5,'f'],'call',0,4)
  bb.num++
  mixSeed(db,bb)
  const ui=app(store,db)
  await ui.send('mixCoach:blind')
  assert.match(ui.dialog(),/頻率盲練 · 1 \/ 2.*BTN 開池/s)
  assert.doesNotMatch(ui.dialog(),/63%|37%|棄牌 1|原牌 0/)
  ui.field('mixGuess','-5')
  await ui.send('mixCoach:submit')
  assert.equal(db.mixQuiz.length,0)
  ui.field('mixGuess','60')
  db.setAbort(true)
  await ui.send('mixCoach:submit')
  assert.equal(db.mixQuiz.length,0)
  db.setAbort(false)
  await ui.send('mixCoach:submit')
  assert.match(ui.dialog(),/偏低 3 個百分點/)
  await ui.send('mixCoach:retry')
  ui.field('mixGuess','63')
  await ui.send('mixCoach:submit')
  await ui.send('mixCoach:next')
  assert.match(ui.dialog(),/BB 防守.*跟注頻率/s)
  ui.field('mixGuess','50')
  await ui.send('mixCoach:submit')
  set(10)
  const fresh=app(store,db)
  await fresh.send('mixCoach:history')
  assert.match(fresh.dialog(),/首答 1 \/ 2 · 重試 1 \/ 1/)
  assert.match(fresh.dialog(),/目前設定不同/)
  await fresh.send('mixCoach:retry-2')
  fresh.field('mixGuess','63')
  await fresh.send('mixCoach:submit')
  assert.match(fresh.dialog(),/頻率吻合/)
  await fresh.send('mixCoach:history')
  const f=await fresh.download('mixCoach:exportQuiz')
  assert.equal(f.total,4)
  assert.deepEqual(f.rows[0].target,[63,37])
  assert.equal(f.rows[0].retry,true)
  assert.equal(db.replays.size,2)
})
test('manual mix quiz works without archive matches and never scores a configured cell as GTO',async()=>{
  const db=drillDB(),ui=app(new Map([['riverlab-mix-1',JSON.stringify({model:'mix-1',charts:{'vsSmall-20':{QQ:[25,45,30]}}})]]),db)
  await ui.send('mixCoach:blind')
  assert.match(ui.dialog(),/手選頻率盲練/)
  await ui.send('mixCoach:manual-vsSmall-20-QQ')
  assert.match(ui.dialog(),/4-bet頻率/)
  ui.field('mixGuess','25')
  await ui.send('mixCoach:submit')
  assert.equal(db.mixQuiz[0].status,'unscored')
  assert.deepEqual(db.mixQuiz[0].counts,[0,0,0])
})

test('price review timeline freezes same-day exposure, flags missing evidence, redacts exports and validates backups',async()=>{
  const db=drillDB(),event={model:'six-2',seed:3,depth:20,settings:{every:6,ante:0.5},
    hands:[[[3,'fold',0],[4,'fold',0],[5,'fold',0],[0,'raise',19.5],[1,'fold',0],[2,'call',18.5]]]}
  const store=new Map([['riverlab-six-1',JSON.stringify(event)]])
  const ui=app(store,db)
  ui.setTime(+new Date(2026,11,14,23,59))
  await ui.send('six:open')
  await ui.send('six:priceTest')
  ui.priceValue(0)
  await ui.send('six:priceSubmit')
  await ui.send('six:priceVariant')
  for(let i=0;i<2;i++) {
    if (i) await ui.send('six:priceVariantNext')
    ui.priceValue(0)
    await ui.send('six:priceVariantSubmit')
  }
  ui.setTime(+new Date(2026,11,15))
  await ui.send('six:reviews-0')
  assert.doesNotMatch(ui.dialog(),/26.667/)
  await ui.send('six:timeline-0')
  assert.match(ui.dialog(),/26.667/)
  for(const i of [0,1]) {
    await ui.send('six:due')
    ui.priceValue(0)
    await ui.send('six:dueSubmit')
    assert.equal(db.prices[0].variants.at(-1).exposure,i?'unrecorded':'seen')
  }
  const fresh=app(store,db)
  fresh.setTime(+new Date(2026,11,16))
  await fresh.send('six:reviews-0')
  assert.match(fresh.dialog(),/異日 2 次 · 同日已顯示 1 次 · 本機無同日紀錄 1 次/)
  const file=await fresh.download('six:reviewExport')
  assert.equal(file.total,4)
  assert.doesNotMatch(JSON.stringify(file),/seed|hole|board|deck|six-2/)
  await fresh.send('practice:price')
  const backup=await fresh.download('practice:save')
  assert.match(await fresh.practicePreview(backup),/重複 1 組/)
  backup.rows[0].variants[2].exposure='bad'
  assert.match(await fresh.practicePreview(backup),/無法核對/)
  db.prices[0].variants[2].version='1.3.21'
  delete db.prices[0].variants[2].exposure
  await fresh.send('six:reviews-0')
  assert.match(fresh.dialog(),/證據不足 1 次/)
})

test('rolling preflop comparison uses observed weights and inclusive local dates, with independent group practice',async()=>{
  const db=drillDB(),ui=app(new Map([['riverlab-mix-1',JSON.stringify({model:'mix-1',charts:{'BTN-50':{AKo:[60,40],AA:[90,10]}}})]]),db)
  ui.setTime(+new Date(2026,2,13,12))
  for (const [i,n] of [13,9,7,6,-16,-17].entries()) {
    const t=mixHand(['f','f','f'],'fold')
    if (!i) t.p[0].hole=['As','Ah']
    t.completedAt=+new Date(2026,2,n,0,0)
    t.num=i+1
    mixSeed(db,t)
  }
  await ui.send('mixCoach:report-7')
  assert.match(ui.dialog(),/2026-03-07 至 2026-03-13/)
  assert.match(ui.dialog(),/可比 3 次決策/)
  assert.match(ui.dialog(),/設定 70% · 差 -70.0/)
  await ui.send('mixCoach:group-BTN-50')
  ui.field('mixGuess','90')
  await ui.send('mixCoach:submit')
  assert.equal(db.mixQuiz[0].period.from,'2026-03-07')
  await ui.send('mixCoach:report-30')
  const file=await ui.download('mixCoach:export')
  assert.equal(file.total,5)
  assert.equal(file.period.from,'2026-02-12')
  db.mixQuiz.push({...db.mixQuiz[0],k:'<bad>'})
  await ui.send('mixCoach:history')
  assert.match(ui.dialog(),/略過無法核對的作答 1 筆/)
  assert.doesNotMatch(ui.dialog(),/<bad>/)
})

test('mix coach does not label a stale cross-tab chart as current',async()=>{
  const store=new Map(),db=drillDB(),ui=app(store,db)
  store.set('riverlab-mix-1',JSON.stringify({model:'mix-1',charts:{'BTN-50':{AKo:[65,35]}}}))
  await ui.send('mixCoach:blind')
  assert.match(ui.dialog(),/其他分頁/)
  assert.equal(db.mixQuiz.length,0)
})

function mixFixture(percent=65) {
  return new Map([['riverlab-mix-1',JSON.stringify({model:'mix-1',charts:{'BTN-50':{AKo:[percent,100-percent]}}})]])
}
async function mixAnswer(ui,value) {
  ui.field('mixGuess',String(value))
  await ui.send('mixCoach:submit')
}
test('mix spaced review keeps the old chart, ignores manual retries and commits only one simultaneous review',async()=>{
  const db=drillDB(),ui=app(mixFixture(),db)
  const date=d=>+new Date(2026,11,d,0,1)
  ui.setTime(date(14))
  await ui.send('nav:coach')
  assert.match(await ui.home(),/目前設定未練 1 格/)
  await ui.send('mixCoach:fresh')
  await mixAnswer(ui,5)
  await ui.send('mixCoach:retry')
  await mixAnswer(ui,65)
  assert.match(await ui.home(),/下次複習 2026-12-15/)
  ui.setTime(date(15))
  assert.match(await ui.home(),/到期 1 題/)
  const fresh=app(mixFixture(70),db)
  fresh.setTime(date(15))
  await fresh.send('nav:coach')
  assert.match(await fresh.home(),/改表或移除 1 題/)
  await ui.send('mixCoach:due')
  await fresh.send('mixCoach:due')
  assert.doesNotMatch(fresh.dialog(),/65%|70%/)
  await mixAnswer(fresh,65)
  assert.match(fresh.dialog(),/下次複習 2026-12-18/)
  await mixAnswer(ui,60)
  assert.equal(db.mixQuiz.length,3)
  await fresh.send('mixCoach:changed')
  await mixAnswer(fresh,70)
  assert.match(fresh.dialog(),/頻率吻合/)
  for (const [day,guess,due] of [[18,70,'12-19'],[19,65,'12-22'],[22,65,'12-29'],[29,65,'完成三次']]) {
    fresh.setTime(date(day))
    await fresh.send('mixCoach:due')
    await mixAnswer(fresh,guess)
    assert.ok(fresh.dialog().includes(due))
  }
  await fresh.send('mixCoach:history')
  assert.match(fresh.dialog(),/首答 1 \/ 2 · 重試 1 \/ 1 · 異日 4 \/ 5/)
  assert.match(await fresh.home(),/到期 0 題/)
})

test('mix backup validates checksums, samples and review chains, then commits only once without changing live charts',async()=>{
  const db=drillDB(),ui=app(mixFixture(),db),targetDB=drillDB(),charts=mixFixture(25)
  const fresh=app(charts,targetDB)
  const time=(u,day)=>u.setTime(+new Date(2026,11,day,15))
  time(ui,14)
  const t=mixHand(['f','f','f'],'fold')
  mixSeed(db,t)
  await ui.send('mixCoach:blind')
  await mixAnswer(ui,40)
  await ui.send('mixCoach:retry')
  await mixAnswer(ui,65)
  time(ui,15)
  await ui.send('mixCoach:due')
  await mixAnswer(ui,65)
  await ui.send('mixCoach:backup')
  const file=await ui.download('mixCoach:save')
  assert.equal(file.total,3)
  assert.doesNotMatch(JSON.stringify(file),/seed|hole|deck|board/)
  time(fresh,18)
  await fresh.send('mixCoach:backup')
  const corrupted=structuredClone(file)
  corrupted.rows[0].counts=[0,2]
  assert.match(await fresh.mixPlan(corrupted),/無法核對/)
  for (const mutate of [x=>x.rows[0].match=true,x=>x.rows[0].target[0]++,x=>x.rows[2].stage=1,
    x=>x.rows[2].review++,x=>x.rows[2].counts=[0,3],x=>x.rows[1].day='2026-12-12',
    x=>x.rows[1].extra='bad',x=>x.rows[0].ask=1]) {
    const bad=structuredClone(file)
    mutate(bad)
    const canonical=JSON.stringify(bad.rows,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
    bad.sha256=require('node:crypto').createHash('sha256').update(canonical).digest('hex')
    assert.match(await fresh.mixPlan(bad),/無法核對/)
  }
  assert.match(await fresh.mixPlan(file),/新增 3 筆.*已到期 1 題/)
  targetDB.failImport(true)
  await fresh.send('mixCoach:apply')
  assert.equal(targetDB.mixQuiz.length,0)
  targetDB.failImport(false)
  await fresh.mixPlan(file)
  targetDB.mixQuiz.push(file.rows[0])
  await fresh.send('mixCoach:apply')
  assert.match(fresh.mixStatus(),/未合併/)
  assert.match(await fresh.mixPlan(file),/新增 2 筆 · 重複 1 筆/)
  await fresh.send('mixCoach:apply')
  assert.deepEqual(targetDB.mixQuiz,file.rows)
  assert.match(await fresh.mixPlan(file),/新增 0 筆 · 重複 3 筆/)
  assert.equal(charts.get('riverlab-mix-1'),mixFixture(25).get('riverlab-mix-1'))
  await fresh.send('mixCoach:due')
  await mixAnswer(fresh,65)
  assert.match(fresh.dialog(),/下次複習 2026-12-25/)
})

test('custom river lesson is blind until answer, rejects invalid weights and ignores hidden holdings',async()=>{
  const db=drillDB(),ui=app(new Map(),db),t=headsUpRiver()
  ui.inspect(t)
  await ui.send('workshop:11-0')
  assert.doesNotMatch(ui.dialog(),/customRiver/)
  await ui.send('workshop:11-0-call')
  assert.match(ui.dialog(),/自訂河牌範圍/)
  ui.field('customA','AA')
  ui.field('customB','AA AKs AKo')
  await ui.send('customRiver:2')
  const proof=ui.result('customResult')
  assert.match(proof,/預測吻合 · B 較高/)
  assert.match(proof,/跟棄選擇翻轉/)
  assert.match(proof,/A · 跟注 EV -2 BB/)
  ;[t.p[1].hole,t.p[2].hole]=[t.p[2].hole,t.p[1].hole]
  ui.inspect(t)
  await ui.send('workshop:11-0-call')
  await ui.send('customRiver:2')
  assert.equal(ui.result('customResult'),proof)
  ui.field('customB','')
  await ui.send('customRiver:calc')
  assert.doesNotMatch(ui.result('customResult'),/B · 跟注/)
  assert.equal(db.blind.length,0)
})

test('river presets keep only named ranges, reject stale deletes and recheck blockers on each hand',async()=>{
  const db=drillDB()
  async function open(t) {
    const ui=app(new Map(),db)
    ui.inspect(t)
    await ui.send('workshop:11-0-call')
    ui.input({id:'presetName',matches:s=>s==='.weightLab input'})
    ui.field('presetName','<b>一組</b>')
    ui.field('customA','AA')
    ui.field('customB','KK AKs:25')
    return ui
  }
  const ui=await open(headsUpRiver())
  await ui.send('preset:save')
  assert.deepEqual(db.presets,[{model:'river-custom-1',name:'<b>一組</b>',a:'AA',b:'KK AKs:25'}])
  assert.match(ui.result('presetList'),/&lt;b&gt;一組/)
  ui.field('customA','QQ')
  await ui.send('preset:save')
  assert.match(ui.statusText('presetStatus'),/同名/)
  await ui.send('preset:load-0')
  assert.equal(ui.value('customA'),'AA')
  const blocked=await open(headsUpRiver('As Ah 2h 4d 6c 8s Ad'))
  await blocked.send('preset:list')
  blocked.field('customA','QQ')
  await blocked.send('preset:load-0')
  assert.match(blocked.statusText('presetStatus'),/沒有正權重/)
  assert.equal(blocked.value('customA'),'QQ')
  db.failImport(true)
  blocked.field('presetName','未存')
  await blocked.send('preset:save')
  assert.match(blocked.statusText('presetStatus'),/原設定保留/)
  db.failImport(false)
  await ui.send('preset:remove-0')
  assert.equal(db.presets.length,1)
  await blocked.send('preset:remove-0')
  await blocked.send('preset:confirm-0')
  assert.equal(db.presets.length,0)
  await blocked.send('preset:save')
  await ui.send('preset:confirm-0')
  assert.equal(db.presets[0].name,'未存')
  assert.equal(db.presets.length,1)
})

test('single-class river predictions are concealed, local, atomic and distinct from normal practice',async()=>{
  const db=drillDB(),t=headsUpRiver()
  async function open() {
    const ui=app(new Map(),db)
    ui.inspect(t)
    await ui.send('workshop:11-0-call')
    ui.field('customA','AA')
    await ui.send('counter:start')
    return ui
  }
  const ui=await open()
  assert.match(ui.result('customResult'),/AKo　0 → 100/)
  assert.doesNotMatch(ui.result('customResult'),/翻轉|跟注 EV|組數/)
  db.failImport(true)
  await ui.send('counter:0')
  assert.match(ui.statusText('counterError'),/作答未存/)
  assert.equal(db.counter.length,0)
  db.failImport(false)
  await Promise.all([ui.send('counter:0'),ui.send('counter:2')])
  assert.match(ui.result('customResult'),/同題首答 0 \/ 1 · 重試 0 \/ 0/)
  assert.match(ui.result('customResult'),/跟棄選擇翻轉/)
  assert.equal(db.counter.length,1)
  assert.deepEqual(Object.keys(db.counter[0].spot).sort(),['before','board','call','hole'])
  assert.equal(db.counter[0].status,'unscored')
  await ui.send('counter:retry')
  assert.doesNotMatch(ui.result('customResult'),/翻轉|再想一次/)
  await ui.send('counter:2')
  assert.match(ui.result('customResult'),/首答 0 \/ 1 · 重試 1 \/ 1/)
  await ui.send('counter:next')
  await ui.send('counter:0')
  assert.match(ui.result('customResult'),/判斷吻合/)
  assert.match(ui.result('customResult'),/首答 1 \/ 1 · 重試 0 \/ 0/)
  const other=await open()
  await other.send('counter:2')
  assert.match(other.result('customResult'),/首答 0 \/ 1 · 重試 2 \/ 2/)
  assert.equal(db.blind.length,0)
  assert.equal(db.counter.length,4)
})

async function recordedCounter() {
  const db=drillDB(),ui=app(new Map(),db)
  ui.inspect(headsUpRiver())
  await ui.send('workshop:11-0-call')
  ui.field('customA','AA')
  await ui.send('counter:start')
  await ui.send('counter:0')
  await ui.send('counter:retry')
  await ui.send('counter:2')
  await ui.send('counter:next')
  await ui.send('counter:0')
  return db
}

test('counter history groups public decisions, filters local dates and retries without exposing outcomes',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db)
  db.counter[0].at=db.counter[1].at=Date.now()-10*86400000
  for (const r of db.counter.slice(0,2)) r.day=new Date(r.at-r.offset*60000).toISOString().slice(0,10)
  db.counter.push({...db.counter[0],correct:0,retry:true,uid:'fake-id'})
  await ui.send('recall:all')
  assert.match(ui.dialog(),/1 個不同決策 · 2 題 · 重試 1 次/)
  assert.match(ui.dialog(),/重試快照不符/)
  await ui.send('recall:wrong')
  assert.match(ui.dialog(),/1 個不同決策 · 1 題 · 重試 1 次/)
  await ui.send('recall:days-7')
  assert.match(ui.dialog(),/沒有符合/)
  await ui.send('recall:days-30')
  await ui.send('recall:proof-0')
  assert.match(ui.dialog(),/跟棄選擇翻轉/)
  await ui.send('recall:practice')
  assert.match(ui.dialog(),/反例盲測/)
  assert.match(ui.result('customResult'),/AKo　0 → 100/)
  assert.doesNotMatch(ui.dialog()+ui.result('customResult'),/翻轉|判斷吻合|B 為|跟注 EV|重試|首答/)
  await ui.send('counter:2')
  assert.match(ui.result('customResult'),/判斷吻合/)
  assert.equal(db.counter.at(-1).retry,true)
  assert.equal(db.counter.length,5)
})

test('river backups reject forged EV, extra private fields, divergent answers, stale previews and failed transactions',async()=>{
  const db=await recordedCounter(),source=app(new Map(),db)
  for (const k of ['uid','day','offset','review']) delete db.counter[0][k] // 1.3.24 legacy
  await source.send('recall:backup')
  const file=await source.download('recall:save-counter')
  assert.deepEqual(file.rows,db.counter)
  const other=drillDB(),ui=app(new Map(),other)
  await ui.send('recall:backup')
  for (const edit of [r=>r.correct=0,r=>r.spot.hidden=['As','Ah'],r=>r.retry=true,r=>r.to=10]) {
    const copy=structuredClone(file)
    delete copy.sha256
    edit(copy.rows[0])
    const bytes=JSON.stringify(copy,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
    copy.sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
    assert.match(await ui.riverPreview(copy),/未合併/)
  }
  assert.match(await ui.riverPreview({...file,sha256:''}),/未合併/)
  assert.match(await ui.riverPreview(file),/新增 3 筆/)
  other.counter.push({...db.counter[0],choice:2})
  await ui.send('recall:merge')
  assert.match(ui.statusText('riverPlan'),/未合併/)
  assert.match(await ui.riverPreview(file),/同題作答分歧/)
  other.counter[0].choice=0
  assert.match(await ui.riverPreview(file),/新增 2 筆 · 重複 1 筆/)
  other.failImport(true)
  await ui.send('recall:merge')
  assert.equal(other.counter.length,1)
  other.failImport(false)
  await ui.riverPreview(file)
  await ui.send('recall:merge')
  assert.deepEqual(other.counter,file.rows)
  assert.match(await ui.riverPreview(file),/新增 0 筆 · 重複 3 筆/)
  await ui.send('recall:practice')
  await ui.send('counter:2')
  assert.match(ui.result('customResult'),/重試 2 \/ 2/)
})

test('river preset transfer escapes names, skips conflicts and preserves quiz data',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db)
  db.presets.push(...['<img>','two','three'].map(name=>({model:'river-custom-1',name,a:'AA',b:'KK:50'})))
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-presets')
  db.presets.pop()
  db.presets[0].b='AKs'
  const plan=await ui.riverPreview(file)
  assert.match(plan,/新增 1 筆 · 重複 1 筆 · 衝突略過 1 筆/)
  assert.match(plan,/&lt;img&gt;/)
  await ui.send('recall:merge')
  assert.equal(db.presets[0].b,'AKs')
  assert.equal(db.presets.length,3)
  assert.equal(db.counter.length,3)
})

test('counter due reviews use civil days, guard against duplicate tabs, reset and survive backup',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db),tab=app(new Map(),db)
  const start=new Date(db.counter[0].at)
  function day(n) {
    const date=new Date(start)
    date.setDate(date.getDate()+n)
    ui.setTime(+date)
    tab.setTime(+date)
  }
  day(1)
  await ui.send('recall:due')
  await tab.send('recall:due')
  assert.match(ui.dialog(),/到期 · 1 \/ 1/)
  await ui.send('counter:2')
  await tab.send('counter:0')
  assert.match(tab.statusText('counterError'),/排程已變更/)
  assert.equal(db.counter.length,4)
  await ui.send('counter:retry')
  await ui.send('counter:0')
  assert.equal(db.counter.at(-1).review,null)
  day(3)
  await ui.send('recall:due')
  assert.doesNotMatch(ui.dialog(),/反例盲測/)
  for (const [n,choice] of [[4,0],[5,2],[8,2],[15,2]]) {
    day(n)
    await ui.send('recall:due')
    assert.match(ui.dialog(),/到期 · 1 \/ 1/)
    await ui.send('counter:'+choice)
  }
  assert.match(ui.result('customResult'),/已完成三次間隔複習/)
  assert.match(ui.result('customResult'),/間隔複習 4 \/ 5/)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-counter')
  const copy=drillDB(),other=app(new Map(),copy)
  other.setTime(+start+30*86400000)
  await other.send('recall:backup')
  assert.match(await other.riverPreview(file),/新增 9 筆/)
  await other.send('recall:merge')
  assert.deepEqual(copy.counter,db.counter)
  await other.send('recall:due')
  assert.doesNotMatch(other.dialog(),/反例盲測/)
})

function archiveRiver26(db,hand,at=Date.now()-100) {
  const id=[at,123,hand.id+1,hand.num]
  hand.completedAt=at
  db.replays.set(JSON.stringify(id),{id,hand,source:hand.replay?'retry':'random',position:'BTN'})
}
test('river lesson explains a miss and tests a different archived board with the same price and assumptions',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db)
  archiveRiver26(db,headsUpRiver())
  archiveRiver26(db,{...headsUpRiver('Ts Th 2h 4d 6c 8s 9h'),replay:true},Date.now()-200)
  await ui.send('recall:lesson')
  assert.match(ui.dialog(),/低估跟注價值/)
  assert.match(ui.dialog(),/高於門檻約 35.897 個百分點/)
  await ui.send('recall:fresh-0')
  assert.match(ui.dialog(),/尚無同門檻新題/)
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c 8s 9s'),Date.now()-300)
  const tab=app(new Map(),db)
  for (const page of [ui,tab]) {
    await page.send('recall:lesson')
    await page.send('recall:fresh-0')
    assert.match(page.dialog(),/同門檻新牌面/)
    assert.doesNotMatch(page.dialog()+page.result('customResult'),/低估|高估|吻合|跟注 EV|權益|門檻約/)
  }
  await ui.send('counter:0')
  await tab.send('counter:2')
  assert.equal(db.counter.length,4)
  const fresh=db.counter[3]
  assert.equal(fresh.origin,db.counter[0].id)
  assert.equal(fresh.spot.board[4],'9s')
  assert.equal(fresh.b,db.counter[0].b)
  assert.equal(fresh.retry,false)
  assert.match(tab.statusText('counterError'),/變動/)
  await ui.send('counter:retry')
  await ui.send('counter:2')
  await ui.send('recall:pairs')
  assert.match(ui.dialog(),/新題首次 0 \/ 1 · 重試 1 \/ 1/)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-counter')
  const copy=drillDB(),other=app(new Map(),copy)
  await other.send('recall:backup')
  assert.match(await other.riverPreview(file),/新增 5 筆/)
  await other.send('recall:merge')
  await other.send('recall:pairs')
  assert.match(other.dialog(),/來源 · 低估/)
  await other.send('recall:proof-0')
  assert.match(other.dialog(),/對照來源錯題/)
  await other.send('recall:play-0')
  await other.send('counter:2')
  assert.match(other.result('customResult'),/重試 2 \/ 2/)
})

test('archived opponent samples use actual seat, calendar boundaries, stable keys and distinguish read errors',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  const date=new Date(2026,11,14,14),day=n=>+new Date(2026,11,14-n)
  ui.setTime(+date)
  for (const [i,n] of [0,6,7,29,30].entries()) {
    const hand=headsUpRiver()
    hand.num=i+10
    if (n===6) delete hand.log.find(a=>a.i===1).canRaise
    archiveRiver26(db,hand,day(n))
  }
  archiveRiver26(db,{...headsUpRiver(),id:1},day(1))
  archiveRiver26(db,{...headsUpRiver(),replay:true},day(2))
  await ui.send('oppa:open')
  assert.match(ui.dialog(),/隨機局 3 手/)
  const filter=async(days,table,seat)=>{
    for (const [key,value] of Object.entries({Days:days,Who:1,Seat:seat,Table:table})) ui.field('opp'+key,String(value))
    await ui.send('oppa:apply')
  }
  await filter(7,5,'SB')
  assert.match(ui.dialog(),/隨機局 2 手/)
  assert.match(ui.dialog(),/缺加注權證據 · 1 手/)
  await ui.send('oppa:detail-4-0')
  assert.match(ui.dialog(),/第 11 手 · SB/)
  await ui.send('oppa:hand-4-0')
  assert.match(ui.dialog(),/手牌覆盤 · 桌 05 \/ #11/)
  await filter(30,5,'SB')
  assert.match(ui.dialog(),/隨機局 4 手/)
  await filter(0,5,'SB')
  assert.match(ui.dialog(),/隨機局 5 手/)
  await filter(7,5,'BB')
  assert.match(ui.dialog(),/沒有已封存/)
  const failing=app(new Map(),journalDB(true))
  await failing.send('oppa:open')
  assert.match(failing.dialog(),/封存讀取失敗/)
})

test('counter transfer rejects missing sources even if checksum matches and preserves first and spaced samples',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db)
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c 8s 9s'))
  await ui.send('recall:lesson')
  await ui.send('recall:fresh-0')
  await ui.send('counter:0')
  ui.setTime(Date.now()+86400000)
  await ui.send('recall:due')
  await ui.send('counter:2')
  await ui.send('recall:due')
  await ui.send('counter:2')
  await ui.send('recall:pairs')
  assert.match(ui.dialog(),/新題首次 0 \/ 1 · 重試 0 \/ 0 · 間隔複習 1 \/ 1/)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-counter')
  delete file.sha256
  file.rows=file.rows.filter(x=>x.id!==db.counter[0].id)
  file.total=file.rows.length
  const bytes=JSON.stringify(file,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  file.sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
  assert.match(await ui.riverPreview(file),/未合併/)
})

test('direct follow-up retains source when the second board changes the optimal response',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  ui.inspect(headsUpRiver())
  await ui.send('workshop:11-0-call')
  ui.field('customA','AA')
  await ui.send('counter:start')
  await ui.send('counter:0')
  assert.match(ui.result('customResult'),/recall:direct/)
  assert.match(ui.result('customResult'),/22.222/)
  archiveRiver26(db,headsUpRiver('Ts Td 2h 4h 6h 8h Kh'))
  await ui.send('recall:direct')
  assert.match(ui.dialog(),/同門檻新牌面/)
  assert.doesNotMatch(ui.result('customResult'),/打平權重|data-boundary/)
  await ui.send('counter:0')
  assert.match(ui.result('customResult'),/判斷吻合/)
})

test('boundary quiz conceals roots and preserves one first answer across retries, tabs, backup and delayed review',async()=>{
  const db=drillDB(),ui=app(new Map(),db),tab=app(new Map(),db)
  await ui.send('recall:bound-examples')
  assert.doesNotMatch(ui.dialog(),/data-boundary|22\.22|÷|打平權重 ≈/)
  ui.field('boundNumber','100')
  await ui.send('recall:bound-between')
  assert.equal(db.bounds.length,0)
  ui.field('boundNumber','22')
  await ui.send('recall:bound-exact')
  assert.match(ui.dialog(),/再核對 · 22 與 23 之間/)
  assert.match(ui.dialog(),/data-boundary/)
  await ui.send('recall:bound-retry')
  await Promise.all([ui.send('recall:bound-between'),ui.send('recall:bound-between')])
  assert.match(ui.dialog(),/重試 1 \/ 1/)
  assert.equal(db.bounds.length,2)
  await ui.send('recall:bound-next')
  assert.match(ui.dialog(),/只改 AA /)
  const day=db.bounds[0].at+86400000
  for(const client of [ui,tab]) {
    client.setTime(day)
    await client.send('recall:bound-due')
    client.field('boundNumber','22')
  }
  await ui.send('recall:bound-between')
  await tab.send('recall:bound-between')
  assert.equal(db.bounds.length,3)
  assert.match(tab.statusText('boundError'),/排程已變更/)
  assert.match(ui.dialog(),/間隔複習 1 \/ 1/)
  assert.equal(db.counter.length,0)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-bounds')
  const copy=drillDB(),other=app(new Map(),copy)
  other.setTime(day)
  await other.send('recall:backup')
  assert.match(await other.riverPreview(file),/新增 3 筆/)
  copy.failImport(true)
  await other.send('recall:merge')
  assert.equal(copy.bounds.length,0)
  copy.failImport(false)
  await other.riverPreview(file)
  await other.send('recall:merge')
  assert.deepEqual(copy.bounds,file.rows)
  assert.match(await other.riverPreview(file),/重複 3 筆/)
  await other.send('recall:bound-menu')
  assert.match(other.dialog(),/首答吻合 0 \/ 1 題 · 1 個決策/)
  await other.send('recall:bound-read-0')
  assert.match(other.dialog(),/22\.222/)
})

test('boundary practice excludes replay and repeated boards, supports prior counter assumptions and atomic quota failure',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db)
  archiveRiver26(db,headsUpRiver())
  archiveRiver26(db,{...headsUpRiver('Ts Th 2h 4d 6c 8s 9s'),replay:true},Date.now()-300)
  await ui.send('recall:bound-archive')
  ui.field('boundNumber','22')
  db.failImport(true)
  await ui.send('recall:bound-between')
  assert.equal(db.bounds.length,0)
  db.failImport(false)
  await ui.send('recall:bound-between')
  assert.equal(db.bounds[0].source,'archive')
  await ui.send('recall:bound-archive')
  assert.match(ui.dialog(),/沒有未答/)
  await ui.send('recall:bound-personal')
  await ui.send('recall:bound-between')
  assert.equal(db.bounds.at(-1).retry,true)
  assert.equal(db.counter.length,3)
})

test('paired civil-day report splits later first tries, manual repeats, scheduled attempts and unknown legacy days',async()=>{
  const db=await recordedCounter(),ui=app(new Map(),db)
  const base=Date.now()
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c 8s 9s'))
  ui.setTime(base+86400000)
  await ui.send('recall:lesson')
  await ui.send('recall:fresh-0')
  await ui.send('counter:2')
  await ui.send('counter:retry')
  await ui.send('counter:0')
  await ui.send('recall:dates')
  assert.match(ui.dialog(),/來源低估 · 1 個新牌面/)
  assert.match(ui.dialog(),/其中異日首次 1 \/ 1/)
  assert.match(ui.dialog(),/一般重試 0 \/ 1/)
  for (const k of ['uid','day','offset','review']) delete db.counter[0][k]
  await ui.send('recall:dates')
  assert.match(ui.dialog(),/首次 1 \/ 1 · 其中異日首次 無樣本/)
  assert.match(ui.dialog(),/日期未知或倒序 1 題/)
})

test('archived opponent depth and live player filters exclude unknown opportunities without dropping unfiltered records',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  const old=headsUpRiver()
  delete old.p[1].initial
  archiveRiver26(db,old,Date.now()-3000)
  archiveRiver26(db,headsUpRiver())
  await ui.send('oppa:open')
  assert.match(ui.dialog(),/符合機會篩選 2 手 · 4 項機會/)
  assert.match(ui.dialog(),/缺少深度或投入證據 2 項/)
  for(const [key,value] of Object.entries({Days:7,Who:1,Seat:'SB',Table:5,Depth:100,Players:3})) ui.field('opp'+key,String(value))
  await ui.send('oppa:apply')
  assert.match(ui.dialog(),/符合機會篩選 1 手 · 2 項機會/)
  await ui.send('oppa:detail-0-0')
  assert.match(ui.dialog(),/步驟 5 · 有效 100 BB · 3 人在局/)
  assert.match(ui.dialog(),/底池 2.5 BB · 已投入 0.5 BB · 剩餘 99.5 BB · 需跟 0.5 BB/)
  await ui.send('oppa:back')
  ui.field('oppPlayers','2')
  await ui.send('oppa:apply')
  assert.match(ui.dialog(),/符合機會篩選 0 手 · 0 項機會/)
  ui.field('oppPlayers','3')
  ui.field('oppDepth','50')
  await ui.send('oppa:apply')
  assert.match(ui.dialog(),/符合機會篩選 0 手 · 0 項機會/)
})

test('boundary focus explains signed mistakes, uses the last attempt per question and keeps due reviews intact',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  await ui.send('recall:bound-examples')
  ui.field('boundNumber','22')
  await ui.send('recall:bound-exact')
  assert.match(ui.dialog(),/打平點估低.*代入 22，分子為 -12.*往較大/)
  await ui.send('recall:bound-next')
  ui.field('boundNumber','50')
  await ui.send('recall:bound-exact')
  assert.match(ui.dialog(),/打平點估高.*分子減少 12.*往較小/)
  await ui.send('recall:bound-next')
  await ui.send('recall:bound-all')
  assert.match(ui.dialog(),/全程等值判斷.*只有兩端都為 0/)
  await ui.send('recall:bound-next')
  ui.field('boundNumber','20')
  await ui.send('recall:bound-between')
  assert.match(ui.dialog(),/打平點估高.*端點正好等值/)
  await ui.send('recall:bound-menu')
  assert.match(ui.dialog(),/優先練習 · 打平點估高/)
  assert.match(ui.dialog(),/共 4 題，2 題最近一次.*1 個決策/)
  await ui.send('recall:bound-focus')
  assert.doesNotMatch(ui.dialog(),/打平點估高|端點正好等值|data-boundary/)
  ui.field('boundNumber','20')
  await ui.send('recall:bound-exact')
  await ui.send('recall:bound-next')
  ui.field('boundNumber','45')
  await ui.send('recall:bound-exact')
  assert.match(ui.dialog(),/答對了/)
  ui.setTime(db.bounds.at(-1).at+86400000)
  await ui.send('recall:bound-menu')
  assert.match(ui.dialog(),/到期複習 · 4/)
  assert.doesNotMatch(ui.dialog(),/優先練習 · 打平點估高/)
})

test('boundary exercise pack is independently reproducible at every integer, including all and neither endpoints',async()=>{
  const db=drillDB(),ui=app(new Map(),db),S=require('../study'),E=require('../engine')
  await ui.send('recall:bound-examples')
  const answers=['~22','=45','none','=20','=100','=0','all','none']
  for (const [index,answer] of answers.entries()) {
    ui.field('boundNumber',answer.slice(1))
    await ui.send('recall:bound-'+(answer.startsWith('~')?'between':answer.startsWith('=')?'exact':answer))
    const row=db.bounds[index]
    assert.equal(row.correct,answer)
    assert.equal(row.choice,answer)
    const ev=Array.from({length:101},(_,w)=>S.customRiver(row.spot,row.a+' '+row.k+':'+w,E.evaluate).ev)
    const zero=ev.findIndex(x=>x===0),flip=ev.findIndex((x,i)=>i>0&&x*ev[i-1]<0)
    assert.equal(ev.every(x=>x===0)?'all':zero>=0?'='+zero:flip>0?'~'+(flip-1):'none',answer)
    if (index<7) await ui.send('recall:bound-next')
  }
  await ui.send('recall:bound-menu')
  assert.match(ui.dialog(),/首答吻合 8 \/ 8 題 · 3 個決策/)
  assert.doesNotMatch(ui.dialog(),/重練這類錯題|到期複習 ·/)
})

test('boundary home rolls over at local midnight and reads the earliest pending question again across tabs',async()=>{
  const db=drillDB(),ui=app(new Map(),db),tab=app(new Map(),db)
  const date=(d,h=0)=>+new Date(2026,11,d,h)
  ui.setTime(date(14,23))
  await ui.send('nav:coach')
  await ui.send('recall:bound-examples')
  await ui.send('recall:bound-none')
  assert.match(await ui.home(),/打平權重 · 到期 0 題.*下次複習 2026-12-15/s)
  ui.setTime(date(15))
  assert.match(await ui.home(),/打平權重 · 到期 1 題/)
  await ui.send('recall:bound-next')
  await ui.send('recall:bound-none')
  for (const client of [ui,tab]) client.setTime(date(16))
  assert.match(await ui.home(),/recall:bound-due.*開始到期題 · 2/s)
  await tab.send('recall:bound-due')
  assert.match(tab.dialog(),/只改 AKo/)
  assert.doesNotMatch(tab.dialog(),/data-boundary|22\.22|交點存在判斷/)
  tab.field('boundNumber','22')
  await tab.send('recall:bound-between')
  await ui.send('recall:bound-due')
  assert.match(ui.dialog(),/只改 AA /)
  assert.match(await ui.home(),/打平權重 · 到期 1 題/)
  db.bounds.push({})
  const html=await ui.home()
  assert.match(html,/打平權重讀取失敗/)
  assert.doesNotMatch(html,/recall:bound-due/)
  assert.match(html,/河牌反例 · 首答錯/)
})

test('boundary transfer protects first-seen boards across tabs, reconnects backups and separates later first attempts',async()=>{
  const db=drillDB(),ui=app(new Map(),db),other=app(new Map(),db)
  const now=Date.now()+86400000
  await ui.send('recall:bound-examples')
  await ui.send('recall:bound-none')
  await ui.send('recall:bound-retry')
  ui.field('boundNumber','22')
  await ui.send('recall:bound-between')
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c 8s 9s'))
  archiveRiver26(db,{...headsUpRiver('Ts Th 2h 4d 6c 8s 9h'),replay:true},Date.now()-5)
  for (const client of [ui,other]) {
    client.setTime(now)
    await client.send('recall:bound-menu')
    await client.send('recall:bound-read-0')
    await client.send('recall:bound-fresh')
    assert.match(client.dialog(),/同門檻新牌面.*固定 AA.*只改 AKo/s)
    assert.doesNotMatch(client.dialog(),/交點存在判斷|22\.222|data-boundary|對照來源錯題/)
  }
  ui.field('boundNumber','22')
  await ui.send('recall:bound-between')
  assert.match(ui.dialog(),/對照來源錯題.*30\.769%/s)
  assert.equal(db.bounds[2].origin,db.bounds[0].uid)
  await other.send('recall:bound-none')
  assert.match(other.statusText('boundError'),/原紀錄保留/)
  assert.equal(db.bounds.length,3)
  await ui.send('recall:bound-retry')
  await ui.send('recall:bound-none')
  assert.match(ui.dialog(),/對照來源錯題/)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-bounds')
  const copy=drillDB(),tab=app(new Map(),copy)
  tab.setTime(now)
  await tab.send('recall:backup')
  for(const change of [rows=>rows.splice(0,2),rows=>rows[2].origin=rows[1].uid]) {
    const bad=structuredClone(file)
    delete bad.sha256
    change(bad.rows)
    bad.total=bad.rows.length
    const bytes=JSON.stringify(bad,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
    bad.sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
    assert.match(await tab.riverPreview(bad),/未合併/)
  }
  assert.match(await tab.riverPreview(file),/新增 4 筆/)
  await tab.send('recall:merge')
  await tab.send('recall:bound-pairs')
  assert.match(tab.dialog(),/異日首次 1 \/ 1.*新題重試 0 \/ 1.*原題重試 1 \/ 1/s)
  await tab.send('recall:bound-read-0')
  assert.match(tab.dialog(),/對照來源錯題/)
  assert.equal(copy.replays.size,0)
})

test('boundary transfer explains exclusions and never draws another weight problem on a reordered board',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  await ui.send('recall:bound-examples')
  await ui.send('recall:bound-none')
  archiveRiver26(db,headsUpRiver('Ts Th 9d 4d 6c 8s 2h'))
  archiveRiver26(db,headsUpRiver('As Ah 2h 4d 6c 8s Ad'),Date.now()-250)
  const t=headsUpRiver('Ts Th 2h 4d 6c 8s 9c')
  const {deal,act}=require('../engine')
  const altered=deal(4,43,100,0,[...t.p[0].hole,...t.board])
  for(const a of ['fold','fold','fold','call','fold','call','call','call','call','call']) act(altered,a)
  act(altered,'raise',3)
  act(altered,'call')
  archiveRiver26(db,altered,Date.now()-300)
  await ui.send('recall:bound-fresh')
  assert.match(ui.dialog(),/公牌已練 1 手，門檻不同 1 手，缺合法組合 1 手/)
  assert.equal(db.bounds.length,1)
})

test('archived opponent export reconciles all pages and metrics without exposing cards, labels or a session key',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  for(let i=0;i<13;i++) {
    const t=headsUpRiver()
    t.num=i+1
    if (!i) delete t.p[1].initial
    if (i===1) delete t.log[4].canRaise
    t.log[4].label='private note'
    archiveRiver26(db,t,Date.now()-500-i*10)
  }
  for(const [key,value] of Object.entries({Days:0,Who:1,Seat:'SB',Table:5,Depth:100,Players:3})) ui.field('opp'+key,String(value))
  await ui.send('oppa:apply')
  const file=await ui.download('oppa:save')
  assert.equal(file.handsBeforeContext,13)
  assert.equal(file.matchedHands,12)
  assert.equal(file.total,23)
  assert.equal(file.rows.length,file.total)
  assert.equal(file.unknownContextBeforeFilter,2)
  assert.equal(file.missingRaiseEvidenceHands,1)
  assert.equal(file.filters.depthBB,'>50')
  assert.equal(file.filters.players,'3')
  assert.deepEqual(file.metrics.map(m=>m.opportunities),[12,11,0,0])
  for(const {metric,hits,opportunities} of file.metrics) {
    const list=file.rows.filter(r=>r.metric===metric)
    assert.equal(list.length,opportunities)
    assert.equal(list.filter(r=>r.hit).length,hits)
    assert.equal(new Set(list.map(r=>r.hand)).size,list.length)
  }
  assert.doesNotMatch(JSON.stringify(file),/private note|session|hole|board|Ts|Th|9d/)
  assert.equal(file.rows[10].context.paid,.5)
  await ui.send('oppa:detail-0-10')
  await ui.send('oppa:hand-0-10')
  assert.ok(ui.dialog().includes('桌 05 / #'+file.rows[10].number))
  ui.field('oppDepth','0')
  await ui.send('oppa:save')
  assert.match(ui.statusText('oppSave'),/先套用篩選/)
  ui.field('oppPlayers','0')
  await ui.send('oppa:apply')
  const full=await ui.download('oppa:save')
  assert.equal(full.matchedHands,13)
  assert.equal(full.rows.filter(r=>r.context===null).length,2)
  assert.equal(full.filters.depthBB,null)
})

test('boundary lesson traces a blocked ace and keeps the original price and source for the next blind board',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c 8s Ad'))
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c 8s 9s'),Date.now()-400)
  await ui.send('recall:bound-examples')
  assert.doesNotMatch(ui.dialog(),/權益門檻|損益總和/)
  await ui.send('recall:bound-none')
  assert.match(ui.dialog(),/600 單位.*＝ -1200.*12 組.*＝ 54。/s)
  await ui.send('recall:bound-fresh')
  await ui.send('recall:bound-none')
  assert.match(ui.dialog(),/6 組（0 勝、0 平、6 負） → 3 組（0 勝、0 平、3 負）/)
  assert.match(ui.dialog(),/12 組（12 勝、0 平、0 負） → 9 組（0 勝、0 平、9 負）/)
  assert.match(ui.dialog(),/同門檻再一手/)
  await ui.send('recall:bound-fresh')
  assert.doesNotMatch(ui.dialog(),/原題|9 負|data-boundary|打平點估/)
  ui.field('boundNumber','22')
  await ui.send('recall:bound-between')
  assert.match(ui.dialog(),/勝平負都相同/)
  assert.equal(db.bounds[2].origin,db.bounds[0].uid)
  await ui.send('recall:bound-pairs')
  assert.match(ui.dialog(),/異日首次 無樣本.*新題首次 2 \/ 2 · 同日 2 題/s)
})

test('boundary street comparison drops future cards, clears edited or interrupted work and never grades or writes a quiz',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  await ui.send('recall:bound-examples')
  assert.doesNotMatch(ui.dialog(),/streetLab/)
  await ui.send('recall:bound-none')
  const before=structuredClone(db.bounds)
  ui.field('streetA','99')
  ui.field('streetB','88')
  await ui.send('recall:bound-street-turn')
  assert.match(ui.result('streetResult'),/轉牌 · 4 張公牌.*6 個合法組合 × 44.*3 個合法組合 × 44.*GTO 未評分/s)
  await ui.send('recall:bound-street-flop')
  assert.match(ui.result('streetResult'),/翻牌 · 3 張公牌.*6 個合法組合 × 990.*6 個合法組合 × 990/s)
  const pending=ui.send('recall:bound-street-flop')
  await ui.send('recall:bound-street-stop')
  await pending
  assert.match(ui.statusText('streetResult'),/已停止/)
  await ui.send('recall:bound-street-edit')
  assert.equal(ui.statusText('streetResult'),'')
  ui.field('streetA','AA AA')
  await ui.send('recall:bound-street-turn')
  assert.match(ui.statusText('streetResult'),/無法完成列舉/)
  assert.deepEqual(db.bounds,before)
})

test('street quiz derives only live decisions, hides later streets and opponents, and separates flop from turn',async()=>{
  const db=drillDB(),ui=app(new Map(),db),before=ui.game()
  const t=headsUpRiver('8s 9s 6s 7s Kh 2d 3c')
  archiveRiver26(db,t)
  archiveRiver26(db,{...headsUpRiver(),replay:true},Date.now()-500)
  await ui.send('recall:quiz-flop')
  const blind=ui.dialog()
  assert.match(blind,/翻牌盲測 · 1 \/ 1/)
  assert.equal((blind.match(/class="card /g)||[]).length,5)
  assert.doesNotMatch(blind,/勝|權益差|正解|命中|逐組|對手拿|補牌|重試/)
  await ui.send('recall:quiz-pick-1')
  assert.match(ui.dialog(),/990 種後續公牌/)
  assert.deepEqual(db.streetQuiz[0].board,['6s','7s','Kh'])
  await ui.send('recall:quiz-retry')
  assert.equal(ui.dialog(),blind)
  await ui.send('recall:quiz-pick-0')
  await ui.send('recall:quiz-flop')
  assert.match(ui.dialog(),/尚無未答/)
  await ui.send('recall:quiz-draws')
  assert.match(ui.dialog(),/轉牌盲測/)
  await ui.send('recall:quiz-pick-2')
  assert.match(ui.dialog(),/9 ＋ 8 − 2 ＝ 15 張/)
  assert.deepEqual(db.streetQuiz.map(r=>r.retry),[false,true,false])
  assert.doesNotMatch(JSON.stringify(db.streetQuiz),/"3c"|deck|session|opponent|payout|stack|winner/)
  assert.deepEqual(before,ui.game())
  const copy=drillDB(),other=app(new Map(),copy)
  const altered=headsUpRiver('8s 9s 6s 7s Kh 5d Tc')
  altered.p[2].hole=['Ac','Ad']
  archiveRiver26(copy,altered)
  await other.send('recall:quiz-flop')
  assert.equal(other.dialog(),blind)
})

test('street quiz lesson counts no attempt, retries do not affect due stages, and only one tab can submit a review',async()=>{
  const db=drillDB(),ui=app(new Map(),db),tab=app(new Map(),db)
  const set=d=>[ui,tab].forEach(x=>x.setTime(+new Date(2026,11,d,0,1)))
  set(14)
  await ui.send('nav:coach')
  await ui.send('recall:quiz-lesson')
  assert.doesNotMatch(ui.dialog(),/15 ÷|命中率|反例/)
  await ui.send('recall:quiz-count-17')
  assert.match(ui.dialog(),/15 ÷ 46 ≈ 32.609%.*反例/s)
  assert.equal(db.streetQuiz.length,0)
  await ui.send('recall:quiz-examples')
  await Promise.all([ui.send('recall:quiz-pick-1'),ui.send('recall:quiz-pick-1')])
  assert.equal(db.streetQuiz.length,1)
  const first=db.streetQuiz[0]
  assert.notEqual(first.correct,1)
  await ui.send('recall:quiz-menu')
  assert.match(ui.dialog(),/推薦 · 轉牌 · 漏看差異/)
  await ui.send('recall:quiz-focus')
  await ui.send('recall:quiz-pick-'+first.correct)
  assert.match(ui.dialog(),/首次 0 \/ 1 · 重試 1 \/ 1.*下次 2026-12-15/)
  set(15)
  assert.match(await ui.home(),/當街複習 · 1/)
  for(const c of [ui,tab]) await c.send('recall:quiz-due')
  await ui.send('recall:quiz-pick-'+first.correct)
  await tab.send('recall:quiz-pick-1')
  assert.equal(db.streetQuiz.length,3)
  assert.match(tab.statusText('quizStatus'),/排程已變更/)
  assert.match(ui.dialog(),/下次 2026-12-18/)
  set(18)
  await ui.send('recall:quiz-due')
  await ui.send('recall:quiz-pick-'+first.correct)
  assert.match(ui.dialog(),/下次 2026-12-25/)
  set(25)
  await ui.send('recall:quiz-due')
  await ui.send('recall:quiz-pick-1')
  assert.match(ui.dialog(),/下次 2026-12-26/)
})

test('street quiz revalidates an entire backup, including altered correct answers, duplicates and interrupted writes',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  await ui.send('recall:quiz-examples')
  db.failImport(true)
  await ui.send('recall:quiz-pick-0')
  assert.equal(db.streetQuiz.length,0)
  db.failImport(false)
  for(let i=0;i<6;i++) {
    if(i) await ui.send('recall:quiz-next')
    await ui.send('recall:quiz-pick-1')
  }
  assert.equal(db.streetQuiz.length,6)
  assert.equal(db.streetQuiz[3].correct,1)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-street')
  assert.equal(file.total,6)
  const copy=drillDB(),other=app(new Map(),copy)
  await other.send('recall:backup')
  const bad=structuredClone(file)
  delete bad.sha256
  bad.rows[0].correct=1
  const bytes=JSON.stringify(bad,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  bad.sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
  assert.match(await other.riverPreview(bad),/未合併/)
  assert.match(await other.riverPreview(file),/新增 6 筆/)
  copy.failImport(true)
  await other.send('recall:merge')
  assert.equal(copy.streetQuiz.length,0)
  copy.failImport(false)
  await other.riverPreview(file)
  await other.send('recall:merge')
  assert.deepEqual(copy.streetQuiz,file.rows)
  assert.match(await other.riverPreview(file),/重複 6 筆/)
  await other.send('recall:quiz-menu')
  await other.send('recall:quiz-read-0')
  assert.match(other.dialog(),/作答時間線 · 1 次/)
})

test('street quiz transfers a missed pair to unseen boards, compares later first answers and retains the original source on restore',async()=>{
  const db=drillDB(),ui=app(new Map(),db),tab=app(new Map(),db)
  await ui.send('recall:quiz-examples')
  await ui.send('recall:quiz-pick-1')
  const src=db.streetQuiz[0]
  archiveRiver26(db,headsUpRiver('Ts Th 7s 6s 2d Kh 9c'))
  archiveRiver26(db,headsUpRiver('Ks Kc Kh 5d 2s As 3c'),Date.now()-200)
  await ui.send('recall:quiz-fresh')
  assert.match(ui.dialog(),/公牌已練 1 手，原範圍缺合法組合 1 手/)
  archiveRiver26(db,headsUpRiver(),Date.now()-300)
  archiveRiver26(db,headsUpRiver('Ah Qh 4s 6d 7c 8h 2h'),Date.now()-400)
  const tomorrow=Date.now()+86400000
  for(const client of [ui,tab]) {
    client.setTime(tomorrow)
    await client.send('recall:quiz-menu')
    await client.send('recall:quiz-read-0')
    await client.send('recall:quiz-fresh')
    assert.match(client.dialog(),/轉牌盲測.*A　AJs.*B　KK/s)
    assert.doesNotMatch(client.dialog(),/漏看|來源|高估|合法組合 .* →/)
  }
  await ui.send('recall:quiz-pick-0')
  assert.match(ui.dialog(),/回看來源 · 漏看差異.*從原題換到本題/s)
  await tab.send('recall:quiz-pick-1')
  assert.match(tab.statusText('quizStatus'),/原紀錄保留/)
  assert.equal(db.streetQuiz.length,2)
  await ui.send('recall:quiz-fresh')
  await ui.send('recall:quiz-pick-2')
  await ui.send('recall:quiz-retry')
  await ui.send('recall:quiz-pick-0')
  assert.deepEqual(db.streetQuiz.map(r=>r.origin),[null,src.uid,src.uid,null])
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-street')
  const copy=drillDB(),clean=app(new Map(),copy)
  clean.setTime(tomorrow)
  await clean.send('recall:backup')
  const invalid=structuredClone(file)
  delete invalid.sha256
  invalid.rows.shift()
  invalid.total--
  const bytes=JSON.stringify(invalid,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  invalid.sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
  assert.match(await clean.riverPreview(invalid),/未合併/)
  assert.match(await clean.riverPreview(file),/新增 4 筆/)
  await clean.send('recall:merge')
  await clean.send('recall:quiz-menu')
  assert.match(clean.dialog(),/同街換題 · 2 個新牌面.*異日首次 \d \/ 2.*來源原題重試 無樣本/s)
  await clean.send('recall:quiz-read-0')
  assert.match(clean.dialog(),/回看來源 · 漏看差異/)
  await clean.send('recall:quiz-dates')
  assert.match(clean.dialog(),/轉牌 · 漏看差異.*不同來源 1 題 · 新題首次 \d \/ 2.*一般重試 \d \/ 1 · 到期複習 無樣本/s)
  const source=clean.dialog().match(/recall:quiz-source-\d+/)[0]
  await clean.send(source)
  assert.match(clean.dialog(),/共 2 個新牌面/)
  await clean.send('recall:quiz-read-0')
  assert.match(clean.dialog(),/回同一來源/)
  await clean.send(source+'x0')
  assert.match(clean.dialog(),/回看原題/)
})

test('street quiz continues past a ten-hand batch with no repeated decision and an explicit empty end',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  const time=Date.now()-1000
  for (const [i,c] of ['3s','4s','5s','6s','7s','8s','9s','Js','Qs','Ks','As'].entries())
    archiveRiver26(db,headsUpRiver('Ts Th 2h 4d 6c '+c+' 9d'),time-i)
  await ui.send('recall:quiz-turn')
  for(let n=1;n<=10;n++) {
    assert.ok(ui.dialog().includes(n+' / 10'))
    await ui.send('recall:quiz-pick-1')
    if (n<10) await ui.send('recall:quiz-next')
  }
  assert.match(ui.dialog(),/下一批/)
  await ui.send('recall:quiz-turn')
  assert.match(ui.dialog(),/轉牌盲測 · 1 \/ 1/)
  await ui.send('recall:quiz-pick-0')
  assert.doesNotMatch(ui.dialog(),/下一批/)
  assert.equal(new Set(db.streetQuiz.map(r=>r.id)).size,11)
  assert.ok(db.streetQuiz.every(r=>!r.retry))
  await ui.send('recall:quiz-turn')
  assert.match(ui.dialog(),/尚無未答/)
})

test('monotone course hides the runout, filters archives and records three worked examples separately',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4h 6h 8s 9d'))
  archiveRiver26(db,headsUpRiver(),Date.now()-500)
  await ui.send('recall:quiz-mono')
  assert.match(ui.dialog(),/翻牌盲測 · 1 \/ 1/)
  assert.equal((ui.dialog().match(/class="card /g)||[]).length,5)
  assert.doesNotMatch(ui.dialog(),/1081|同花聽牌|已成同花/)
  await ui.send('recall:quiz-pick-1')
  assert.match(ui.dialog(),/同花聽牌.*378 種.*990 種/s)
  assert.deepEqual(db.streetQuiz[0].board,['2h','4h','6h'])
  await ui.send('recall:quiz-mono')
  assert.match(ui.dialog(),/三題教學範例/)
  await ui.send('recall:quiz-monodemo')
  for (const [i,label] of ['公牌後門同花','同花聽牌','已成同花'].entries()) {
    if (i) await ui.send('recall:quiz-next')
    assert.match(ui.dialog(),/教學範例/)
    await ui.send('recall:quiz-pick-0')
    assert.ok(ui.dialog().includes(label))
  }
  assert.deepEqual(db.streetQuiz.map(r=>r.source),['archive','example','example','example'])
})

test('bluff catching only uses archived calls or folds, keeps the counter journal and blocks stale tabs',async()=>{
  const db=drillDB(),ui=app(new Map(),db),tab=app(new Map(),db)
  archiveRiver26(db,headsUpRiver('2h 3h As Ks Qs Js Ts'))
  archiveRiver26(db,{...headsUpRiver(),replay:true},Date.now()-400)
  const damaged=headsUpRiver()
  damaged.log.at(-1).before++
  archiveRiver26(db,damaged,Date.now()-500)
  await ui.send('recall:catch')
  assert.match(ui.dialog(),/無法用一類權重翻轉跟棄 1 手/)
  archiveRiver26(db,headsUpRiver(),Date.now()-600)
  for(const client of [ui,tab]){
    await client.send('recall:catch')
    assert.match(client.result('customResult'),/抓詐唬.*假設 B/s)
    assert.doesNotMatch(client.result('customResult'),/反例 A|跟注 EV|判斷吻合|能贏 ·/)
  }
  await ui.send('counter:1')
  assert.match(ui.result('customResult'),/攤牌逐組核對.*平分 ·.*換範圍後跟棄選擇翻轉/s)
  await tab.send('counter:2')
  assert.equal(db.counter.length,1)
  assert.deepEqual(Object.keys(db.counter[0].spot).sort(),['before','board','call','hole'])
  assert.equal(db.counter[0].status,'unscored')
  await ui.send('counter:retry')
  await ui.send('counter:2')
  assert.deepEqual(db.counter.map(x=>x.retry),[false,true])
  await ui.send('recall:catch')
  assert.match(ui.dialog(),/已練 1 手/)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-counter')
  const copy=drillDB(),restored=app(new Map(),copy)
  await restored.send('recall:backup')
  assert.match(await restored.riverPreview(file),/新增 2 筆/)
  await restored.send('recall:merge')
  await restored.send('recall:all')
  await restored.send('recall:proof-0')
  assert.match(restored.dialog(),/抓詐唬.*平分 ·/s)
  restored.setTime(Date.now()+86400000)
  await restored.send('recall:due')
  assert.match(restored.result('customResult'),/抓詐唬/)
  await restored.send('counter:2')
  assert.equal(copy.counter[2].review,copy.counter[0].uid)
})

test('street quiz filters 7 and 30 local days by first archive attempt, excludes retries and examples and remixes due suits',async()=>{
  const db=drillDB(),ui=app(new Map(),db)
  const at=d=>+new Date(2026,2,5+d,12)
  ui.setTime(at(0))
  archiveRiver26(db,headsUpRiver('Ts Th 2h 4h 6h 8s 9d'),at(0)-100)
  await ui.send('recall:quiz-mono')
  const original=ui.dialog()
  await ui.send('recall:quiz-pick-1')
  const first=db.streetQuiz[0]
  assert.notEqual(first.correct,1)
  await ui.send('recall:quiz-examples')
  await ui.send('recall:quiz-pick-1')
  ui.setTime(at(6))
  await ui.send('recall:quiz-window-7')
  assert.match(ui.dialog(),/單色翻牌 · 漏看差異.*1 題中首答錯 1 題.*其他翻牌 · 0 題/s)
  await ui.send('recall:quiz-target-7')
  assert.equal(ui.dialog(),original)
  await ui.send('recall:quiz-pick-'+first.correct)
  await ui.send('recall:quiz-due')
  assert.doesNotMatch(ui.dialog(),/當時的換色牌面|到期盲測已統一/)
  await ui.send('recall:quiz-pick-'+first.correct)
  assert.match(ui.dialog(),/到期盲測已統一.*當時的換色牌面/s)
  assert.equal(db.streetQuiz.at(-1).shift,1)
  assert.equal(db.streetQuiz.at(-1).id,first.id)
  assert.equal(db.streetQuiz.at(-1).correct,first.correct)
  await ui.send('recall:backup')
  const file=await ui.download('recall:save-street')
  assert.match(await ui.riverPreview(file),/重複 4 筆/)
  for (const [day,n,count] of [[7,7,0],[29,30,1],[30,30,0]]) {
    ui.setTime(at(day))
    await ui.send('recall:quiz-window-'+n)
    assert.ok(ui.dialog().includes('單色翻牌 · '+count+' 題'))
  }
})
