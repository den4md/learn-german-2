import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createMultipleChoiceQuestion } from '../src/domain/multiple-choice'
import { LearningData } from '../src/domain/learning-data'
import { Session, SessionSettings } from '../src/domain/session'
import { sessionId, vocabularyItemId } from '../src/domain/identifiers'
import { VocabularyItem, VocabularyLearningRecord, getGermanHeadword } from '../src/domain/vocabulary'
import type { VocabularyItemData } from '../src/domain/vocabulary'
import type { SessionType, WordState } from '../src/domain/constants'
import { categoryId } from '../src/domain/categories'
import { normalizeDataDocument } from '../src/domain/data-document'
import { documentId } from '../src/domain/identifiers'
import { requiredExercisePasses } from '../src/domain/exercise-coverage'

const now = '2026-10-29T09:00:00Z'
const noun = (id: number, german: string, russian: string[], topic = 2): VocabularyItemData => ({ id: vocabularyItemId(id), level: 'A1', nominative: german, gender: 'Neutral', plural: '', translations: russian, categoryIds: [categoryId(topic)] })
const item = noun(-1, 'das Haus', ['дом', 'здание'])
const synonym = noun(-2, 'das Gebäude', ['строение', 'здание'])
const otherMeaning = noun(-3, 'das Haus', ['семейство'])
const alternative = noun(-4, 'das Geschlecht', ['семейство'])
const spelling = noun(-5, 'das Haar', ['волос'], 3)
const related = noun(-6, 'das Zimmer', ['комната'])
const pool = [item, synonym, otherMeaning, alternative, spelling, related, noun(-7, 'das Tier', ['животное'], 5), noun(-8, 'das Heim', ['дом (жилище)']), noun(-9, 'das Heim', ['приют'])]
for (const side of ['de', 'ru'] as const) {
  const question = createMultipleChoiceQuestion(item, pool, side, 10, () => 0.5)
  assert.equal(question.options.length, 4)
  assert.equal(question.options.filter(option => option === (side === 'de' ? 'дом; здание' : 'das Haus')).length, 1)
  assert.equal(question.options[question.correctOptionIndex], side === 'de' ? 'дом; здание' : 'das Haus')
  for (const forbidden of side === 'de' ? ['строение; здание', 'семейство', 'дом (жилище)', 'приют'] : ['das Gebäude', 'das Geschlecht', 'das Heim']) assert(!question.options.includes(forbidden))
  const preferred = createMultipleChoiceQuestion(item, [item, spelling, related], side, 2, () => 0.5)
  assert(preferred.options.includes(side === 'de' ? 'комната' : 'das Zimmer'), 'Related topic wins over spelling alone')
}
for (const invalid of [0, 1, 11, 2.5, NaN]) assert.throws(() => SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), multipleChoiceOptionCount: invalid }))
assert.equal(SessionSettings.createDefault().toData().multipleChoiceOptionCount, 4)
assert.equal(SessionSettings.createDefault().toData().exerciseMode, 'flashcards')

