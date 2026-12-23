import assert from 'node:assert/strict'
import { exercisePass, hasCompleteExerciseCoverage, normalizeExercisePasses, requiredExercisePasses } from '../src/domain/exercise-coverage'
import type { ExercisePass } from '../src/domain/exercise-coverage'
import type { CardSide, ExerciseMode, SessionType } from '../src/domain/constants'
import { LearningData } from '../src/domain/learning-data'
import { Session, SessionSettings } from '../src/domain/session'
import { documentId, sessionId, vocabularyItemId } from '../src/domain/identifiers'
import { normalizeDataDocument } from '../src/domain/data-document'
import { VocabularyItem, VocabularyLearningRecord, ResolvedVocabularyItem } from '../src/domain/vocabulary'
import { checkTypedGermanAnswer, checkTypedRussianAnswer } from '../src/domain/typed-answer'

const now = '2026-10-29T08:00:00Z', id = vocabularyItemId(-1)
const item = { id, level: 'A1' as const, nominative: 'das Haus', gender: 'Neutral' as const, plural: 'Häuser', translations: ['дом', 'жильё', 'здание (строение)'] }
const pool = [item, { ...item, id: vocabularyItemId(-2), nominative: 'das Fenster', translations: ['окно'] }]
const record = (data: LearningData) => data.vocabularyLearningRecords.find(record => record.vocabularyItemId === id)!
const refresh = (data: LearningData) => LearningData.fromData(normalizeDataDocument(JSON.parse(JSON.stringify({ schemaVersion: 1, documentId: documentId('coverage-check'), updatedAt: now, learningData: data.toData() }))).learningData)
let sequence = 0
function initial(passes: readonly ExercisePass[] = [], score = 0) {
  return LearningData.createEmpty().withUserAddedVocabularyItem(VocabularyItem.fromData(item))
    .withVocabularyLearningRecord(VocabularyLearningRecord.fromData({ ...VocabularyLearningRecord.createNew(id).toData(), wordState: 'learning', learningScore: score, successfulExercises: [...passes] }))
}
function answer(data: LearningData, pass: ExercisePass, verdict: 'correct' | 'incorrect' | 'revealed' = 'correct', type: SessionType = 'learning', unlimited = false, fallback = false) {
  const [mode, side] = pass.split(':') as [ExerciseMode, CardSide]
  const settings = SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), exerciseMode: mode, firstCardSide: side, typingPromptSide: side, itemLimit: unlimited ? undefined : 1 })
  data = data.startSession(Session.start(sessionId(`coverage-${++sequence}`), type, settings, [id], now))
  data = unlimited ? data.showActiveSessionCandidate(id, now) : data.showActiveSessionEntry(0, now)
  if (mode === 'flashcards') return data.revealActiveSessionEntry(0, now).assessActiveSessionEntry(0, verdict === 'correct' ? 'correct' : 'incorrect', now)
  if (mode === 'typing-german') return data.submitActiveTypedAnswer(0, verdict === 'correct' ? side === 'de' ? 'дом' : 'das Haus' : 'wrong', item, now, verdict === 'revealed')
  data = data.prepareActiveMultipleChoice(0, item, fallback ? [item] : pool)
  const question = data.activeSession!.entryAt(0).toData().multipleChoice!
  return data.submitActiveMultipleChoice(0, verdict === 'revealed' ? undefined : verdict === 'correct' ? question.correctOptionIndex : (question.correctOptionIndex + 1) % question.options.length, now)
}
assert.equal(requiredExercisePasses.length, 6)
assert.deepEqual(normalizeExercisePasses(['future:de', 'flashcards:de', 'flashcards:de']), ['flashcards:de'])
assert.equal(hasCompleteExerciseCoverage(requiredExercisePasses), true)
for (const text of [' ДОМ ', 'ЖИЛЬЕ', 'здание', 'здание (строение)', 'Дом.']) assert.equal(checkTypedRussianAnswer(text, item.translations, now).verdict, 'correct')
assert.equal(checkTypedRussianAnswer('дерево', item.translations, now).verdict, 'incorrect')
assert.throws(() => checkTypedRussianAnswer(' ', item.translations, now))
assert.equal(checkTypedGermanAnswer('haus', 'das Haus', now).verdict, 'incorrect')
const oldSettings = { ...SessionSettings.createDefault().toData(), exerciseMode: 'typing-german' as const, firstCardSide: 'de' as const }
assert.equal(SessionSettings.fromData(oldSettings).toData().firstCardSide, 'ru', 'Unmarked legacy typing remains Russian-to-German')
assert.equal(SessionSettings.fromData({ ...oldSettings, typingPromptSide: 'de' }).toData().firstCardSide, 'de')

