import assert from 'node:assert/strict'
import { GoogleDriveAccess, GoogleTokenBrokerError, driveAppDataScope } from '../src/app/google-drive-access'
import { GoogleDriveCopyStore } from '../src/storage/google-drive-copy-store'

const memory = () => {
  const values = new Map<string, string>()
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: (key: string) => { values.delete(key) } }
}
const session = memory(), persistent = memory()
const previousWindow = globalThis.window, previousFetch = globalThis.fetch, originalNow = Date.now
let codeCallback: (response: object) => void, tokenCallback: (response: object) => void
let online = true, permanentFailure = false, refreshes = 0, codePopups = 0, directPopups = 0
let brokerRequests = 0
let delayed: (() => void) | undefined, delay = false
const expiresAt = Date.now() + 30 * 86400000
globalThis.window = { google: { accounts: { oauth2: {
  initCodeClient: (options: { callback: typeof codeCallback }) => { codeCallback = options.callback; return { requestCode: () => codePopups++ } },
  initTokenClient: (options: { callback: typeof tokenCallback }) => { tokenCallback = options.callback; return { requestAccessToken: () => directPopups++ } },
  hasGrantedAllScopes: (response: { scope: string }) => response.scope === driveAppDataScope,
} } } } as unknown as Window & typeof globalThis
globalThis.fetch = async (url, options) => {
  assert(!String(url).endsWith('/health'), 'The app must never probe broker health')
  brokerRequests++
  if (!online) throw new Error('offline')
  assert.equal(options?.credentials, 'omit')
  assert.equal((options?.headers as Record<string, string>)['X-Requested-With'], 'XmlHttpRequest')
  if (permanentFailure) return Response.json({ error: 'reconnect' }, { status: 401 })
  const refreshing = String(url).endsWith('/refresh')
  if (refreshing) refreshes++
  if (delay && refreshing) await new Promise<void>(resolve => { delayed = resolve })
  return Response.json({ access_token: refreshing ? `renewed-${refreshes}` : 'initial', expires_in: 3600, credential: 'v1.encrypted', connection_expires_at: expiresAt })
}
const create = () => new GoogleDriveAccess('test-client', session, { url: 'https://broker.example', storage: persistent })
try {
  const access = create()
  await access.prepare()
  assert.equal(brokerRequests, 0, 'Preparing Google never contacts the Worker')
  const connected = access.authorize()
  codeCallback!({ code: 'one-use-code', scope: driveAppDataScope })
  assert.equal(await connected, true); assert.equal(codePopups, 1)
  assert.equal(await access.getToken(), 'initial')
  const requestCount = brokerRequests
  await Promise.all(Array.from({ length: 10 }, () => access.getToken()))
  assert.equal(brokerRequests, requestCount, 'Valid access never contacts the Worker')
  assert.equal(persistent.values.size, 1)
  assert(!JSON.stringify([...persistent.values]).includes('initial'))
  Date.now = () => originalNow() + 3600000
  assert.equal(await access.getToken(), 'renewed-1', 'Expiry while the app is open renews without a popup')
  Date.now = originalNow
  access.release(); session.values.clear()
  const restored = create()
  assert.equal(restored.restore(), true, 'A fresh tab restores the encrypted connection without Google scripts')
  assert.deepEqual(await Promise.all([restored.getToken(), restored.getToken()]), ['renewed-2', 'renewed-2'])
  assert.equal(refreshes, 2, 'Concurrent requests share a single renewal')
  let driveRequests = 0
  await new GoogleDriveCopyStore(restored.getToken, async (_url, options) => {
    driveRequests++
    if (driveRequests === 1) return new Response(null, { status: 401 })
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer renewed-3')
    return Response.json({ files: [] })
  }, restored.rejectToken).read()
  assert.equal(driveRequests, 2); assert.equal(refreshes, 3)
  restored.rejectToken('renewed-1')
  assert.equal(await restored.getToken(), 'renewed-3', 'A stale 401 keeps newer authorization')
  restored.release(); session.values.clear(); online = false
  const outage = create()
  assert.equal(outage.restore(), true)
  await assert.rejects(outage.getToken())
  assert.equal(persistent.values.size, 1, 'A temporary outage preserves the encrypted connection')
  await outage.prepare()
  const failed = outage.authorize()
  codeCallback!({ code: 'offline-code', scope: driveAppDataScope })
  await assert.rejects(failed, GoogleTokenBrokerError)
  assert.equal(directPopups, 0, 'Broker failure never silently starts a direct Google popup')
  const retryPopups = codePopups
  const retry = outage.authorize()
  assert.equal(codePopups, retryPopups + 1, 'Normal Connect always tries the Worker again')
  codeCallback!({ error: 'access_denied' })
  await assert.rejects(retry, error => !(error instanceof GoogleTokenBrokerError))
  const manual = outage.authorize(true)
  tokenCallback!({ access_token: 'other-account', expires_in: 3600, scope: driveAppDataScope })
  assert.equal(await manual, true); assert.equal(directPopups, 1)
  assert.equal(persistent.values.size, 0, 'Successful manual Connect replaces the old account connection')
  const afterTemporary = outage.authorize()
  assert.equal(codePopups, retryPopups + 2, 'Explicit temporary access does not change future Connect attempts')
  codeCallback!({ error: 'access_denied' })
  await assert.rejects(afterTemporary)
  online = true
  const fresh = create(); await fresh.prepare()
  const reconnect = fresh.authorize(); codeCallback!({ code: 'new-code', scope: driveAppDataScope }); await reconnect
  fresh.release(); session.values.clear(); permanentFailure = true
  const revoked = create(); assert.equal(revoked.restore(), true)
  await assert.rejects(revoked.getToken())
  assert.equal(persistent.values.size, 0, 'A rejected refresh credential is removed')
  permanentFailure = false
  const race = create(); await race.prepare()
  const raceConnect = race.authorize(); codeCallback!({ code: 'race-code', scope: driveAppDataScope }); await raceConnect
  race.rejectToken('initial'); delay = true
  const oldRenewal = race.getToken().catch(() => undefined)
  while (!delayed) await Promise.resolve()
  race.disconnect(); delayed!(); await oldRenewal
  assert.equal(race.restore(), false, 'Disconnect cannot be undone by a late refresh response')
  const switching = create(); await switching.prepare()
  const initialSwitch = switching.authorize(); codeCallback!({ code: 'old-account', scope: driveAppDataScope }); await initialSwitch
  switching.rejectToken('initial'); delayed = undefined
  const stale = switching.getToken().catch(() => undefined)
  while (!delayed) await Promise.resolve()
  const newConnect = switching.authorize(); codeCallback!({ code: 'new-account', scope: driveAppDataScope }); await newConnect
  delayed!(); await stale
  assert.equal(await switching.getToken(), 'initial', 'A late refresh cannot restore the previously selected account')
  switching.disconnect()
  delay = false
  const expiring = create(); await expiring.prepare()
  const expiryConnect = expiring.authorize(); codeCallback!({ code: 'expiry-code', scope: driveAppDataScope }); await expiryConnect
  expiring.release(); session.values.clear(); Date.now = () => expiresAt + 1
  assert.equal(create().restore(), false)
  assert.equal(persistent.values.size, 0)
  assert.equal(directPopups, 1, 'Renewal never opens an automatic Google popup')
  console.log('PASS: code popup, persistent connection, single renewal, early 401 retry, outage fallback, account replacement, revocation, disconnect race and expiry')
} finally { globalThis.fetch = previousFetch; Date.now = originalNow; if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window'); else globalThis.window = previousWindow }

const { writeFileSync, unlinkSync } = await import('node:fs')
const { createServer } = await import('vite')
const secretFixture = `worker/.dev.vars.check-${crypto.randomUUID()}`
writeFileSync(secretFixture, 'SECRET_TEST=not-a-real-secret\n', { flag: 'wx' })
const devServer = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } })
try {
  await devServer.listen()
  const address = devServer.httpServer!.address() as { port: number }
  const origin = `http://127.0.0.1:${address.port}/learn-german-2/`
  for (const accept of ['text/html', 'application/json', '*/*']) {
    const missing = await fetch(`${origin}non-existing`, { headers: { Accept: accept } })
    const body = await missing.text()
    for (const path of [secretFixture, `${secretFixture}-missing`, `${secretFixture}?raw`, secretFixture.replace('.dev.vars', '%2edev.vars'), '.env.local', '.env.nonexistent-check', '.git/config']) {
      const response = await fetch(`${origin}${path}`, { headers: { Accept: accept } })
      assert.equal(response.status, missing.status, 'Private and missing files must have the same status')
      assert.equal(response.headers.get('Content-Type'), missing.headers.get('Content-Type'))
      const text = await response.text()
      // Vite's ordinary non-HTML 404 echoes the requested URL; that says nothing about file existence.
      const normalized = text.replaceAll(new URL(path, origin).pathname, new URL('non-existing', origin).pathname)
      assert.equal(normalized, body, 'Only the echoed request URL may differ from an ordinary missing-route response')
    }
  }
  console.log('PASS: existing and absent private files match missing routes for HTML, JSON and wildcard requests, including raw and encoded paths')
} finally { await devServer.close(); unlinkSync(secretFixture) }
