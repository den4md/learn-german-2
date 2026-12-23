import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const directory = 'src/default-vocabulary-set'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const write = (file, data) => {
  const eol = existsSync(file) && readFileSync(file, 'utf8').includes('\r\n') ? '\r\n' : '\n'
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`.replace(/\n/g, eol))
}
const headword = (item) => item.nominative ?? item.positive ?? item.infinitive ?? item.headword
const type = (item) => 'nominative' in item ? 'noun' : 'positive' in item ? 'adjective' : 'infinitive' in item ? 'verb' : item.wordType
const categories = read(`${directory}/categories.json`)
const idMap = read(`${directory}/vocabulary-item-ids.json`)
const mappedIds = new Set(Object.values(idMap.vocabularyItemIds))
assert.equal(mappedIds.size, Object.keys(idMap.vocabularyItemIds).length, 'Duplicate mapped ID')
const original = []
const chunks = []
const itemsDirectory = path.join(directory, 'vocabulary-items')
for (const file of readdirSync(itemsDirectory).filter(file => file.endsWith('.json'))) {
  const items = read(path.join(itemsDirectory, file))
  assert(items.length > 0, 'Empty chunk ' + file)
  for (const [index, item] of items.entries()) {
    assert(mappedIds.has(item.id), 'Unmapped ID ' + item.id)
    assert.equal(file, Math.ceil(item.id / 1000) * 1000 + '.json', 'Wrong chunk for ID ' + item.id)
    if (index) assert(items[index - 1].id < item.id, 'Unsorted chunk ' + file)
    original.push(item)
  }
  chunks.push({ firstVocabularyItemId: items[0].id, lastVocabularyItemId: items.at(-1).id, path: './vocabulary-items/' + file })
}
assert.equal(original.length, mappedIds.size, 'Missing mapped items')
assert(Number.isSafeInteger(idMap.nextVocabularyItemId) && original.every(item => item.id < idMap.nextVocabularyItemId))
const ids = new Set(), keys = new Set(), duplicateHeadwords = new Map()
for (const item of original) {
  assert(Number.isSafeInteger(item.id) && item.id > 0 && !ids.has(item.id), `Invalid/duplicate ID ${item.id}`)
  ids.add(item.id)
  assert(['noun', 'adjective', 'verb', 'numeral', 'adverb', 'expression'].includes(type(item)), 'Unknown type for ID ' + item.id)
  const key = `${type(item)}:${headword(item)}`
  assert(!keys.has(key), `Duplicate same-type headword ${key}`)
  keys.add(key)
  assert(headword(item)?.trim() && item.translations.length && item.translations.every(t => typeof t === 'string' && t.trim()), `Empty text ${item.id}`)
  assert(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(item.level), `Invalid CEFR ${item.id}`)
  assert(item.categoryIds.every(id => categories.some(c => c.id === id)), `Unknown category ${item.id}`)
  if ('nominative' in item) {
    const gender = { der: 'Male', die: 'Female', das: 'Neutral' }[item.nominative.split(' ')[0]]
    assert(gender === item.gender || item.gender === 'Plural', `Article/gender conflict ${item.id}`)
  }
  if ('infinitive' in item) for (const field of ['present', 'preterite', 'perfect', 'helper_verb', 'conjugation_type']) assert(item[field]?.trim(), `Missing ${field} ${item.id}`)
  const duplicates = duplicateHeadwords.get(headword(item)) ?? []
  duplicateHeadwords.set(headword(item), [...duplicates, { id: item.id, type: type(item) }])
}

original.sort((a, b) => a.id - b.id)
chunks.sort((a, b) => a.firstVocabularyItemId - b.firstVocabularyItemId)
write(`${directory}/vocabulary-chunks.json`, { chunks })
const ranges = []
for (const item of original) {
  const previous = ranges.at(-1)
  if (previous && previous.wordType === type(item) && previous.level === item.level && previous.lastVocabularyItemId + 1 === item.id) previous.lastVocabularyItemId = item.id
  else ranges.push({ wordType: type(item), level: item.level, firstVocabularyItemId: item.id, lastVocabularyItemId: item.id })
}
write(`${directory}/index.json`, { ranges })
const counts = (field) => Object.fromEntries([...new Set(original.map(field))].sort().map(key => [key, original.filter(item => field(item) === key).length]))
mkdirSync('docs/vocabulary', { recursive: true })
write('docs/vocabulary/audit.json', {
  total: original.length, levels: counts(item => item.level), wordTypes: counts(type),
  categories: categories.map(c => ({ id: c.id, words: original.filter(item => item.categoryIds.includes(c.id)).length })),
  grammarCoverage: { comparisonForms: original.filter(item => item.comparative && item.superlative).length, constructions: original.filter(item => item.senses?.length).length, nounsWithoutRecordedPlural: original.filter(item => 'nominative' in item && !item.plural).length },
  repeatedHeadwordsAcrossTypes: [...duplicateHeadwords].filter(([, entries]) => entries.length > 1).map(([headword, entries]) => ({ headword, entries })),
})
console.log(`PASS: ${original.length} entries; ID map verified; schema, categories, duplicates and recorded grammar checked`)
