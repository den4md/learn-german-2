import assert from 'node:assert/strict'
import worker from './index.mjs'

const origin = 'https://app.example'
const env = { GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', CONNECTION_KEY: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))), ALLOWED_ORIGINS: `${origin},https://other.example` }
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const originalFetch = globalThis.fetch
const originalNow = Date.now
let calls = 0, failure = '', lastParameters, rotated = false
globalThis.fetch = async (url, options) => {
  assert.equal(url, 'https://oauth2.googleapis.com/token')
  calls++
  lastParameters = options.body
  assert.equal(lastParameters.get('client_secret'), env.GOOGLE_CLIENT_SECRET)
  if (failure === 'network') throw new Error('network')
  if (failure) return Response.json({ error: failure }, { status: 400 })
  return Response.json({ access_token: 'access-only', expires_in: 3600, token_type: 'Bearer', scope, ...(lastParameters.get('grant_type') === 'authorization_code' || rotated ? { refresh_token: rotated ? 'rotated-refresh-secret' : 'refresh-secret' } : {}) })
}
const request = (path, body, overrides = {}) => worker.fetch(new Request(`https://worker.example${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Requested-With': 'XmlHttpRequest' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...overrides }), env)
try {
  const health = await request('/health')
  assert.equal(health.status, 200); assert.equal(health.headers.get('Cache-Control'), 'no-store')
  assert.equal((await request('/health', undefined, { headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal((await request('/exchange', { code: 'one-use-code' }, { headers: { Origin: origin, 'Content-Type': 'application/json' } })).status, 400)
  assert.equal((await request('/refresh', { credential: 'bad' })).status, 401)
  assert.equal((await request('/exchange', { code: 'x'.repeat(20000) })).status, 400)
  assert.equal((await request('/exchange', null)).status, 400)
  assert.equal(calls, 0, 'Rejected requests never reach Google')
  const exchange = await request('/exchange', { code: 'one-use-code' })
  assert.equal(exchange.status, 200)
  assert.equal(lastParameters.get('redirect_uri'), origin)
  const tokens = await exchange.json()
  assert.equal(tokens.access_token, 'access-only')
  assert.equal(tokens.refresh_token, undefined)
  assert(!JSON.stringify(tokens).includes('refresh-secret'))
  assert(!JSON.stringify(tokens).includes('test-secret'))
  const expiresAt = tokens.connection_expires_at
  assert(Math.abs(expiresAt - Date.now() - 30 * 86400000) < 1000)
  const refreshed = await (await request('/refresh', { credential: tokens.credential })).json()
  assert.equal(lastParameters.get('refresh_token'), 'refresh-secret')
  assert.equal(lastParameters.has('redirect_uri'), false)
  assert.equal(refreshed.connection_expires_at, expiresAt, 'Renewal never extends the 30-day connection')
  assert.equal((await request('/refresh', { credential: tokens.credential }, { headers: { Origin: 'https://other.example', 'Content-Type': 'application/json', 'X-Requested-With': 'XmlHttpRequest' } })).status, 401, 'Credentials are origin-bound')
  const tampered = tokens.credential.slice(0, 10) + (tokens.credential[10] === 'A' ? 'B' : 'A') + tokens.credential.slice(11)
  assert.equal((await request('/refresh', { credential: tampered })).status, 401)
  rotated = true
  const rotation = await (await request('/refresh', { credential: tokens.credential })).json()
  rotated = false
  await request('/refresh', { credential: rotation.credential })
  assert.equal(lastParameters.get('refresh_token'), 'rotated-refresh-secret')
  Date.now = () => expiresAt + 1
  const count = calls
  assert.equal((await request('/refresh', { credential: tokens.credential })).status, 401)
  assert.equal(calls, count, 'Expired connections never reach Google')
  Date.now = originalNow
  failure = 'invalid_grant'; assert.equal((await request('/refresh', { credential: tokens.credential })).status, 401)
  failure = 'invalid_client'; assert.equal((await request('/refresh', { credential: tokens.credential })).status, 503)
  failure = 'network'; assert.equal((await request('/refresh', { credential: tokens.credential })).status, 503)
  const missing = await worker.fetch(new Request('https://worker.example/health', { headers: { Origin: origin } }), { ...env, GOOGLE_CLIENT_SECRET: undefined })
  assert.equal(missing.status, 503)
  console.log('PASS: OAuth exchange, encrypted origin-bound credentials, fixed 30-day expiry, refresh rotation, CSRF/CORS, bounded input, rejection and outage handling; no secrets returned')
} finally { globalThis.fetch = originalFetch; Date.now = originalNow }
