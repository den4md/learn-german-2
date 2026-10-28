import type { VocabularyItemId } from '../domain/identifiers'
import { vocabularyOrigins } from '../domain/constants'
import { getVocabularyOrigin } from '../domain/vocabulary-origin'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function VocabularyOriginBadge({ vocabularyItemId }: { vocabularyItemId: VocabularyItemId }) {
  const { t } = useInterfaceLanguage()
  if (getVocabularyOrigin(vocabularyItemId) !== vocabularyOrigins.userAdded) return null
  return <span aria-label={t('addedByMe')} className="inline-flex shrink-0 items-center align-middle text-blue-700" role="img" title={t('addedByMe')}>
    <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><circle cx="9" cy="7" r="3" /><path d="M3 21v-2a6 6 0 0 1 12 0v2m4-12v6m-3-3h6" /></svg>
  </span>
}