function start(type: SessionType = 'learning', state: WordState = type === 'knowledge-check' ? 'new' : type === 'repetition' ? 'known' : 'learning', unlimited = false) {
  return LearningData.createEmpty().withUserAddedVocabularyItem(VocabularyItem.fromData(item))
    .withVocabularyLearningRecord(VocabularyLearningRecord.fromData({ ...VocabularyLearningRecord.createNew(item.id).toData(), wordState: state, learningScore: 3, successfulExercises: requiredExercisePasses.filter(pass => pass !== 'multiple-choice:de') }))
    .startSession(Session.start(sessionId('choices'), type, SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), exerciseMode: 'multiple-choice', itemLimit: unlimited ? undefined : 1 }), [item.id], now))
}
const record = (data: LearningData) => data.vocabularyLearningRecords[0]!.toData()
const question = (data: LearningData) => data.activeSession!.entryAt(0).toData().multipleChoice!
assert.throws(() => start().prepareActiveMultipleChoice(0, item, pool), /Show/)
let data = start().showActiveSessionEntry(0, now)
assert.throws(() => data.submitActiveMultipleChoice(0, 0, now), /Prepare/)
assert.throws(() => data.prepareActiveMultipleChoice(0, related, pool), /another/)
data = data.prepareActiveMultipleChoice(0, item, pool)
const snapshot = question(data)
const mutation = data.toData()
mutation.activeSession!.entries[0]!.multipleChoice!.options[0] = 'MUTATED'
assert.deepEqual(question(data), snapshot, 'Aggregate and Session conversion deep-copy options')
const changed = { ...item, nominative: 'das geänderte Haus', translations: ['личная замена'] }
assert.deepEqual(question(data.prepareActiveMultipleChoice(0, changed, [])), snapshot)
data = LearningData.fromData(JSON.parse(JSON.stringify(data.toData())))
assert.deepEqual(question(data), snapshot)
const cloudCopy = normalizeDataDocument({ schemaVersion: 1, documentId: documentId('choice-roundtrip'), updatedAt: now, learningData: data.toData() })
assert.deepEqual(cloudCopy.learningData.activeSession!.entries[0]!.multipleChoice, snapshot, 'The actual local/cloud document normalizer keeps the snapshot')
for (const invalid of [-1, 20, 0.5, NaN]) assert.throws(() => data.submitActiveMultipleChoice(0, invalid, now))
const wrong = (snapshot.correctOptionIndex + 1) % snapshot.options.length
data = data.submitActiveMultipleChoice(0, wrong, now)
assert.equal(question(data).verdict, 'incorrect')
assert.equal(record(data).wordState, 'learning')
assert.equal(record(data).learningScore, 3)
assert.deepEqual(record(data).learningStatistics, { cardShows: 1, correctAssessments: 0, incorrectAssessments: 1 })
assert.throws(() => data.submitActiveMultipleChoice(0, snapshot.correctOptionIndex, now), /final/)
data = data.assessActiveSessionEntry(0, 'correct', now)
assert.equal(question(data).selectedOptionIndex, wrong)
assert.deepEqual(record(data).learningStatistics, { cardShows: 1, correctAssessments: 1, incorrectAssessments: 0 })
data = data.assessActiveSessionEntry(0, 'incorrect', now).assessActiveSessionEntry(0, 'correct', now)
assert.deepEqual(record(data).learningStatistics, { cardShows: 1, correctAssessments: 1, incorrectAssessments: 0 })
const ended = data.endActiveSession(now)
assert.equal(record(ended).wordState, 'known')
assert.equal(record(ended).learningScore, 4)
assert.deepEqual(ended.sessions[0]!.toData().entries[0]!.multipleChoice, question(data))
assert.throws(() => ended.submitActiveMultipleChoice(0, 0, now))
assert.throws(() => ended.sessions[0]!.answerMultipleChoice(0, 0, now), /ended/)

for (const type of ['knowledge-check', 'learning', 'repetition', 'balanced-daily'] as const) {
  data = start(type).showActiveSessionEntry(0, now).prepareActiveMultipleChoice(0, item, pool)
  data = data.submitActiveMultipleChoice(0, undefined, now)
  assert.throws(() => data.assessActiveSessionEntry(0, type === 'knowledge-check' ? 'known' : 'correct', now), /skipped/)
  assert.equal(record(data).learningStatistics.incorrectAssessments, type === 'knowledge-check' ? 0 : 1)
  if (type === 'knowledge-check') {
    assert.equal(data.activeSession!.isComplete, false)
    data = data.assessActiveSessionEntry(0, 'learning', now)
  }
  assert.equal(record(data.endActiveSession(now)).wordState, 'learning')
}
data = start().showActiveSessionEntry(0, now).prepareActiveMultipleChoice(0, item, [item, synonym])
assert.equal(question(data).options.length, 1)
data = data.submitActiveMultipleChoice(0, undefined, now)
assert.equal(record(data).learningStatistics.incorrectAssessments, 0)
assert.equal(data.activeSession!.isComplete, false)
data = data.assessActiveSessionEntry(0, 'correct', now)
assert.equal(record(data.endActiveSession(now)).wordState, 'learning', 'A self-assessed fallback cannot complete the missing choice exercise')
data = start('learning', 'learning', true).showActiveSessionCandidate(item.id, now).prepareActiveMultipleChoice(0, item, pool)
data = data.submitActiveMultipleChoice(0, question(data).correctOptionIndex, now).selectNextActiveSessionCandidatePage([], now)
assert.equal(data.activeSession, undefined)
assert.equal(record(data).wordState, 'known')

const directory = 'src/default-vocabulary-set/vocabulary-items'
const corpus: VocabularyItemData[] = readdirSync(directory).flatMap(file => JSON.parse(readFileSync(`${directory}/${file}`, 'utf8')))
const began = performance.now()
for (const count of [2, 4, 10]) for (const side of ['de', 'ru'] as const) for (const target of [corpus[0]!, corpus[2000]!, corpus.at(-1)!]) {
  const question = createMultipleChoiceQuestion(target, corpus, side, count)
  assert.equal(question.options.length, count, `${getGermanHeadword(target)} has ${count} safe choices`)
  assert.equal(new Set(question.options).size, count)
  assert.equal(question.options.filter(option => option === question.options[question.correctOptionIndex]).length, 1)
}
console.log(`PASS: both directions, 2/4/10 options, synonyms/aliases/topics, safe fallback, immutable snapshots, resume/history, replacement statistics, all Session types and deferred outcomes; 18 real-corpus questions in ${Math.round(performance.now() - began)} ms`)