let data = initial().withPreferences(initial().preferences.withLearningScoreThreshold(1))
for (const [index, pass] of requiredExercisePasses.entries()) {
  const before = record(data).successfulExercises
  data = answer(data, pass)
  assert.deepEqual(record(data).successfulExercises, before, 'Coverage is deferred until Session end')
  data = refresh(data).completeActiveSession(now)
  assert.equal(record(data).successfulExercises.length, index + 1)
  assert.equal(record(data).wordState, index === 5 ? 'known' : 'learning', 'Every direction of every exercise is mandatory')
  const history = data.sessions.at(-1)!.entryAt(0).transition!
  assert.deepEqual(history.beforeSuccessfulExercises, before)
  assert.deepEqual(history.afterSuccessfulExercises, record(data).successfulExercises)
}
const fullyLearned = refresh(data)
for (const pass of requiredExercisePasses) {
  const missing = requiredExercisePasses.filter(candidate => candidate !== pass)
  const almost = initial(missing, 20)
  assert.equal(record(answer(almost, pass).completeActiveSession(now)).wordState, 'known')
  const different = requiredExercisePasses.find(candidate => candidate !== pass)!
  assert.equal(record(answer(almost, different).completeActiveSession(now)).wordState, 'learning')
  const failed = answer(initial(requiredExercisePasses, 20), pass, 'incorrect').completeActiveSession(now)
  assert.deepEqual(record(failed).successfulExercises, missing, 'A failure clears only the failed direction')
  assert.equal(record(failed).learningScore, 0)
}
data = initial([], 10)
for (let repetition = 0; repetition < 6; repetition++) data = answer(data, 'flashcards:de').completeActiveSession(now)
assert.deepEqual(record(data).successfulExercises, ['flashcards:de'])
assert.equal(record(data).wordState, 'learning', 'Repeating one direction cannot replace the other five')

