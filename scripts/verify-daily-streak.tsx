import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { DailyStreakHistory } from '../src/domain/learning-progress'
import { calendarWeekdays, shiftStreakMonth, streakMonthDates } from '../src/domain/streak-calendar'
import { Preferences, weekStartDays } from '../src/domain/preferences'
import { createEmptyDataDocument, normalizeDataDocument } from '../src/domain/data-document'
import { documentId } from '../src/domain/identifiers'
import { LearningData } from '../src/domain/learning-data'
import { StreakCalendar } from '../src/components/streak-calendar'
import { StreakFlame } from '../src/components/streak-flame'
import { InterfaceLanguageProvider } from '../src/i18n/interface-language-context'

const valid = (utcDate: string) => ({ utcDate, status: 'valid' as const })
const original = DailyStreakHistory.fromData({ days: ['2026-10-29', '2026-10-30', '2026-10-31'].map(valid) })
const before = original.toData()
assert.equal(original.stateAt('2026-10-31T23:59:59.999Z', 'UTC'), 'completed')
assert.equal(original.stateAt('2026-11-01T00:00:00Z', 'UTC'), 'pending')
assert.equal(original.stateAt('2026-11-01T23:59:59.999Z', 'UTC'), 'pending')
assert.equal(original.stateAt('2026-11-02T00:00:00Z', 'UTC'), 'paused')
assert.equal(original.stateAt('2026-11-02T23:59:59.999Z', 'UTC'), 'paused')
assert.equal(original.stateAt('2026-11-03T00:00:00Z', 'UTC'), 'inactive')
assert.equal(original.stateAt('2026-11-02T01:00:00+02:00', 'UTC'), 'pending', 'UTC, not the caller offset, defines the boundary')
assert.equal(DailyStreakHistory.createEmpty().stateAt('2026-11-01T12:00:00Z', 'UTC'), 'inactive')
assert.equal(DailyStreakHistory.createEmpty().withValidDate('2026-10-31').stateAt('2026-11-01T12:00:00Z', 'UTC'), 'pending', 'Short streaks can still be supported')
const protectedHistory = original.withAutomaticStreakPauses('2026-11-02T12:00:00Z', 'UTC')
assert.equal(protectedHistory.currentLength, 4, 'The existing pause still counts in the streak')
assert.equal(protectedHistory.withValidDate('2026-11-02').stateAt('2026-11-02T12:00:00Z', 'UTC'), 'completed')
assert.equal(protectedHistory.withValidDate('2026-11-02').currentLength, 5)
assert.deepEqual(original.toData(), before, 'Reading states never stores automatic pauses')
const futureOnly = DailyStreakHistory.fromData({ days: [valid('2026-11-03')] })
assert.equal(futureOnly.stateAt('2026-11-02T12:00:00Z', 'UTC'), 'inactive')
assert.equal(futureOnly.asOf('2026-11-02T12:00:00Z', 'UTC').currentLength, 0, 'Clock correction cannot count future successes')
assert.equal(futureOnly.asOf('2026-11-03T12:00:00Z', 'UTC').currentLength, 1)
assert.deepEqual(futureOnly.toData(), { days: [valid('2026-11-03')] }, 'A clock correction hides future dates without deleting them')
const mixed = DailyStreakHistory.fromData({ days: [...before.days, valid('2026-11-03')] })
assert.equal(mixed.stateAt('2026-11-02T12:00:00Z', 'UTC'), 'paused')
assert.equal(mixed.asOf('2026-11-02T12:00:00Z', 'UTC').currentLength, 4, 'A future entry must not hide a real pause or streak break')

for (const month of ['1900-02', '2000-02', '2024-02', '2026-02', '2026-08', '2026-11', '2026-12', '2027-01', '2100-02']) {
  for (const start of weekStartDays) {
    const weeks = streakMonthDates(month, start)
    const dates = weeks.flat().filter((date): date is string => date !== undefined)
    const last = new Date(`${month}-01T00:00:00Z`)
    last.setUTCMonth(last.getUTCMonth() + 1, 0)
    assert.equal(dates.length, last.getUTCDate())
    assert.equal(new Set(dates).size, dates.length)
    assert(weeks.every((week) => week.length === 7))
    weeks.forEach((week) => week.forEach((date, column) => {
      if (date) assert.equal(new Date(`${date}T00:00:00Z`).getUTCDay(), (start + column) % 7)
    }))
  }
}
assert.equal(streakMonthDates('2024-02', 1).flat().filter(Boolean).length, 29)
assert.equal(streakMonthDates('2026-02', 0).length, 4)
assert.equal(streakMonthDates('2026-08', 1).length, 6)
assert.equal(shiftStreakMonth('2026-12', 1), '2027-01')
assert.equal(shiftStreakMonth('2027-01', -1), '2026-12')
assert.equal(calendarWeekdays(1, 'en')[0].long, 'Monday')
assert.equal(calendarWeekdays(0, 'de')[0].long, 'Sonntag')
assert.equal(calendarWeekdays(6, 'ru')[0].long, 'суббота')

const old = createEmptyDataDocument(documentId('streak-verification'), '2026-11-02T12:00:00Z')
assert.deepEqual(normalizeDataDocument(old), old, 'Old documents do not acquire a week-start field on load')
assert.equal(Preferences.fromData(old.learningData.preferences).weekStartsOn, 1)
assert.equal(Preferences.fromData({ ...old.learningData.preferences, weekStartsOn: 9 as never }).weekStartsOn, 1)
assert.throws(() => Preferences.createEmpty().withWeekStartsOn(9 as never))
for (const start of weekStartDays) {
  const learningData = LearningData.createEmpty().withPreferences(Preferences.createEmpty().withWeekStartsOn(start))
  const wire = JSON.parse(JSON.stringify({ ...old, learningData: learningData.toData() }))
  assert.equal(LearningData.fromData(normalizeDataDocument(wire).learningData).preferences.weekStartsOn, start)
}

for (const language of ['en', 'de', 'ru'] as const) {
  for (const timeZone of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
    const preferences = Preferences.createEmpty().withWeekStartsOn(0).withDateTime({ dateFormat: 'yyyy-MM-dd', timeFormat: 'auto', timeZone })
    const html = renderToStaticMarkup(<InterfaceLanguageProvider preferences={preferences} interfaceLanguage={language} setInterfaceLanguage={() => {}}><StreakCalendar history={protectedHistory} currentTimestamp="2026-11-02T12:00:00Z" /></InterfaceLanguageProvider>)
    assert.match(html, /dateTime="2026-11-01"/)
    assert.match(html, /aria-label="2026-11-01:/, 'A stored date label never moves to October in a negative display zone')
    assert.equal((html.match(/<th /g) ?? []).length, 7)
    assert.match(html, /data-status="pause-protected"/)
  }
}
assert.deepEqual(original.toData(), before, 'Calendar rendering leaves source history unchanged')
const paused = renderToStaticMarkup(<StreakFlame state="paused" animated />)
assert.match(paused, /fill-rule="evenodd"/, 'Pause bars are transparent holes, not a hard-coded background')
assert.match(paused, /M8.5 16H11V22H8.5Z/)
console.log('PASS: streak state transitions at UTC midnight, short/empty/recovered streaks, no history writes, all week starts, 4/5/6-row months, leap centuries, year boundaries, legacy documents, preference wire round-trip, three languages and extreme display time zones')
