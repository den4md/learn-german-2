import assert from 'node:assert/strict'
import { checkTypedGermanAnswer, checkTypedRussianAnswer, typedAnswerDiff } from '../src/domain/typed-answer'
import { exerciseModes, sessionTypes, wordStates } from '../src/domain/constants'
import { LearningData } from '../src/domain/learning-data'
import { Session, SessionSettings } from '../src/domain/session'
import { sessionId, vocabularyItemId } from '../src/domain/identifiers'
import { VocabularyLearningRecord } from '../src/domain/vocabulary'
import { requiredExercisePasses } from '../src/domain/exercise-coverage'

const now = '2026-10-28T10:00:00.000Z'
const id = vocabularyItemId(-1)
const item = { id, level: 'A1' as const, nominative: 'das Haus', translations: ['дом'] }
for (const [input, expected, correct] of [
  [' das   Haus ', 'das Haus', true], ['das haus', 'das Haus', false], ['Haus', 'das Haus', false],
  ['die Strasse', 'die Straße', false], ['gru\u0308n', 'grün', true], ['grun', 'grün', false],
  ['ausruhen von', '(sich) ausruhen von', true], ['sich ausruhen von', '(sich) ausruhen von', true],
  ['freuen', 'sich freuen', false],
] as const) assert.equal(checkTypedGermanAnswer(input, expected, now).verdict === 'correct', correct)
assert.throws(() => checkTypedGermanAnswer(' ', 'das Haus', now))
assert.equal(checkTypedGermanAnswer('  das Haus  ', 'das Haus', now).input, 'das Haus')
for (const [input, expected, mistakes] of [
  ['die Hauptteil', 'der Hauptteil', 'ie'],
  ['die Strae', 'die Straße', '_'],
  ['leernen', 'lernen', 'e'],
  ['lernne', 'lernen', 'ne'],
  ['Haus', 'das Haus', '____'],
  ['ausruhn von', '(sich) ausruhen von', '_'],
]) {
  const diff = typedAnswerDiff(checkTypedGermanAnswer(input!, expected!, now))
  assert.equal(diff.filter(part => part.kind !== 'match').map(part => part.text).join(''), mistakes)
}
const russian = typedAnswerDiff(checkTypedRussianAnswer('ЖИЛЁ', ['дом', 'жилье (строение)'], now))
assert.equal(russian.map(part => part.text).join(''), 'ЖИЛ_Ё')
const skipped = start().showActiveSessionEntry(0, now).submitActiveTypedAnswer(0, 'draft', item, now, true)
assert.equal(skipped.activeSession!.entryAt(0).toData().typedAnswer!.input, '')
assert.throws(() => skipped.submitActiveTypedAnswer(0, 'das Haus', item, now), /final/)
assert.throws(() => skipped.assessActiveSessionEntry(0, 'correct', now), /skipped/)
assert.equal(checkTypedGermanAnswer('', 'das Haus', now, true).verdict, 'revealed')

function start(type = sessionTypes.learning as typeof sessionTypes[keyof typeof sessionTypes], typed = true) {
  const record = VocabularyLearningRecord.fromData({ ...VocabularyLearningRecord.createNew(id).toData(), wordState: type === sessionTypes.knowledgeCheck ? wordStates.new : wordStates.learning, learningScore: 3, successfulExercises: requiredExercisePasses.filter(pass => pass !== 'typing-german:ru') })
  return LearningData.createEmpty().withVocabularyLearningRecord(record).startSession(Session.start(sessionId('typing'), type, SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), exerciseMode: typed ? exerciseModes.typingGerman : undefined, itemLimit: 1 }), [id], now))
}
const record = (data: LearningData) => data.vocabularyLearningRecords[0]!.toData()
let data = start().showActiveSessionEntry(0, now)
assert.throws(() => start().submitActiveTypedAnswer(0, 'das Haus', item, now), /Show/)
assert.throws(() => start(sessionTypes.learning, false).showActiveSessionEntry(0, now).submitActiveTypedAnswer(0, 'das Haus', item, now), /typed/)
assert.throws(() => data.submitActiveTypedAnswer(0, 'das Haus', { ...item, id: vocabularyItemId(-2) }, now))
data = data.submitActiveTypedAnswer(0, 'das haus', item, now)
assert.equal(record(data).wordState, wordStates.learning)
assert.equal(record(data).learningScore, 3)
assert.equal(record(data).learningStatistics.incorrectAssessments, 1)
assert.throws(() => data.submitActiveTypedAnswer(0, 'das Haus', item, now), /final/)
data = data.assessActiveSessionEntry(0, 'correct', now)
assert.equal(data.activeSession!.entryAt(0).toData().typedAnswer!.input, 'das haus')
assert.deepEqual(record(data).learningStatistics, { cardShows: 1, correctAssessments: 1, incorrectAssessments: 0 })
data = LearningData.fromData(JSON.parse(JSON.stringify(data.toData())))
const answer = data.activeSession!.toData().entries[0]!.typedAnswer!
answer.expected = 'mutated'
assert.equal(data.activeSession!.toData().entries[0]!.typedAnswer!.expected, 'das Haus')
assert.equal(data.endActiveSession(now).vocabularyLearningRecords[0]!.wordState, wordStates.known)
data = start(sessionTypes.knowledgeCheck).showActiveSessionEntry(0, now).submitActiveTypedAnswer(0, 'das Haus', item, now)
assert.equal(data.activeSession!.isComplete, true)
assert.equal(data.activeSession!.entryAt(0).selfAssessment, 'correct')
assert.equal(record(data).wordState, 'new')
const learned = record(data.withPreferences(data.preferences.withLearningScoreThreshold(1)).completeActiveSession(now))
assert.equal(learned.wordState, 'learning')
assert.equal(learned.learningScore, 1)
assert.deepEqual(learned.successfulExercises, ['typing-german:ru'])
const corrected = data.assessActiveSessionEntry(0, 'incorrect', now)
assert.equal(record(corrected.completeActiveSession(now)).learningScore, 0)
assert.equal(record(corrected.assessActiveSessionEntry(0, 'correct', now).completeActiveSession(now)).learningScore, 1)
console.log('PASS: typed answers, corrections, deferred New word scoring and exercise coverage')
