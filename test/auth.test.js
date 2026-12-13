const test = require('node:test'),
  assert = require('node:assert/strict')
const crypto = require('node:crypto'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path')
const { createAuth, streamText } = require('../auth'),
  { handler } = require('../server')
const origin = 'http://127.0.0.1:4873',
  issuer = 'https://auth.openai.com'
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const key = { ...publicKey.export({ format: 'jwk' }), kid: 'test' }
function jwt(params) {
  let text = [{ alg: 'RS256', kid: 'test' }, params]
    .map((x) => Buffer.from(JSON.stringify(x)).toString('base64url'))
    .join('.')
  return text + '.' + crypto.sign('RSA-SHA256', Buffer.from(text), privateKey).toString('base64url')
}
function fixture(t, override = {}, allow = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'riverlab-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  let nonce,
    challenge,
    refreshes = 0
  async function mock(url, init) {
    if (url.endsWith('openid-configuration'))
      return Response.json({
        issuer,
        jwks_uri: issuer + '/jwks',
        revocation_endpoint: issuer + '/revoke',
      })
    if (url.endsWith('jwks')) return Response.json({ keys: [key] })
    if (url.endsWith('token')) {
      let b = init.body
      assert.equal(b.get('client_id'), 'client1')
      if (b.get('grant_type') === 'refresh_token') {
        refreshes++
        assert.equal(b.get('refresh_token'), 'refresh')
        return Response.json({ expires_in: 3600, refresh_token: 'rotated', access_token: 'updated' })
      }
      assert.equal(
        crypto.createHash('sha256').update(b.get('code_verifier')).digest('base64url'),
        challenge,
      )
      assert.equal(b.get('redirect_uri'), origin + '/auth/callback')
      return Response.json({
        id_token: jwt({
          nonce,
          iss: issuer,
          aud: 'client1',
          sub: 'user',
          email: 'example@example.org',
          exp: Date.now() / 1000 + 600,
          ...override,
        }),
        access_token: 'first',
        refresh_token: 'refresh',
        expires_in: 30,
        scope: allow ? 'openid chatgpt.tokens.use.direct' : 'openid',
      })
    }
    if (url.endsWith('revoke')) {
      assert.equal(init.body.get('token'), 'rotated')
      return new Response('')
    }
    assert.equal(init.headers.Authorization, 'Bearer updated')
    if (url.endsWith('models'))
      return Response.json({
        models: [{ slug: 'gpt-6.3-astra', display_name: 'GPT-6.3 Astra', visibility: 'list' }],
      })
    if (url.endsWith('responses')) {
      let body = JSON.parse(init.body)
      assert.equal(body.store, false)
      assert.equal(body.stream, true)
      assert.equal(body.model, 'gpt-6.3-astra')
      return new Response(
        'data: {"type":"response.output_text.delta","delta":"覆盤"}\n\ndata: {"type":"response.completed"}\n\n',
      )
    }
    throw Error('Unexpected request')
  }
  let auth = createAuth(origin, dir, mock),
    params = new URL(auth.start().url).searchParams
  nonce = params.get('nonce')
  challenge = params.get('code_challenge')
  assert.equal(params.get('client_id'), 'dynamic_agent_client')
  assert.equal(params.get('code_challenge_method'), 'S256')
  let callback = new URLSearchParams({ state: params.get('state'), client_id: 'client1', code: 'once' })
  return { auth, callback, dir, refreshes: () => refreshes }
}
test('simulated OAuth, single-use state, locked refresh, catalog, stream and logout', async (t) => {
  let { auth, callback, dir, refreshes } = fixture(t)
  await assert.rejects(auth.callback(new URLSearchParams('state=no')))
  await auth.callback(callback)
  await assert.rejects(auth.callback(callback))
  let [s] = await Promise.all([auth.status(), auth.status()])
  assert.equal(refreshes(), 1)
  assert.equal(s.model.slug, 'gpt-6.3-astra')
  assert.deepEqual(await auth.review({ hero: ['Ac', 'Ah'], actions: [], netBB: 4 }), { text: '覆盤' })
  if (process.platform !== 'win32')
    assert.equal(fs.statSync(path.join(dir, 'session.json')).mode & 0o777, 0o600)
  assert.equal((await auth.logout()).revoked, true)
  assert.equal((await auth.status()).email, undefined)
  assert.equal(new URL(auth.start().url).searchParams.get('client_id'), 'client1')
  assert.ok(!fs.readFileSync(path.join(dir, 'session.json'), 'utf8').includes('rotated'))
})
test('reject wrong identity claims', async (t) => {
  for (let mismatch of [{ nonce: 'other' }, { iss: 'other' }, { aud: 'other' }, { exp: 1 }]) {
    let { auth, callback } = fixture(t, mismatch)
    await assert.rejects(auth.callback(callback))
  }
})
test('no plan scope prevents analysis', async (t) => {
  let { auth, callback } = fixture(t, {}, false)
  await auth.callback(callback)
  assert.equal((await auth.status()).model, null)
  await assert.rejects(auth.review({ hero: ['Ac', 'Ah'], actions: [], netBB: 0 }))
})
test('incomplete event stream is never a completed analysis', async () => {
  await assert.rejects(
    streamText(new Response('data: {"type":"response.output_text.delta","delta":"partial"}\n').body),
  )
})
test('loopback routes block cross-origin requests, invalid hosts and file traversal', async (t) => {
  const serve = handler(origin, fixture(t).auth)
  const request = async (url, method = 'GET', overrides = {}) => {
    let req = {
      url,
      method,
      headers: {
        host: '127.0.0.1:4873',
        origin,
        'content-type': 'application/json',
        'x-riverlab': '1',
        ...overrides,
      },
      async *[Symbol.asyncIterator]() {
        yield Buffer.from('{}')
      },
    }
    let status
    await serve(req, {
      setHeader() {},
      writeHead(n) {
        status = n
      },
      end() {},
    })
    return status
  }
  assert.equal(await request('/'), 200)
  assert.equal(await request('/../auth.js'), 403)
  assert.equal(await request('/api/status', 'POST'), 200)
  assert.equal(await request('/api/login', 'POST', { origin: 'https://example.org' }), 403)
  assert.equal(await request('/api/status', 'POST', { host: 'example.org' }), 403)
  assert.equal(await request('/auth/callback?state=invalid'), 303)
})
