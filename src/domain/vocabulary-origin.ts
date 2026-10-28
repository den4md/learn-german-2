import { allVocabularyOrigins, vocabularyOrigins } from './constants'
import type { VocabularyOrigin } from './constants'
import type { VocabularyItemId } from './identifiers'

export function getVocabularyOrigin(id: VocabularyItemId): VocabularyOrigin {
  return id < 0 ? vocabularyOrigins.userAdded : vocabularyOrigins.default
}

export function normalizeVocabularyOrigins(values?: readonly string[]): VocabularyOrigin[] {
  return allVocabularyOrigins.filter((origin) => values?.includes(origin))
}

export function matchesVocabularyOrigin(id: VocabularyItemId, origins?: readonly VocabularyOrigin[]): boolean {
  return !origins?.length || origins.includes(getVocabularyOrigin(id))
}
