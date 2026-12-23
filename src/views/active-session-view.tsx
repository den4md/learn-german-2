import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cardSides, exerciseModes, recallSelfAssessments, sessionTypes, wordStates } from '../domain/constants'
import type { SelfAssessment } from '../domain/constants'
import type { VocabularyItemId } from '../domain/identifiers'
import type { LearningData } from '../domain/learning-data'
import type { SessionSettingsData } from '../domain/session'
import { sessionAssessmentType } from '../domain/session'
import { sessionTypeMessageKeys } from '../components/session-row'
import { getGermanHeadword, getWordType } from '../domain/vocabulary'
import { VocabularySenses } from '../components/vocabulary-senses'
import type { ResolvedVocabularyItemData, VocabularyItemData } from '../domain/vocabulary'
import { resolveVocabularyItems } from '../domain/vocabulary'
import { useDefaultVocabularySet } from '../default-vocabulary-set/use-default-vocabulary-set'
import { selectSessionVocabularyItemIds } from '../app/select-session-vocabulary-item-ids'
import { sessionCardIndex, sessionCardRoute } from '../app/session-card-navigation'
import { useSessionShortcuts } from '../app/use-session-shortcuts'
import type { SessionFinishingCountdown } from '../app/session-finishing-countdown'
import { SessionFinishingView } from './session-finishing-view'
import { KeyboardHint } from '../components/keyboard-hint'
import { assessmentAccent as accentForAssessment } from '../components/assessment-accent'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { PopupMenu, useIsPopupMenuOpen } from '../components/popup-menu'
import { useAppPopup } from '../components/app-popup'
import { PronunciationButton, usePronunciation } from '../components/pronunciation'
import { VocabularyOriginBadge } from '../components/vocabulary-origin-badge'
import { TypedAnswerCard } from '../components/typed-answer-card'
import { MultipleChoiceCard } from '../components/multiple-choice-card'
import { ExerciseCoverage } from '../components/exercise-coverage'

interface ActiveSessionViewProps {
  canUndo?: boolean
  onUndo?(): void
  shortcutsDisabled?: boolean
  finishingCountdown: SessionFinishingCountdown
  onSelectFinishingPosition(): void
  locationSearch: string
  onNavigateCard(index: number, replace?: boolean): void
  isSessionComplete: boolean
  learningData: LearningData
  onAssessmentTransitionChange(learningData: LearningData | undefined): void
  onShowEntry(entryIndex: number): void
  onShowCandidate(vocabularyItemId: VocabularyItemId): void
  onRevealEntry(entryIndex: number): void
  onAssessEntry(entryIndex: number, selfAssessment: SelfAssessment, advance?: boolean): void
  onSubmitTypedAnswer?(entryIndex: number, input: string, item: VocabularyItemData, reveal: boolean): void
  onPrepareMultipleChoice?(entryIndex: number, item: VocabularyItemData, pool: VocabularyItemData[]): void
  onSubmitMultipleChoice?(entryIndex: number, selectedOptionIndex: number | undefined): void
  onChangeFavouriteStatus(vocabularyItemId: VocabularyItemId, isFavourite: boolean): void
  onCompleteSession(): void
  onEndSession(): void
  onEditVocabularyItem(vocabularyItemId: VocabularyItemId): void
  onManuallySetWordState(entryIndex: number, wordState: typeof wordStates[keyof typeof wordStates]): void
  onOpenProgression(): void
  onOpenSessionSetup(): void
  onOpenSettings(): void
  onOpenVocabulary(): void
  onSelectNextCandidatePage(vocabularyItemIds: VocabularyItemId[]): void
}

function NavigationKeys({ arrow }: { arrow: '←' | '→' }) {
  const keyStyle = 'inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-b-2 border-slate-300 bg-white px-1.5 font-sans font-medium'
  return <span aria-hidden="true" className="hidden items-center gap-1 text-xs text-slate-600 sm:inline-flex">
    <kbd className={keyStyle}>Shift</kbd>
    <kbd className={keyStyle}><span className="text-base">{arrow}</span></kbd>
  </span>
}

