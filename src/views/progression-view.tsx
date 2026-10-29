import { useMemo } from 'react'
import { Achievements } from '../components/achievements'
import type { ReactNode } from 'react'
import { sessionEndReasons, wordStates } from '../domain/constants'
import type { WordState } from '../domain/constants'
import type { VocabularyItemId } from '../domain/identifiers'
import type { LearningData } from '../domain/learning-data'
import { DefaultVocabularySet, resolveVocabularyItems } from '../domain/vocabulary'
import { useDefaultVocabularySet } from '../default-vocabulary-set/use-default-vocabulary-set'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { VocabularyItemRow } from '../components/vocabulary-item-row'
import { SessionRow, formatDateTime, sessionStatusMessageKeys, sessionTypeMessageKeys } from '../components/session-row'
import { allSessionData, emptySessionResultState, filterAndSortSessions } from './session-results'
import type { MessageKey } from '../i18n/messages'

const initiallyVisibleRows = 5
const emptyDefaultVocabularySet = DefaultVocabularySet.fromItems([])

interface ProgressionViewProps {
  learningData: LearningData
  onStartSession(): void
  onContinueSession(): void
  onOpenSessions(): void
  onChangeWordState(vocabularyItemId: VocabularyItemId, wordState: WordState): void
  onChangeFavouriteStatus(vocabularyItemId: VocabularyItemId, isFavourite: boolean): void
  onEditVocabularyItem(vocabularyItemId: VocabularyItemId): void
  onOpenVocabulary(route: string): void
  onOpenSessionDetails(sessionId: string): void
}

