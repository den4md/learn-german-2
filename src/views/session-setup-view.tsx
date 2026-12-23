import { useId, useState } from 'react'
import { allCefrLevels, allWordTypes, cardSides, exerciseModes, favouriteStatusFilters, orderingDirections, sessionTypes, wordTypes } from '../domain/constants'
import type { Dispatch, SetStateAction } from 'react'
import type { CefrLevel, OrderingDirection, OrderingSource, SessionType, WordType } from '../domain/constants'
import { sessionId } from '../domain/identifiers'
import type { LearningData } from '../domain/learning-data'
import { Session, SessionSettings } from '../domain/session'
import type { SessionSettingsData } from '../domain/session'
import { useDefaultVocabularySet } from '../default-vocabulary-set/use-default-vocabulary-set'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { selectSessionVocabularyItemIds } from '../app/select-session-vocabulary-item-ids'

import { CollapsibleControls, FavouriteFilter, SortingOptions, VocabularyOriginFilter } from '../components/browse-controls'
import { CategoryFilterControls } from '../components/categories'
import { BalancedMixControls } from '../components/balanced-mix-controls'
import { defaultBalancedMix, validBalancedMix } from '../domain/balanced-selection'

interface SessionSetupViewProps {
  learningData: LearningData
  onSessionStarted(session: Session): void
}

