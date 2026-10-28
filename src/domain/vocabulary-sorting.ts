import { orderingDirections, orderingSources, vocabularyOrigins } from './constants'
import type { OrderingSourceData } from './session'
import { getGermanHeadword, getWordType } from './vocabulary'
import { getVocabularyOrigin } from './vocabulary-origin'
import type { ResolvedVocabularyItemData } from './vocabulary'

export function compareVocabularyItems(left: ResolvedVocabularyItemData, right: ResolvedVocabularyItemData, sources: OrderingSourceData[]): number {
  for (const { source, direction } of sources) {
    if (direction === orderingDirections.none || direction === orderingDirections.shuffle) continue
    let comparison: number
    if (source === orderingSources.lastUpdated) {
      comparison = (Date.parse(left.lastUpdatedAt ?? '') || 0) - (Date.parse(right.lastUpdatedAt ?? '') || 0)
    } else if (source === orderingSources.vocabularyOrigin) {
      comparison = Number(getVocabularyOrigin(left.id) === vocabularyOrigins.userAdded) - Number(getVocabularyOrigin(right.id) === vocabularyOrigins.userAdded)
    } else {
      const leftValue = source === orderingSources.cefrLevel ? left.level : source === orderingSources.wordType ? getWordType(left) : source === orderingSources.favouriteStatus ? String(left.isFavourite) : getGermanSortText(left)
      const rightValue = source === orderingSources.cefrLevel ? right.level : source === orderingSources.wordType ? getWordType(right) : source === orderingSources.favouriteStatus ? String(right.isFavourite) : getGermanSortText(right)
      comparison = leftValue.localeCompare(rightValue, 'de')
    }
    if (comparison !== 0) return direction === orderingDirections.descending ? -comparison : comparison
  }
  return left.id - right.id
}

function getGermanSortText(item: ResolvedVocabularyItemData): string {
  const headword = getGermanHeadword(item).trim()
  return 'nominative' in item ? headword.replace(/^(?:der|die|das|ein|eine)\s+/iu, '') : headword
}
