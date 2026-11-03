import assert from 'node:assert/strict'
import { LocalFirstSync } from '../src/app/local-first-sync'
import { createEmptyDataDocument } from '../src/domain/data-document'
import { documentId } from '../src/domain/identifiers'
import { LearningData } from '../src/domain/learning-data'
import { CloudSyncError } from '../src/storage/cloud-copy-store'
import type { CloudCopy, CloudCopyStore } from '../src/storage/cloud-copy-store'
import { GoogleDriveCopyStore, parseCloudDataDocument } from '../src/storage/google-drive-copy-store'
import { GoogleDriveAccess, driveAppDataScope } from '../src/app/google-drive-access'

const now = '2026-10-28T12:00:00.000Z'
const empty = createEmptyDataDocument(documentId('sync-test'), now)
const document = (threshold: number) => ({ ...empty, learningData: LearningData.createEmpty().withPreferences(LearningData.createEmpty().preferences.withLearningScoreThreshold(threshold)).toData() })
let local = document(5), rejectLocal = false
const localStore = { load: async () => local, save: async (value: typeof empty) => { if (rejectLocal) throw new Error('local failure'); local = structuredClone(value) } }
let remote: CloudCopy | undefined, uploads = 0, rejectCloud = false, rateLimited = false, delayedWrite: (() => void) | undefined, delay = false
const cloud: CloudCopyStore = {
  read: async () => { if (rateLimited) throw new CloudSyncError('rateLimited'); if (rejectCloud) throw new CloudSyncError('network'); return structuredClone(remote) },
  write: async (value) => {
    uploads++
    assert.deepEqual(local, value, 'Cloud upload only follows a successful local save')
    if (delay) await new Promise<void>((resolve) => { delayedWrite = resolve })
    if (rejectCloud) throw new CloudSyncError('network')
    remote = { document: structuredClone(value), revision: String(uploads) }
    return structuredClone(remote)
  },
}
const sync = new LocalFirstSync(localStore)
await sync.load(); await sync.connect(cloud)
assert.equal(uploads, 1); assert.equal(sync.snapshot().status, 'ready')
const localSave = sync.save(document(6)); assert.equal(sync.hasPendingLocalSaves, true); await localSave; assert.equal(sync.hasPendingLocalSaves, false)
rejectCloud = true; await sync.check()
assert.equal(local.learningData.preferences.learningScoreThreshold, 6)
assert.equal(sync.snapshot().error, 'network')
rejectCloud = false; await sync.check(); assert.equal(remote!.document.learningData.preferences.learningScoreThreshold, 6)
rateLimited = true; await sync.check()
assert.equal(sync.snapshot().error, 'rateLimited'); assert.equal(sync.snapshot().connected, true, 'A rate limit must not disconnect sync')
await sync.save(document(6)); assert.equal(local.learningData.preferences.learningScoreThreshold, 6, 'Local saves continue during a rate limit')
rateLimited = false; await sync.check(); assert.equal(sync.snapshot().status, 'ready')
// Multiple queued focus/poll calls must never acknowledge a conflict for the user.
remote = { document: document(7), revision: 'elsewhere' }
await sync.save(document(8)); const count = uploads
await Promise.all([sync.check(), sync.check(), sync.check()])
assert.equal(sync.snapshot().status, 'conflict'); assert.equal(uploads, count)
await sync.replaceCloud((await sync.prepareReplacement())!); assert.equal(remote!.document.learningData.preferences.learningScoreThreshold, 8)
remote = { document: document(9), revision: 'other' }
rejectLocal = true; await sync.check(); await sync.replaceLocal((await sync.prepareReplacement())!)
assert.equal(local.learningData.preferences.learningScoreThreshold, 8, 'Failed cloud download cannot publish an unsaved replacement')
rejectLocal = false; let replacements = 0; sync.onReplacement = () => replacements++
await sync.replaceLocal((await sync.prepareReplacement())!); assert.equal(local.learningData.preferences.learningScoreThreshold, 9); assert.equal(replacements, 1)
sync.disconnect(); remote = { document: document(10), revision: 'connect-choice' }
await sync.connect(cloud); assert.equal(sync.snapshot().status, 'ready'); assert.equal(local.learningData.preferences.learningScoreThreshold, 10); assert.equal(uploads, count + 1)
await Promise.all([sync.check(), sync.check()]); assert.equal(sync.snapshot().status, 'ready')
await sync.replaceCloud((await sync.prepareReplacement())!); delay = true
await sync.save(document(11)); const running = sync.check()
while (!delayedWrite) await new Promise(resolve => setTimeout(resolve, 0))
await sync.save(document(12)); delay = false
delayedWrite!(); await running
await sync.check(); assert.equal(remote!.document.learningData.preferences.learningScoreThreshold, 12)
await sync.clearBoth(empty); assert.deepEqual(local, empty); assert.deepEqual(remote!.document, empty)
sync.disconnect(); await sync.save(document(13)); assert.equal(sync.snapshot().connected, false)
rejectLocal = true; await assert.rejects(sync.save(document(14))); assert.equal(sync.hasFailedLocalSave, true); assert.equal(sync.hasPendingLocalSaves, false)
rejectLocal = false; await sync.save(document(14)); assert.equal(sync.hasFailedLocalSave, false)
assert.throws(() => parseCloudDataDocument({ ...empty, schemaVersion: 2 }), /document/)
assert.throws(() => parseCloudDataDocument({ ...empty, learningData: {} }), /document/)

