import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { documentId, vocabularyItemId } from '../domain/identifiers'
import type { VocabularyItemId } from '../domain/identifiers'
import { createEmptyDataDocument } from '../domain/data-document'
import { LearningData } from '../domain/learning-data'
import type { Session } from '../domain/session'
import type { InterfaceLanguage } from '../domain/preferences'
import { InterfaceLanguageProvider, useInterfaceLanguage } from '../i18n/interface-language-context'
import { messages } from '../i18n/messages'
import { IndexedDbDataDocumentStore } from '../storage/indexed-db-data-document-store'
import { ProgressionView, SessionDetailsView } from '../views/progression-view'
import { SessionsView } from '../views/sessions-view'
import { SessionSetupView } from '../views/session-setup-view'
import { ActiveSessionView } from '../views/active-session-view'
import { SettingsView } from '../views/settings-view'
import { VocabularyEditView, VocabularyView } from '../views/vocabulary-view'
import { VocabularyCreateView } from '../views/vocabulary-create-view'
import { VocabularyItem } from '../domain/vocabulary'
import type { VocabularyItemData, WordState } from '../domain/vocabulary'
import { AppFooter, AppShell } from './app-shell'
import { PopupMenuProvider } from '../components/popup-menu'
import { useAppPopup } from '../components/app-popup'
import { AppNavigation } from './navigation'
import { sessionCardIndex, sessionCardRoute } from './session-card-navigation'
import { SessionFinishingCountdown } from './session-finishing-countdown'
import { SessionUndoHistory } from './session-undo-history'
import { PronunciationProvider } from '../components/pronunciation'
import { CategoryProvider } from '../components/categories'
import { CategoriesView } from '../views/categories-view'
import type { CategoryId } from '../domain/categories'
import { LocalFirstSync } from './local-first-sync'
import { GoogleDriveAccess } from './google-drive-access'
import { GoogleDriveCopyStore } from '../storage/google-drive-copy-store'
import { GoogleSyncDialog, GoogleSyncIndicator, GoogleSyncPanel, useGoogleSyncReminder } from '../components/google-sync'
import { BrowserSyncState } from '../storage/browser-sync-state'
import { PwaCoordinator } from './pwa'
import { OfflineAppNotice, OfflineAppPanel } from '../components/offline-app'
import { useColourScheme } from '../components/appearance-settings'

