import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { createStudyDateFormatter, nextStudyDayAt } from '../src/domain/study-date'
import { DailyStreakHistory } from '../src/domain/learning-progress'
import { LearningData } from '../src/domain/learning-data'
import { Preferences } from '../src/domain/preferences'
import { Session, SessionSettings } from '../src/domain/session'
import { sessionId, vocabularyItemId, documentId } from '../src/domain/identifiers'
import { recallSelfAssessments, sessionTypes } from '../src/domain/constants'
import { createEmptyDataDocument, normalizeDataDocument } from '../src/domain/data-document'
import { InterfaceLanguageProvider } from '../src/i18n/interface-language-context'
import { StreakCalendar } from '../src/components/streak-calendar'

const preferencesFor = (timeZone: string) => Preferences.createEmpty().withDateTime({ dateFormat: 'yyyy-MM-dd', timeFormat: 'auto', timeZone })
const at = '2026-11-03T00:30:00Z'
assert.equal(createStudyDateFormatter('Europe/Berlin')(at), '2026-11-03')
assert.equal(createStudyDateFormatter('America/Los_Angeles')(at), '2026-11-02')
assert.equal(createStudyDateFormatter('Pacific/Kiritimati')('2026-11-03T10:30:00Z'), '2026-11-04')
assert.equal(createStudyDateFormatter('Etc/GMT+12')('2026-11-03T10:30:00Z'), '2026-11-02')
assert.equal(createStudyDateFormatter('Asia/Kathmandu')('2026-11-02T18:15:00Z'), '2026-11-03')
assert.equal(createStudyDateFormatter('auto')(at), createStudyDateFormatter(Intl.DateTimeFormat().resolvedOptions().timeZone)(at))

for (const [timeZone, start, end, hours] of [
  ['Europe/Berlin', '2026-03-28T23:00:00Z', '2026-03-29T22:00:00Z', 23],
  ['Europe/Berlin', '2026-10-24T22:00:00Z', '2026-10-25T23:00:00Z', 25],
  ['Asia/Kathmandu', '2026-11-02T18:15:00Z', '2026-11-03T18:15:00Z', 24],
  ['America/Los_Angeles', '2026-03-08T08:00:00Z', '2026-03-09T07:00:00Z', 23],
  ['America/Los_Angeles', '2026-11-01T07:00:00Z', '2026-11-02T08:00:00Z', 25],
  ['UTC', '2026-11-03T00:00:00Z', '2026-11-04T00:00:00Z', 24],
] as const) {
  assert.equal(nextStudyDayAt(start, timeZone), Date.parse(end))
  assert.equal((nextStudyDayAt(start, timeZone) - Date.parse(start)) / 3600000, hours)
  assert.equal(nextStudyDayAt(new Date(Date.parse(end) - 1).toISOString(), timeZone), Date.parse(end), 'The last millisecond still belongs to the old study day')
}

const history = DailyStreakHistory.fromData({ days: ['2026-10-29', '2026-10-30', '2026-10-31'].map(utcDate => ({ utcDate, status: 'valid' })) })
const original = history.toData()
assert.equal(history.stateAt('2026-10-31T23:30:00Z', 'Europe/Berlin'), 'pending')
assert.equal(history.stateAt('2026-10-31T23:30:00Z', 'America/Los_Angeles'), 'completed')
assert.equal(history.stateAt('2026-11-01T23:00:00Z', 'Europe/Berlin'), 'paused')
assert.equal(history.stateAt('2026-11-02T23:00:00Z', 'Europe/Berlin'), 'inactive')
assert.deepEqual(history.toData(), original, 'Zone-based states never rewrite recorded dates')
const zoneChangeAt = '2026-11-01T11:00:00Z'
assert.equal(history.stateAt(zoneChangeAt, 'Etc/GMT+12'), 'completed')
assert.equal(history.stateAt(zoneChangeAt, 'Pacific/Kiritimati'), 'paused', 'An eastward date jump follows the new calendar immediately, without elapsed-time protection')
assert.equal(history.asOf(zoneChangeAt, 'Pacific/Kiritimati').days.find(day => day.utcDate === '2026-11-01')?.status, 'pause-protected')
assert.deepEqual(history.toData(), original, 'The same-instant date jump preserves all stored earned dates')
const future = DailyStreakHistory.fromData({ days: [...original.days, { utcDate: '2026-11-05', status: 'valid' }] })
const paused = future.withAutomaticStreakPauses('2026-11-01T23:00:00Z', 'Europe/Berlin')
assert.equal(paused.days.find(day => day.utcDate === '2026-11-01')?.status, 'pause-protected')
assert.equal(paused.days.find(day => day.utcDate === '2026-11-05')?.status, 'valid', 'A westward zone change cannot remove a future-labelled earned day')

