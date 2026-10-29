import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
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
const original = readdirSync(`${directory}/vocabulary-items`).filter(file => file.endsWith('.json')).flatMap(file => read(`${directory}/vocabulary-items/${file}`)).sort((a, b) => a.id - b.id)
const identityFile = 'data/vocabulary/legacy-identities.json'
// IDs and original headwords are a compatibility contract, not regenerated numbering.
const identities = read(identityFile)
for (const identity of identities) assert.equal(headword(original.find(item => item.id === identity.id)), identity.headword, `Reused or missing legacy ID ${identity.id}`)
const idMap = read(`${directory}/vocabulary-item-ids.json`)
assert(idMap.nextVocabularyItemId > Math.max(...original.map(item => item.id)))
const byKey = new Map(original.map(item => [`${type(item)}:${headword(item)}`, item]))
const rows = readFileSync('data/vocabulary/expansion.tsv', 'utf8').trim().split(/\r?\n/).slice(1).map(line => line.split('\t'))
let added = 0
for (const [wordType, level, german, russian, forms = '', categoryList = '1'] of rows) {
  assert(german && russian && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(level))
  const key = `${wordType}:${german}`
  const legacyAdjective = !['noun', 'adjective', 'verb'].includes(wordType) ? byKey.get(`adjective:${german}`) : undefined
  let item = byKey.get(key) ?? legacyAdjective
  if (!item) {
    const sourceKey = `authored-2026-10:${key}`
    const id = idMap.vocabularyItemIds[sourceKey] ?? idMap.nextVocabularyItemId++
    idMap.vocabularyItemIds[sourceKey] = id
    item = { id, level, translations: russian.split(';') }
    original.push(item)
    added++
  }
  item.level = level
  item.categoryIds = categoryList.split(',').map(Number)
  if (wordType === 'noun') {
    Object.assign(item, { nominative: german, plural: forms, gender: german.startsWith('der ') ? 'Male' : german.startsWith('die ') ? 'Female' : 'Neutral' })
  } else if (wordType === 'adjective') {
    const [comparative, superlative] = forms.split(';')
    Object.assign(item, { positive: german, ...(comparative ? { comparative, superlative } : {}) })
  } else if (wordType === 'verb') {
    const [helper_verb, conjugation_type, present, preterite, perfect] = forms.split(';')
    Object.assign(item, { infinitive: german, helper_verb, conjugation_type, present, preterite, perfect })
  } else {
    if (legacyAdjective) { delete item.positive; item.legacyAdjective = true }
    Object.assign(item, { headword: german, wordType })
    if (forms) item.senses = [{ label: german, construction: german, grammarNotes: forms.split(';') }]
  }
  byKey.set(key, item)
}

// Numerals in the old export used the adjective shape. Preserve each ID and
// explicitly remember that personal adjective-text replacements remain valid.
const numeral = /^(?:(?:null|eins?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|tausend|und))+$/u
for (const item of original) if ('positive' in item && numeral.test(item.positive)) {
  item.headword = item.positive
  delete item.positive
  item.wordType = 'numeral'
  item.legacyAdjective = true
  item.categoryIds = [15]
}

