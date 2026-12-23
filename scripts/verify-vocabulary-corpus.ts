import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { allCefrLevels, allWordTypes } from '../src/domain/constants'
import { categoryId, defaultCategories } from '../src/domain/categories'
import { VocabularyItem, VocabularyLearningRecord, ResolvedVocabularyItem, DefaultVocabularySet, getGermanHeadword, getWordType } from '../src/domain/vocabulary'
import type { VocabularyItemData } from '../src/domain/vocabulary'
import { vocabularyItemId } from '../src/domain/identifiers'
import { LearningData } from '../src/domain/learning-data'
import { SessionSettings } from '../src/domain/session'
import { selectSessionVocabularyItemIds } from '../src/app/select-session-vocabulary-item-ids'

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const directory = 'src/default-vocabulary-set'
const items: VocabularyItemData[] = readdirSync(`${directory}/vocabulary-items`).flatMap(file => read(`${directory}/vocabulary-items/${file}`))
const byId = new Map(items.map(item => [item.id, item]))
// Fingerprint released IDs and headwords independently of the generated indexes.
const released = items.filter(item => item.id <= 11363).sort((a, b) => a.id - b.id)
const identities = released.map(item => [item.id, getGermanHeadword(item)])
assert.equal(createHash('sha256').update(JSON.stringify(identities)).digest('hex'),
  '15edce7e1561a02061454adeb14aea86cdc82af9796e3072eab3f1e96ad5194b', 'Released vocabulary identities changed')
assert.equal(byId.size, items.length)
for (const item of items) {
  const copied = VocabularyItem.fromData(item).toData()
  assert.equal(getGermanHeadword(copied), getGermanHeadword(item))
  assert(allWordTypes.includes(getWordType(copied)))
  assert(allCefrLevels.includes(copied.level))
}
const indexed = new Set<number>()
for (const range of read(`${directory}/index.json`).ranges) for (let id = range.firstVocabularyItemId; id <= range.lastVocabularyItemId; id++) {
  const item = byId.get(vocabularyItemId(id))!
  assert(item && item.level === range.level && getWordType(item) === range.wordType)
  assert(!indexed.has(id)); indexed.add(id)
}
assert.equal(indexed.size, items.length)
assert.equal(defaultCategories.length, 15)
const record = VocabularyLearningRecord.fromData({ vocabularyItemId: vocabularyItemId(1), wordState: 'learning', learningScore: 3, isFavourite: true, learningStatistics: { cardShows: 9, correctAssessments: 6, incorrectAssessments: 2 }, germanText: { wordType: 'adjective', positive: 'ACHT persönlich' }, translations: ['личный перевод'], excludedCategoryIds: [categoryId(15)], addedCategoryIds: [categoryId(3)] })
const resolved = ResolvedVocabularyItem.fromVocabularyItem(VocabularyItem.fromData(byId.get(vocabularyItemId(1))!), record).toData()
assert.equal(getWordType(resolved), 'numeral')
assert.equal(getGermanHeadword(resolved), 'ACHT persönlich')
assert.deepEqual(resolved.translations, ['личный перевод'])
assert.deepEqual(resolved.categoryIds, [3])
assert.equal(resolved.learningScore, 3)
assert.equal(resolved.wordState, 'learning')
assert.equal(resolved.learningStatistics.cardShows, 9)
const good = items.find(item => getGermanHeadword(item) === 'gut')!
const personal = VocabularyLearningRecord.createNew(good.id).withGermanText({ wordType: 'adjective', positive: 'anderes Wort' })
assert.equal((ResolvedVocabularyItem.fromVocabularyItem(VocabularyItem.fromData(good), personal).toData() as { comparative?: string }).comparative, undefined)
const source = items.find(item => item.senses?.length)!
const model = VocabularyItem.fromData(source), copy = model.toData()
copy.senses![0].grammarNotes.push('MUTATED')
assert(!model.toData().senses![0].grammarNotes.includes('MUTATED'))
const set = DefaultVocabularySet.fromItems(items.map(VocabularyItem.fromData))
const settings = { ...SessionSettings.createDefault().toData(), cefrLevels: ['C2'] as const, wordTypes: ['expression'] as const }
const phrase = VocabularyItem.fromData({ id: vocabularyItemId(-1), level: 'C2', wordType: 'expression', headword: 'in der Regel', translations: ['как правило'] })
const selected = selectSessionVocabularyItemIds(LearningData.createEmpty().withUserAddedVocabularyItem(phrase), set, 'knowledge-check', { ...settings, cefrLevels: [...settings.cefrLevels], wordTypes: [...settings.wordTypes] })
assert(selected.includes(phrase.id))
assert(selected.every(id => id === phrase.id || (byId.get(id)!.level === 'C2' && getWordType(byId.get(id)!) === 'expression')))
console.log(`PASS: ${items.length} records and every index range; stable legacy identities, numeral text migration, personal progress/categories, deep copies and C2/expression Session filtering`)
