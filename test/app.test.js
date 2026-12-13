// Exercise the page's own command dispatcher against in-memory DOM sinks.
// This catches integration errors without writing test hands into a person's browser.
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm')
const path = require('node:path')
function app(store = new Map()) {
  const elements = new Map()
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
    document: {
      body: select('body'),
      querySelector: select,
      querySelectorAll: () => [],
      addEventListener() {},
    },
    window: { scrollTo() {} },
    location: { hostname: '', protocol: 'file:' },
    structuredClone,
    localStorage: { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) },
    setTimeout() {},
    clearTimeout() {},
  })
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  for (let match of read('index.html').matchAll(/<script src="([^"?]+)/g))
    vm.runInContext(read(match[1]), context)
  return {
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
  assert.equal(ui.game().records[0].version, '1.1.1')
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
