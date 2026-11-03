import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { LocalFirstSync } from '../src/app/local-first-sync'
import { BrowserSyncState } from '../src/storage/browser-sync-state'
import type { CloudCopy } from '../src/storage/cloud-copy-store'
import { createEmptyDataDocument, normalizeDataDocument } from '../src/domain/data-document'
import type { DataDocument } from '../src/domain/data-document'
import { documentId, vocabularyItemId } from '../src/domain/identifiers'
import { LearningData } from '../src/domain/learning-data'
import { Preferences, defaultDateTimePreferences, dateFormats, timeFormats } from '../src/domain/preferences'
import { formatDate, formatTime, formatDateTime, sameDisplayDate, timeZoneOffset } from '../src/domain/date-time-format'
import { InterfaceLanguageProvider } from '../src/i18n/interface-language-context'
import { AppPopupProvider } from '../src/components/app-popup'
import { GoogleSyncDialog } from '../src/components/google-sync'
import { DateTimeSettings } from '../src/components/date-time-settings'
import { Session, SessionSettings } from '../src/domain/session'
import { sessionId } from '../src/domain/identifiers'
import { sessionTypes } from '../src/domain/constants'
import { emptySessionResultState, filterAndSortSessions } from '../src/views/session-results'

const now = '2026-10-30T12:51:01.000Z'
const empty = createEmptyDataDocument(documentId('experience'), now)
const make = (threshold: number): DataDocument => ({ ...empty, learningData: LearningData.createEmpty().withPreferences(Preferences.createEmpty().withLearningScoreThreshold(threshold)).toData() })
function storage() {
  const values = new Map<string, string>()
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: (key: string) => { values.delete(key) } }
}
function device(initial: DataDocument, metadata = storage()) {
  let local = structuredClone(initial)
  const localStore = { load: async () => local, save: async (value: DataDocument) => { local = structuredClone(value) } }
  const sync = new LocalFirstSync(localStore, new BrowserSyncState('test', metadata))
  return { sync, metadata, localStore, local: () => local }
}
let remote: CloudCopy | undefined, writes = 0
const cloud = {
  read: async () => structuredClone(remote),
  write: async (document: DataDocument) => {
    remote = { document: structuredClone(document), revision: String(++writes), id: 'copy-1' }
    return structuredClone(remote)
  },
}
const a = device(make(5))
await a.sync.load(); await a.sync.connect(cloud)
assert.equal(writes, 1)
const b = device(empty)
await b.sync.load(); await b.sync.connect(cloud)
assert.equal(b.local().learningData.preferences.learningScoreThreshold, 5, 'Clean B automatically downloads A')
await b.sync.save(make(6)); await b.sync.check()
a.sync.disconnect(false)
const restoredA = device(a.local(), a.metadata)
await restoredA.sync.load(); await restoredA.sync.connect(cloud)
assert.equal(restoredA.local().learningData.preferences.learningScoreThreshold, 6, 'Unchanged A downloads B after restart')
await restoredA.sync.save(make(7)); await b.sync.save(make(8)); await b.sync.check()
await Promise.all([restoredA.sync.check(), restoredA.sync.check()])
assert.equal(restoredA.sync.snapshot().status, 'conflict')
const beforeConflict = writes
restoredA.sync.postpone(30)
const until = restoredA.sync.snapshot().postponedUntil!
assert(Math.abs(until - Date.now() - 30 * 60000) < 1000)
await restoredA.sync.save(make(9)); await restoredA.sync.check()
assert.equal(writes, beforeConflict); assert.equal(restoredA.sync.snapshot().postponedUntil, until)
restoredA.sync.disconnect(false)
const restarted = device(restoredA.local(), restoredA.metadata)
await restarted.sync.load(); await restarted.sync.connect(cloud)
assert.equal(restarted.sync.snapshot().postponedUntil, until, 'Reload keeps the browser reminder')
const otherTab = new BrowserSyncState('test', restarted.metadata)
otherTab.postpone(until + 1000); restarted.sync.refreshPostponement()
assert.equal(restarted.sync.snapshot().postponedUntil, until + 1000, 'Other tabs share reminder changes')
const oldCloud = (await restarted.sync.prepareReplacement())!
remote = { document: make(10), revision: 'changed-during-confirmation', id: 'copy-1' }
await restarted.sync.replaceLocal(oldCloud)
assert.equal(restarted.local().learningData.preferences.learningScoreThreshold, 9)
assert.equal(restarted.sync.snapshot().replacementChanged, true)
const oldLocal = (await restarted.sync.prepareReplacement())!
await restarted.sync.save(make(11)); await restarted.sync.replaceCloud(oldLocal)
assert.equal(remote.document.learningData.preferences.learningScoreThreshold, 10, 'A stale confirmation never uploads newer local data')
await restarted.sync.replaceLocal((await restarted.sync.prepareReplacement())!)
assert.equal(restarted.local().learningData.preferences.learningScoreThreshold, 10)
assert.equal(restarted.sync.snapshot().postponedUntil, undefined)
remote = undefined
await restarted.sync.check()
assert.equal(restarted.sync.snapshot().needsChoice, true); assert.equal(writes, beforeConflict)
await restarted.sync.replaceCloud((await restarted.sync.prepareReplacement())!)
assert.equal(restarted.sync.snapshot().status, 'ready', 'Missing cloud data is recreated only after confirmation')
remote = { document: make(12), revision: 'new-cloud', id: 'copy-1' }
restarted.sync.canReplaceLocal = () => false
await restarted.sync.check()
assert.equal(restarted.sync.snapshot().status, 'deferred'); assert.equal(restarted.local().learningData.preferences.learningScoreThreshold, 10)
await restarted.sync.save(make(13)); restarted.sync.canReplaceLocal = () => true
await restarted.sync.check()
assert.equal(restarted.sync.snapshot().status, 'conflict', 'Local edits during deferral require a fresh comparison')
restarted.sync.disconnect()
assert.equal(otherTab.postponedUntil(), undefined)

