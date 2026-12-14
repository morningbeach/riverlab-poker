const http = require('node:http'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path')
const { createAuth } = require('./auth')
const host = '127.0.0.1',
  port = Number(process.env.PORT || 4873)
const files = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/engine.js': 'engine.js',
  '/drill.js': 'drill.js',
  '/equities.js': 'equities.js',
  '/push.js': 'push.js',
  '/turn.js': 'turn.js',
  '/comparison.js': 'comparison.js',
  '/coach-plan.js': 'coach-plan.js',
  '/coach.js': 'coach.js',
  '/feedback.js': 'feedback.js',
  '/restore.js': 'restore.js',
  '/trainer.js': 'trainer.js',
  '/range-lesson.js': 'range-lesson.js',
  '/weight.js': 'weight.js',
  '/practice-backup.js': 'practice-backup.js',
  '/street-coach.js': 'street-coach.js',
  '/river-review.js': 'river-review.js',
  '/ui.js': 'ui.js',
  '/storage.js': 'storage.js',
  '/study.js': 'study.js',
  '/mix-coach.js': 'mix-coach.js',
  '/academy.js': 'academy.js',
  '/style.css': 'style.css',
}
function handler(origin, auth) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'",
    )
    function send(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    if (req.headers.host !== new URL(origin).host) return send(403, {})
    try {
      const { pathname, searchParams } = new URL(req.url, origin)
      if (req.method === 'GET' && Object.hasOwn(files, pathname)) {
        let file = files[pathname]
        let type = file.endsWith('.js')
          ? 'text/javascript'
          : file.endsWith('.css')
            ? 'text/css'
            : 'text/html'
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' })
        return res.end(fs.readFileSync(path.join(__dirname, file)))
      }
      if (req.method === 'GET' && pathname === '/auth/callback') {
        let result = 'ok'
        try {
          await auth.callback(searchParams)
        } catch {
          result = 'failed'
        }
        res.writeHead(303, { Location: '/?login=' + result })
        return res.end()
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['x-riverlab'] !== '1' ||
        req.headers['content-type'] !== 'application/json'
      )
        return send(403, {})
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 32768) return send(413, {})
        chunks.push(chunk)
      }
      const body = JSON.parse(Buffer.concat(chunks).toString())
      switch (pathname) {
        case '/api/login':
          return send(200, auth.start(body.different === true))
        case '/api/status':
          return send(200, await auth.status())
        case '/api/logout':
          return send(200, await auth.logout())
        case '/api/review':
          return send(200, await auth.review(body.hand))
        default:
          return send(404, {})
      }
    } catch (e) {
      send(400, {
        error: /^[\u4e00-\u9fff]/.test(e.message) ? e.message : '無法完成請求，請檢查網路與授權。',
      })
    }
  }
}
if (require.main === module) {
  const origin = 'http://' + host + ':' + port
  let serve
  const server = http.createServer((req, res) => serve(req, res))
  server.on('error', (e) => {
    console.error('Riverlab 啟動失敗', e.code)
    process.exitCode = 1
  })
  server.listen(port, host, () => {
    serve = handler(origin, createAuth(origin, path.join(os.homedir(), '.riverlab')))
    console.log('Riverlab  ' + origin + '  ·  Ctrl+C 停止')
    if (process.argv.includes('--open') && process.platform === 'darwin')
      require('node:child_process').spawn('open', [origin])
  })
}
module.exports = { handler }