export function ActiveSessionView({ canUndo = false, onUndo, shortcutsDisabled = false, finishingCountdown, onSelectFinishingPosition, locationSearch, onNavigateCard, isSessionComplete, learningData, onAssessmentTransitionChange, onShowEntry, onShowCandidate, onRevealEntry, onAssessEntry, onSubmitTypedAnswer, onPrepareMultipleChoice, onSubmitMultipleChoice, onChangeFavouriteStatus, onCompleteSession, onEndSession, onEditVocabularyItem, onManuallySetWordState, onOpenProgression, onOpenSessionSetup, onOpenSettings, onOpenVocabulary, onSelectNextCandidatePage }: ActiveSessionViewProps) {
  const { t } = useInterfaceLanguage()
  const { confirmAction, isPopupOpen } = useAppPopup()
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet()
  const activeSession = learningData.activeSession
  const resolvedVocabularyItems = useMemo(() => defaultVocabularySet === undefined ? [] : resolveVocabularyItems(defaultVocabularySet, learningData.userAddedVocabularyItems, learningData.vocabularyLearningRecords, learningData.categories), [defaultVocabularySet, learningData])
  const vocabularyItemsById = useMemo(() => new Map(resolvedVocabularyItems.map((item) => [item.id, item.toData()])), [resolvedVocabularyItems])
  const activeEntryIndex = activeSession === undefined ? 0 : sessionCardIndex(activeSession, locationSearch)
  const activeEntry = activeSession?.entries[activeEntryIndex]
  const isMenuOpen = useIsPopupMenuOpen()
  const [undoRevision, setUndoRevision] = useState(0)
  useEffect(() => {
    const item = activeEntry === undefined ? undefined : vocabularyItemsById.get(activeEntry.vocabularyItemId)
    if (activeSession?.toData().settings.exerciseMode !== exerciseModes.multipleChoice || item === undefined || activeEntry?.shownAt === undefined || activeEntry.toData().multipleChoice !== undefined || isPopupOpen || isSessionComplete) return
    onPrepareMultipleChoice?.(activeEntryIndex, item, [...vocabularyItemsById.values()].filter(candidate => candidate.wordState !== wordStates.excluded))
  }, [activeSession, activeEntry, activeEntryIndex, vocabularyItemsById, isPopupOpen, isSessionComplete, onPrepareMultipleChoice])
  const [assessmentFeedback, setAssessmentFeedback] = useState<{ action: AssessmentAction; learningData: LearningData; entryIndex: number }>()
  const [isShowingNextCard, setIsShowingNextCard] = useState(false)
  const feedbackTimeouts = useRef<number[]>([])

  const undo = () => {
    feedbackTimeouts.current.forEach((timeout) => window.clearTimeout(timeout))
    setAssessmentFeedback(undefined)
    setIsShowingNextCard(false)
    onAssessmentTransitionChange(undefined)
    setUndoRevision((revision) => revision + 1)
    onUndo?.()
  }
  useSessionShortcuts({
    enabled: activeSession !== undefined && !isSessionComplete && !isPopupOpen && !isMenuOpen && !shortcutsDisabled,
    onBack: assessmentFeedback === undefined && activeEntryIndex > 0 ? () => onNavigateCard(activeEntryIndex - 1) : undefined,
    onNext: assessmentFeedback === undefined && activeEntry !== undefined ? () => onNavigateCard(activeSession!.nextEntryIndexAfter(activeEntryIndex)) : undefined,
    onUndo: canUndo ? undo : undefined,
  })

  const startAssessmentFeedback = (action: AssessmentAction) => {
    setAssessmentFeedback({ action, learningData, entryIndex: activeEntryIndex })
    setIsShowingNextCard(false)
    onAssessmentTransitionChange(learningData)
    feedbackTimeouts.current = [
      window.setTimeout(() => setIsShowingNextCard(true), 700),
      window.setTimeout(() => {
        setAssessmentFeedback(undefined)
        setIsShowingNextCard(false)
        onAssessmentTransitionChange(undefined)
      }, 1000),
    ]
  }

  useEffect(() => () => {
    feedbackTimeouts.current.forEach((timeout) => window.clearTimeout(timeout))
    onAssessmentTransitionChange(undefined)
  }, [onAssessmentTransitionChange])

  useEffect(() => {
    if (activeSession === undefined || isSessionComplete) return
    const search = sessionCardRoute(activeSession, activeEntryIndex).split('?')[1]
    if (locationSearch !== `?${search}`) onNavigateCard(activeEntryIndex, true)
  }, [activeSession, activeEntryIndex, isSessionComplete, locationSearch, onNavigateCard])

  useEffect(() => {
    if (assessmentFeedback === undefined || activeSession === undefined || activeEntryIndex === activeSession.toData().currentEntryIndex) return
    feedbackTimeouts.current.forEach((timeout) => window.clearTimeout(timeout))
    setAssessmentFeedback(undefined)
    setIsShowingNextCard(false)
    onAssessmentTransitionChange(undefined)
  }, [activeEntryIndex, activeSession, assessmentFeedback, onAssessmentTransitionChange])

  useEffect(() => {
    if (isPopupOpen || isSessionComplete || assessmentFeedback !== undefined && !isShowingNextCard || activeSession === undefined || defaultVocabularySet === undefined) {
      return
    }
    if (activeEntry !== undefined) {
      if (activeEntry.shownAt === undefined || activeSession.toData().currentEntryIndex !== activeEntryIndex) {
        onShowEntry(activeEntryIndex)
      }
      return
    }
    if (!activeSession.isUnlimited) {
      if (activeSession.isComplete && activeSession.toData().currentEntryIndex !== activeEntryIndex) onSelectFinishingPosition()
      return
    }
    if (activeSession.candidateVocabularyItemIds.length > 0) {
      onShowCandidate(activeSession.candidateVocabularyItemIds[0]!)
      return
    }
    if (activeSession.isCandidatePageComplete) {
      const presentedVocabularyItemIds = new Set(activeSession.entries.map((entry) => entry.vocabularyItemId))
      const candidateVocabularyItemIds = selectSessionVocabularyItemIds(learningData, defaultVocabularySet, activeSession.type, activeSession.toData().settings, { excludedVocabularyItemIds: [...presentedVocabularyItemIds] })
      onSelectNextCandidatePage(candidateVocabularyItemIds)
    }
  }, [activeEntry, activeEntryIndex, activeSession, assessmentFeedback, defaultVocabularySet, isPopupOpen, isSessionComplete, isShowingNextCard, learningData, onSelectFinishingPosition, onSelectNextCandidatePage, onShowCandidate, onShowEntry])

  if (activeSession === undefined) {
    return null
  }

  // Keep the outgoing card mounted while an Unlimited session prepares its next entry.
  const displayedSession = assessmentFeedback !== undefined && !isShowingNextCard ? assessmentFeedback.learningData.activeSession! : activeSession
  const displayedEntryIndex = assessmentFeedback !== undefined && !isShowingNextCard ? assessmentFeedback.entryIndex : activeEntryIndex
  const displayedEntry = displayedSession.entries[displayedEntryIndex]
  const vocabularyItem = displayedEntry === undefined ? undefined : vocabularyItemsById.get(displayedEntry.vocabularyItemId)
  const assessmentType = vocabularyItem === undefined ? activeSession.type : sessionAssessmentType(activeSession.type, displayedEntry?.baseline?.wordState ?? vocabularyItem.wordState)
  const completedEntryCount = activeSession.entries.filter((entry) => entry.selfAssessment !== undefined || entry.manualWordState !== undefined).length
  const totalEntryCount = activeSession.isUnlimited
    ? activeSession.toData().totalItemCount ?? new Set([...activeSession.entries.map((entry) => entry.vocabularyItemId), ...activeSession.candidateVocabularyItemIds, ...(defaultVocabularySet === undefined ? [] : selectSessionVocabularyItemIds(learningData, defaultVocabularySet, activeSession.type, activeSession.toData().settings))]).size
    : activeSession.toData().selectedItemCount ?? activeSession.entries.length
  const requestEndSession = async () => {
    if (await confirmAction({ title: t('endSessionTitle'), description: t('endSessionDescription'), actionLabel: t('endSessionNow'), cancelLabel: t('keepStudying'), destructive: true })) onEndSession()
  }

  return (
    <section className="-mt-4 sm:-mt-6">
      <header className="space-y-1 border-b border-slate-200 pb-3" inert={assessmentFeedback !== undefined}>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl"><button className="rounded-lg text-left focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={onOpenProgression} type="button">{t('title')}</button></h1>
          <SessionNavigation onOpenProgression={onOpenProgression} onOpenSessionSetup={onOpenSessionSetup} onOpenSettings={onOpenSettings} onOpenVocabulary={onOpenVocabulary} />
        </div>
        <div className="flex items-center justify-between gap-4"><h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{t(sessionTypeMessageKeys[activeSession.type])}</h2><button className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" type="button" onClick={requestEndSession}>{t('endSession')}</button></div>
        <p className="text-sm font-semibold text-slate-600">{t('sessionProgress')}: {completedEntryCount} / {totalEntryCount}</p>
      </header>

      {hasLoadError ? <p className="mt-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">{t('cardCouldNotLoad')}</p> : null}
      {!activeSession.isUnlimited && activeEntryIndex === activeSession.entries.length && activeSession.isComplete && assessmentFeedback === undefined ? (
        <SessionFinishingView countdown={finishingCountdown} onFinish={onCompleteSession} />
      ) : vocabularyItem === undefined ? <p className="mt-8 rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center text-slate-600">{t('loadingCard')}</p> : displayedEntry === undefined ? null : activeSession.toData().settings.exerciseMode === exerciseModes.multipleChoice ? <MultipleChoiceCard threshold={learningData.preferences.learningScoreThreshold} onMarkKnown={() => onManuallySetWordState(displayedEntryIndex, wordStates.known)} key={`${activeSession.id}:${displayedEntryIndex}:${undoRevision}`} item={vocabularyItem} entry={displayedEntry.toData()} sessionType={assessmentType} requestedCount={activeSession.toData().settings.multipleChoiceOptionCount ?? 4} disabled={isSessionComplete || isPopupOpen} answerDetails={<GermanCardSide compact hideWord={displayedEntry.toData().multipleChoice?.options.length !== 1 || activeSession.toData().settings.firstCardSide === cardSides.german} vocabularyItem={vocabularyItem} />} actionMenu={<MoreActions disabled={isSessionComplete} isRevealed={displayedEntry.toData().multipleChoice?.verdict !== undefined} onChangeWordState={(state) => onManuallySetWordState(displayedEntryIndex, state)} onEdit={() => onEditVocabularyItem(vocabularyItem.id)} />} onSubmit={(index) => onSubmitMultipleChoice?.(displayedEntryIndex, index)} onAssess={(value, advance) => onAssessEntry(displayedEntryIndex, value, advance)} onContinue={() => onNavigateCard(activeSession.nextEntryIndexAfter(displayedEntryIndex))} onChangeFavouriteStatus={() => onChangeFavouriteStatus(vocabularyItem.id, !vocabularyItem.isFavourite)} /> : activeSession.toData().settings.exerciseMode === exerciseModes.typingGerman ? <TypedAnswerCard threshold={learningData.preferences.learningScoreThreshold} onMarkKnown={() => onManuallySetWordState(displayedEntryIndex, wordStates.known)} firstCardSide={activeSession.toData().settings.firstCardSide} key={`${activeSession.id}:${displayedEntryIndex}:${undoRevision}`} item={vocabularyItem} entry={displayedEntry.toData()} sessionType={assessmentType} answerDetails={<GermanCardSide compact hideWord={activeSession.toData().settings.firstCardSide === cardSides.german} vocabularyItem={vocabularyItem} />} actionMenu={<MoreActions disabled={isSessionComplete} isRevealed={displayedEntry.toData().typedAnswer !== undefined} onChangeWordState={(state) => onManuallySetWordState(displayedEntryIndex, state)} onEdit={() => onEditVocabularyItem(vocabularyItem.id)} />} onSubmit={(input, reveal) => onSubmitTypedAnswer?.(displayedEntryIndex, input, vocabularyItem, reveal)} onAssess={(value, advance) => onAssessEntry(displayedEntryIndex, value, advance)} onContinue={() => onNavigateCard(activeSession.nextEntryIndexAfter(displayedEntryIndex))} onChangeFavouriteStatus={() => onChangeFavouriteStatus(vocabularyItem.id, !vocabularyItem.isFavourite)} /> : <Flashcard key={`${activeSession.id}:${displayedEntryIndex}:${undoRevision}`} savedDecision={displayedEntry.manualWordState ?? displayedEntry.selfAssessment} activeEntryIndex={displayedEntryIndex} assessmentFeedback={assessmentFeedback?.action} isShowingNextCard={isShowingNextCard} isRevealed={displayedEntry.revealedAt !== undefined} isWaitingForNextEntry={isSessionComplete || activeEntry === undefined} sessionType={assessmentType} settings={activeSession.toData().settings} vocabularyItem={vocabularyItem} onAssessmentFeedback={startAssessmentFeedback} onAssessEntry={onAssessEntry} onChangeFavouriteStatus={onChangeFavouriteStatus} onEditVocabularyItem={onEditVocabularyItem} onManuallySetWordState={onManuallySetWordState} onRevealEntry={onRevealEntry} />}
      {vocabularyItem?.wordState === wordStates.learning ? <ExerciseCoverage compact deferred successfulExercises={vocabularyItem.successfulExercises} scoreReady={vocabularyItem.learningScore >= learningData.preferences.learningScoreThreshold} /> : null}
      <nav aria-label={t('cardNavigation')} className="mt-5 flex items-center justify-between gap-3" inert={assessmentFeedback !== undefined || isPopupOpen}>
        <div className="flex flex-col items-center gap-1.5">
          <button aria-keyshortcuts="Shift+ArrowLeft" title="Shift+←" className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700 disabled:opacity-45 focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={activeEntryIndex === 0} onClick={() => onNavigateCard(activeEntryIndex - 1)} type="button">{t('previousCard')}</button>
          <NavigationKeys arrow="←" />
        </div>
        <span className="text-sm text-slate-600">{activeEntryIndex < activeSession.entries.length ? `${activeEntryIndex + 1} / ${activeSession.isUnlimited ? activeSession.entries.length + activeSession.candidateVocabularyItemIds.length : totalEntryCount}` : t('finishSession')}</span>
        <div className="flex flex-col items-center gap-1.5">
          <button aria-keyshortcuts="Shift+ArrowRight" title="Shift+→" className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-700 disabled:opacity-45 focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={activeEntry === undefined} onClick={() => onNavigateCard(activeSession.nextEntryIndexAfter(activeEntryIndex))} type="button">{t('nextCard')}</button>
          <NavigationKeys arrow="→" />
        </div>
      </nav>
      <div className="mt-3 text-center"><button aria-keyshortcuts="Control+z" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 disabled:opacity-45 focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={!canUndo || isSessionComplete || isPopupOpen || isMenuOpen || shortcutsDisabled} onClick={undo} type="button">{t('undoSessionChange')}<span aria-hidden="true" className="ml-2 text-xs font-normal">Ctrl+Z</span></button></div>
    </section>
  )
}

