import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { orderingDirections, orderingSources, sessionTypes, vocabularyOrigins, wordStates } from '../src/domain/constants'
import type { InterfaceLanguage } from '../src/domain/constants'
import { sessionId, vocabularyItemId } from '../src/domain/identifiers'
import { LearningData } from '../src/domain/learning-data'
import { Session, SessionSettings } from '../src/domain/session'
import { DefaultVocabularySet, getGermanHeadword, resolveVocabularyItems, VocabularyItem } from '../src/domain/vocabulary'
import type { VocabularyItemData } from '../src/domain/vocabulary'
import { compareVocabularyItems } from '../src/domain/vocabulary-sorting'
import { getVocabularyOrigin, matchesVocabularyOrigin, normalizeVocabularyOrigins } from '../src/domain/vocabulary-origin'
import { selectSessionVocabularyItemIds } from '../src/app/select-session-vocabulary-item-ids'
import { applyVocabularyResultFilters, vocabularyResultStateFromSearch, vocabularySearchFromResultState } from '../src/views/vocabulary-view'
import { InterfaceLanguageProvider } from '../src/i18n/interface-language-context'
import { VocabularyOriginBadge } from '../src/components/vocabulary-origin-badge'

const noun = (id: number, text: string): VocabularyItemData => ({ id: vocabularyItemId(id), level: 'A1', nominative: text, gender: 'Neutral', plural: '-', translations: ['проверка'] })
const defaults = DefaultVocabularySet.fromItems([noun(1, 'die Arbeit'), noun(2, 'das Brot'), noun(3, 'der Zug')].map(VocabularyItem.fromData))
let data = LearningData.createEmpty()
for (const item of [noun(-1, 'eine Aufgabe'), noun(-2, 'ein Haus'), noun(-3, 'der Apfel')]) data = data.withUserAddedVocabularyItem(VocabularyItem.fromData(item))
const resolve = (value = data) => resolveVocabularyItems(defaults, value.userAddedVocabularyItems, value.vocabularyLearningRecords).map((item) => item.toData())
const germanOrder = [{ source: orderingSources.vocabularyItem, direction: orderingDirections.ascending }]
const originOrder = (direction: 'ascending' | 'descending') => [{ source: orderingSources.vocabularyOrigin, direction }, ...germanOrder]
const sort = (items: VocabularyItemData[], descending = false) => resolveVocabularyItems(DefaultVocabularySet.fromItems(items.map(VocabularyItem.fromData)), [], []).map((item) => item.toData()).sort((a, b) => compareVocabularyItems(a, b, [{ ...germanOrder[0]!, direction: descending ? orderingDirections.descending : orderingDirections.ascending }])).map(getGermanHeadword)

assert.deepEqual(sort(defaults.loadedItems.map((item) => item.toData())), ['die Arbeit', 'das Brot', 'der Zug'])
assert.deepEqual(sort(defaults.loadedItems.map((item) => item.toData()), true), ['der Zug', 'das Brot', 'die Arbeit'])
assert.deepEqual(sort([noun(2, 'ein Brot'), noun(1, 'eine Arbeit'), noun(3, ' DER\u00a0Apfel ')]), [' DER\u00a0Apfel ', 'eine Arbeit', 'ein Brot'])
assert.deepEqual(sort([noun(1, 'die'), noun(2, 'Apfel'), noun(3, 'Derivat')]), ['Apfel', 'Derivat', 'die'], 'Only a separate initial article is skipped')
assert.deepEqual(sort([{ id: vocabularyItemId(1), level: 'A1', positive: 'der gleiche', translations: [] }, { id: vocabularyItemId(2), level: 'A1', positive: 'einfach', translations: [] }]), ['der gleiche', 'einfach'], 'Only nouns lose their article in sorting')
assert.deepEqual(sort([{ id: vocabularyItemId(1), level: 'A1', infinitive: 'sich ärgern', helper_verb: 'haben', conjugation_type: 'Regular', present: '', preterite: '', perfect: '', translations: [] }, { id: vocabularyItemId(2), level: 'A1', positive: 'fragen', translations: [] }]), ['fragen', 'sich ärgern'], 'Reflexive text stays part of the sort key')
assert.equal(getGermanHeadword(defaults.loadedItems[0]!.toData()), 'die Arbeit', 'Display and pronunciation retain the article')

assert.equal(getVocabularyOrigin(vocabularyItemId(-1)), vocabularyOrigins.userAdded)
assert.equal(getVocabularyOrigin(vocabularyItemId(1)), vocabularyOrigins.default)
assert.deepEqual(normalizeVocabularyOrigins(['user-added', 'unknown', 'default', 'user-added']), ['default', 'user-added'])
for (const id of [vocabularyItemId(-1), vocabularyItemId(1)]) {
  assert.ok(matchesVocabularyOrigin(id))
  assert.ok(matchesVocabularyOrigin(id, []))
  assert.ok(matchesVocabularyOrigin(id, ['default', 'user-added']))
}
assert.ok(!matchesVocabularyOrigin(vocabularyItemId(1), ['user-added']))
assert.deepEqual(resolve().sort((a, b) => compareVocabularyItems(a, b, originOrder('ascending'))).map((item) => item.id), [1, 2, 3, -3, -1, -2])
assert.deepEqual(resolve().sort((a, b) => compareVocabularyItems(a, b, originOrder('descending'))).map((item) => item.id), [-3, -1, -2, 1, 2, 3])

