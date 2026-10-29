export interface TypedAnswerData {
  language?: 'de' | 'ru'
  input: string
  expected: string
  checkedAt: string
  verdict: 'correct' | 'incorrect' | 'revealed'
}

function normalizedRussianAnswer(value: string): string {
  return normalizedAnswer(value).toLowerCase().replace(/ё/gu, 'е').replace(/\([^)]*\)/gu, '').replace(/[.!?]+$/gu, '').replace(/\s+/gu, ' ').trim()
}

export function checkTypedRussianAnswer(input: string, translations: readonly string[], checkedAt: string, reveal = false): TypedAnswerData {
  const alternatives = translations.flatMap(text => text.split(/[;,]/u)).map(normalizedRussianAnswer).filter(Boolean)
  if (!alternatives.length) throw new Error('The Russian translation is empty.')
  if (!reveal && normalizedRussianAnswer(input) === '') throw new Error('Enter a Russian answer before checking it.')
  return { input, expected: translations.join('; '), checkedAt, language: 'ru', verdict: reveal ? 'revealed' : alternatives.includes(normalizedRussianAnswer(input)) ? 'correct' : 'incorrect' }
}

function normalizedAnswer(value: string): string {
  return value.trim().replace(/\s+/gu, ' ').normalize('NFC')
}

export function checkTypedGermanAnswer(input: string, expected: string, checkedAt: string, reveal = false): TypedAnswerData {
  const normalizedExpected = normalizedAnswer(expected)
  if (normalizedExpected === '') throw new Error('The German headword is empty.')
  if (!reveal && normalizedAnswer(input) === '') throw new Error('Enter a German answer before checking it.')
  const alternatives = [normalizedExpected]
  // A leading (sich) is an explicit optional form in the shipped vocabulary.
  if (normalizedExpected.startsWith('(sich) ')) alternatives.push(normalizedExpected.slice(7), `sich ${normalizedExpected.slice(7)}`)
  return { input, expected, checkedAt, verdict: reveal ? 'revealed' : alternatives.includes(normalizedAnswer(input)) ? 'correct' : 'incorrect' }
}