function Flashcard({ savedDecision, activeEntryIndex, assessmentFeedback, isShowingNextCard, isRevealed, isWaitingForNextEntry, sessionType, settings, vocabularyItem, onAssessmentFeedback, onAssessEntry, onChangeFavouriteStatus, onEditVocabularyItem, onManuallySetWordState, onRevealEntry }: { savedDecision?: SelfAssessment; activeEntryIndex: number; assessmentFeedback?: AssessmentAction; isShowingNextCard: boolean; isRevealed: boolean; isWaitingForNextEntry: boolean; sessionType: string; settings: SessionSettingsData; vocabularyItem: ResolvedVocabularyItemData; onAssessmentFeedback(action: AssessmentAction): void; onRevealEntry(entryIndex: number): void; onAssessEntry(entryIndex: number, selfAssessment: SelfAssessment): void; onChangeFavouriteStatus(vocabularyItemId: VocabularyItemId, isFavourite: boolean): void; onEditVocabularyItem(vocabularyItemId: VocabularyItemId): void; onManuallySetWordState(entryIndex: number, wordState: typeof wordStates[keyof typeof wordStates]): void }) {
  const { t } = useInterfaceLanguage()
  const { isPopupOpen } = useAppPopup()
  const { stop: stopPronunciation } = usePronunciation()
  const [visibleSide, setVisibleSide] = useState<'first' | 'other'>(isRevealed ? 'other' : 'first')
  const [areRemainingTranslationsVisible, setAreRemainingTranslationsVisible] = useState(false)
  const [completionMotion, setCompletionMotion] = useState<{ entryIndex: number; motion: CardMotion }>()
  const [swipeMotion, setSwipeMotion] = useState<CardMotion>()
  const [isSwipeInProgress, setIsSwipeInProgress] = useState(false)
  const [swipeFeedback, setSwipeFeedback] = useState<{ accent: AssessmentAction['accent']; progress: number }>()
  const completionStarted = useRef(false)
  const swipeTimeout = useRef<number | undefined>(undefined)
  const swipeStart = useRef<SwipeStart | undefined>(undefined)
  const shouldIgnoreNextCardClick = useRef(false)
  const firstSideIsGerman = settings.firstCardSide === cardSides.german
  const isGermanVisible = visibleSide === 'first' ? firstSideIsGerman : !firstSideIsGerman
  const visibleSideLabel = t(isGermanVisible ? 'cardSideGerman' : 'cardSideRussian')
  const entryCompletionMotion = completionMotion?.entryIndex === activeEntryIndex ? completionMotion.motion : undefined
  const isCompletingEntry = isPopupOpen || assessmentFeedback !== undefined || entryCompletionMotion !== undefined || isWaitingForNextEntry
  const actions = assessmentActions(sessionType, t)

  useEffect(() => () => stopPronunciation(), [stopPronunciation, isGermanVisible, isCompletingEntry])

  useLayoutEffect(() => {
    window.clearTimeout(swipeTimeout.current)
    setVisibleSide(isRevealed ? 'other' : 'first')
    setAreRemainingTranslationsVisible(false)
    setCompletionMotion(undefined)
    setSwipeMotion(undefined)
    setIsSwipeInProgress(false)
    setSwipeFeedback(undefined)
    completionStarted.current = false
    swipeStart.current = undefined
    shouldIgnoreNextCardClick.current = false
  }, [activeEntryIndex, isRevealed])

  useEffect(() => () => {
    window.clearTimeout(swipeTimeout.current)
  }, [])

  const completeEntry = (action: AssessmentAction, onComplete: () => void) => {
    if (isCompletingEntry || completionStarted.current) return
    completionStarted.current = true
    setCompletionMotion({ entryIndex: activeEntryIndex, motion: motionForWordState(action.value) })
    setSwipeFeedback(undefined)
    onAssessmentFeedback(action)
    onComplete()
  }

  const assessEntry = (selfAssessment: SelfAssessment) => {
    const action = Object.values(actions).find((action) => action?.value === selfAssessment)
    if (action !== undefined) completeEntry(action, () => onAssessEntry(activeEntryIndex, selfAssessment))
  }

  const flipCard = () => {
    if (shouldIgnoreNextCardClick.current) {
      shouldIgnoreNextCardClick.current = false
      return
    }
    if (isCompletingEntry) return
    if (!isRevealed) {
      onRevealEntry(activeEntryIndex)
    }
    setVisibleSide((side) => side === 'first' ? 'other' : 'first')
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing) return
      if (event.target instanceof Element && event.target.closest('a, input, button, select, textarea, summary, [role="menu"], [role="menuitem"]')) {
        return
      }
      if (isCompletingEntry) return
      if (event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault()
        flipCard()
        return
      }
      if (!isRevealed) {
        return
      }
      const selfAssessment = assessmentForArrowKey(sessionType, event.key)
      if (selfAssessment !== undefined) {
        event.preventDefault()
        assessEntry(selfAssessment)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeEntryIndex, isCompletingEntry, isRevealed, onAssessmentFeedback, onAssessEntry, onRevealEntry, sessionType, t])

  const startSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    if (!isRevealed || isCompletingEntry || event.pointerType !== 'touch' || event.target instanceof Element && event.target.closest('button, a, input, select, textarea, summary, [role="menu"], [role="menuitem"]')) return
    window.clearTimeout(swipeTimeout.current)
    swipeStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
    setIsSwipeInProgress(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const moveSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const start = swipeStart.current
    if (start === undefined || start.pointerId !== event.pointerId) return
    const distanceX = event.clientX - start.x
    const distanceY = event.clientY - start.y
    if (Math.abs(distanceX) > 8 || Math.abs(distanceY) > 8) shouldIgnoreNextCardClick.current = true
    setSwipeMotion({ transform: `translate(${distanceX}px, ${distanceY}px)`, transformOrigin: 'center' })
    const selfAssessment = assessmentForSwipe(sessionType, distanceX, distanceY, 0)
    const action = Object.values(actions).find((action) => action?.value === selfAssessment)
    setSwipeFeedback(action === undefined ? undefined : { accent: action.accent, progress: Math.min(1, Math.max(Math.abs(distanceX), Math.abs(distanceY)) / 80) })
  }

  const endSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const start = swipeStart.current
    if (start === undefined || start.pointerId !== event.pointerId) return
    swipeStart.current = undefined
    const selfAssessment = assessmentForSwipe(sessionType, event.clientX - start.x, event.clientY - start.y)
    setIsSwipeInProgress(false)
    if (selfAssessment !== undefined) {
      setSwipeMotion(undefined)
      assessEntry(selfAssessment)
      return
    }
    returnSwipeToRest()
  }

  const cancelSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    if (swipeStart.current?.pointerId !== event.pointerId) return
    swipeStart.current = undefined
    setIsSwipeInProgress(false)
    returnSwipeToRest()
  }

  const returnSwipeToRest = () => {
    setSwipeFeedback((feedback) => feedback === undefined ? undefined : { ...feedback, progress: 0 })
    setSwipeMotion({ transform: 'translate(0, 0)', transformOrigin: 'center' })
    swipeTimeout.current = window.setTimeout(() => {
      setSwipeMotion(undefined)
      setSwipeFeedback(undefined)
    }, 300)
  }

  const cardMotion = entryCompletionMotion ?? swipeMotion
  const cardCanvas = <article data-accent={savedDecision === undefined ? undefined : accentForAssessment(savedDecision)} className={`flashcard relative h-[40rem] cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md focus-within:ring-4 focus-within:ring-blue-100 max-[480px]:h-[27rem] sm:h-[33rem] ${entryCompletionMotion === undefined ? '' : 'flashcard-exiting'} ${isCompletingEntry ? 'pointer-events-none' : ''}`} key={activeEntryIndex} inert={isCompletingEntry} style={{ touchAction: isRevealed ? 'none' : undefined, transform: cardMotion?.transform, transformOrigin: cardMotion?.transformOrigin, transitionDuration: isSwipeInProgress ? '0ms' : entryCompletionMotion === undefined && cardMotion !== undefined ? '160ms' : undefined }} onClick={flipCard} onPointerCancel={cancelSwipe} onPointerDown={startSwipe} onPointerMove={moveSwipe} onPointerUp={endSwipe}>
    <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 text-sm font-semibold text-slate-600"><span className="inline-flex items-center gap-2">{visibleSideLabel}<VocabularyOriginBadge vocabularyItemId={vocabularyItem.id} /></span><div className="flex items-center gap-2"><button aria-label={t(vocabularyItem.isFavourite ? 'removeFavourite' : 'addFavourite')} className={`card-action ${vocabularyItem.isFavourite ? 'text-yellow-500' : 'text-slate-700'}`} disabled={isCompletingEntry} type="button" onClick={(event) => { event.stopPropagation(); onChangeFavouriteStatus(vocabularyItem.id, !vocabularyItem.isFavourite) }}><span aria-hidden="true">{vocabularyItem.isFavourite ? '★' : '☆'}</span></button><MoreActions disabled={isCompletingEntry} isRevealed={isRevealed} onChangeWordState={(wordState) => completeEntry({ label: t(wordStateMessageKeys[wordState]), value: wordState, accent: accentForAssessment(wordState) }, () => onManuallySetWordState(activeEntryIndex, wordState))} onEdit={() => onEditVocabularyItem(vocabularyItem.id)} /></div></div>
    <div className="h-[calc(100%-4.25rem)] overflow-hidden px-6 py-8 max-[480px]:py-6 sm:px-10 sm:py-12">{isGermanVisible ? <GermanCardSide vocabularyItem={vocabularyItem} /> : <RussianCardSide areRemainingTranslationsVisible={areRemainingTranslationsVisible} disabled={isCompletingEntry} onToggleRemainingTranslations={() => setAreRemainingTranslationsVisible((visible) => !visible)} vocabularyItem={vocabularyItem} />}</div>
  </article>

  return <div className="mt-4">
    <div className="relative isolate">
      <div aria-hidden="true" className="assessment-backdrop pointer-events-none absolute inset-0 rounded-2xl" data-accent={assessmentFeedback?.accent ?? swipeFeedback?.accent} style={{ opacity: assessmentFeedback === undefined ? swipeFeedback?.progress ?? 0 : isShowingNextCard ? 0 : 1, transitionDuration: isSwipeInProgress ? '0ms' : undefined }} />
      {cardCanvas}
      <div aria-live="polite" aria-atomic="true" className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center" role="status">
        {assessmentFeedback === undefined ? null : <p className="assessment-decision text-3xl font-bold tracking-tight sm:text-4xl" data-accent={assessmentFeedback.accent}>{assessmentFeedback.label}</p>}
      </div>
    </div>
    <div className="session-controls relative mt-4">
      <div aria-hidden={isRevealed} className="session-control-panel absolute inset-x-0 top-0" data-visible={!isRevealed} inert={isRevealed || isCompletingEntry}>
        <button className="reveal-button w-full rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-200" disabled={isRevealed || isCompletingEntry} type="button" onClick={flipCard}>{t('revealAnswer')}</button>
        <div className="session-space-hint" data-disabled={isCompletingEntry}><KeyboardHint keyName="space" /></div>
      </div>
      <div aria-hidden={!isRevealed} className="session-control-panel grid grid-cols-[40%_20%_40%] gap-y-3" data-visible={isRevealed} inert={!isRevealed || isCompletingEntry}>
        <AssessmentButton action={actions.exclude} className="col-span-3 max-w-[40%] justify-self-center" disabled={!isRevealed || isCompletingEntry} selected={assessmentFeedback?.value === actions.exclude.value} onAssess={assessEntry} />
        <AssessmentButton action={actions.negative} className="" disabled={!isRevealed || isCompletingEntry} selected={assessmentFeedback?.value === actions.negative.value} onAssess={assessEntry} />
        <div aria-hidden="true" className="session-arrow-hints" data-disabled={isCompletingEntry}>
          <KeyboardHint keyName="up" />
          <KeyboardHint keyName="left" />
          {actions.known === undefined ? <span /> : <KeyboardHint keyName="down" />}
          <KeyboardHint keyName="right" />
        </div>
        <AssessmentButton action={actions.positive} className="col-start-3" disabled={!isRevealed || isCompletingEntry} selected={assessmentFeedback?.value === actions.positive.value} onAssess={assessEntry} />
        {actions.known === undefined ? <span aria-hidden="true" className="invisible col-span-3 w-full max-w-[40%] justify-self-center rounded-xl border border-transparent px-4 py-3 text-center font-semibold">{t('selfAssessmentKnown')}</span> : <AssessmentButton action={actions.known} className="col-span-3 max-w-[40%] justify-self-center" disabled={!isRevealed || isCompletingEntry} selected={assessmentFeedback?.value === actions.known.value} onAssess={assessEntry} />}
      </div>
    </div>
  </div>
}