const migration = device(make(5))
await migration.sync.load(); await migration.sync.connect(cloud)
assert.equal(migration.sync.snapshot().status, 'choice', 'Populated old installations choose once without a base')
migration.sync.disconnect()
const sharedMetadata = storage(), tab1 = device(make(12), sharedMetadata)
await tab1.sync.load(); await tab1.sync.connect(cloud)
const tab2 = device(tab1.local(), sharedMetadata)
await tab2.sync.load(); await tab2.sync.connect(cloud)
remote = { document: make(14), revision: 'tab-change', id: 'copy-1' }
await tab2.sync.check()
const beforeTabCheck = writes
await tab1.sync.check()
assert.equal(writes, beforeTabCheck, 'A newer checkpoint in another tab never authorizes uploading a stale in-memory copy')
assert.equal(tab1.local().learningData.preferences.learningScoreThreshold, 14)
tab1.sync.disconnect(); tab2.sync.disconnect(); b.sync.disconnect()
const clearLocal = device(make(14))
await clearLocal.sync.load(); await clearLocal.sync.connect(cloud)
clearLocal.sync.disconnect(); clearLocal.sync.forgetSyncBase(); await clearLocal.sync.save(empty)
const afterLocalClear = device(clearLocal.local(), clearLocal.metadata)
const beforeClearReconnect = writes
await afterLocalClear.sync.load(); await afterLocalClear.sync.connect(cloud)
assert.equal(writes, beforeClearReconnect, 'Reconnecting after local-only Clear data must not erase Google')
assert.equal(afterLocalClear.local().learningData.preferences.learningScoreThreshold, 14)
afterLocalClear.sync.disconnect()
let sharedLocal = make(14)
const staleTab = new LocalFirstSync({ load: async () => sharedLocal, save: async (value) => { sharedLocal = value } })
await staleTab.load(); await staleTab.connect(cloud)
sharedLocal = make(16)
remote = { document: make(15), revision: 'other-device', id: 'copy-1' }
const beforeStaleTab = writes
await staleTab.check()
assert.equal(staleTab.snapshot().error, 'localChanged')
assert.equal(sharedLocal.learningData.preferences.learningScoreThreshold, 16, 'Automatic download cannot overwrite newer saved data from another tab')
assert.equal(await staleTab.prepareReplacement(), undefined)
await assert.rejects(staleTab.save(make(17)), /localChanged/)
assert.equal(sharedLocal.learningData.preferences.learningScoreThreshold, 16, 'A known-stale tab must not save over the other tab either')
assert.equal(writes, beforeStaleTab, 'A stale tab cannot confirm an upload either')
staleTab.disconnect()
remote = { document: make(14), revision: 'race-base', id: 'copy-1' }
let releaseRead: (() => void) | undefined, delayRead = false
const cancelled = new LocalFirstSync({ load: async () => { if (delayRead) { delayRead = false; await new Promise<void>((resolve) => { releaseRead = resolve }) }; return make(14) }, save: async () => {} })
await cancelled.load(); await cancelled.connect(cloud)
delayRead = true
const checking = cancelled.check()
while (!releaseRead) await new Promise((resolve) => setTimeout(resolve, 0))
cancelled.disconnect(); releaseRead(); await checking
assert.equal(cancelled.snapshot().status, 'disconnected', 'A late local read cannot revive a disconnected sync operation')

