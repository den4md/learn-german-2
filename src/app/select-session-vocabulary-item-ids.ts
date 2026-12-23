import { favouriteStatusFilters, orderingDirections, sessionTypes, wordStates } from '../domain/constants'
import type { VocabularyItemId } from '../domain/identifiers'
import type { LearningData } from '../domain/learning-data'
import type { SessionSettingsData, SessionType } from '../domain/session'
import { getWordType, resolveVocabularyItems } from '../domain/vocabulary'
import { matchesVocabularyOrigin } from '../domain/vocabulary-origin'
import type { DefaultVocabularySet } from '../domain/vocabulary'

import { compareVocabularyItems } from '../domain/vocabulary-sorting'
import { matchesCategoryFilter } from '../domain/categories'
import { defaultBalancedMix, selectBalancedVocabulary, selectOrderedMix } from '../domain/balanced-selection'

export function selectSessionVocabularyItemIds(
  learningData: LearningData,
  defaultVocabularySet: DefaultVocabularySet,
  sessionType: SessionType,
  settings: SessionSettingsData,
  options: { excludedVocabularyItemIds?: readonly VocabularyItemId[]; random?: () => number } = {},
): VocabularyItemId[] {
  const excludedIds = new Set(options.excludedVocabularyItemIds ?? [])
  const requiredWordState = sessionType === sessionTypes.knowledgeCheck
    ? wordStates.new
    : sessionType === sessionTypes.learning
      ? wordStates.learning
      : wordStates.known
  const vocabularyItems = resolveVocabularyItems(
    defaultVocabularySet,
    learningData.userAddedVocabularyItems,
    learningData.vocabularyLearningRecords,
    learningData.categories,
  )

  const matchingVocabularyItems = vocabularyItems
    .filter((item) => matchesVocabularyOrigin(item.id, settings.vocabularyOrigins))
    .filter((item) => matchesCategoryFilter(item.toData().categoryIds, settings))
    .filter((item) => sessionType === sessionTypes.balancedDaily ? item.wordState !== wordStates.excluded : item.wordState === requiredWordState)
    .filter((item) => !excludedIds.has(item.id))
    .filter((vocabularyItem) => settings.cefrLevels.length === 0 || settings.cefrLevels.includes(vocabularyItem.toData().level))
    .filter((vocabularyItem) => settings.wordTypes.length === 0 || settings.wordTypes.includes(getWordType(vocabularyItem.toData())))
    .filter((vocabularyItem) =>
      settings.favouriteStatusFilter === favouriteStatusFilters.all ||
      vocabularyItem.isFavourite === (settings.favouriteStatusFilter === favouriteStatusFilters.favourites),
    )

  const shuffled = settings.orderingSources.every(source => source.direction === orderingDirections.none)
  const items = matchingVocabularyItems.map(item => item.toData())
  if (!shuffled) items.sort((left, right) => compareVocabularyItems(left, right, settings.orderingSources))
  if (sessionType === sessionTypes.balancedDaily) {
    const mix = settings.balancedMix ?? defaultBalancedMix
    const pageSize = settings.itemLimit ?? 10
    return shuffled
      ? selectBalancedVocabulary(items, mix, pageSize, options.random)
      : selectOrderedMix(items, mix, pageSize)
  }

  const ids = items.map(item => item.id)
  return shuffled ? shuffle(ids) : ids
}

function shuffle<T>(items: T[]): T[] {
  const shuffledItems = [...items]
  for (let index = shuffledItems.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(Math.random() * (index + 1))
    const item = shuffledItems[index]
    shuffledItems[index] = shuffledItems[otherIndex]!
    shuffledItems[otherIndex] = item!
  }
  return shuffledItems
}
