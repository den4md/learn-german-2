export interface TypedAnswerData {
  input: string
  expected: string
  checkedAt: string
  verdict: 'correct' | 'incorrect' | 'revealed'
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