export function SessionSetupView({ learningData, onSessionStarted }: SessionSetupViewProps) {
  const { t } = useInterfaceLanguage()
  const [sessionType, selectType] = useState(() => learningData.preferences.lastSessionType)
  const [drafts, setDrafts] = useState(() => learningData.preferences.sessionPresets)
  const settings = drafts[sessionType] ?? defaultSettings(sessionType)
  const setSettings: Dispatch<SetStateAction<SessionSettingsData>> = (change) => {
    setDrafts(current => ({
      ...current,
      [sessionType]: typeof change === 'function' ? change(current[sessionType] ?? defaultSettings(sessionType)) : change,
    }))
  }
  const [favouriteDrafts, setFavouriteDrafts] = useState<Partial<Record<SessionType, boolean[]>>>({})
  const favourites = favouriteDrafts[sessionType] ?? (settings.favouriteStatusFilter === favouriteStatusFilters.all
    ? [true, false] : [settings.favouriteStatusFilter === favouriteStatusFilters.favourites])
  const toggleFavourite = (value: boolean) => {
    const nextValues = toggleValue(favourites, value)
    setFavouriteDrafts(current => ({ ...current, [sessionType]: nextValues }))
    setSettings((currentSettings) => ({ ...currentSettings, favouriteStatusFilter: nextValues.length === 1 ? nextValues[0] ? favouriteStatusFilters.favourites : favouriteStatusFilters.nonFavourites : favouriteStatusFilters.all }))
  }
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet()
  const [startFailure, setStartFailure] = useState<'no-matching-items' | 'active-session' | undefined>()

  const setSessionType = (type: SessionType) => {
    setStartFailure(undefined)
    selectType(type)
  }
  const resetSettings = () => {
    setStartFailure(undefined)
    setSettings(defaultSettings(sessionType))
    setFavouriteDrafts(current => ({ ...current, [sessionType]: undefined }))
  }

  const filterCount = Number(settings.cefrLevels.length > 0 && settings.cefrLevels.length < allCefrLevels.length)
    + Number(settings.wordTypes.length > 0 && settings.wordTypes.length < allWordTypes.length)
    + Number(favourites.length === 1) + Number(settings.vocabularyOrigins?.length === 1)
    + Number(!!settings.categoryIds?.length || !!settings.uncategorized)

  const toggleCefrLevel = (level: CefrLevel) => {
    setSettings((currentSettings) => ({
      ...currentSettings,
      cefrLevels: toggleValue(currentSettings.cefrLevels, level),
    }))
  }
  const toggleWordType = (wordType: WordType) => {
    setSettings((currentSettings) => ({
      ...currentSettings,
      wordTypes: toggleValue(currentSettings.wordTypes, wordType),
    }))
  }
  const toggleShuffled = () => {
    setSettings((currentSettings) => ({
      ...currentSettings,
      orderingSources: isShuffled(currentSettings.orderingSources)
        ? createDefaultOrderingSources()
        : currentSettings.orderingSources.map((orderingSource) => ({
          ...orderingSource,
          direction: orderingDirections.none,
        })),
    }))
  }
  const changeOrderingDirection = (source: OrderingSource, direction: OrderingDirection) => {
    setSettings((currentSettings) => ({
      ...currentSettings,
      orderingSources: currentSettings.orderingSources.map((orderingSource) =>
        orderingSource.source === source ? { ...orderingSource, direction } : orderingSource,
      ),
    }))
  }
  const startSession = () => {
    if (learningData.activeSession !== undefined) {
      setStartFailure('active-session')
      return
    }
    if (defaultVocabularySet === undefined) {
      return
    }

    if (sessionType === sessionTypes.balancedDaily && !validBalancedMix(settings.balancedMix ?? defaultBalancedMix)) return
    const sessionSettings = SessionSettings.fromData({ ...settings, balancedMix: sessionType === sessionTypes.balancedDaily ? settings.balancedMix ?? defaultBalancedMix : undefined })
    const vocabularyItemIds = selectSessionVocabularyItemIds(
      learningData,
      defaultVocabularySet,
      sessionType,
      sessionSettings.toData(),
    )
    if (vocabularyItemIds.length === 0) {
      setStartFailure('no-matching-items')
      return
    }

    onSessionStarted(
      Session.start(
        sessionId(crypto.randomUUID()),
        sessionType,
        sessionSettings,
        vocabularyItemIds,
        new Date().toISOString(),
      ),
    )
  }

  return (
    <section className="compact-layout mx-auto max-w-4xl">
      <h2 className="text-3xl font-bold tracking-tight text-slate-950">{t('startSession')}</h2>

      <div className="mt-4 space-y-4">
        <fieldset>
          <legend className="text-lg font-bold text-slate-950">{t('sessionType')}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SessionTypeOption checked={sessionType === sessionTypes.balancedDaily} description={t('balancedDailyDescription')} label={t('balancedDailySession')} value={sessionTypes.balancedDaily} onChange={setSessionType} />
            <SessionTypeOption checked={sessionType === sessionTypes.knowledgeCheck} description={t('knowledgeCheckSessionDescription')} label={t('knowledgeCheckSession')} value={sessionTypes.knowledgeCheck} onChange={setSessionType} />
            <SessionTypeOption checked={sessionType === sessionTypes.learning} description={t('learningSessionDescription')} label={t('learningSession')} value={sessionTypes.learning} onChange={setSessionType} />
            <SessionTypeOption checked={sessionType === sessionTypes.repetition} description={t('repetitionSessionDescription')} label={t('repetitionSession')} value={sessionTypes.repetition} onChange={setSessionType} />
          </div>
        </fieldset>

        <fieldset><legend className="text-lg font-bold text-slate-950">{t('exerciseMode')}</legend><div className="mt-2 flex flex-wrap gap-2">{Object.values(exerciseModes).map((mode) => <RadioOption checked={(settings.exerciseMode ?? exerciseModes.flashcards) === mode} label={t(mode === exerciseModes.flashcards ? 'flashcardsMode' : mode === exerciseModes.multipleChoice ? 'multipleChoiceMode' : 'typingMode')} key={mode} name="exercise-mode" value={mode} onChange={(exerciseMode) => setSettings({ ...settings, exerciseMode })} />)}</div></fieldset>
        {settings.exerciseMode === exerciseModes.multipleChoice ? <label className="block text-sm font-semibold text-slate-700">{t('choiceOptionCount')}<select className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-950 focus:outline-none focus:ring-4 focus:ring-blue-100 sm:w-32" value={settings.multipleChoiceOptionCount ?? 4} onChange={(event) => setSettings({ ...settings, multipleChoiceOptionCount: Number(event.target.value) })}>{Array.from({ length: 9 }, (_, index) => index + 2).map(count => <option key={count} value={count}>{count}</option>)}</select></label> : null}

        <fieldset className="min-w-0">
          <legend className="sr-only">{t('cardAndLimit')}</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[9rem_1fr] sm:gap-6">
            <label className="min-w-0 text-sm font-semibold text-slate-700">
              <span>{t('itemLimit')}</span>
              <select className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100" value={settings.itemLimit ?? 'unlimited'} onChange={(event) => setSettings((currentSettings) => ({ ...currentSettings, itemLimit: event.target.value === 'unlimited' ? undefined : Number(event.target.value) }))}>
                {[10, 20, 30, 50].map((limit) => <option key={limit} value={limit}>{limit}</option>)}
                <option value="unlimited">{t('unlimited')}</option>
              </select>
            </label>
            <fieldset>
              <legend className="text-sm font-semibold text-slate-700">{t('choiceDirection')}</legend>
              <div className="mt-2 flex flex-wrap gap-1">
                <RadioOption checked={(settings.exerciseMode === exerciseModes.typingGerman ? settings.typingPromptSide ?? cardSides.russian : settings.firstCardSide) === cardSides.german} label="DE → RU" value={cardSides.german} name="first-card-side" onChange={(value) => setSettings((currentSettings) => ({ ...currentSettings, ...(currentSettings.exerciseMode === exerciseModes.typingGerman ? { typingPromptSide: value } : { firstCardSide: value }) }))} />
                <RadioOption checked={(settings.exerciseMode === exerciseModes.typingGerman ? settings.typingPromptSide ?? cardSides.russian : settings.firstCardSide) === cardSides.russian} label="RU → DE" value={cardSides.russian} name="first-card-side" onChange={(value) => setSettings((currentSettings) => ({ ...currentSettings, ...(currentSettings.exerciseMode === exerciseModes.typingGerman ? { typingPromptSide: value } : { firstCardSide: value }) }))} />
              </div>
            </fieldset>
          </div>
        </fieldset>
        <div>
          {sessionType === sessionTypes.balancedDaily ? <BalancedMixControls value={settings.balancedMix ?? defaultBalancedMix} onChange={(balancedMix) => setSettings({ ...settings, balancedMix })} /> : null}
          <CollapsibleControls title={t('filters')} badge={filterCount > 0 && <span className="text-sm text-blue-700">{t('activeFilterGroups')} {filterCount}</span>}>
            <div className="grid gap-6 md:grid-cols-2">
              <CheckboxGroup label={t('cefrLevels')} values={allCefrLevels} selectedValues={settings.cefrLevels} onToggle={toggleCefrLevel} />
              <CheckboxGroup label={t('wordTypes')} labels={{ [wordTypes.noun]: t('noun'), [wordTypes.adjective]: t('adjective'), [wordTypes.verb]: t('verb'), [wordTypes.adverb]: t('adverb'), [wordTypes.numeral]: t('numeral'), [wordTypes.expression]: t('expression') }} values={allWordTypes} selectedValues={settings.wordTypes} onToggle={toggleWordType} />
            </div>
            <FavouriteFilter selectedValues={favourites} onToggle={toggleFavourite} />
            <VocabularyOriginFilter selectedValues={settings.vocabularyOrigins ?? []} onChange={(vocabularyOrigins) => setSettings({ ...settings, vocabularyOrigins })} />
            <CategoryFilterControls categories={learningData.categories} value={settings} onChange={(value) => setSettings({ ...settings, ...value })} />
          </CollapsibleControls>

          <CollapsibleControls title={t('sorting')} badge={<><span className="text-sm font-normal text-slate-600">{isShuffled(settings.orderingSources) ? t('shuffled') : settings.orderingSources.filter(source => source.direction !== orderingDirections.none).length}</span>{sessionType === sessionTypes.balancedDaily && <MixSortingHint />}</>}>
            <p className="text-sm leading-6 text-slate-600">{t('sortingDescription')}</p>
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
              <input checked={isShuffled(settings.orderingSources)} className="accent-blue-700" type="checkbox" onChange={toggleShuffled} />
              {t('shuffled')}
            </label>
            <div className="space-y-4">
              {settings.orderingSources.map((orderingSource, index) => (
                <SortingOptions key={orderingSource.source} source={orderingSource.source} direction={orderingSource.direction}
                  onChange={(direction) => changeOrderingDirection(orderingSource.source, direction)}
                  onMoveEarlier={index === 0 ? undefined : () => moveOrderingSource(index, index - 1, setSettings)}
                  onMoveLater={index === settings.orderingSources.length - 1 ? undefined : () => moveOrderingSource(index, index + 1, setSettings)} />
              ))}
            </div>
          </CollapsibleControls>
        </div>
      </div>

       {startFailure === 'no-matching-items' ? <p className="mt-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">{t('noMatchingItems')}</p> : null}
       {startFailure === 'active-session' ? <p className="mt-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">{t('activeSessionAlreadyExists')}</p> : null}
      {hasLoadError ? <p className="mt-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">{t('couldNotLoadVocabulary')}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-wait disabled:bg-blue-300" disabled={defaultVocabularySet === undefined || sessionType === sessionTypes.balancedDaily && !validBalancedMix(settings.balancedMix ?? defaultBalancedMix)} type="button" onClick={startSession}>
          {hasLoadError ? t('couldNotLoadVocabulary') : defaultVocabularySet === undefined ? t('loadingVocabulary') : t('startSession')}
        </button>
        <button type="button" className="rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-700 focus-visible:ring-4 focus-visible:ring-blue-100" onClick={resetSettings}>{t('resetSessionSettings')}</button>
      </div>
    </section>
  )
}

function defaultSettings(type: SessionType): SessionSettingsData {
  const settings = SessionSettings.createDefault().toData()
  settings.itemLimit = 10
  if (type === sessionTypes.balancedDaily) {
    settings.balancedMix = { ...defaultBalancedMix }
    settings.orderingSources = settings.orderingSources.map(source => ({ ...source, direction: orderingDirections.none }))
  }
  return settings
}

function MixSortingHint() {
  const { t } = useInterfaceLanguage()
  const id = useId()
  const [hovered, setHovered] = useState(false)
  const [open, setOpen] = useState(false)
  const dismiss = () => { setHovered(false); setOpen(false) }
  return <span className="relative inline-flex" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
    <button type="button" className="size-8 rounded-full text-blue-700 focus-visible:ring-4 focus-visible:ring-blue-100"
      aria-label={t('balancedSortingLabel')} aria-describedby={id} aria-expanded={open || hovered}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setOpen(true) }}
      onBlur={dismiss} onKeyDown={event => { if (event.key === 'Escape') dismiss() }}
      onClick={event => { event.preventDefault(); setHovered(false); setOpen(!open) }}>ⓘ</button>
    <span id={id} role="tooltip" hidden={!open && !hovered} className="absolute -left-20 top-full z-10 w-72 max-w-[75vw] rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal text-slate-700 shadow-lg">
      {t('balancedSortingHint')}
    </span>
  </span>
}