const blocked = new BrowserSyncState('blocked', { getItem: () => { throw Error('blocked') }, setItem: () => { throw Error('blocked') }, removeItem: () => { throw Error('blocked') } })
blocked.postpone(until); assert.equal(blocked.postponedUntil(), until)
blocked.postpone(); assert.equal(blocked.postponedUntil(), undefined)
blocked.postpone(until, 'first-account')
assert.equal(blocked.postponedUntil('second-account'), undefined, 'A different cloud identity gets its own reminder')

// An edit queued during an IndexedDB replacement must remain a local/cloud conflict.
let release: (() => void) | undefined, delay = false, racingLocal = make(14)
const racing = new LocalFirstSync({ load: async () => racingLocal, save: async (value) => {
  if (delay) { delay = false; await new Promise<void>((resolve) => { release = resolve }) }
  racingLocal = value
} })
await racing.load(); await racing.connect(cloud)
remote = { document: make(15), revision: 'racing', id: 'copy-1' }; delay = true
const downloading = racing.check()
while (!release) await new Promise((resolve) => setTimeout(resolve, 0))
const editing = racing.save(make(16)); release(); await downloading; await editing
assert.equal(racingLocal.learningData.preferences.learningScoreThreshold, 16)
assert.equal(racing.snapshot().status, 'conflict')
racing.disconnect()

const settings = { ...defaultDateTimePreferences, timeZone: 'Europe/Berlin' }
// Both live tabs share storage, including the copy downloaded by the first tab.
let atomicLocal: DataDocument | undefined = make(5), atomicRemote = make(5), atomicReads = 0, atomicWrites = 0
const atomicStore = {
  load: async () => atomicLocal && structuredClone(atomicLocal),
  save: async () => { throw Error('Ordinary saves must use the atomic write') },
  saveIfUnchanged: async (expected: DataDocument | undefined, value: DataDocument) => {
    if (JSON.stringify(atomicLocal) !== JSON.stringify(expected)) return false
    atomicLocal = structuredClone(value); return true
  },
}
const atomicCloud = {
  read: async () => { atomicReads++; return { document: structuredClone(atomicRemote), revision: JSON.stringify(atomicRemote), id: 'atomic' } },
  write: async (value: DataDocument) => { atomicWrites++; atomicRemote = structuredClone(value); return { document: atomicRemote, revision: JSON.stringify(atomicRemote), id: 'atomic' } },
}
const atomicA = new LocalFirstSync(atomicStore), atomicB = new LocalFirstSync(atomicStore)
await atomicA.load(); await atomicA.connect(atomicCloud); await atomicB.load(); await atomicB.connect(atomicCloud)
atomicRemote = make(9); await atomicA.check()
const staleLanguageEdit = make(5); staleLanguageEdit.learningData.preferences.interfaceLanguage = 'ru'
await Promise.all([
  assert.rejects(atomicB.save(staleLanguageEdit), /localChanged/),
  assert.rejects(atomicB.save(make(6)), /localChanged/),
])
assert.equal(atomicLocal!.learningData.preferences.learningScoreThreshold, 9, 'A stale tab cannot overwrite a downloaded copy, even before polling')
assert.equal(atomicB.snapshot().localChangedElsewhere, true, 'A rejected local save publishes the blocking warning without waiting for Google')
const stoppedReads = atomicReads
await atomicB.check(); await atomicB.prepareReplacement(); await atomicB.clearBoth(empty)
assert.equal(atomicReads, stoppedReads); assert.equal(atomicWrites, 0, 'A stale tab stops cloud operations too')
atomicB.disconnect(); atomicB.forgetSyncBase()
await assert.rejects(atomicB.save(empty), /localChanged/)
const reloaded = new LocalFirstSync(atomicStore)
await reloaded.load(); await reloaded.save(make(10))
assert.equal(atomicLocal!.learningData.preferences.learningScoreThreshold, 10, 'A fresh tab can save normally without Google')
atomicA.disconnect()
atomicLocal = undefined
const firstTab = new LocalFirstSync(atomicStore), secondTab = new LocalFirstSync(atomicStore)
await firstTab.load(); await secondTab.load()
await firstTab.save(empty)
await assert.rejects(secondTab.save(make(6)), /localChanged/)
assert.deepEqual(atomicLocal, empty, 'First-time initialization cannot overwrite data created after this tab loaded')

