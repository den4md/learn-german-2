export interface TypedAnswerData {
  language?: 'de' | 'ru'
  input: string
  expected: string
  checkedAt: string
  verdict: 'correct' | 'incorrect' | 'revealed'
}

function russianText(value: string): string {
  return normalizedAnswer(value).replace(/\([^)]*\)/gu, '').replace(/[.!?]+$/gu, '').replace(/\s+/gu, ' ').trim()
}

export function normalizedRussianAnswer(value: string): string {
  return russianText(value).toLowerCase().replace(/ё/gu, 'е')
}

export function checkTypedRussianAnswer(input: string, translations: readonly string[], checkedAt: string, reveal = false): TypedAnswerData {
  const alternatives = translations.flatMap(text => text.split(/[;,]/u)).map(normalizedRussianAnswer).filter(Boolean)
  if (!alternatives.length) throw new Error('The Russian translation is empty.')
  if (!reveal && normalizedRussianAnswer(input) === '') throw new Error('Enter a Russian answer before checking it.')
  return { input: reveal ? '' : input.trim(), expected: translations.join('; '), checkedAt, language: 'ru', verdict: reveal ? 'revealed' : alternatives.includes(normalizedRussianAnswer(input)) ? 'correct' : 'incorrect' }
}

function normalizedAnswer(value: string): string {
  return value.trim().replace(/\s+/gu, ' ').normalize('NFC')
}

function germanAlternatives(expected: string): string[] {
  const normalizedExpected = normalizedAnswer(expected)
  if (normalizedExpected === '') throw new Error('The German headword is empty.')
  const alternatives = [normalizedExpected]
  // A leading (sich) is an explicit optional form in the shipped vocabulary.
  if (normalizedExpected.startsWith('(sich) ')) alternatives.push(normalizedExpected.slice(7), `sich ${normalizedExpected.slice(7)}`)
  return alternatives
}

export function checkTypedGermanAnswer(input: string, expected: string, checkedAt: string, reveal = false): TypedAnswerData {
  if (!reveal && normalizedAnswer(input) === '') throw new Error('Enter a German answer before checking it.')
  const alternatives = germanAlternatives(expected)
  return { input: reveal ? '' : input.trim(), expected, checkedAt, verdict: reveal ? 'revealed' : alternatives.includes(normalizedAnswer(input)) ? 'correct' : 'incorrect' }
}

export interface AnswerPart {
  text: string
  kind: 'match' | 'wrong' | 'missing'
}

// Restricted Damerau–Levenshtein distance. Trace the cheapest edits against the
// stored answer, so a later vocabulary edit cannot change the highlighted typo.
export function typedAnswerDiff(answer: TypedAnswerData): AnswerPart[] {
  const russian = answer.language === 'ru'
  const text = russian ? russianText(answer.input) : normalizedAnswer(answer.input)
  const letters = Array.from(text)
  const input = Array.from(russian ? normalizedRussianAnswer(text) : text)
  const alternatives = russian ? answer.expected.split(/[;,]/u).map(normalizedRussianAnswer).filter(Boolean) : germanAlternatives(answer.expected)
  let bestDistance = Infinity
  let best: AnswerPart[] = [{ text, kind: 'wrong' }]
  for (const alternative of alternatives) {
    const expected = Array.from(alternative)
    // Keep pasted text and unusually long personal entries from exhausting memory.
    if (input.length > 4096 || (input.length + 1) * (expected.length + 1) > 1_000_000) continue
    const costs = Array.from({ length: input.length + 1 }, () => new Uint32Array(expected.length + 1))
    const swapped = (i: number, j: number) => i >= 2 && j >= 2 && input[i - 1] === expected[j - 2] && input[i - 2] === expected[j - 1]
    for (let i = 0; i <= input.length; i++) {
      for (let j = 0; j <= expected.length; j++) {
        costs[i]![j] = i === 0 || j === 0 ? i + j : Math.min(
          costs[i - 1]![j]! + 1, costs[i]![j - 1]! + 1,
          costs[i - 1]![j - 1]! + Number(input[i - 1] !== expected[j - 1]),
          swapped(i, j) ? costs[i - 2]![j - 2]! + 1 : Infinity,
        )
      }
    }
    let i = input.length, j = expected.length
    if (costs[i]![j]! >= bestDistance) continue
    bestDistance = costs[i]![j]!
    const parts: AnswerPart[] = []
    while (i || j) {
      const cost = costs[i]![j]!
      if (i && j && input[i - 1] === expected[j - 1]) {
        parts.push({ text: letters[--i]!, kind: 'match' })
        j--
      } else if (swapped(i, j) && cost === costs[i - 2]![j - 2]! + 1) {
        parts.push({ text: letters.slice(i - 2, i).join(''), kind: 'wrong' })
        i -= 2
        j -= 2
      } else if (i && j && cost === costs[i - 1]![j - 1]! + 1) {
        parts.push({ text: letters[--i]!, kind: 'wrong' })
        j--
      } else if (i && cost === costs[i - 1]![j]! + 1) {
        parts.push({ text: letters[--i]!, kind: 'wrong' })
      } else {
        parts.push({ text: '_', kind: 'missing' })
        j--
      }
    }
    best = parts.reverse()
  }
  return best
}