const comparisons = {
  gut: ['besser', 'am besten'], hoch: ['höher', 'am höchsten'], groß: ['größer', 'am größten'], nah: ['näher', 'am nächsten'],
  alt: ['älter', 'am ältesten'], jung: ['jünger', 'am jüngsten'], klein: ['kleiner', 'am kleinsten'], lang: ['länger', 'am längsten'], kurz: ['kürzer', 'am kürzesten'],
  warm: ['wärmer', 'am wärmsten'], kalt: ['kälter', 'am kältesten'], schnell: ['schneller', 'am schnellsten'], langsam: ['langsamer', 'am langsamsten'],
  teuer: ['teurer', 'am teuersten'], dunkel: ['dunkler', 'am dunkelsten'], hell: ['heller', 'am hellsten'], stark: ['stärker', 'am stärksten'], schwach: ['schwächer', 'am schwächsten'],
  schön: ['schöner', 'am schönsten'], leicht: ['leichter', 'am leichtesten'], schwer: ['schwerer', 'am schwersten'], wichtig: ['wichtiger', 'am wichtigsten'],
}
for (const item of original) if ('positive' in item && comparisons[item.positive]) [item.comparative, item.superlative] = comparisons[item.positive]
const constructions = {
  'sich erinnern an': ['Erinnerung', 'sich an jemanden/etwas erinnern', ['an + Akk.', 'Reflexivpronomen im Akkusativ']],
  'helfen bei': ['Unterstützung', 'jemandem bei etwas helfen', ['Person: Dat.', 'Tätigkeit: bei + Dat.']],
  'warten auf': ['Erwartung', 'auf jemanden/etwas warten', ['auf + Akk.']],
  'abhängen von': ['Abhängigkeit', 'von jemandem/etwas abhängen', ['von + Dat.']],
  'sich interessieren für': ['Interesse', 'sich für jemanden/etwas interessieren', ['für + Akk.', 'Reflexivpronomen im Akkusativ']],
}
for (const item of original) if (constructions[headword(item)]) {
  const [label, construction, grammarNotes] = constructions[headword(item)]
  item.senses = [{ label, construction, grammarNotes }]
}
// Correct a translation that belongs to a different German noun. Identity stays.
const band = original.find(item => item.id === 2183)
assert.equal(headword(band), 'der Band')
band.translations = band.translations.filter(translation => translation !== 'связка')
const categories = read('data/vocabulary/categories.json')
const topicRules = [
  [2, /wohn|zimmer|haushalt|möbel|küche|schlaf|miet|квартир|жиль|мебел|кухн|комнат/iu],
  [3, /famil|freund|eltern|kind|ehe|beziehung|семь|друг|родител|ребён|ребен|супруг/iu],
  [4, /essen|trink|brot|fleisch|gemüse|obst|milch|kaffee|tee\b|bier|kuchen|koch|пищ|напит|мяс|хлеб|овощ|фрукт/iu],
  [5, /natur|umwelt|pflanz|tier|wald|baum|klima|regen|sonne|wasser|природ|растен|животн|лес|климат/iu],
  [6, /reis|verkehr|auto|bahn|flug|bahnhof|fahr|urlaub|hotel|поезд|транспорт|автомоб|путешеств|аэропорт/iu],
  [7, /arbeit|beruf|geschäft|wirtschaft|geld|kauf|verkauf|firma|unternehm|arbeitgeber|работ|професси|предприят|денег|деньги|покуп/iu],
  [8, /körper|gesund|krank|medizin|arzt|zahn|blut|herz|kopf|больн|здоров|врач|медицин|сердц|голов/iu],
  [9, /politik|gesellschaft|staat|regierung|partei|demokrat|wahl|sozial|политик|обществ|государств|правительств/iu],
  [10, /recht|gesetz|gericht|verwaltung|behörde|vertrag|anwalt|закон|администра|договор|судеб/iu],
  [11, /wissenschaft|technik|computer|software|physik|chemie|forsch|наук|техник|компьют|программ|исследован/iu],
  [12, /kultur|kunst|musik|film|theater|literatur|zeitung|medien|roman|культур|искусств|музык|фильм|театр|литератур/iu],
  [13, /lern|lehr|schule|sprache|wort|grammatik|studier|unterricht|учёб|учеб|язык|слов|граммат|преподав/iu],
  [14, /gefühl|glück|angst|freude|traur|mutig|liebe|hass|ehrlich|чувств|счаст|страх|радост|груст|смел|честн/iu],
  [15, /zeit|stunde|minute|jahr|monat|woche|tag\b|gestern|morgen|heute|zahl|врем|минут|месяц|недел|вчера|сегодня|числ/iu],
  [16, /denk|argument|begrif|logik|meinung|ursach|folg|vernunft|мысл|аргумент|понят|логик|мнен|причин/iu],
]
for (const item of original) {
  if (!item.categoryIds?.length) {
    const text = [headword(item), ...item.translations].join(' ')
    item.categoryIds = topicRules.filter(([, pattern]) => pattern.test(text)).map(([id]) => id)
    if (!item.categoryIds.length) item.categoryIds = [1]
  }
}

const ids = new Set(), keys = new Set(), duplicateHeadwords = new Map()
for (const item of original) {
  assert(Number.isSafeInteger(item.id) && item.id > 0 && !ids.has(item.id), `Invalid/duplicate ID ${item.id}`)
  ids.add(item.id)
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
const chunks = new Map()
for (const item of original) {
  const upper = Math.ceil(item.id / 1000) * 1000
  if (!chunks.has(upper)) chunks.set(upper, [])
  chunks.get(upper).push(item)
}
for (const [upper, items] of chunks) write(`${directory}/vocabulary-items/${upper}.json`, items)
write(`${directory}/vocabulary-chunks.json`, { chunks: [...chunks].map(([upper, items]) => ({ firstVocabularyItemId: items[0].id, lastVocabularyItemId: items.at(-1).id, path: `./vocabulary-items/${upper}.json` })) })
const ranges = []
for (const item of original) {
  const previous = ranges.at(-1)
  if (previous && previous.wordType === type(item) && previous.level === item.level && previous.lastVocabularyItemId + 1 === item.id) previous.lastVocabularyItemId = item.id
  else ranges.push({ wordType: type(item), level: item.level, firstVocabularyItemId: item.id, lastVocabularyItemId: item.id })
}
write(`${directory}/index.json`, { ranges })
write(`${directory}/vocabulary-item-ids.json`, idMap)
write(`${directory}/categories.json`, categories)
const counts = (field) => Object.fromEntries([...new Set(original.map(field))].sort().map(key => [key, original.filter(item => field(item) === key).length]))
mkdirSync('docs/vocabulary', { recursive: true })
write('docs/vocabulary/audit.json', {
  release: '2026-10-stage2', total: original.length, levels: counts(item => item.level), wordTypes: counts(type),
  categories: categories.map(c => ({ id: c.id, words: original.filter(item => item.categoryIds.includes(c.id)).length })),
  legacyIdentitiesPreserved: identities.length,
  grammarCoverage: { comparisonForms: original.filter(item => item.comparative && item.superlative).length, constructions: original.filter(item => item.senses?.length).length, nounsWithoutRecordedPlural: original.filter(item => 'nominative' in item && !item.plural).length },
  repeatedHeadwordsAcrossTypes: [...duplicateHeadwords].filter(([, entries]) => entries.length > 1).map(([headword, entries]) => ({ headword, entries })),
  semanticReview: 'Focused editorial review of expansion and listed corrections. Automated whole-corpus checks are not an independent linguistic certification of every inherited entry.',
  expansionSha256: createHash('sha256').update(readFileSync('data/vocabulary/expansion.tsv')).digest('hex'),
})
console.log(`PASS: ${original.length} entries, ${added} new this run; ${identities.length} legacy IDs/headwords preserved; schema, categories, duplicates and recorded grammar checked`)
