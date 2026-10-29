import { cardSides } from './constants'
import type { CardSide } from './constants'
import type { VocabularyItemId } from './identifiers'
import { getGermanHeadword, getWordType } from './vocabulary'
import type { VocabularyItemData } from './vocabulary'

export interface MultipleChoiceData {
  vocabularyItemId: VocabularyItemId
  questionText: string
  promptSide: CardSide
  options: string[]
  correctOptionIndex: number
  selectedOptionIndex?: number
  checkedAt?: string
  verdict?: 'correct' | 'incorrect' | 'revealed'
}

function normalized(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/ё/gu, 'е').replace(/\([^)]*\)/gu, '').replace(/\s+/gu, ' ').trim()
}

function translations(item: VocabularyItemData): string[] {
  return item.translations.flatMap(text => text.split(/[;,/]/u)).map(normalized).filter(Boolean)
}

function overlap(left: string[], right: string[]): boolean {
  return left.some(text => right.includes(text))
}

function spellingSimilarity(left: string, right: string): number {
  const pairs = new Set(Array.from({ length: Math.max(0, left.length - 1) }, (_, index) => left.slice(index, index + 2)))
  let matches = 0
  for (let index = 0; index < right.length - 1; index++) if (pairs.has(right.slice(index, index + 2))) matches++
  return matches / Math.max(1, left.length + right.length)
}

export function createMultipleChoiceQuestion(item: VocabularyItemData, pool: readonly VocabularyItemData[], promptSide: CardSide, count: number, random = Math.random): MultipleChoiceData {
  if (!Number.isInteger(count) || count < 2 || count > 10) throw new Error('Choose between two and ten answer options.')
  const headword = normalized(getGermanHeadword(item))
  // Any record of a headword may contain another valid meaning, on either side.
  const translationsByHeadword = new Map<string, string[]>()
  for (const candidate of [item, ...pool]) {
    const key = normalized(getGermanHeadword(candidate))
    translationsByHeadword.set(key, [...new Set([...(translationsByHeadword.get(key) ?? []), ...translations(candidate)])])
  }
  const validTranslations = translationsByHeadword.get(headword)!
  const label = (candidate: VocabularyItemData) => promptSide === cardSides.german ? candidate.translations.join('; ') : getGermanHeadword(candidate)
  const options = [label(item)]
  const usedHeadwords = new Set([headword])
  const usedTranslations = [...validTranslations]
  const candidates = pool.filter(candidate => candidate.id !== item.id && normalized(getGermanHeadword(candidate)) !== headword && !overlap(translationsByHeadword.get(normalized(getGermanHeadword(candidate)))!, validTranslations))
    .map(candidate => ({
      item: candidate,
      rank: (candidate.categoryIds?.some(id => id !== 1 && item.categoryIds?.includes(id)) ? 4 : 0)
        + (getWordType(candidate) === getWordType(item) ? 2 : 0)
        + spellingSimilarity(headword, normalized(getGermanHeadword(candidate)))
        + (candidate.level === item.level ? 0.25 : 0),
      tie: random(),
    })).sort((left, right) => right.rank - left.rank || left.tie - right.tie)

  for (const { item: candidate } of candidates) {
    const candidateHeadword = normalized(getGermanHeadword(candidate))
    const candidateTranslations = translationsByHeadword.get(candidateHeadword)!
    const text = label(candidate)
    if (!text.trim() || !candidateTranslations.length || usedHeadwords.has(candidateHeadword) || overlap(candidateTranslations, usedTranslations) || options.some(option => normalized(option) === normalized(text))) continue
    options.push(text)
    usedHeadwords.add(candidateHeadword)
    usedTranslations.push(...candidateTranslations)
    if (options.length === count) break
  }
  // Shuffle once. The saved snapshot keeps positions stable across reloads/edits.
  const shuffled = options.map((text, index) => ({ text, correct: index === 0 }))
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[shuffled[index], shuffled[other]] = [shuffled[other]!, shuffled[index]!]
  }
  return {
    vocabularyItemId: item.id,
    questionText: promptSide === cardSides.german ? getGermanHeadword(item) : item.translations.join('; '),
    promptSide,
    options: shuffled.map(option => option.text),
    correctOptionIndex: shuffled.findIndex(option => option.correct),
  }
}

export function copyMultipleChoice(data: MultipleChoiceData | undefined): MultipleChoiceData | undefined {
  return data === undefined ? undefined : { ...data, options: [...data.options] }
}