function GermanCardSide({ vocabularyItem, compact, hideWord }: { vocabularyItem: ResolvedVocabularyItemData; compact?: boolean; hideWord?: boolean }) {
  const { t } = useInterfaceLanguage()
  const wordType = getWordType(vocabularyItem)
  const headword = getGermanHeadword(vocabularyItem)
  return <div>
    {!compact && <div className="flex flex-wrap gap-2 text-sm font-semibold text-slate-600"><span>{vocabularyItem.level}</span><span aria-hidden="true">/</span><span>{t(wordType)}</span></div>}
    {!hideWord && <div className={compact ? "flex items-center gap-2" : "mt-5 flex items-start gap-3 max-[480px]:mt-3"}>{wordType === 'expression' ? <p className="vocabulary-headword min-w-0 flex-1 text-2xl font-bold text-slate-950 wrap-anywhere sm:text-3xl" lang="de">{headword}</p> : <FittedText className="vocabulary-headword min-w-0 flex-1 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl" minimumFontSize={18}>{headword}</FittedText>}<PronunciationButton size="session" text={headword} /></div>}
    {'nominative' in vocabularyItem ? <dl className="mt-2 flex flex-wrap items-center gap-x-5 text-sm"><Info label={t('nounGender')} value={vocabularyItem.gender} /><Info pronounce label={t('nounPlural')} value={vocabularyItem.plural} /></dl> : 'positive' in vocabularyItem ? <dl className="mt-2 flex flex-wrap gap-x-5 text-sm"><Info pronounce label={t('comparative')} value={vocabularyItem.comparative} /><Info pronounce label={t('superlative')} value={vocabularyItem.superlative} /></dl> : 'headword' in vocabularyItem ? null : <dl className="mt-2 flex flex-wrap items-center gap-x-5 text-sm"><Info pronounce label={t('verbHelperVerb')} value={vocabularyItem.helper_verb} /><Info label={t('verbConjugationType')} value={vocabularyItem.conjugation_type} /><Info pronounce label={t('verbPresent')} value={vocabularyItem.present} /><Info pronounce label={t('verbPreterite')} value={vocabularyItem.preterite} /><Info pronounce label={t('verbPerfect')} value={vocabularyItem.perfect} /></dl>}
    <VocabularySenses headword={headword} senses={vocabularyItem.senses} />
  </div>
}

