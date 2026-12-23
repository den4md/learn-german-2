import assert from 'node:assert/strict'
import { balancedQuotas, defaultBalancedMix, selectBalancedVocabulary } from '../src/domain/balanced-selection'
import { selectSessionVocabularyItemIds } from '../src/app/select-session-vocabulary-item-ids'
import { categoryId } from '../src/domain/categories'
import { sessionTypes, wordStates } from '../src/domain/constants'
import { requiredExercisePasses } from '../src/domain/exercise-coverage'
import type { WordState } from '../src/domain/constants'
import { LearningData } from '../src/domain/learning-data'
import { Session, SessionSettings } from '../src/domain/session'
import { DefaultVocabularySet, VocabularyItem, VocabularyLearningRecord } from '../src/domain/vocabulary'
import { sessionId, vocabularyItemId } from '../src/domain/identifiers'

assert.deepEqual(balancedQuotas({ new: 100, learning: 100, known: 100 }, defaultBalancedMix, 10), { new: 2, learning: 6, known: 2 })
assert.deepEqual(balancedQuotas({ new: 1, learning: 100, known: 100 }, defaultBalancedMix, 10), { new: 1, learning: 7, known: 2 })
assert.deepEqual(balancedQuotas({ new: 100, learning: 0, known: 100 }, defaultBalancedMix, 10), { new: 5, learning: 0, known: 5 })
assert.deepEqual(balancedQuotas({ new: 1, learning: 0, known: 100 }, { new: 1, learning: 1, known: 0 }, 10), { new: 1, learning: 0, known: 0 })
assert.throws(() => balancedQuotas({ new: 5, learning: 5, known: 5 }, { new: 0, learning: 0, known: 0 }, 10))
let seed = 77
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const items = Array.from({ length: 90 }, (_, index) => ({ id: vocabularyItemId(index + 1), level: 'A1' as const, positive: `word${index}`, translations: ['слово'], wordState: (index < 30 ? 'new' : index < 60 ? 'learning' : 'known') as WordState, learningScore: 0, learningStatistics: { cardShows: 0, correctAssessments: 0, incorrectAssessments: 0 }, isFavourite: false }))
const selected = selectBalancedVocabulary(items, defaultBalancedMix, 10, random)
assert.equal(selected.length, 90); assert.equal(new Set(selected).size, 90)
const stateById = new Map(items.map(item => [item.id, item.wordState]))
const counts = (ids: typeof selected) => Object.fromEntries(['new','learning','known'].map(state => [state, ids.filter(id => stateById.get(id) === state).length]))
assert.deepEqual(counts(selected.slice(0, 10)), { new: 2, learning: 6, known: 2 })
assert.deepEqual(counts(selected.slice(10, 20)), { new: 2, learning: 6, known: 2 })
let lowerScoreFirst = 0
for (let attempt = 0; attempt < 2000; attempt++) {
  const order = selectBalancedVocabulary([{ ...items[0]!, wordState: 'learning', learningScore: 0 }, { ...items[1]!, wordState: 'learning', learningScore: 9 }], { new: 0, learning: 100, known: 0 }, 1, random)
  if (order[0] === items[0]!.id) lowerScoreFirst++
}
assert(lowerScoreFirst > 1750 && lowerScoreFirst < 1900, `Weighted probability: ${lowerScoreFirst}/2000; expected ~90.9%`)
const now = '2026-10-28T12:00:00.000Z'
let data = LearningData.createEmpty()
for (const [index, state] of [wordStates.new, wordStates.learning, wordStates.known].entries()) {
  const id = vocabularyItemId(-index - 1)
  data = data.withUserAddedVocabularyItem(VocabularyItem.fromData({ id, level: 'A1', nominative: 'das Haus', translations: ['дом'] }))
    .withVocabularyLearningRecord(VocabularyLearningRecord.fromData({ ...VocabularyLearningRecord.createNew(id).toData(), wordState: state, learningScore: state === 'learning' ? 3 : 0, successfulExercises: state === 'learning' ? requiredExercisePasses.filter(pass => pass !== 'typing-german:ru') : [] }))
}
const settings = SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), itemLimit: 3, exerciseMode: 'typing-german', balancedMix: defaultBalancedMix })
const pool = selectSessionVocabularyItemIds(data, DefaultVocabularySet.fromItems([]), sessionTypes.balancedDaily, settings.toData(), { random })
assert.equal(pool.length, 3)
assert.equal(selectSessionVocabularyItemIds(data, DefaultVocabularySet.fromItems([]), sessionTypes.balancedDaily, settings.toData(), { excludedVocabularyItemIds: [vocabularyItemId(-1)], random }).length, 2)
data = data.startSession(Session.start(sessionId('balanced'), sessionTypes.balancedDaily, settings, [vocabularyItemId(-1), vocabularyItemId(-2), vocabularyItemId(-3)], now))
for (let index = 0; index < 3; index++) {
  data = data.showActiveSessionEntry(index, now).submitActiveTypedAnswer(index, index === 2 ? 'wrong' : 'das Haus', data.userAddedVocabularyItems[index]!.toData(), now)
  if (index === 0) { assert.equal(data.activeSession!.entryAt(0).isCompleted, false); data = data.assessActiveSessionEntry(0, wordStates.learning, now) }
}
assert.equal(data.vocabularyLearningRecords.find(record => record.vocabularyItemId === -2)!.learningScore, 3)
data = LearningData.fromData(JSON.parse(JSON.stringify(data.toData())))
data = data.completeActiveSession(now)
assert.equal(data.sessions[0]!.type, sessionTypes.balancedDaily)
assert.equal(data.vocabularyLearningRecords.find(record => record.vocabularyItemId === -1)!.wordState, wordStates.learning)
assert.equal(data.vocabularyLearningRecords.find(record => record.vocabularyItemId === -2)!.wordState, wordStates.known)
assert.equal(data.vocabularyLearningRecords.find(record => record.vocabularyItemId === -3)!.wordState, wordStates.learning)
assert.equal(data.sessions[0]!.entryAt(2).transition!.beforeWordState, wordStates.known)
// Unlimited pages reselect only after excluding presented IDs, so their quotas
// do not get skewed by filtering already selected words after sampling.
let unlimited = LearningData.createEmpty()
const defaultSet = DefaultVocabularySet.fromItems(items.map(item => VocabularyItem.fromData(item)))
for (const item of items) unlimited = unlimited.withVocabularyLearningRecord(VocabularyLearningRecord.fromData({ ...VocabularyLearningRecord.createNew(item.id).toData(), wordState: item.wordState }))
const unlimitedSettings = SessionSettings.fromData({ ...settings.toData(), itemLimit: undefined, exerciseMode: 'flashcards' })
// Sorted selection must consume quotas in order, not sort a random sample.
const ordered = selectSessionVocabularyItemIds(unlimited, defaultSet, sessionTypes.balancedDaily, unlimitedSettings.toData(), { random: () => { throw Error('Random selection in ordered mix') } })
assert.deepEqual(ordered.slice(0, 10), [1, 2, 31, 32, 33, 34, 35, 36, 61, 62])
assert.equal(ordered.length, 90)
const descending = selectSessionVocabularyItemIds(unlimited, defaultSet, sessionTypes.balancedDaily, {
  ...unlimitedSettings.toData(), orderingSources: [{ source: 'vocabulary-item', direction: 'descending' }],
})
assert.deepEqual(descending.slice(0, 10), [10, 90, 89, 9, 60, 59, 58, 57, 56, 55])
const all = selectSessionVocabularyItemIds(unlimited, defaultSet, sessionTypes.balancedDaily, unlimitedSettings.toData(), { random })
unlimited = unlimited.startSession(Session.start(sessionId('balanced-unlimited'), sessionTypes.balancedDaily, unlimitedSettings, all, now))
for (const id of [...unlimited.activeSession!.candidateVocabularyItemIds]) {
  unlimited = unlimited.showActiveSessionCandidate(id, now)
  const index = unlimited.activeSession!.entries.length - 1
  unlimited = unlimited.revealActiveSessionEntry(index, now).assessActiveSessionEntry(index, stateById.get(id) === 'new' ? wordStates.learning : 'correct', now)
}
const presented = unlimited.activeSession!.entries.map(entry => entry.vocabularyItemId)
const next = selectSessionVocabularyItemIds(unlimited, defaultSet, sessionTypes.balancedDaily, unlimitedSettings.toData(), { excludedVocabularyItemIds: presented, random })
assert.deepEqual(counts(next.slice(0, 10)), { new: 2, learning: 6, known: 2 })
assert(next.every(id => !presented.includes(id)))
unlimited = unlimited.selectNextActiveSessionCandidatePage(next, now)
assert.equal(unlimited.activeSession!.toData().totalItemCount, 90)
assert.equal(unlimited.activeSession!.candidateVocabularyItemIds.length, 10)
// Only a successful start replaces the corresponding preset. Category deletion
// must not rewrite the filters recorded in an existing Session.
assert.equal(LearningData.createEmpty().preferences.lastSessionType, sessionTypes.balancedDaily)
const category = categoryId(2)
const custom = SessionSettings.fromData({ ...settings.toData(), categoryIds: [category], balancedMix: undefined })
data = data.startSession(Session.start(sessionId('second'), sessionTypes.learning, custom, [vocabularyItemId(-1)], now))
const reloaded = LearningData.fromData(JSON.parse(JSON.stringify(data.toData())))
assert.equal(reloaded.preferences.lastSessionType, sessionTypes.learning)
assert.deepEqual(reloaded.preferences.sessionPresets[sessionTypes.balancedDaily], data.preferences.sessionPresets[sessionTypes.balancedDaily])
assert.deepEqual(reloaded.preferences.sessionPresets.learning, custom.toData())
const deleted = reloaded.withoutCategory(category)
assert.deepEqual(deleted.preferences.sessionPresets.learning!.categoryIds, [])
assert.deepEqual(deleted.activeSession!.toData().settings.categoryIds, [category])
assert.deepEqual(reloaded.preferences.sessionPresets.learning!.categoryIds, [category])
console.log('PASS: exact/capacity-aware quotas, disabled groups, weighted sampling (seeded), unique pages, exclusions, per-entry mixed typed assessment, persistence and deferred outcomes')