function answers(timeZone: string, timestamps: string[]): LearningData {
  const ids = timestamps.map((_, index) => vocabularyItemId(index + 1))
  const settings = SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), itemLimit: ids.length })
  let data = LearningData.createEmpty().withPreferences(preferencesFor(timeZone))
    .startSession(Session.start(sessionId('time-zone'), sessionTypes.learning, settings, ids, timestamps[0]))
  timestamps.forEach((timestamp, index) => {
    data = data.showActiveSessionEntry(index, timestamp).revealActiveSessionEntry(index, timestamp)
      .assessActiveSessionEntry(index, recallSelfAssessments.correct, timestamp)
  })
  return data
}

// Five entries span UTC midnight but belong to one Berlin day.
const berlin = answers('Europe/Berlin', [...Array(4).fill('2026-11-02T23:30:00Z'), '2026-11-03T00:15:00Z'])
assert.deepEqual(berlin.dailyStreakHistory.toData().days, [{ utcDate: '2026-11-03', status: 'valid' }])
const split = answers('Europe/Berlin', [...Array(4).fill('2026-11-02T22:59:59Z'), '2026-11-02T23:00:00Z'])
assert.equal(split.dailyStreakHistory.days.length, 0, 'Four yesterday plus one today cannot meet the goal')
const west = answers('America/Los_Angeles', Array(5).fill('2026-11-03T01:00:00Z'))
assert.deepEqual(west.dailyStreakHistory.toData().days, [{ utcDate: '2026-11-02', status: 'valid' }])
const automatic = answers('auto', Array(5).fill(at))
assert.deepEqual(automatic.dailyStreakHistory.toData().days, [{ utcDate: createStudyDateFormatter('auto')(at), status: 'valid' }], 'Automatic groups answers using the actual device zone')
const corrected = berlin.assessActiveSessionEntry(0, recallSelfAssessments.incorrect, '2026-11-03T00:20:00Z')
assert.deepEqual(corrected.dailyStreakHistory.toData(), berlin.dailyStreakHistory.toData(), 'Corrections never revoke an earned local day')
const changedZone = berlin.withPreferences(preferencesFor('America/Los_Angeles'))
assert.deepEqual(changedZone.dailyStreakHistory.toData(), berlin.dailyStreakHistory.toData(), 'Changing a setting never recalculates already earned dates')
const document = { ...createEmptyDataDocument(documentId('zone'), at), learningData: changedZone.toData() }
assert.deepEqual(JSON.parse(JSON.stringify(normalizeDataDocument(JSON.parse(JSON.stringify(document))))), JSON.parse(JSON.stringify(document)), 'Recorded dates and selected zone survive storage/sync normalization unchanged')

for (const [timeZone, today] of [['Europe/Berlin', '2026-11-01'], ['America/Los_Angeles', '2026-10-31']] as const) {
  const preferences = preferencesFor(timeZone)
  const html = renderToStaticMarkup(<InterfaceLanguageProvider preferences={preferences} interfaceLanguage="en" setInterfaceLanguage={() => {}}><StreakCalendar history={history} currentTimestamp="2026-10-31T23:30:00Z" /></InterfaceLanguageProvider>)
  assert.match(html, new RegExp(`dateTime="${today}" aria-current="date"`))
  assert.match(html, new RegExp(`aria-label="${today}:`), 'Date-only labels never get converted a second time')
}
console.log('PASS: configured/device time zones, east/west/fractional offsets, 23/25-hour days, exact local midnight, real five-answer grouping, pause/break states, zone changes without history rewrites, future dates, sync round-trip and calendar month/today')