function RussianCardSide({ areRemainingTranslationsVisible, disabled, onToggleRemainingTranslations, vocabularyItem }: { areRemainingTranslationsVisible: boolean; disabled: boolean; onToggleRemainingTranslations(): void; vocabularyItem: ResolvedVocabularyItemData }) {
  const { t } = useInterfaceLanguage()
  const wordType = getWordType(vocabularyItem)
  const headerTranslations = vocabularyItem.translations.slice(0, 3)
  const remainingTranslations = vocabularyItem.translations.slice(3)
  return <div><div className="flex flex-wrap gap-2 text-sm font-semibold text-slate-600"><span>{vocabularyItem.level}</span><span aria-hidden="true">/</span><span>{t(wordType)}</span></div><FittedText className="mt-5 text-3xl font-bold tracking-tight text-slate-950 max-[480px]:mt-3 sm:text-4xl" minimumFontSize={16}>{headerTranslations.join(', ')}</FittedText>{remainingTranslations.length > 0 ? <div className="mt-8 border-t border-slate-100 pt-6"><button className="text-sm font-semibold text-blue-700 underline decoration-blue-200 underline-offset-4 disabled:cursor-not-allowed disabled:opacity-45 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={disabled} type="button" onClick={(event) => { event.stopPropagation(); onToggleRemainingTranslations() }}>{t(areRemainingTranslationsVisible ? 'showLess' : 'showMore')}</button>{areRemainingTranslationsVisible ? <p className="mt-3 text-lg font-semibold text-slate-700">{remainingTranslations.join(', ')}</p> : null}</div> : null}</div>
}

function Info({ label, value, pronounce = false }: { label: string; value?: string; pronounce?: boolean }) {
  if (value === undefined || value.trim() === '') return null
  return <div className="flex min-h-9 min-w-0 items-center gap-2"><dt className="text-slate-600">{label}</dt><dd className="flex min-w-0 items-center gap-1 font-semibold text-slate-950 wrap-anywhere">{value}{pronounce && value !== '-' ? <PronunciationButton text={value} /> : null}</dd></div>
}

function FittedText({ children, className, minimumFontSize }: { children: string; className: string; minimumFontSize: number }) {
  const text = useRef<HTMLParagraphElement>(null)
  const [fontSize, setFontSize] = useState<number>()

  useLayoutEffect(() => {
    const textElement = text.current
    if (textElement === null) return

    const fit = () => {
      textElement.style.removeProperty('font-size')
      const preferredFontSize = Number.parseFloat(window.getComputedStyle(textElement).fontSize)
      const fittedFontSize = Math.max(minimumFontSize, Math.floor(preferredFontSize * Math.min(1, textElement.clientWidth / textElement.scrollWidth)))
      textElement.style.fontSize = `${fittedFontSize}px`
      setFontSize((currentFontSize) => currentFontSize === fittedFontSize ? currentFontSize : fittedFontSize)
    }

    const resizeObserver = new ResizeObserver(fit)
    resizeObserver.observe(textElement)
    fit()
    return () => resizeObserver.disconnect()
  }, [children, minimumFontSize])

  return <p className={`${className} overflow-hidden whitespace-nowrap leading-normal`} ref={text} style={fontSize === undefined ? undefined : { fontSize: `${fontSize}px` }}>{children}</p>
}

interface AssessmentAction {
  label: string
  value: SelfAssessment
  accent: 'excluded' | 'unknown' | 'learning' | 'known'
}

const wordStateMessageKeys = { [wordStates.new]: 'wordStateNew', [wordStates.learning]: 'wordStateLearning', [wordStates.known]: 'wordStateKnown', [wordStates.excluded]: 'wordStateExcluded' } as const

function assessmentActions(sessionType: string, t: ReturnType<typeof useInterfaceLanguage>['t']): { exclude: AssessmentAction; negative: AssessmentAction; positive: AssessmentAction; known?: AssessmentAction } {
  const isKnowledgeCheck = sessionType === sessionTypes.knowledgeCheck
  return {
    exclude: { label: t('exclude'), value: wordStates.excluded, accent: 'excluded' },
    negative: { label: t('selfAssessmentUnknown'), value: isKnowledgeCheck ? wordStates.new : recallSelfAssessments.incorrect, accent: 'unknown' },
    positive: { label: t(isKnowledgeCheck ? 'selfAssessmentLearning' : 'selfAssessmentKnown'), value: isKnowledgeCheck ? wordStates.learning : recallSelfAssessments.correct, accent: 'learning' },
    known: isKnowledgeCheck ? { label: t('selfAssessmentKnown'), value: wordStates.known, accent: 'known' } : undefined,
  }
}

function assessmentForArrowKey(sessionType: string, key: string): SelfAssessment | undefined {
  if (key === 'ArrowUp') return assessmentForDirection(sessionType, 'up')
  if (key === 'ArrowLeft') return assessmentForDirection(sessionType, 'left')
  if (key === 'ArrowRight') return assessmentForDirection(sessionType, 'right')
  if (key === 'ArrowDown') return assessmentForDirection(sessionType, 'down')
  return undefined
}

function assessmentForSwipe(sessionType: string, distanceX: number, distanceY: number, minimumDistance = 80): SelfAssessment | undefined {
  if (distanceX === 0 && distanceY === 0) return undefined
  const isHorizontal = Math.abs(distanceX) >= Math.abs(distanceY) * 1.5
  const isVertical = Math.abs(distanceY) >= Math.abs(distanceX) * 1.5
  if (isHorizontal && Math.abs(distanceX) >= minimumDistance) return assessmentForDirection(sessionType, distanceX < 0 ? 'left' : 'right')
  if (isVertical && Math.abs(distanceY) >= minimumDistance) return assessmentForDirection(sessionType, distanceY < 0 ? 'up' : 'down')
  return undefined
}

function assessmentForDirection(sessionType: string, direction: 'up' | 'left' | 'right' | 'down'): SelfAssessment | undefined {
  const actions = assessmentActions(sessionType, (messageKey) => messageKey)
  if (direction === 'up') return actions.exclude.value
  if (direction === 'left') return actions.negative.value
  if (direction === 'right') return actions.positive.value
  return actions.known?.value
}

interface CardMotion {
  transform: string
  transformOrigin: string
}

interface SwipeStart {
  pointerId: number
  x: number
  y: number
}

function motionForWordState(selfAssessment: SelfAssessment | typeof wordStates[keyof typeof wordStates]): CardMotion {
  if (selfAssessment === wordStates.new || selfAssessment === recallSelfAssessments.incorrect) return { transform: 'translateX(-50%) rotate(-30deg)', transformOrigin: 'bottom center' }
  if (selfAssessment === wordStates.learning || selfAssessment === recallSelfAssessments.correct) return { transform: 'translateX(50%) rotate(30deg)', transformOrigin: 'bottom center' }
  if (selfAssessment === wordStates.excluded) return { transform: 'translateY(-50%) rotate(30deg)', transformOrigin: 'right center' }
  return { transform: 'translateY(50%) rotate(-30deg)', transformOrigin: 'right center' }
}

function AssessmentButton({ action, className, disabled, selected, onAssess }: { action: AssessmentAction; className: string; disabled: boolean; selected: boolean; onAssess(selfAssessment: SelfAssessment): void }) {
  return <button className={`assessment-button ${className} w-full min-w-0 rounded-xl border px-4 py-3 text-center font-semibold disabled:cursor-not-allowed active:translate-y-px`} data-accent={action.accent} data-selected={selected} disabled={disabled} type="button" onClick={() => onAssess(action.value)}>{action.label}</button>
}

function SessionNavigation({ onOpenProgression, onOpenSessionSetup, onOpenSettings, onOpenVocabulary }: { onOpenProgression(): void; onOpenSessionSetup(): void; onOpenSettings(): void; onOpenVocabulary(): void }) {
  const { t } = useInterfaceLanguage()

  return <PopupMenu menuAriaLabel={t('navigation')} menuClassName="absolute right-0 z-10 mt-2 grid w-60 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-300/40" triggerAriaLabel={t('openNavigation')} triggerClassName="flex rounded-lg border border-slate-300 bg-white px-3 py-2 text-xl font-bold leading-none text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" triggerContent={<span aria-hidden="true">≣</span>}>
    {(onSelect) => <nav aria-label={t('navigation')}><button className="w-full rounded-lg px-3 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={() => { onSelect(); onOpenSessionSetup() }}>{t('startSession')}</button><button className="w-full rounded-lg px-3 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={() => { onSelect(); onOpenProgression() }}>{t('progressionTitle')}</button><button className="w-full rounded-lg px-3 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={() => { onSelect(); onOpenVocabulary() }}>{t('navigationVocabulary')}</button><button className="w-full rounded-lg px-3 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={() => { onSelect(); onOpenSettings() }}>{t('settings')}</button></nav>}
  </PopupMenu>
}

function MoreActions({ disabled, isRevealed, onChangeWordState, onEdit }: { disabled: boolean; isRevealed: boolean; onChangeWordState(wordState: typeof wordStates[keyof typeof wordStates]): void; onEdit(): void }) {
  const { t } = useInterfaceLanguage()
  const actions = [{ label: t('wordStateNew'), value: wordStates.new }, { label: t('wordStateLearning'), value: wordStates.learning }, { label: t('wordStateKnown'), value: wordStates.known }, { label: t('wordStateExcluded'), value: wordStates.excluded }]
  const [menuPage, setMenuPage] = useState<'actions' | 'states'>('actions')
  const [pendingMenuFocus, setPendingMenuFocus] = useState<'actions' | 'states' | undefined>()
  const changeWordStateButton = useRef<HTMLButtonElement>(null)
  const firstWordStateButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (pendingMenuFocus === 'actions') changeWordStateButton.current?.focus()
    if (pendingMenuFocus === 'states') firstWordStateButton.current?.focus()
    if (pendingMenuFocus !== undefined) setPendingMenuFocus(undefined)
  }, [menuPage, pendingMenuFocus])

  const showWordStates = () => {
    setMenuPage('states')
    setPendingMenuFocus('states')
  }

  const showActions = () => {
    setMenuPage('actions')
    setPendingMenuFocus('actions')
  }

  return <PopupMenu menuAriaLabel={t('moreActions')} menuClassName="absolute right-0 z-10 mt-2 grid w-64 gap-1 rounded-xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-300/40" onClose={() => setMenuPage('actions')} triggerAriaLabel={t('moreActions')} triggerClassName="card-action text-slate-700" triggerContent={<span aria-hidden="true">•••</span>} triggerDisabled={disabled}>
    {(onSelect) => !isRevealed ? <><p className="px-1 py-2 text-sm leading-6 text-slate-600">{t('revealBeforeManualStateChange')}</p><button className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={() => { onSelect(); onEdit() }}>{t('edit')}</button></> : menuPage === 'actions' ? <><button className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" ref={changeWordStateButton} role="menuitem" type="button" onClick={showWordStates}>{t('changeWordState')}</button><button className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={() => { onSelect(); onEdit() }}>{t('edit')}</button></> : <>{actions.map((action, index) => <button className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" key={action.value} ref={index === 0 ? firstWordStateButton : undefined} role="menuitem" type="button" onClick={() => { setMenuPage('actions'); onSelect(); onChangeWordState(action.value) }}>{action.label}</button>)}<button className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" role="menuitem" type="button" onClick={showActions}>{t('back')}</button></>}
  </PopupMenu>
}