assert.equal(formatDate(now, { ...settings, dateFormat: 'dd-MMM-yy' }, 'en'), '30-Oct-26')
assert.match(formatDate(now, { ...settings, dateFormat: 'dd-MMM-yy' }, 'de'), /^30-Okt\.?-26$/)
assert.match(formatDate(now, { ...settings, dateFormat: 'dd-MMM-yy' }, 'ru'), /окт/)
assert.equal(formatTime(now, { ...settings, timeFormat: 'HH:mm:ss' }), '13:51:01')
assert.equal(formatTime(now, { ...settings, timeFormat: 'h:mm a' }), '1:51 PM')
assert.equal(formatTime('2026-10-29T23:00:00Z', { ...settings, timeFormat: 'HH:mm' }), '00:00')
assert.equal(timeZoneOffset('2026-01-01T12:00:00Z', 'Europe/Berlin'), 'UTC+01:00')
assert.equal(timeZoneOffset('2026-07-01T12:00:00Z', 'Europe/Berlin'), 'UTC+02:00')
assert.equal(sameDisplayDate('2026-10-30T22:30:00Z', '2026-10-30T23:30:00Z', settings), false)
assert.equal(sameDisplayDate('2026-10-30T23:30:00Z', '2026-10-31T00:30:00Z', settings), true)
const nearMidnight = Session.start(sessionId('date-filter-zone'), sessionTypes.knowledgeCheck, SessionSettings.createDefault(), [vocabularyItemId(1)], '2026-03-29T22:30:00Z').toData()
const dateFilter = { ...emptySessionResultState(), from: '2026-03-30', to: '2026-03-30' }
assert.equal(filterAndSortSessions([nearMidnight], dateFilter, 'Europe/Berlin').length, 1)
assert.equal(filterAndSortSessions([nearMidnight], dateFilter, 'UTC').length, 0, 'Date filtering follows the displayed calendar day across DST')
for (const dateFormat of dateFormats) for (const timeFormat of timeFormats) assert(formatDateTime(now, { ...settings, dateFormat, timeFormat }, 'ru', 'en-GB').length > 8)
const invalid = Preferences.fromData({ ...Preferences.createEmpty().toData(), dateTime: { dateFormat: 'bad', timeFormat: 'bad', timeZone: 'bad' } as never })
assert.deepEqual(invalid.dateTime, defaultDateTimePreferences)
assert.deepEqual(Preferences.fromData(Preferences.createEmpty().withDateTime(settings).toData()).dateTime, settings)
assert.deepEqual(normalizeDataDocument(empty), empty, 'Old documents do not acquire new fields merely by loading')
for (const language of ['en', 'de', 'ru'] as const) {
  const preferences = Preferences.createEmpty().withDateTime({ ...settings, dateFormat: 'dd-MMM-yy' })
  const html = renderToStaticMarkup(<AppPopupProvider><InterfaceLanguageProvider preferences={preferences} interfaceLanguage={language} setInterfaceLanguage={() => {}}><DateTimeSettings preferences={preferences} onChange={() => {}} /><GoogleSyncDialog state={{ status: 'conflict', connected: true, replacing: false, needsChoice: true, localUpdatedAt: now, cloudUpdatedAt: now }} sync={racing} allowReplacement={async () => true} /></InterfaceLanguageProvider></AppPopupProvider>)
  assert.match(html, /aria-modal="true"/)
  assert.match(html, /Europe\/Berlin/)
  assert.match(html, /sync-postpone/)
  assert.equal((html.match(/<option value="(?:10|30|60|480|1440)"/g) ?? []).length, 5)
}
console.log('PASS: clean B, restored A, divergent edits, migration, deletion, deferral, stale confirmations, persistent/shared reminders, pinned tab bases, racing edits, stale ordinary/queued saves, first-time initialization races, reload recovery, date/time presets, language months, DST and localized UI')