export function ProgressionView({ learningData, onStartSession, onChangeWordState, onChangeFavouriteStatus, onEditVocabularyItem, onOpenSessionDetails, onOpenVocabulary, onContinueSession, onOpenSessions }: ProgressionViewProps) {
  const { t } = useInterfaceLanguage()
  const vocabularyLearningRecords = learningData.vocabularyLearningRecords
  const trackedDefaultVocabularyItemIds = vocabularyLearningRecords
    .filter((record) => record.wordState === wordStates.learning || record.wordState === wordStates.known)
    .map((record) => record.vocabularyItemId)
    .filter((vocabularyItemId) => vocabularyItemId > 0)
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet(trackedDefaultVocabularyItemIds)

  const resolvedVocabularyItems = useMemo(
    () =>
      resolveVocabularyItems(
        defaultVocabularySet ?? emptyDefaultVocabularySet,
        learningData.userAddedVocabularyItems,
        vocabularyLearningRecords,
        learningData.categories,
      ),
    [defaultVocabularySet, learningData, vocabularyLearningRecords],
  )
  const learningVocabularyItems = resolvedVocabularyItems.filter(
    (vocabularyItem) => vocabularyItem.wordState === wordStates.learning,
  )
  const knownVocabularyItems = resolvedVocabularyItems.filter(
    (vocabularyItem) => vocabularyItem.wordState === wordStates.known,
  )
  const recentSessions = filterAndSortSessions(allSessionData(learningData), emptySessionResultState())

  return (
    <div className="space-y-8">
      <section className="study-overview rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-950">{t('progressionTitle')}</h2>
        <p className="mt-3 max-w-2xl leading-7 text-slate-600">{t('progressionDescription')}</p>
        <div className="mt-6 flex flex-wrap gap-3">{learningData.activeSession ? <button className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200" onClick={onContinueSession} type="button">{t('continueSession')}</button> : null}<button className={`rounded-xl px-5 py-3 font-semibold focus:outline-none focus:ring-4 focus:ring-blue-200 ${learningData.activeSession ? 'border border-slate-300 bg-white text-slate-700' : 'bg-blue-700 text-white'}`} type="button" onClick={onStartSession}>{t('startSession')}</button></div>
      </section>

      {hasLoadError ? <p className="text-sm text-red-700">{t('couldNotLoadVocabulary')}</p> : null}
      <Achievements learningData={learningData} />
      <div className="grid gap-6 lg:grid-cols-3">
        <ProgressionList emptyMessage={t('noRecentSessions')} onShowMore={onOpenSessions} showMoreForAnyRows title={t('recentSessions')}>
          {recentSessions.map((session) => (
            <SessionRow key={session.id} onContinue={onContinueSession} onOpenDetails={onOpenSessionDetails} session={session} />
          ))}
        </ProgressionList>
        <ProgressionList emptyMessage={t('noLearningVocabulary')} onShowMore={() => onOpenVocabulary('/vocabulary?state=learning')} title={t('learningVocabulary')}>
          {learningVocabularyItems.map((vocabularyItem) => (
            <VocabularyItemRow learningScoreThreshold={learningData.preferences.learningScoreThreshold} item={vocabularyItem.toData()} key={vocabularyItem.id} onChangeFavouriteStatus={onChangeFavouriteStatus} onChangeWordState={onChangeWordState} onEditVocabularyItem={onEditVocabularyItem} showWordState={false} />
          ))}
        </ProgressionList>
        <ProgressionList emptyMessage={t('noKnownVocabulary')} onShowMore={() => onOpenVocabulary('/vocabulary?state=known')} title={t('knownVocabulary')}>
          {knownVocabularyItems.map((vocabularyItem) => (
            <VocabularyItemRow learningScoreThreshold={learningData.preferences.learningScoreThreshold} item={vocabularyItem.toData()} key={vocabularyItem.id} onChangeFavouriteStatus={onChangeFavouriteStatus} onChangeWordState={onChangeWordState} onEditVocabularyItem={onEditVocabularyItem} showWordState={false} />
          ))}
        </ProgressionList>
      </div>
    </div>
  )
}

interface ProgressionListProps {
  title: string
  emptyMessage: string
  children: ReactNode[]
  onShowMore(): void
  showMoreForAnyRows?: boolean
}

function ProgressionList({ title, emptyMessage, children, onShowMore, showMoreForAnyRows = false }: ProgressionListProps) {
  const { t } = useInterfaceLanguage()
  const visibleChildren = children.slice(0, initiallyVisibleRows)

  return (
    <section aria-labelledby={`${title}-heading`} className="rounded-2xl border border-slate-200 bg-white shadow-sm lg:flex lg:flex-col">
      <div className="flex items-center justify-between gap-4 px-6 py-5 sm:px-8">
        <h2 className="text-xl font-bold tracking-tight text-slate-950" id={`${title}-heading`}>
          {title}
        </h2>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-medium text-slate-600">{children.length}</span>
      </div>
      {children.length === 0 ? (
        <p className="border-t border-slate-100 px-6 py-8 text-slate-600 sm:px-8">{emptyMessage}</p>
      ) : (
        <>
          <ol className={`divide-y divide-slate-100 border-t border-slate-100 ${showMoreForAnyRows || children.length > initiallyVisibleRows ? 'border-b' : ''}`}>{visibleChildren}</ol>
          {showMoreForAnyRows || children.length > initiallyVisibleRows ? (
            <div className="px-6 py-4 sm:px-8 lg:mt-auto">
              <button
                className="font-semibold text-blue-700 underline decoration-blue-300 underline-offset-4 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100"
                type="button"
                onClick={onShowMore}
              >
                {t('showAllRows')}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

interface SessionDetailsViewProps {
  sessionId: string | undefined
  learningData: LearningData
  onBack(): void
  backMessageKey?: MessageKey
  onChangeFavouriteStatus(vocabularyItemId: VocabularyItemId, isFavourite: boolean): void
  onChangeWordState(vocabularyItemId: VocabularyItemId, wordState: WordState): void
  onEditVocabularyItem(vocabularyItemId: VocabularyItemId): void
}

export function SessionDetailsView({ sessionId, learningData, onBack, backMessageKey = 'backToProgression', onChangeFavouriteStatus, onChangeWordState, onEditVocabularyItem }: SessionDetailsViewProps) {
  const { interfaceLanguage, t } = useInterfaceLanguage()
  const session = learningData.sessions.find((candidate) => candidate.id === sessionId)
  const sessionData = session?.toData()
  const vocabularyItemIds = sessionData?.entries.map((entry) => entry.vocabularyItemId) ?? []
  const defaultVocabularyItemIds = vocabularyItemIds.filter((vocabularyItemId) => vocabularyItemId > 0)
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet(defaultVocabularyItemIds)

  const vocabularyItemsById = useMemo(() => new Map(
    (defaultVocabularySet === undefined ? [] : resolveVocabularyItems(
      defaultVocabularySet,
      learningData.userAddedVocabularyItems,
      learningData.vocabularyLearningRecords,
      learningData.categories,
    )).map((item) => [item.id, item.toData()]),
  ), [defaultVocabularySet, learningData])

  if (sessionData === undefined) {
    return <SessionNotice tone="error">{t('invalidSession')}</SessionNotice>
  }
  if (defaultVocabularySet === undefined) {
    return hasLoadError ? <SessionNotice tone="error">{t('couldNotLoadVocabulary')}</SessionNotice> : <SessionNotice>{t('loadingVocabulary')}</SessionNotice>
  }
  if (hasLoadError) {
    return <SessionNotice tone="error">{t('couldNotLoadVocabulary')}</SessionNotice>
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">{t(sessionTypeMessageKeys[sessionData.type])}</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">{t('sessionDetails')}</h2>
            <p className="mt-3 text-slate-600">{formatDateTime(sessionData.startedAt, interfaceLanguage)}</p>
          </div>
          <button className="rounded-xl border border-slate-300 px-4 py-2.5 font-semibold text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" type="button" onClick={onBack}>{t(backMessageKey)}</button>
        </div>
        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
          <SessionMetadata label={t('completedEntries')} value={String(sessionData.entries.filter((entry) => entry.selfAssessment !== undefined || entry.manualWordState !== undefined).length)} />
          <SessionMetadata label={t('sessionStatus')} value={t(sessionStatusMessageKeys[sessionData.endReason ?? sessionEndReasons.userEnded])} />
          <SessionMetadata label={t('sessionEndedAt')} value={sessionData.endedAt === undefined ? t('notAvailable') : formatDateTime(sessionData.endedAt, interfaceLanguage)} />
        </dl>
      </section>

      <section aria-labelledby="included-vocabulary-heading" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="px-6 py-5 sm:px-8">
          <h3 className="text-xl font-bold tracking-tight text-slate-950" id="included-vocabulary-heading">{t('includedVocabulary')}</h3>
        </div>
        <ol className="divide-y divide-slate-100 border-t border-slate-100">
          {sessionData.entries.map((entry) => {
            const item = vocabularyItemsById.get(entry.vocabularyItemId)
            return item === undefined ? <li className="px-6 py-5 sm:px-8" key={entry.vocabularyItemId}>{t('vocabularyItemId')}: {entry.vocabularyItemId}, {t('notAvailable')}</li> : <VocabularyItemRow learningScoreThreshold={learningData.preferences.learningScoreThreshold} item={item} key={entry.vocabularyItemId} sessionEntry={entry} onChangeFavouriteStatus={onChangeFavouriteStatus} onChangeWordState={onChangeWordState} onEditVocabularyItem={onEditVocabularyItem} />
          })}
        </ol>
      </section>
    </div>
  )
}

function SessionNotice({ children, tone = 'normal' }: { children: string; tone?: 'error' | 'normal' }) {
  return <p className={`rounded-2xl border p-6 shadow-sm ${tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-slate-200 bg-white text-slate-600'}`}>{children}</p>
}

function SessionMetadata({ label, value }: { label: string; value: string }) {
  return <div><dt className="font-medium text-slate-600">{label}</dt><dd className="mt-1 font-semibold text-slate-950">{value}</dd></div>
}