function SessionTypeOption({ checked, description, label, value, onChange }: { checked: boolean; description: string; label: string; value: SessionType; onChange(value: SessionType): void }) {
  return <label title={description} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 has-checked:border-blue-600 has-checked:bg-blue-50">
    <input checked={checked} name="session-type" type="radio" value={value} onChange={() => onChange(value)} />
    <span><span className="block font-semibold">{label}</span><span className="sr-only">{description}</span></span>
  </label>
}

function RadioOption<T extends string>({ checked, label, name, value, onChange }: { checked: boolean; label: string; name: string; value: T; onChange(value: T): void }) {
  return <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 has-checked:border-blue-600 has-checked:bg-blue-50">
    <input checked={checked} name={name} type="radio" value={value} onChange={() => onChange(value)} />
    {label}
  </label>
}

function CheckboxGroup<T extends string>({ label, labels, values, selectedValues, onToggle }: { label: string; labels?: Partial<Record<T, string>>; values: readonly T[]; selectedValues: T[]; onToggle(value: T): void }) {
  return <div>
    <p className="text-sm font-semibold text-slate-700">{label}</p>
    <div className="mt-2 flex flex-wrap gap-2">
      {values.map((value) => <label className="flex items-center gap-2 text-sm text-slate-700" key={value}><input checked={selectedValues.includes(value)} type="checkbox" onChange={() => onToggle(value)} />{labels?.[value] ?? value}</label>)}
    </div>
  </div>
}

function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((candidate) => candidate !== value) : [...values, value]
}

function createDefaultOrderingSources(): SessionSettingsData['orderingSources'] {
  return SessionSettings.createDefault().toData().orderingSources
}

function isShuffled(orderingSourceData: SessionSettingsData['orderingSources']): boolean {
  return orderingSourceData.every((orderingSource) => orderingSource.direction === orderingDirections.none)
}

function moveOrderingSource(index: number, nextIndex: number, setSettings: Dispatch<SetStateAction<SessionSettingsData>>) {
  setSettings((currentSettings) => {
    const orderingSources = [...currentSettings.orderingSources]
    const [orderingSource] = orderingSources.splice(index, 1)
    orderingSources.splice(nextIndex, 0, orderingSource!)
    return { ...currentSettings, orderingSources }
  })
}