const route = vocabularyResultStateFromSearch('?origin=user-added&origin=user-added&origin=unknown&q=проверка&order=vocabulary-origin:descending&page=2')
assert.deepEqual(route.vocabularyOrigins, ['user-added'])
assert.deepEqual(vocabularyResultStateFromSearch(vocabularySearchFromResultState(route)), route)
assert.deepEqual(applyVocabularyResultFilters(resolve(), { ...route, query: '' }).map((item) => item.id), [-3, -2, -1], 'Origin sorting can combine with the usual ID tie-break')
assert.equal(applyVocabularyResultFilters(resolve(), { ...route, query: 'Brot' }).length, 0, 'Origin and search intersect')
assert.equal(applyVocabularyResultFilters(resolve(), { ...route, vocabularyOrigins: ['default', 'user-added'], query: '' }).length, 6)
assert.equal(applyVocabularyResultFilters(resolve(), vocabularyResultStateFromSearch('')).length, 6)

const now = '2026-10-28T18:00:00Z'
for (const [type, state] of [[sessionTypes.knowledgeCheck, wordStates.new], [sessionTypes.learning, wordStates.learning], [sessionTypes.repetition, wordStates.known]] as const) {
  let value = data
  for (const item of resolve()) value = value.withManualWordState(item.id, state)
  const settings = { ...SessionSettings.createDefault().toData(), orderingSources: germanOrder }
  assert.deepEqual(selectSessionVocabularyItemIds(value, defaults, type, { ...settings, vocabularyOrigins: ['default'] }), [1, 2, 3])
  assert.deepEqual(selectSessionVocabularyItemIds(value, defaults, type, { ...settings, vocabularyOrigins: ['user-added'] }), [-3, -1, -2])
  assert.equal(selectSessionVocabularyItemIds(value, defaults, type, { ...settings, vocabularyOrigins: [] }).length, 6)
  const selected = Session.start(sessionId(type), type, SessionSettings.fromData({ ...settings, vocabularyOrigins: ['user-added'], itemLimit: 2 }), [vocabularyItemId(-2), vocabularyItemId(-1)], now)
  const loaded = LearningData.fromData(JSON.parse(JSON.stringify(value.startSession(selected).toData())))
  assert.deepEqual(loaded.activeSession!.toData().settings.vocabularyOrigins, ['user-added'])
  assert.deepEqual(loaded.activeSession!.entries.map((entry) => entry.vocabularyItemId), [-2, -1], 'An already selected page is not re-sorted on load')
}
data = data.withVocabularyItemGermanText(vocabularyItemId(1), { wordType: 'noun', nominative: 'die persönliche Änderung', gender: 'Female', plural: '-' })
assert.equal(applyVocabularyResultFilters(resolve(), vocabularyResultStateFromSearch('?origin=user-added')).length, 3, 'Edited built-in words stay built-in')
const oldSettings = SessionSettings.createDefault().toData()
delete oldSettings.vocabularyOrigins
oldSettings.orderingSources = oldSettings.orderingSources.filter((source) => source.source !== orderingSources.vocabularyOrigin)
const restoredSettings = SessionSettings.fromData(JSON.parse(JSON.stringify(oldSettings))).toData()
assert.deepEqual(restoredSettings.vocabularyOrigins, [])
assert.deepEqual(restoredSettings.orderingSources, oldSettings.orderingSources, 'Existing sorting priorities stay unchanged')

const badge = (id: number, language: InterfaceLanguage = 'en') => renderToStaticMarkup(<InterfaceLanguageProvider interfaceLanguage={language} setInterfaceLanguage={() => {}}><VocabularyOriginBadge vocabularyItemId={vocabularyItemId(id)} /></InterfaceLanguageProvider>)
assert.equal(badge(1), '')
assert.equal(badge(0), '', 'An unsaved draft has no personal-word badge')
for (const [language, label] of [['en', 'Added by me'], ['de', 'Von mir hinzugefügt'], ['ru', 'Добавлено мной']] as const) {
  assert.match(badge(-1, language), /role="img"/)
  assert.ok(badge(-1, language).includes(`aria-label="${label}"`))
}
console.log('Vocabulary origin verification passed: article-free noun sorting, unchanged headwords/reflexives, both source directions, URL/filter combinations, all three Session types, persistence, selected order, edited defaults, legacy settings and accessible localized badges.')