export function App() {
  const { confirmAction, showError, isPopupOpen } = useAppPopup()
  const dataDocumentStore = useMemo(() => new LocalFirstSync(new IndexedDbDataDocumentStore(), new BrowserSyncState(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '')), [])
  const syncState = useSyncExternalStore(dataDocumentStore.subscribe, dataDocumentStore.snapshot)
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
  const googleBrokerUrl = import.meta.env.VITE_GOOGLE_TOKEN_BROKER_URL ?? ''
  const googleAccess = useMemo(() => new GoogleDriveAccess(googleClientId, undefined, { url: googleBrokerUrl }), [googleClientId, googleBrokerUrl])
  const pwa = useMemo(() => new PwaCoordinator(), [])
  const pwaState = useSyncExternalStore(pwa.subscribe, pwa.snapshot)
  const initialDataDocument = useMemo(
    () => createEmptyDataDocument(documentId(crypto.randomUUID()), new Date().toISOString()),
    [],
  )
  const [dataDocument, setDataDocument] = useState(initialDataDocument)
  const [isLoaded, setIsLoaded] = useState(false)
  const [isSavingCategories, setIsSavingCategories] = useState(false)
  const categorySavePending = useRef(false)
  const navigation = useMemo(() => new AppNavigation(window, import.meta.env.BASE_URL), [])
  const [location, setLocation] = useState(navigation.location)
  const [sessionTransitionData, setSessionTransitionData] = useState<LearningData>()
  const sessionUndo = useMemo(() => new SessionUndoHistory(), [])
  const learningData = LearningData.fromData(dataDocument.learningData)
  const activeSessionId = learningData.activeSession?.id
  const sessionFinishDelaySeconds = learningData.preferences.sessionFinishDelaySeconds
  const finishingCountdown = useMemo(() => new SessionFinishingCountdown(sessionFinishDelaySeconds * 1000), [activeSessionId, sessionFinishDelaySeconds])
  const activeSession = learningData.activeSession
  const isReviewingSessionCard = location.path === '/session/active' && activeSession !== undefined && sessionCardIndex(activeSession, location.search) < activeSession.entries.length
  const discardChangesMessage = messages[learningData.preferences.interfaceLanguage].discardVocabularyChanges
  const labels = messages[learningData.preferences.interfaceLanguage]
  const staleWarningShown = useRef(false)
  useEffect(() => {
    if (!syncState.localChangedElsewhere || staleWarningShown.current) return
    staleWarningShown.current = true
    showError({ title: labels.staleTabTitle, description: labels.staleTabDescription, actionLabel: labels.reloadPage, dismissible: false, onAction: () => {
      navigation.discardChanges()
      navigation.setSaving(false)
      window.location.reload()
    } })
  }, [syncState.localChangedElsewhere, showError, labels, navigation])
  const visualStyle = learningData.preferences.visualStyle
  useColourScheme(learningData.preferences.colourScheme)
  useLayoutEffect(() => {
    const previous = document.documentElement.dataset.visualStyle
    document.documentElement.dataset.visualStyle = visualStyle
    return () => { if (previous === undefined) delete document.documentElement.dataset.visualStyle; else document.documentElement.dataset.visualStyle = previous }
  }, [visualStyle])
  const confirmDiscardChanges = useCallback((description: string) => confirmAction({
    title: labels.discardChangesTitle,
    description,
    actionLabel: labels.discardChangesAction,
    cancelLabel: labels.cancel,
    destructive: true,
  }), [confirmAction, labels])
  const setUnsavedVocabularyChanges = useCallback((hasChanges: boolean) => {
    navigation.setUnsavedChanges(hasChanges, discardChangesMessage)
    if (!hasChanges && dataDocumentStore.snapshot().status === 'deferred') void dataDocumentStore.check()
  }, [navigation, discardChangesMessage, dataDocumentStore])
  const { navigate } = navigation
  pwa.canApplyUpdate = () => isLoaded && learningData.activeSession === undefined && navigation.canReload && !dataDocumentStore.hasPendingLocalSaves && !dataDocumentStore.hasFailedLocalSave && !categorySavePending.current && !syncState.replacing && !isPopupOpen && !isSyncPopupOpen
  pwa.beforeReload = () => navigation.setSaving(false)
  useEffect(() => pwa.connect(import.meta.env.BASE_URL, import.meta.env.PROD), [pwa])

  useEffect(() => {
    dataDocumentStore.onReplacement = (document) => { sessionUndo.clear(); setDataDocument(document); setSessionTransitionData(undefined); navigation.discardChanges(); navigation.setSaving(false); navigate('/progression') }
    return () => { dataDocumentStore.onReplacement = undefined }
  }, [dataDocumentStore, navigate, navigation, sessionUndo])

  useEffect(() => {
    navigation.setSaving(syncState.replacing || pwaState.applying)
  }, [navigation, syncState.replacing, pwaState.applying])

  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible' && navigator.onLine) void dataDocumentStore.check() }
    const timer = window.setInterval(check, 30000)
    window.addEventListener('focus', check); window.addEventListener('online', check); document.addEventListener('visibilitychange', check)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', check); window.removeEventListener('online', check); document.removeEventListener('visibilitychange', check); googleAccess.release(); dataDocumentStore.disconnect(false) }
  }, [dataDocumentStore, googleAccess])

  useEffect(() => {
    if (isReviewingSessionCard) finishingCountdown.reset()
  }, [finishingCountdown, isReviewingSessionCard, location.search])

  useEffect(() => navigation.connect(setLocation, confirmDiscardChanges), [navigation, confirmDiscardChanges])

  useEffect(() => {
    let isMounted = true

    void dataDocumentStore
      .load()
      .then((storedDataDocument) => {
        if (!isMounted) {
          return
        }

        if (storedDataDocument === undefined) {
          void dataDocumentStore.save(initialDataDocument)
        } else {
          setDataDocument(storedDataDocument)
        }

        setIsLoaded(true)
      })
      .catch((error: unknown) => {
        console.error('Could not load the local Data document.', error)
        if (isMounted) {
          setIsLoaded(true)
        }
      })

    return () => {
      isMounted = false
    }
  }, [dataDocumentStore, initialDataDocument])

  useEffect(() => {
    if (isLoaded && googleAccess.restore()) void dataDocumentStore.connect(new GoogleDriveCopyStore(googleAccess.getToken, fetch, googleAccess.rejectToken))
  }, [isLoaded, dataDocumentStore, googleAccess])

  const setInterfaceLanguage = (interfaceLanguage: InterfaceLanguage) => {
    sessionUndo.clear()
    const nextLearningData = learningData.withPreferences(
      learningData.preferences.withInterfaceLanguage(interfaceLanguage),
    )
    const nextDataDocument = {
      ...dataDocument,
      updatedAt: new Date().toISOString(),
      learningData: nextLearningData.toData(),
    }

    setDataDocument(nextDataDocument)
    void dataDocumentStore.save(nextDataDocument).catch((error: unknown) => {
      console.error('Could not save the local Data document.', error)
    })
  }

  const saveLearningData = (nextLearningData: LearningData, preserveUndo = false) => {
    if (!preserveUndo || nextLearningData.activeSession === undefined) sessionUndo.clear()
    const nextDataDocument = {
      ...dataDocument,
      updatedAt: new Date().toISOString(),
      learningData: nextLearningData.toData(),
    }
    setDataDocument(nextDataDocument)
    void dataDocumentStore.save(nextDataDocument).catch((error: unknown) => {
      console.error('Could not save the local Data document.', error)
    })
  }

  const saveSessionChange = (nextLearningData: LearningData, entryIndex: number) => {
    sessionUndo.record(learningData, entryIndex)
    saveLearningData(nextLearningData, true)
  }

  const undoSessionChange = () => {
    const previous = sessionUndo.undo(learningData)
    if (previous === undefined) return
    setSessionTransitionData(undefined)
    saveLearningData(previous.learningData, true)
    navigate(sessionCardRoute(previous.learningData.activeSession!, previous.entryIndex))
  }

  const startSession = (session: Session) => {
    saveLearningData(learningData.startSession(session))
    navigate(sessionCardRoute(session, 0))
  }

  const showActiveSessionEntry = (entryIndex: number) => {
    saveLearningData(learningData.showActiveSessionEntry(entryIndex, new Date().toISOString()), true)
  }

  const showActiveSessionCandidate = (vocabularyItemId: VocabularyItemId) => {
    saveLearningData(learningData.showActiveSessionCandidate(vocabularyItemId, new Date().toISOString()), true)
  }

  const revealActiveSessionEntry = (entryIndex: number) => {
    saveSessionChange(learningData.revealActiveSessionEntry(entryIndex, new Date().toISOString()), entryIndex)
  }

  const assessActiveSessionEntry = (entryIndex: number, selfAssessment: Parameters<LearningData['assessActiveSessionEntry']>[1], advance = true) => {
    const nextLearningData = learningData.assessActiveSessionEntry(entryIndex, selfAssessment, new Date().toISOString())
    saveSessionChange(nextLearningData, entryIndex)
    if (advance) navigate(sessionCardRoute(nextLearningData.activeSession!, nextLearningData.activeSession!.toData().currentEntryIndex))
  }

  // A submission is final. Discard older snapshots so Undo cannot cross that boundary.
  const submitTypedAnswer = (entryIndex: number, input: string, item: VocabularyItemData, reveal: boolean) => {
    saveLearningData(learningData.submitActiveTypedAnswer(entryIndex, input, item, new Date().toISOString(), reveal))
  }

  const prepareMultipleChoice = (entryIndex: number, item: VocabularyItemData, pool: VocabularyItemData[]) => {
    saveLearningData(learningData.prepareActiveMultipleChoice(entryIndex, item, pool), true)
  }

  const submitMultipleChoice = (entryIndex: number, selectedOptionIndex: number | undefined) => {
    saveLearningData(learningData.submitActiveMultipleChoice(entryIndex, selectedOptionIndex, new Date().toISOString()))
  }

  const selectNextActiveSessionCandidatePage = (vocabularyItemIds: VocabularyItemId[]) => {
    const nextLearningData = learningData.selectNextActiveSessionCandidatePage(vocabularyItemIds, new Date().toISOString())
    saveLearningData(nextLearningData, true)
    if (nextLearningData.activeSession === undefined && sessionTransitionData === undefined) {
      navigate('/progression')
    }
  }

  const manuallySetActiveSessionEntryWordState = (entryIndex: number, wordState: Parameters<LearningData['manuallySetActiveSessionEntryWordState']>[1]) => {
    const nextLearningData = learningData.manuallySetActiveSessionEntryWordState(entryIndex, wordState, new Date().toISOString())
    saveSessionChange(nextLearningData, entryIndex)
    navigate(sessionCardRoute(nextLearningData.activeSession!, nextLearningData.activeSession!.toData().currentEntryIndex))
  }

  const endActiveSession = () => {
    saveLearningData(learningData.endActiveSession(new Date().toISOString()))
    navigate('/progression')
  }

  const completeActiveSession = () => {
    saveLearningData(learningData.completeActiveSession(new Date().toISOString()))
    navigate('/progression')
  }

  const startNewSession = async () => {
    if (!await navigation.allowNavigation()) return
    if (learningData.activeSession !== undefined && !await confirmAction({ title: labels.startSession, description: labels.startNewSessionConfirmation, actionLabel: labels.startSession, cancelLabel: labels.cancel, destructive: true })) return
    navigation.discardChanges()
    if (learningData.activeSession !== undefined) saveLearningData(learningData.endActiveSession(new Date().toISOString()))
    navigate('/session/new')
  }

  const changeVocabularyItemWordState = (vocabularyItemId: VocabularyItemId, wordState: Parameters<LearningData['withManualWordState']>[1]) => {
    if (learningData.isVocabularyItemWordStateLocked(vocabularyItemId)) {
      showError({ title: labels.wordStateLockedTitle, description: labels.wordStateLocked, actionLabel: labels.ok })
      return false
    }
    saveLearningData(learningData.withManualWordState(vocabularyItemId, wordState))
    return true
  }

  const changeVocabularyItemFavouriteStatus = (vocabularyItemId: VocabularyItemId, isFavourite: boolean) => {
    const next = learningData.withVocabularyItemFavouriteStatus(vocabularyItemId, isFavourite)
    if (location.path === '/session/active' && activeSession !== undefined) saveSessionChange(next, sessionCardIndex(activeSession, location.search))
    else saveLearningData(next)
  }

  const saveVocabularyItem = async (
    vocabularyItemId: VocabularyItemId,
    germanText: Parameters<LearningData['withVocabularyItemGermanText']>[1],
    translations: Parameters<LearningData['withVocabularyItemTranslations']>[1],
    wordState: Parameters<LearningData['withManualWordState']>[1],
    isFavourite: boolean,
    categoryIds: CategoryId[],
    categorySource: VocabularyItemData,
  ) => {
    const nextLearningData = learningData
      .withVocabularyItemGermanText(vocabularyItemId, germanText)
      .withVocabularyItemTranslations(vocabularyItemId, translations)
      .withManualWordState(vocabularyItemId, wordState)
      .withVocabularyItemFavouriteStatus(vocabularyItemId, isFavourite)
      .withVocabularyItemCategories(categorySource, categoryIds)
    const nextDataDocument = { ...dataDocument, updatedAt: new Date().toISOString(), learningData: nextLearningData.toData() }
    navigation.setSaving(true)
    try {
      await dataDocumentStore.save(nextDataDocument)
      sessionUndo.clear()
      setDataDocument(nextDataDocument)
      navigation.discardChanges()
    } finally {
      navigation.setSaving(false)
    }
  }

  const openVocabularyItemEdit = (vocabularyItemId: VocabularyItemId) => {
    navigation.openVocabularyItemEdit(vocabularyItemId)
  }

  const saveCategories = async (nextLearningData: LearningData) => {
    if (categorySavePending.current) throw new Error('A category operation is already being saved.')
    categorySavePending.current = true
    setIsSavingCategories(true)
    navigation.setSaving(true)
    try {
      const nextDataDocument = { ...dataDocument, updatedAt: new Date().toISOString(), learningData: nextLearningData.toData() }
      await dataDocumentStore.save(nextDataDocument)
      sessionUndo.clear()
      setDataDocument(nextDataDocument)
    } finally {
      categorySavePending.current = false
      setIsSavingCategories(false)
      navigation.setSaving(false)
    }
  }

  const addVocabularyItem = async (item: VocabularyItemData, wordState: WordState, isFavourite: boolean, categoryIds: CategoryId[]) => {
    const usedIds = [...learningData.userAddedVocabularyItems.map((candidate) => candidate.id), ...learningData.vocabularyLearningRecords.map((record) => record.vocabularyItemId)]
    const id = vocabularyItemId(usedIds.reduce<number>((lowest, usedId) => Math.min(lowest, usedId), 0) - 1)
    const sourceItem = { ...item, id }
    const nextLearningData = learningData
      .withUserAddedVocabularyItem(VocabularyItem.fromData(sourceItem))
      .withManualWordState(id, wordState)
      .withVocabularyItemFavouriteStatus(id, isFavourite)
      .withVocabularyItemCategories(sourceItem, categoryIds)
    const nextDataDocument = { ...dataDocument, updatedAt: new Date().toISOString(), learningData: nextLearningData.toData() }
    navigation.setSaving(true)
    try {
      await dataDocumentStore.save(nextDataDocument)
    } finally {
      navigation.setSaving(false)
    }
    sessionUndo.clear()
    setDataDocument(nextDataDocument)
    navigation.discardChanges()
    navigate(`/vocabulary?item=${id}`)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const clearData = () => {
    sessionUndo.clear()
    googleAccess.disconnect()
    dataDocumentStore.disconnect()
    dataDocumentStore.forgetSyncBase()
    const nextDataDocument = createEmptyDataDocument(dataDocument.documentId, new Date().toISOString())
    setDataDocument(nextDataDocument)
    void dataDocumentStore.save(nextDataDocument).catch((error: unknown) => console.error('Could not clear the local Data document.', error))
    navigate('/progression')
  }

  const representedSessionId = new URLSearchParams(location.search).get('session')
  const visibleActiveSession = learningData.activeSession ?? sessionTransitionData?.activeSession
  const route = isLoaded && location.path === '/session/active' && (visibleActiveSession === undefined || representedSessionId !== null && representedSessionId !== visibleActiveSession.id) ? '/progression' : location.path
  const isSyncPopupOpen = useGoogleSyncReminder(syncState, dataDocumentStore, isLoaded && route !== '/session/active' && !pwaState.applying)
  dataDocumentStore.canReplaceLocal = () => isLoaded && !['/session/active', '/session/new'].includes(navigation.location.path) && document.visibilityState === 'visible' && navigation.canReload && !document.querySelector('main form, [aria-modal="true"]') && !isPopupOpen && !isSyncPopupOpen && !categorySavePending.current && !pwaState.applying
  useEffect(() => {
    if (syncState.status === 'deferred' && dataDocumentStore.canReplaceLocal()) void dataDocumentStore.check()
  }, [dataDocumentStore, route, isPopupOpen, isSyncPopupOpen, isSavingCategories, syncState.status])
  const vocabularyEditMatch = route.match(/^\/vocabulary\/(-?\d+)\/edit$/)
  const sessionDetailsMatch = route.match(/^\/sessions\/([^/]+)$/)

  useEffect(() => {
    if (location.path === '/session/active' && route !== location.path) navigate(route, true)
    else navigation.canonicalize(route)
  }, [navigation, location, route])

  return (
    <InterfaceLanguageProvider
      preferences={learningData.preferences}
      interfaceLanguage={learningData.preferences.interfaceLanguage}
      setInterfaceLanguage={setInterfaceLanguage}
    >
      {isLoaded ? (
        <PopupMenuProvider>
          <PronunciationProvider scope={`${route}${location.search}`} rates={learningData.preferences.pronunciationRates}>
          <CategoryProvider categories={learningData.categories}>
          {pwaState.applying ? <div className="fixed inset-0 z-50 grid place-items-center bg-white p-8 text-center font-semibold text-slate-950" role="status">{labels.pwaApplying}</div> : null}
          <div inert={isSavingCategories || syncState.replacing || pwaState.applying || isSyncPopupOpen}>
          <AppShell syncIndicator={<GoogleSyncIndicator state={syncState} onOpenSettings={() => { void navigate('/settings#google-sync').then((opened) => { if (opened) requestAnimationFrame(() => document.getElementById('google-sync')?.scrollIntoView({ block: 'start' })) }) }} />} onOpenCategories={() => navigate('/categories')} dailyStreakHistory={learningData.dailyStreakHistory} hasActiveSession={learningData.activeSession !== undefined} isActiveSessionView={route === '/session/active'} hasVocabularyCreateButton={route === '/vocabulary'} onContinueSession={() => navigate('/session/active')} onOpenProgression={() => navigate('/progression')} onOpenSessionSetup={startNewSession} onOpenSettings={() => navigate('/settings')} onOpenVocabulary={() => navigate('/vocabulary')} onOpenSessions={() => navigate('/sessions')}>
          <OfflineAppNotice state={pwaState} pwa={pwa} />
          {route === '/progression' ? (
            <ProgressionView
              learningData={learningData}
              onChangeFavouriteStatus={changeVocabularyItemFavouriteStatus}
              onChangeWordState={changeVocabularyItemWordState}
              onEditVocabularyItem={openVocabularyItemEdit}
              onOpenSessionDetails={(sessionId) => navigate(`/sessions/${sessionId}`, false, undefined, '/progression')}
              onContinueSession={() => navigate('/session/active')}
              onOpenSessions={() => navigate('/sessions')}
              onOpenVocabulary={navigate}
              onStartSession={startNewSession}
            />
          ) : route === '/sessions' ? (
            <SessionsView learningData={learningData} locationSearch={location.search} onNavigate={navigate} onContinue={() => navigate('/session/active')} onOpenDetails={(sessionId) => navigate(`/sessions/${sessionId}`, false, undefined, navigation.href)} />
          ) : route.startsWith('/sessions/') ? (
            <SessionDetailsView learningData={learningData} onChangeFavouriteStatus={changeVocabularyItemFavouriteStatus} onChangeWordState={changeVocabularyItemWordState} onEditVocabularyItem={openVocabularyItemEdit} onBack={() => navigate(location.sessionDetailsReturnPath ?? '/progression')} backMessageKey={location.sessionDetailsReturnPath?.startsWith('/sessions') ? 'backToSessions' : 'backToProgression'} sessionId={sessionDetailsMatch === null ? undefined : sessionDetailsMatch[1]} />
          ) : route === '/vocabulary' ? (
            <VocabularyView
              learningData={learningData}
              locationSearch={location.search}
              onChangeFavouriteStatus={changeVocabularyItemFavouriteStatus}
              onChangeWordState={changeVocabularyItemWordState}
              onEditVocabularyItem={openVocabularyItemEdit}
              onNavigate={navigate}
              onCreateVocabularyItem={(returnPath) => { navigate('/vocabulary/new', false, returnPath); window.scrollTo({ top: 0, behavior: 'instant' }) }}
              onSaveCategories={saveCategories}
            />
          ) : route === '/categories' ? (
            <CategoriesView learningData={learningData} onSave={saveCategories} onOpenWords={(id) => navigate(`/vocabulary?category=${id}`)} />
          ) : route === '/vocabulary/new' ? (
            <VocabularyCreateView learningData={learningData} onBack={() => navigate(location.vocabularyEditReturnPath ?? '/vocabulary')} onAddVocabularyItem={addVocabularyItem} onEditVocabularyItem={openVocabularyItemEdit} onUnsavedChangesChange={setUnsavedVocabularyChanges} />
          ) : route.startsWith('/vocabulary/') ? (
            <VocabularyEditView
              learningData={learningData}
              onBack={() => navigate(location.vocabularyEditReturnPath ?? '/vocabulary', false, undefined, location.sessionDetailsReturnPath)}
              onSaveVocabularyItem={saveVocabularyItem}
              onUnsavedChangesChange={setUnsavedVocabularyChanges}
              vocabularyItemId={vocabularyEditMatch === null ? undefined : Number(vocabularyEditMatch[1]) as VocabularyItemId}
            />
          ) : route === '/session/new' ? (
            <SessionSetupView learningData={learningData} onSessionStarted={startSession} />
          ) : route === '/settings' ? (
            <SettingsView onChangeAppearance={(preferences) => saveLearningData(learningData.withPreferences(preferences))} offlinePanel={<OfflineAppPanel state={pwaState} pwa={pwa} />} onChangeVisualStyle={(style) => saveLearningData(learningData.withPreferences(learningData.preferences.withVisualStyle(style)))} syncPanel={<GoogleSyncPanel state={syncState} sync={dataDocumentStore} access={googleAccess} configured={Boolean(googleClientId)} allowReplacement={() => navigation.allowNavigation()} onClearBoth={() => dataDocumentStore.clearBoth(createEmptyDataDocument(dataDocument.documentId, new Date().toISOString()))} />} onChangePronunciationRates={(rates) => saveLearningData(learningData.withPreferences(learningData.preferences.withPronunciationRates(rates)))} onClearData={clearData} preferences={learningData.preferences} onChangeSessionFinishDelay={(seconds) => saveLearningData(learningData.withPreferences(learningData.preferences.withSessionFinishDelaySeconds(seconds)))} onChangeLearningScoreThreshold={(threshold) => saveLearningData(learningData.withPreferences(learningData.preferences.withLearningScoreThreshold(threshold)))} />
          ) : (
            <ActiveSessionView
              canUndo={sessionUndo.canUndo}
              onUndo={undoSessionChange}
              shortcutsDisabled={isSavingCategories || syncState.replacing || pwaState.applying}
              finishingCountdown={finishingCountdown}
              onSelectFinishingPosition={() => saveLearningData(learningData.selectActiveSessionFinishingPosition(new Date().toISOString()), true)}
              locationSearch={location.search}
              onNavigateCard={(index, replace = false) => { if (learningData.activeSession !== undefined) navigate(sessionCardRoute(learningData.activeSession, index), replace) }}
              isSessionComplete={learningData.activeSession === undefined}
              learningData={learningData.activeSession === undefined ? sessionTransitionData ?? learningData : learningData}
              onAssessmentTransitionChange={setSessionTransitionData}
              onAssessEntry={assessActiveSessionEntry}
              onSubmitTypedAnswer={submitTypedAnswer}
              onPrepareMultipleChoice={prepareMultipleChoice}
              onSubmitMultipleChoice={submitMultipleChoice}
              onChangeFavouriteStatus={changeVocabularyItemFavouriteStatus}
              onCompleteSession={completeActiveSession}
              onEndSession={endActiveSession}
              onEditVocabularyItem={openVocabularyItemEdit}
              onManuallySetWordState={manuallySetActiveSessionEntryWordState}
              onOpenProgression={() => navigate('/progression')}
              onOpenSessionSetup={startNewSession}
              onOpenSettings={() => navigate('/settings')}
              onOpenVocabulary={() => navigate('/vocabulary')}
              onRevealEntry={revealActiveSessionEntry}
              onSelectNextCandidatePage={selectNextActiveSessionCandidatePage}
              onShowCandidate={showActiveSessionCandidate}
              onShowEntry={showActiveSessionEntry}
            />
          )}
          </AppShell>
          </div>
          {isSyncPopupOpen ? <GoogleSyncDialog state={syncState} sync={dataDocumentStore} allowReplacement={() => navigation.allowNavigation()} /> : null}
          </CategoryProvider>
          </PronunciationProvider>
        </PopupMenuProvider>
      ) : (
        <LoadingView />
      )}
    </InterfaceLanguageProvider>
  )
}

function LoadingView() {
  const { t } = useInterfaceLanguage()

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-700">
      <main className="grid flex-1 place-items-center px-6">
        <p>{t('loading')}</p>
      </main>
      <AppFooter />
    </div>
  )
}
