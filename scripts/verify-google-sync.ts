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
let remote: CloudCopy | undefined, uploads = 0, rejectCloud = false, delayedWrite: (() => void) | undefined, delay = false
const cloud: CloudCopyStore = {
  read: async () => { if (rejectCloud) throw new CloudSyncError('network'); return structuredClone(remote) },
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
// Multiple queued focus/poll calls must never acknowledge a conflict for the user.
remote = { document: document(7), revision: 'elsewhere' }
await sync.save(document(8)); const count = uploads
await Promise.all([sync.check(), sync.check(), sync.check()])
assert.equal(sync.snapshot().status, 'conflict'); assert.equal(uploads, count)
await sync.replaceCloud(); assert.equal(remote!.document.learningData.preferences.learningScoreThreshold, 8)
remote = { document: document(9), revision: 'other' }
await sync.check(); rejectLocal = true; await sync.replaceLocal()
assert.equal(local.learningData.preferences.learningScoreThreshold, 8, 'Failed cloud download cannot publish an unsaved replacement')
rejectLocal = false; let replacements = 0; sync.onReplacement = () => replacements++
await sync.replaceLocal(); assert.equal(local.learningData.preferences.learningScoreThreshold, 9); assert.equal(replacements, 1)
sync.disconnect(); remote = { document: document(10), revision: 'connect-choice' }
await sync.connect(cloud); assert.equal(sync.snapshot().status, 'choice'); assert.equal(uploads, count + 1)
await Promise.all([sync.check(), sync.check()]); assert.equal(sync.snapshot().status, 'choice')
await sync.replaceCloud(); delay = true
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
const request = async (url: string | URL | Request, options?: RequestInit) => {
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
globalThis.window = { google: { accounts: { oauth2: {
  initTokenClient: (options: { scope: string; callback: typeof callback }) => { assert.equal(options.scope, driveAppDataScope); callback = options.callback; return { requestAccessToken: () => {} } },
  hasGrantedAllScopes: (response: { scope: string }) => response.scope === driveAppDataScope,
} } } } as unknown as Window & typeof globalThis
try {
  const access = new GoogleDriveAccess('public-client-id')
  await access.prepare(); assert.throws(() => access.accessToken())
  let authorized = access.authorize(); callback!({ access_token: 'ephemeral', expires_in: 3600, scope: driveAppDataScope }); assert.equal(await authorized, true); assert.equal(access.accessToken(), 'ephemeral')
  access.disconnect(); assert.throws(() => access.accessToken())
  const cancelled = access.authorize().catch(() => false), oldCallback = callback!
  access.disconnect(); await cancelled
  authorized = access.authorize(); oldCallback({ access_token: 'stale', expires_in: 3600, scope: driveAppDataScope }); assert.throws(() => access.accessToken())
  callback!({ access_token: 'fresh', expires_in: 3600, scope: driveAppDataScope }); assert.equal(await authorized, true); assert.equal(access.accessToken(), 'fresh')
  access.disconnect()
} finally { if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window'); else globalThis.window = previousWindow }
console.log('PASS: local-first saving/failure isolation, queued conflict safety, explicit directions, failed local replacement, offline retry, concurrent local edits, clear/disconnect, cloud schema, Drive appData REST and memory-only bearer transport')