let file = false, requests: { url: string; options?: RequestInit }[] = []
const request = async function (this: unknown, url: string | URL | Request, options?: RequestInit) {
  assert.equal(this, undefined, 'Fetch must be called without binding the Drive adapter as its receiver')
  requests.push({ url: String(url), options })
  assert.equal((options?.headers as Record<string,string>).Authorization, 'Bearer memory-only-token')
  if (options?.method === 'POST') { file = true; assert.match(String(options.body), /"parents":\["appDataFolder"\]/); return Response.json({ id: 'file-1' }) }
  if (options?.method === 'PATCH') { assert.equal(String(options.body), JSON.stringify(parseCloudDataDocument(document(6)))); return Response.json({ id: 'file-1' }) }
  if (String(url).includes('alt=media')) return Response.json(empty)
  return Response.json({ files: file ? [{ id: 'file-1' }] : [] })
}
const drive = new GoogleDriveCopyStore(() => 'memory-only-token', request as typeof fetch)
assert.equal(await drive.read(), undefined); await drive.write(empty); await drive.read(); await drive.write(document(6))
assert(requests.every(({ url }) => !url.includes('memory-only-token')))
assert(requests[0]!.url.includes('spaces=appDataFolder'))
drive.disconnect()
const previousWindow = globalThis.window
let callback: ((response: Record<string, unknown>) => void) | undefined
const sessionData = new Map<string, string>()
const sessionStorage = { getItem: (key: string) => sessionData.get(key) ?? null, setItem: (key: string, value: string) => { sessionData.set(key, value) }, removeItem: (key: string) => { sessionData.delete(key) } }
globalThis.window = { google: { accounts: { oauth2: {
  initTokenClient: (options: { scope: string; callback: typeof callback }) => { assert.equal(options.scope, driveAppDataScope); callback = options.callback; return { requestAccessToken: () => {} } },
  hasGrantedAllScopes: (response: { scope: string }) => response.scope === driveAppDataScope,
} } } } as unknown as Window & typeof globalThis
try {
  const access = new GoogleDriveAccess('public-client-id', sessionStorage)
  await access.prepare(); assert.throws(() => access.accessToken())
  let authorized = access.authorize(); callback!({ access_token: 'ephemeral', expires_in: 3600, scope: driveAppDataScope }); assert.equal(await authorized, true); assert.equal(access.accessToken(), 'ephemeral')
  access.release()
  const restored = new GoogleDriveAccess('public-client-id', sessionStorage)
  assert.equal(restored.restore(), true, 'A new app instance can restore an unexpired tab session without Google or a popup')
  assert.equal(restored.accessToken(), 'ephemeral')
  assert.equal(new GoogleDriveAccess('another-client-id', sessionStorage).restore(), false, 'Sessions belong to their OAuth client')
  const resumedSync = new LocalFirstSync(localStore)
  await resumedSync.load()
  await resumedSync.connect(new GoogleDriveCopyStore(restored.accessToken, async (_url, options) => {
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer ephemeral')
    return Response.json(_url.toString().includes('alt=media') ? local : { files: [{ id: 'restored-file' }] })
  }))
  assert.equal(resumedSync.snapshot().status, 'ready', 'Restored authorization resumes the real sync coordinator')
  resumedSync.disconnect()
  restored.disconnect()
  assert.equal(new GoogleDriveAccess('public-client-id', sessionStorage).restore(), false, 'Explicit Disconnect forgets the saved token')
  sessionStorage.setItem('learn-german:google-drive-access:public-client-id', JSON.stringify({ token: 'expired', expiresAt: Date.now() - 1 }))
  assert.equal(access.restore(), false, 'Expired sessions cannot be restored')
  assert.equal(sessionData.size, 0, 'Expired token is removed from storage')
  sessionStorage.setItem('learn-german:google-drive-access:public-client-id', '{broken')
  assert.equal(access.restore(), false, 'Malformed sessions do not prevent local learning')
  access.disconnect(); assert.throws(() => access.accessToken())
  const cancelled = access.authorize().catch(() => false), oldCallback = callback!
  access.disconnect(); await cancelled
  authorized = access.authorize(); oldCallback({ access_token: 'stale', expires_in: 3600, scope: driveAppDataScope }); assert.throws(() => access.accessToken())
  callback!({ access_token: 'fresh', expires_in: 3600, scope: driveAppDataScope }); assert.equal(await authorized, true); assert.equal(access.accessToken(), 'fresh')
  access.rejectToken('stale')
  assert.equal(access.accessToken(), 'fresh', 'A rejected older request cannot invalidate a new token')
  let forbiddenRequests = 0
  const forbiddenSync = new LocalFirstSync(localStore)
  await forbiddenSync.load()
  await forbiddenSync.connect(new GoogleDriveCopyStore(access.accessToken, async () => { forbiddenRequests++; return Response.json({ error: { code: 403 } }, { status: 403 }) }, access.rejectToken))
  assert.equal(forbiddenSync.snapshot().error, 'forbidden')
  assert.equal(forbiddenSync.snapshot().connected, true, 'A 403 keeps the connection available for retry')
  assert.equal(access.accessToken(), 'fresh', 'A 403 must not remove an otherwise valid token')
  await forbiddenSync.check(); assert.equal(forbiddenRequests, 2)
  forbiddenSync.disconnect()
  let rejectedRequests = 0
  const deniedSync = new LocalFirstSync(localStore)
  await deniedSync.load()
  await deniedSync.connect(new GoogleDriveCopyStore(access.accessToken, async () => { rejectedRequests++; return Response.json({ error: { code: 401 } }, { status: 401 }) }, access.rejectToken))
  assert.equal(deniedSync.snapshot().error, 'unauthenticated')
  assert.equal(deniedSync.snapshot().connected, false)
  assert.equal(new GoogleDriveAccess('public-client-id', sessionStorage).restore(), false, 'Google-rejected tokens cannot return after reload')
  await Promise.all([deniedSync.check(), deniedSync.check()])
  assert.equal(rejectedRequests, 1, 'Polling stops after Google rejects the token')
  assert.throws(() => access.accessToken(), (error: unknown) => error instanceof CloudSyncError && error.code === 'expired')
  const expiredSync = new LocalFirstSync(localStore)
  await expiredSync.load(); await expiredSync.connect(new GoogleDriveCopyStore(access.accessToken, async () => { throw new Error('Expired access must never reach HTTP') }))
  assert.equal(expiredSync.snapshot().error, 'expired')
  assert.equal(expiredSync.snapshot().connected, false)
  access.disconnect()
  const blockedStorage = { getItem: () => { throw new Error('Storage blocked') }, setItem: () => { throw new Error('Storage blocked') }, removeItem: () => { throw new Error('Storage blocked') } }
  const memoryAccess = new GoogleDriveAccess('public-client-id', blockedStorage)
  assert.equal(memoryAccess.restore(), false)
  await memoryAccess.prepare()
  authorized = memoryAccess.authorize(); callback!({ access_token: 'memory-fallback', expires_in: 3600, scope: driveAppDataScope })
  assert.equal(await authorized, true); assert.equal(memoryAccess.accessToken(), 'memory-fallback'); memoryAccess.disconnect()
} finally { if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window'); else globalThis.window = previousWindow }
console.log('PASS: local-first saving/failure isolation, queued conflict safety, explicit directions, failed local replacement, offline retry, concurrent local edits, clear/disconnect, cloud schema, native-fetch receiver, Drive appData REST, tab-session restoration, expiry, client isolation, cancellation, 401 token removal and polling stop, retryable 403, stale-response safety and blocked-storage fallback')
