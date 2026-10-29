import assert from 'node:assert/strict'
import { categoryId, categoryLabel, categoryNameConflicts, defaultCategories, effectiveCategoryIds, matchesCategoryFilter, normalizeCategoryIds, resolveCategories, validateCategoryNames, withCategoryNames } from '../src/domain/categories'
import type { CategoryData } from '../src/domain/categories'
import { LearningData } from '../src/domain/learning-data'
import { sessionTypes, recallSelfAssessments, wordStates } from '../src/domain/constants'
import { dataDocumentSchemaVersion, normalizeDataDocument } from '../src/domain/data-document'
import { documentId, sessionId, vocabularyItemId } from '../src/domain/identifiers'
import { Session, SessionSettings } from '../src/domain/session'
import { DefaultVocabularySet, ResolvedVocabularyItem, VocabularyItem } from '../src/domain/vocabulary'
import { selectSessionVocabularyItemIds } from '../src/app/select-session-vocabulary-item-ids'
import { applyVocabularyResultFilters, vocabularyResultStateFromSearch, vocabularySearchFromResultState } from '../src/views/vocabulary-view'

const defaults: CategoryData[] = [
  { id: categoryId(1), names: { de: 'Lebensmittel', en: 'Food', ru: 'Еда' } },
  { id: categoryId(2), names: { de: 'Zahlen', en: 'Numbers', ru: 'Числа' } },
  { id: categoryId(3), names: { de: 'Büro', en: 'Office', ru: 'Офис' } },
]
assert.equal(defaultCategories.length, 16, 'The released corpus supplies stable built-in topics')
for (const value of [0, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => categoryId(value))
assert.deepEqual(normalizeCategoryIds([0, 1, -7, 1, 0.3, Infinity]), [1, -7])
assert.equal(categoryLabel({ id: categoryId(4), names: { de: 'Haus' } }, 'ru'), 'Haus')
assert.deepEqual(validateCategoryNames({ de: '  lebensmittel  ' }, defaults), { de: 'duplicate' })
assert.equal(validateCategoryNames({ de: 'Neues Thema', en: '  FOOD ' }, defaults).en, 'duplicate')
assert.equal(validateCategoryNames({ de: 'Office' }, defaults).en, 'duplicate', 'German fallback participates in English uniqueness')
assert.equal(validateCategoryNames({ de: '   ' }, defaults).de, 'required')
assert.deepEqual(validateCategoryNames({ de: '   Neuer    Name ', en: 'Neuer Name', ru: 'Neuer Name' }, defaults), {}, 'One category may repeat its own name')

let catalog = withCategoryNames(undefined, { ...defaults[0]!.names, ru: 'Продукты' }, categoryId(1), defaults)
assert.deepEqual(catalog.builtinNameOverrides, [{ id: 1, names: { ru: 'Продукты' } }])
const updatedDefaults = defaults.map((item) => item.id === 1 ? { ...item, names: { de: 'Essen', en: 'Meals', ru: 'Пища' } } : item)
assert.deepEqual(resolveCategories(catalog, updatedDefaults)[0]!.names, { de: 'Essen', en: 'Meals', ru: 'Продукты' })
catalog = withCategoryNames(catalog, updatedDefaults[0]!.names, categoryId(1), updatedDefaults)
assert.deepEqual(catalog.builtinNameOverrides[0]!.names, {}, 'Reset inherits future values')
catalog = withCategoryNames(catalog, { de: 'Freizeit' }, undefined, defaults)
const conflictDefaults = [...defaults, { id: categoryId(4), names: { de: ' FREIZEIT ' } }]
const conflicted = resolveCategories(catalog, conflictDefaults)
assert.equal(conflicted.length, 5)
assert.deepEqual(categoryNameConflicts(conflicted, categoryId(-1)), ['de', 'en', 'ru'])
assert.doesNotThrow(() => withCategoryNames(catalog, { de: 'Freizeit', ru: 'Досуг' }, categoryId(-1), conflictDefaults))
assert.throws(() => withCategoryNames(catalog, { de: 'Büro' }, undefined, defaults))
assert.deepEqual(effectiveCategoryIds([categoryId(1), categoryId(99)], [categoryId(2)], [categoryId(1)], defaults), [2])
assert.deepEqual(resolveCategories({ ...catalog, deletedCategoryIds: [categoryId(1)] }, defaults).map((item) => item.id), [2, 3, -1])

let data = LearningData.createEmpty().withCategoryNames({ de: 'Lebensmittel' }).withCategoryNames({ de: 'Zahlen' }).withCategoryNames({ de: 'Büro' })
const [food, numbers, office] = data.categories.filter((item) => item.id < 0).map((item) => item.id)
const source = VocabularyItem.fromData({ id: vocabularyItemId(1), level: 'A1', positive: 'eins', translations: ['один'], categoryIds: [numbers!] })
const resolve = (value: LearningData, item = source) => ResolvedVocabularyItem.fromVocabularyItem(item, value.vocabularyLearningRecords.find((record) => record.vocabularyItemId === item.id), value.categories).toData()
const refresh = (value: LearningData) => LearningData.fromData(JSON.parse(JSON.stringify(value.toData())))
const before = data.toData()
data = data.withCategoryAssignments([source.toData()], [numbers!], true)
assert.deepEqual(data.toData(), before, 'Inherited membership is not pinned')
data = data.withCategoryAssignments([source.toData()], [numbers!], false)
assert.deepEqual(resolve(data).categoryIds, [])
assert.deepEqual(data.toData().vocabularyLearningRecords[0]!.excludedCategoryIds, [numbers])
data = data.withCategoryAssignments([source.toData()], [numbers!], true)
assert.deepEqual(data.toData().vocabularyLearningRecords[0]!.addedCategoryIds, [])
assert.deepEqual(data.toData().vocabularyLearningRecords[0]!.excludedCategoryIds, [])
data = data.withVocabularyItemFavouriteStatus(source.id, true).withManualWordState(source.id, 'Learning')
const progressBefore = data.toData().vocabularyLearningRecords[0]!
data = refresh(data.withCategoryAssignments([source.toData()], [food!, office!], true))
const record = data.toData().vocabularyLearningRecords[0]!
for (const field of ['wordState', 'learningScore', 'learningStatistics', 'lastUpdatedAt', 'isFavourite'] as const) assert.deepEqual(record[field], progressBefore[field], field)
const unchanged = data.toData()
assert.deepEqual(data.withCategoryAssignments([source.toData()], [food!, office!], true).toData(), unchanged, 'Idempotent bulk add')
data = data.withCategoryAssignments([source.toData()], [food!], false)
assert.deepEqual(new Set(resolve(data).categoryIds), new Set([numbers, office]), 'Removing one keeps unrelated assignments')
const futureSource = VocabularyItem.fromData({ ...source.toData(), categoryIds: [numbers!, office!] })
assert.deepEqual(data.withCategoryAssignments([futureSource.toData()], [office!], true).toData().vocabularyLearningRecords[0]!.addedCategoryIds, [office], 'Existing deliberate addition survives future defaults')
const allBeforeCreate = data.toData()
const created = data.createCategoryAndAssign({ de: 'Freizeit' }, [source.toData()])
assert.equal(data.toData().categoryCatalog!.userCategories.length, allBeforeCreate.categoryCatalog!.userCategories.length, 'Immutable input')
assert.ok(resolve(created).categoryIds!.includes(categoryId(-4)))
const afterDelete = created.withoutCategory(categoryId(-4)).withCategoryNames({ de: 'Sport' })
assert.equal(afterDelete.categories.at(-1)!.id, -5, 'Deleted IDs are never reused')
assert.equal(afterDelete.toData().vocabularyLearningRecords[0]!.addedCategoryIds!.includes(categoryId(-4)), false)

const unknownId = categoryId(987)
const document = normalizeDataDocument({ schemaVersion: dataDocumentSchemaVersion, documentId: documentId('categories-test'), updatedAt: '2026-10-28T12:00:00Z', learningData: { ...data.toData(), vocabularyLearningRecords: [{ ...record, addedCategoryIds: [unknownId] }], userAddedVocabularyItems: [{ ...source.toData(), id: vocabularyItemId(-1), categoryIds: [unknownId] }] } })
assert.equal(document.schemaVersion, 1)
assert.deepEqual(document.learningData.vocabularyLearningRecords[0]!.addedCategoryIds, [unknownId])
assert.deepEqual(document.learningData.userAddedVocabularyItems[0]!.categoryIds, [unknownId])
const reserved = LearningData.fromData({ ...data.toData(), vocabularyLearningRecords: [{ ...record, addedCategoryIds: [categoryId(-42)] }] }).withCategoryNames({ de: 'Sport' })
assert.equal(reserved.categories.at(-1)!.id, -43, 'An unknown negative reference cannot be hijacked by a new category')
const legacy = LearningData.createEmpty().toData()
delete legacy.categoryCatalog
assert.deepEqual(LearningData.fromData(legacy).categories, defaultCategories)

for (const filter of [{}, { categoryIds: [] }]) assert.ok(matchesCategoryFilter([], filter))
assert.ok(!matchesCategoryFilter([], { categoryIds: [food!, numbers!, office!] }), 'All named categories still exclude Uncategorized')
assert.ok(matchesCategoryFilter([], { uncategorized: true }))
assert.ok(matchesCategoryFilter([office!], { uncategorized: true, categoryIds: [office!] }))
assert.ok(!matchesCategoryFilter([food!], { categoryIds: [unknownId] }))
const route = vocabularyResultStateFromSearch('?category=987&category=-2&category=0&category=oops&uncategorized=true&q=eins&page=3')
assert.deepEqual(route.categoryIds, [987, -2])
assert.deepEqual(vocabularyResultStateFromSearch(vocabularySearchFromResultState(route)), route)
assert.equal(applyVocabularyResultFilters([resolve(data)], { ...route, categoryIds: [unknownId], uncategorized: false }).length, 0)

const now = '2026-10-28T12:00:00Z'
const words = DefaultVocabularySet.fromItems(Array.from({ length: 12 }, (_, index) => VocabularyItem.fromData({ id: vocabularyItemId(index + 1), level: 'A1', positive: `Wort${index}`, translations: ['слово'], categoryIds: [food!] })))
for (const [type, state] of [[sessionTypes.knowledgeCheck, wordStates.new], [sessionTypes.learning, wordStates.learning], [sessionTypes.repetition, wordStates.known]] as const) {
  let value = data
  for (const word of words.loadedItems) value = value.withManualWordState(word.id, state)
  const settings = SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), categoryIds: [food!] })
  const eligible = selectSessionVocabularyItemIds(value, words, type, settings.toData())
  assert.equal(eligible.length, 12)
  let active = value.startSession(Session.start(sessionId(`unlimited-${type}`), type, settings, eligible, now))
  const candidates = active.activeSession!.candidateVocabularyItemIds
  active = refresh(active.withoutCategory(food!))
  assert.deepEqual(active.activeSession!.candidateVocabularyItemIds, candidates, 'Current page retained after deletion')
  assert.deepEqual(selectSessionVocabularyItemIds(active, words, type, settings.toData()), [])
  for (const [index, id] of candidates.entries()) {
    active = active.showActiveSessionCandidate(id, now).revealActiveSessionEntry(index, now).manuallySetActiveSessionEntryWordState(index, state, now)
  }
  active = active.selectNextActiveSessionCandidatePage([], now)
  assert.equal(active.activeSession, undefined)
  assert.equal(active.sessions[0]!.entries.length, 10)
  const limitedSettings = SessionSettings.fromData({ ...settings.toData(), itemLimit: 3 })
  const limited = value.startSession(Session.start(sessionId(`limited-${type}`), type, limitedSettings, eligible, now))
  assert.deepEqual(limited.withoutCategory(food!).activeSession!.entries.map((entry) => entry.vocabularyItemId), limited.activeSession!.entries.map((entry) => entry.vocabularyItemId))
}
let finishing = data.startSession(Session.start(sessionId('preserve-categories'), sessionTypes.learning, SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), itemLimit: 1 }), [source.id], now))
finishing = finishing.showActiveSessionEntry(0, now).revealActiveSessionEntry(0, now).assessActiveSessionEntry(0, recallSelfAssessments.correct, now).withCategoryAssignments([source.toData()], [food!], true).endActiveSession(now)
assert.ok(resolve(finishing).categoryIds!.includes(food!), 'Session end preserves category edits')
const historyWithUnknownCategory = { ...finishing.sessions[0]!.toData(), settings: { ...finishing.sessions[0]!.toData().settings, categoryIds: [categoryId(-60)] } }
assert.equal(LearningData.fromData({ ...finishing.toData(), sessions: [historyWithUnknownCategory] }).withCategoryNames({ de: 'Sport' }).categories.at(-1)!.id, -61)
console.log('Category verification passed: IDs, names/fallbacks/conflicts, sparse overrides, assignment deltas, no pins, deletion, atomic domain updates, legacy/unknown data, URL filters, all Session types, Limited/Unlimited selections, and progress isolation.')