for (const pass of ['typing-german:de', 'typing-german:ru', 'multiple-choice:de', 'multiple-choice:ru'] as const) {
  const missing = requiredExercisePasses.filter(candidate => candidate !== pass)
  data = answer(initial(missing, 20), pass, 'revealed')
  assert.throws(() => data.assessActiveSessionEntry(0, 'correct', now), /skipped/)
  data = data.completeActiveSession(now)
  assert.equal(record(data).wordState, 'learning', 'A revealed answer cannot earn a pass')
  assert.deepEqual(record(data).successfulExercises, missing)
  data = answer(initial(missing, 20), pass, 'incorrect').assessActiveSessionEntry(0, 'correct', now).completeActiveSession(now)
  assert.equal(record(data).wordState, 'known', 'A correction of an actual submitted answer replaces its verdict')
}
for (const side of ['de', 'ru'] as const) {
  const pass = exercisePass('multiple-choice', side)
  data = answer(initial(requiredExercisePasses.filter(candidate => candidate !== pass), 20), pass, 'revealed', 'learning', false, true)
    .assessActiveSessionEntry(0, 'correct', now).completeActiveSession(now)
  assert.equal(record(data).wordState, 'learning', 'Insufficient-choice self-assessment cannot certify multiple choice')
}
data = answer(initial(requiredExercisePasses, 20), 'flashcards:de', 'incorrect')
data = data.assessActiveSessionEntry(0, 'correct', now).assessActiveSessionEntry(0, 'incorrect', now).completeActiveSession(now)
assert(!record(data).successfulExercises.includes('flashcards:de'), 'Only the last correction is applied')
for (const state of ['new', 'learning', 'known', 'excluded'] as const) {
  const changed = fullyLearned.withManualWordState(id, state)
  assert.equal(record(changed).wordState, state)
  assert.equal(record(changed).successfulExercises.length, state === 'new' || state === 'learning' ? 0 : 6)
}
assert.equal(record(fullyLearned.withManualWordState(id, 'excluded').withManualWordState(id, 'learning')).successfulExercises.length, 0)
assert.equal(record(initial(['flashcards:de'], 4).withManualWordState(id, 'learning')).successfulExercises.length, 1)
assert.equal(record(initial().withManualWordState(id, 'known')).wordState, 'known', 'Manual Known bypasses the gate')
data = answer(initial().withManualWordState(id, 'new'), 'typing-german:de', 'correct', 'knowledge-check')
assert.equal(data.activeSession!.entryAt(0).selfAssessment, 'correct')
data = data.manuallySetActiveSessionEntryWordState(0, 'known', now).completeActiveSession(now)
assert.equal(record(data).wordState, 'known', 'Mark as known overrides automatic learning')
assert.equal(data.sessions.at(-1)!.entryAt(0).selfAssessment, 'correct', 'Mark as known preserves recall')
assert.deepEqual(record(data).successfulExercises, [], 'Classification does not invent exercise passes')
data = answer(initial(), 'typing-german:ru').manuallySetActiveSessionEntryWordState(0, 'known', now).completeActiveSession(now)
assert.equal(record(data).wordState, 'known', 'An in-session manual Known choice also bypasses automatic promotion')
assert.deepEqual(record(data).successfulExercises, [])
data = answer(fullyLearned, 'typing-german:ru', 'incorrect', 'repetition').completeActiveSession(now)
assert.equal(record(data).wordState, 'learning')
assert.deepEqual(record(data).successfulExercises, [])
data = answer(initial(requiredExercisePasses.filter(pass => pass !== 'typing-german:de'), 20), 'typing-german:de', 'correct', 'balanced-daily').endActiveSession(now)
assert.equal(record(data).wordState, 'known', 'Daily mix uses the original Learning state')
data = answer(initial(requiredExercisePasses.filter(pass => pass !== 'multiple-choice:ru'), 20), 'multiple-choice:ru', 'correct', 'learning', true).selectNextActiveSessionCandidatePage([], now)
assert.equal(record(data).wordState, 'known', 'Unlimited exhaustion uses the same gate')

const legacy = fullyLearned.toData()
delete legacy.vocabularyLearningRecords[0]!.successfulExercises
assert.equal(record(refresh(LearningData.fromData(legacy))).wordState, 'known')
legacy.vocabularyLearningRecords[0]!.wordState = 'learning'
assert.equal(record(refresh(LearningData.fromData(legacy))).learningScore, 6)
assert.deepEqual(record(refresh(LearningData.fromData(legacy))).successfulExercises, [], 'Legacy scores do not invent coverage')
legacy.sessions[0]!.entries[0]!.transition!.beforeSuccessfulExercises = undefined
legacy.sessions[0]!.entries[0]!.transition!.afterSuccessfulExercises = undefined
assert.equal(refresh(LearningData.fromData(legacy)).sessions[0]!.entryAt(0).transition!.beforeSuccessfulExercises, undefined)
const copy = fullyLearned.toData()
copy.vocabularyLearningRecords[0]!.successfulExercises!.pop()
copy.sessions.at(-1)!.entries[0]!.transition!.afterSuccessfulExercises!.pop()
assert.equal(record(fullyLearned).successfulExercises.length, 6)
assert.equal(fullyLearned.sessions.at(-1)!.entryAt(0).transition!.afterSuccessfulExercises!.length, 6)
const resolved = ResolvedVocabularyItem.fromVocabularyItem(VocabularyItem.fromData(item), record(fullyLearned))
resolved.toData().successfulExercises!.pop()
assert.equal(resolved.toData().successfulExercises!.length, 6)
console.log('PASS: all six mode/direction gates, Russian/German typing, legacy direction/records/history, reveal/fallback guards, final corrections, cycle resets, manual Known, Daily mix, Unlimited and immutable local/cloud evidence')
