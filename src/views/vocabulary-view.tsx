import { VocabularySensesEditor } from '../components/vocabulary-senses'
import { useEffect, useMemo, useRef, useState } from 'react'
import { allCefrLevels, allWordTypes, nounGenders, orderingDirections, orderingSources, verbConjugationTypes, verbHelperVerbs, wordStates, wordTypes } from '../domain/constants'
import type { CefrLevel, OrderingDirection, OrderingSource, VocabularyOrigin, WordState, WordType } from '../domain/constants'
import type { VocabularyItemId } from '../domain/identifiers'
import type { LearningData } from '../domain/learning-data'
import { DefaultVocabularySet, ResolvedVocabularyItem, VocabularyItem, getWordType, resolveVocabularyItems } from '../domain/vocabulary'
import type { ResolvedVocabularyItemData, VocabularyItemData, VocabularyItemTextData } from '../domain/vocabulary'
import { useDefaultVocabularySet } from '../default-vocabulary-set/use-default-vocabulary-set'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { VocabularyItemRow } from '../components/vocabulary-item-row'
import { ExerciseCoverage } from '../components/exercise-coverage'
import { PronunciationButton, usePronunciation } from '../components/pronunciation'
import { getGermanHeadword } from '../domain/vocabulary'
import { matchesVocabularyOrigin, normalizeVocabularyOrigins } from '../domain/vocabulary-origin'
import { ResultPagination, resultPageSize } from '../components/result-pagination'

import { CollapsibleControls, FavouriteFilter, SortingOptions, VocabularyOriginFilter } from '../components/browse-controls'
import { VocabularyOriginBadge } from '../components/vocabulary-origin-badge'
import { compareVocabularyItems } from '../domain/vocabulary-sorting'
import { useAppPopup } from '../components/app-popup'
import { matchesCategoryFilter, normalizeCategoryIds } from '../domain/categories'
import type { CategoryFilter, CategoryId } from '../domain/categories'
import { CategoryChoices, CategoryFilterControls, categoryButtonClass } from '../components/categories'
import { CategoryAssignmentActions } from '../components/category-assignment-actions'

interface VocabularyViewProps {
  learningData: LearningData
  locationSearch: string
  onChangeWordState(vocabularyItemId: VocabularyItemId, wordState: WordState): boolean
  onChangeFavouriteStatus(vocabularyItemId: VocabularyItemId, isFavourite: boolean): void
  onEditVocabularyItem(vocabularyItemId: VocabularyItemId): void
  onNavigate(route: string, replace: boolean): void
  onCreateVocabularyItem(returnPath: string): void
  onSaveCategories(data: LearningData): Promise<void>
}

export function VocabularyView({
  learningData,
  locationSearch,
  onChangeWordState,
  onChangeFavouriteStatus,
  onEditVocabularyItem,
  onNavigate,
  onCreateVocabularyItem,
  onSaveCategories,
}: VocabularyViewProps) {
  const { t } = useInterfaceLanguage()
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet()
  const routeState = useMemo(() => vocabularyResultStateFromSearch(locationSearch), [locationSearch])
  const [query, setQuery] = useState(routeState.query)
  const searchTimeout = useRef<number | undefined>(undefined)
  const [resultPageSnapshot, setResultPageSnapshot] = useState<ResultPageSnapshot | undefined>()
  const [selection, setSelection] = useState<Set<VocabularyItemId>>(() => new Set())
  const [selectedPage, setSelectedPage] = useState<number>()
  const showSelected = selectedPage !== undefined

  useEffect(() => {
    setQuery(routeState.query)
  }, [routeState.query])

  useEffect(() => () => {
    if (searchTimeout.current !== undefined) window.clearTimeout(searchTimeout.current)
  }, [])

  const vocabularyItems = useMemo(
    () =>
      resolveVocabularyItems(
          defaultVocabularySet ?? DefaultVocabularySet.fromItems([]),
          learningData.userAddedVocabularyItems,
          learningData.vocabularyLearningRecords,
          learningData.categories,
        ).map((item) => item.toData()),
    [defaultVocabularySet, learningData],
  )
  const filterState = { ...routeState, query: query.trim() }
  const normalResults = applyVocabularyResultFilters(vocabularyItems, filterState)
  const filteredVocabularyItems = showSelected ? applyVocabularyResultFilters(vocabularyItems.filter((item) => selection.has(item.id)), { ...createEmptyVocabularyResultState(), orderingSources: routeState.orderingSources }) : normalResults
  const matchingIds = new Set(normalResults.map((item) => item.id))
  const hiddenSelectedCount = [...selection].filter((id) => !matchingIds.has(id)).length
  const sourceItems = useMemo(() => selection.size === 0 ? [] : [...(defaultVocabularySet?.loadedItems ?? []), ...learningData.userAddedVocabularyItems].filter((item) => selection.has(item.id)).map((item) => item.toData()), [defaultVocabularySet, learningData, selection])
  const calculatedPageCount = Math.max(1, Math.ceil(filteredVocabularyItems.length / resultPageSize))
  const calculatedCurrentPage = Math.min(selectedPage ?? filterState.page, calculatedPageCount)
  const calculatedVisibleVocabularyItems = filteredVocabularyItems.slice(
    (calculatedCurrentPage - 1) * resultPageSize,
    calculatedCurrentPage * resultPageSize,
  )
  const routeSearch = vocabularySearchFromResultState(routeState)
  const activeSortingCount = routeState.orderingSources.filter((source) => source.direction !== orderingDirections.none).length
  const activeFilterGroupCount = Number(routeState.cefrLevels.length > 0 && routeState.cefrLevels.length < allCefrLevels.length)
    + Number(routeState.wordTypes.length > 0 && routeState.wordTypes.length < allWordTypes.length)
    + Number(routeState.wordStates.length > 0 && routeState.wordStates.length < Object.values(wordStates).length)
    + Number(routeState.favourites.length === 1)
    + Number(routeState.vocabularyOrigins.length === 1)
    + Number(!!routeState.categoryIds?.length || !!routeState.uncategorized)
  useEffect(() => {
    if (resultPageSnapshot !== undefined && resultPageSnapshot.routeSearch !== routeSearch) setResultPageSnapshot(undefined)
  }, [resultPageSnapshot, routeSearch])
  const hasSnapshot = !showSelected && resultPageSnapshot?.routeSearch === routeSearch
  const resultCount = hasSnapshot ? resultPageSnapshot.resultCount : filteredVocabularyItems.length
  const pageCount = hasSnapshot ? resultPageSnapshot.pageCount : calculatedPageCount
  const currentPage = hasSnapshot ? resultPageSnapshot.currentPage : calculatedCurrentPage
  const visibleVocabularyItems = hasSnapshot ? resultPageSnapshot.visibleVocabularyItems : calculatedVisibleVocabularyItems
  const canonicalSearch = vocabularySearchFromResultState({
    ...routeState,
    page: showSelected || defaultVocabularySet === undefined && !hasSnapshot ? routeState.page : currentPage,
  })

  useEffect(() => {
    if (locationSearch !== canonicalSearch) onNavigate(`/vocabulary${canonicalSearch}`, true)
  }, [canonicalSearch, locationSearch, onNavigate])

  const navigateResultState = (nextState: VocabularyResultState, replace = false) => {
    if (searchTimeout.current !== undefined) window.clearTimeout(searchTimeout.current)
    setResultPageSnapshot(undefined)
    onNavigate(`/vocabulary${vocabularySearchFromResultState(nextState)}`, replace)
  }

  const changePage = (page: number) => {
    if (showSelected) setSelectedPage(page)
    else navigateResultState({ ...routeState, query: query.trim(), page })
  }
  const toggleSelection = (id: VocabularyItemId) => setSelection((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const selectItems = (items: ResolvedVocabularyItemData[]) => setSelection((current) => new Set([...current, ...items.map((item) => item.id)]))

  const changeQuery = (nextQuery: string) => {
    setQuery(nextQuery)
    if (searchTimeout.current !== undefined) window.clearTimeout(searchTimeout.current)
    searchTimeout.current = window.setTimeout(() => {
      navigateResultState({ ...routeState, itemId: undefined, query: nextQuery.trim(), page: 1 }, true)
    }, 300)
  }

  const changeResultState = (change: Partial<VocabularyResultState>) => {
    navigateResultState({ ...routeState, ...change, itemId: showSelected ? routeState.itemId : undefined, query: query.trim(), page: showSelected ? routeState.page : 1 })
  }

  const updateSnapshotAfterItemChange = (nextItem: ResolvedVocabularyItemData) => {
    if (!hasSnapshot && matchesVocabularyResultFilters(nextItem, filterState)) return
    setResultPageSnapshot({
      currentPage,
      pageCount,
      resultCount,
      routeSearch,
      visibleVocabularyItems: visibleVocabularyItems.map((item) => item.id === nextItem.id ? nextItem : item),
    })
  }

  return (
    <div className="space-y-6">
      {routeState.itemId !== undefined ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-6 py-4"><p className="font-semibold text-blue-900">{t('showingAddedWord')}</p><button className="rounded-lg font-semibold text-blue-700 underline underline-offset-4 focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => navigateResultState(createEmptyVocabularyResultState())} type="button">{t('allVocabularyItems')}</button></div> : null}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-blue-700">{t('navigationVocabulary')}</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">{t('vocabularyManagementTitle')}</h2>
        <p className="mt-3 max-w-2xl leading-7 text-slate-600">{t('vocabularyManagementDescription')}</p>
        <div className="mt-6 grid grid-cols-1 gap-6">
          <label className="grid min-w-0 gap-2 text-sm font-semibold text-slate-700">
            {t('searchVocabulary')}
            <input
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal text-slate-950 outline-none placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
              onChange={(event) => changeQuery(event.target.value)}
              placeholder={t('searchVocabularyPlaceholder')}
              disabled={showSelected}
              type="search"
              value={query}
            />
          </label>
          <CollapsibleControls title={t('filters')} badge={activeFilterGroupCount > 0 ? <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">{t('activeFilterGroups')}: {activeFilterGroupCount}</span> : undefined}>
            <div className="grid gap-6 md:grid-cols-2" inert={showSelected}>
              <CheckboxGroup label={t('cefrLevels')} selectedValues={routeState.cefrLevels} values={allCefrLevels} onToggle={(level) => changeResultState({ cefrLevels: toggleValue(routeState.cefrLevels, level) })} />
              <CheckboxGroup label={t('wordTypes')} labels={{ [wordTypes.noun]: t('noun'), [wordTypes.adjective]: t('adjective'), [wordTypes.verb]: t('verb'), [wordTypes.adverb]: t('adverb'), [wordTypes.preposition]: t('preposition'), [wordTypes.conjunction]: t('conjunction'), [wordTypes.pronoun]: t('pronoun'), [wordTypes.numeral]: t('numeral'), [wordTypes.expression]: t('expression') }} selectedValues={routeState.wordTypes} values={allWordTypes} onToggle={(wordType) => changeResultState({ wordTypes: toggleValue(routeState.wordTypes, wordType) })} />
              <CheckboxGroup label={t('wordState')} labels={Object.fromEntries(Object.values(wordStates).map((state) => [state, t(wordStateMessageKeys[state])]))} selectedValues={routeState.wordStates} values={Object.values(wordStates)} onToggle={(state) => changeResultState({ wordStates: toggleValue(routeState.wordStates, state) })} />
              <FavouriteFilter selectedValues={routeState.favourites} onToggle={(value) => changeResultState({ favourites: toggleValue(routeState.favourites, value) })} />
              <VocabularyOriginFilter selectedValues={routeState.vocabularyOrigins} onChange={(vocabularyOrigins) => changeResultState({ vocabularyOrigins })} />
              <CategoryFilterControls categories={learningData.categories} value={routeState} onChange={changeResultState} />
            </div>
          </CollapsibleControls>
          <CollapsibleControls title={t('sorting')} badge={activeSortingCount > 0 ? <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">{t('activeSortings')}: {activeSortingCount}</span> : undefined}>
            <p className="text-sm leading-6 text-slate-600">{t('sortingDescription')}</p>
            <div className="space-y-4">
              {toVocabularySortingSources(routeState.orderingSources).map((orderingSource, index, allOrderingSources) => (
                <SortingOptions key={orderingSource.source} source={orderingSource.source} direction={orderingSource.direction}
                  onChange={(direction) => changeResultState({ orderingSources: vocabularyOrderingSources(allOrderingSources.map((source) => source.source === orderingSource.source ? { ...source, direction } : source)) })}
                  onMoveEarlier={index === 0 ? undefined : () => changeResultState({ orderingSources: vocabularyOrderingSources(moveOrderingSource(allOrderingSources, index, index - 1)) })}
                  onMoveLater={index === allOrderingSources.length - 1 ? undefined : () => changeResultState({ orderingSources: vocabularyOrderingSources(moveOrderingSource(allOrderingSources, index, index + 1)) })} />
              ))}
            </div>
          </CollapsibleControls>
          {routeSearch === '' && query.trim() === '' ? null : <button className="w-fit font-semibold text-blue-700 underline decoration-blue-300 underline-offset-4 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => { setQuery(''); navigateResultState(createEmptyVocabularyResultState()) }} type="button">{t('resetFilters')}</button>}
        </div>
      </section>

      {defaultVocabularySet === undefined && !hasLoadError ? <VocabularyNotice>{t('loadingVocabulary')}</VocabularyNotice> : null}
      {hasLoadError ? <VocabularyNotice tone="error">{t('couldNotLoadVocabulary')}</VocabularyNotice> : null}
      {(defaultVocabularySet !== undefined && !hasLoadError) || learningData.userAddedVocabularyItems.length > 0 ? (
        <section aria-labelledby="vocabulary-results-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5 sm:px-8">
            <h3 className="text-xl font-bold tracking-tight text-slate-950" id="vocabulary-results-title">{t(showSelected ? 'showSelectedWords' : 'vocabularyResults')}</h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-medium text-slate-600">{resultCount}</span>
          </div>
          <div className="space-y-4 border-t border-slate-100 px-6 py-4 sm:px-8">
            <div className="flex flex-wrap gap-3"><button className={categoryButtonClass} onClick={() => selectItems(visibleVocabularyItems)} type="button">{t('selectPage')}</button><button className={categoryButtonClass} disabled={defaultVocabularySet === undefined} onClick={() => selectItems(normalResults)} type="button">{t('selectAllMatches')} ({normalResults.length})</button></div>
            {selection.size > 0 || showSelected ? <>
              <p className="text-sm font-semibold text-slate-700">{t('selectedWords').replace('{count}', String(selection.size))} · {t('hiddenSelectedWords').replace('{count}', String(hiddenSelectedCount))}</p>
              <div className="flex flex-wrap gap-3"><button className={categoryButtonClass} onClick={() => { setSelection(new Set()); setResultPageSnapshot(undefined) }} type="button">{t('clearSelection')}</button><button aria-pressed={showSelected} className={categoryButtonClass} onClick={() => { setResultPageSnapshot(undefined); setSelectedPage(showSelected ? undefined : 1) }} type="button">{t(showSelected ? 'returnToResults' : 'showSelectedWords')}</button></div>
              {defaultVocabularySet !== undefined && selection.size > 0 ? <CategoryAssignmentActions learningData={learningData} items={sourceItems} onSave={onSaveCategories} onSaved={() => setResultPageSnapshot(undefined)} /> : null}
            </> : null}
          </div>
          <ResultPagination currentPage={currentPage} pageCount={pageCount} onChangePage={changePage} />
          {visibleVocabularyItems.length === 0 ? (
            <p className="border-t border-slate-100 px-6 py-8 text-slate-600 sm:px-8">{t('noVocabularyMatches')}</p>
          ) : (
            <ol className="divide-y divide-slate-100 border-t border-slate-100">
              {visibleVocabularyItems.map((item) => (
                <VocabularyItemRow
                  selected={selection.has(item.id)}
                  onToggleSelected={() => toggleSelection(item.id)}
                  item={item}
                  learningScoreThreshold={learningData.preferences.learningScoreThreshold}
                  key={item.id}
                  onChangeFavouriteStatus={(vocabularyItemId, isFavourite) => { updateSnapshotAfterItemChange({ ...item, isFavourite }); onChangeFavouriteStatus(vocabularyItemId, isFavourite) }}
                  onChangeWordState={(vocabularyItemId, wordState) => { if (onChangeWordState(vocabularyItemId, wordState)) updateSnapshotAfterItemChange({ ...item, wordState, lastUpdatedAt: wordState === item.wordState ? item.lastUpdatedAt : new Date().toISOString() }) }}
                  onEditVocabularyItem={onEditVocabularyItem}
                />
              ))}
            </ol>
          )}
          <ResultPagination currentPage={currentPage} pageCount={pageCount} onChangePage={changePage} />
        </section>
  ) : null}
      <button aria-label={t('addWord')} className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-[max(1.5rem,env(safe-area-inset-right))] z-10 flex size-14 items-center justify-center rounded-full bg-blue-700 text-white shadow-lg shadow-slate-950/20 hover:bg-blue-800 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-200" onClick={() => { if (searchTimeout.current !== undefined) window.clearTimeout(searchTimeout.current); onCreateVocabularyItem(`/vocabulary${vocabularySearchFromResultState({ ...routeState, query: query.trim() })}`) }} title={t('addWord')} type="button"><svg aria-hidden="true" className="size-7" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg></button>
    </div>
  )
}

interface VocabularySortingSource {
  direction: typeof orderingDirections.none | typeof orderingDirections.ascending | typeof orderingDirections.descending
  source: OrderingSource
}

export interface VocabularyResultState extends CategoryFilter {
  vocabularyOrigins: VocabularyOrigin[]
  itemId?: VocabularyItemId
  cefrLevels: CefrLevel[]
  favourites: boolean[]
  orderingSources: VocabularySortingSource[]
  page: number
  query: string
  wordStates: WordState[]
  wordTypes: WordType[]
}

interface ResultPageSnapshot {
  currentPage: number
  pageCount: number
  resultCount: number
  routeSearch: string
  visibleVocabularyItems: ResolvedVocabularyItemData[]
}

function createEmptyVocabularyResultState(): VocabularyResultState {
  return { cefrLevels: [], favourites: [], orderingSources: [], page: 1, query: '', wordStates: [], wordTypes: [], vocabularyOrigins: [] }
}

export function vocabularyResultStateFromSearch(search: string): VocabularyResultState {
  const parameters = new URLSearchParams(search)
  const itemIdValue = parameters.get('item')
  const cefrLevelValues = parameters.getAll('level')
  const wordTypeValues = parameters.getAll('type')
  const selectedWordStates = Object.values(wordStates).filter((state) => parameters.getAll('state').includes(state))
  const favourites = [true, false].filter((value) => parameters.getAll('favourite').includes(String(value)))
  const pageValue = parameters.getAll('page').find((value) => /^\d+$/.test(value) && Number(value) > 0)
  const seenOrderingSources = new Set<OrderingSource>()
  const activeOrderingSources = parameters.getAll('order').flatMap((value) => {
    const [source, direction, extra] = value.split(':')
    if (extra !== undefined || !Object.values(orderingSources).includes(source as OrderingSource) || ![orderingDirections.none, orderingDirections.ascending, orderingDirections.descending].includes(direction as VocabularySortingSource['direction']) || seenOrderingSources.has(source as OrderingSource)) return []
    seenOrderingSources.add(source as OrderingSource)
    return [{ direction: direction as VocabularySortingSource['direction'], source: source as OrderingSource }]
  })

  return {
    categoryIds: normalizeCategoryIds(parameters.getAll('category').filter((value) => /^-?\d+$/.test(value)).map(Number)),
    vocabularyOrigins: normalizeVocabularyOrigins(parameters.getAll('origin')),
    uncategorized: parameters.get('uncategorized') === 'true',
    itemId: itemIdValue !== null && /^-?\d+$/.test(itemIdValue) && Number.isSafeInteger(Number(itemIdValue)) ? Number(itemIdValue) as VocabularyItemId : undefined,
    cefrLevels: allCefrLevels.filter((level) => cefrLevelValues.includes(level)),
    favourites,
    orderingSources: activeOrderingSources,
    page: pageValue === undefined ? 1 : Number(pageValue),
    query: (parameters.get('q') ?? '').trim(),
    wordStates: selectedWordStates,
    wordTypes: allWordTypes.filter((wordType) => wordTypeValues.includes(wordType)),
  }
}

export function vocabularySearchFromResultState(resultState: VocabularyResultState): string {
  const parameters = new URLSearchParams()
  normalizeVocabularyOrigins(resultState.vocabularyOrigins).forEach((origin) => parameters.append('origin', origin))
  normalizeCategoryIds(resultState.categoryIds).forEach((id) => parameters.append('category', String(id)))
  if (resultState.uncategorized) parameters.set('uncategorized', 'true')
  if (resultState.itemId !== undefined) parameters.set('item', String(resultState.itemId))
  if (resultState.query !== '') parameters.set('q', resultState.query)
  allCefrLevels.filter((level) => resultState.cefrLevels.includes(level)).forEach((level) => parameters.append('level', level))
  allWordTypes.filter((wordType) => resultState.wordTypes.includes(wordType)).forEach((wordType) => parameters.append('type', wordType))
  Object.values(wordStates).filter((state) => resultState.wordStates.includes(state)).forEach((state) => parameters.append('state', state))
  for (const value of [true, false]) {
    if (resultState.favourites.includes(value)) parameters.append('favourite', String(value))
  }
  resultState.orderingSources.forEach((orderingSource) => parameters.append('order', `${orderingSource.source}:${orderingSource.direction}`))
  if (resultState.page > 1) parameters.set('page', String(resultState.page))
  const query = parameters.toString()
  return query === '' ? '' : `?${query}`
}

export function applyVocabularyResultFilters(items: ResolvedVocabularyItemData[], resultState: VocabularyResultState): ResolvedVocabularyItemData[] {
  const filteredItems = items.filter((item) => matchesVocabularyResultFilters(item, resultState))
  if (resultState.orderingSources.every((source) => source.direction === orderingDirections.none)) return filteredItems
  return [...filteredItems].sort((left, right) => compareVocabularyItems(left, right, resultState.orderingSources))

}

function matchesVocabularyResultFilters(item: ResolvedVocabularyItemData, resultState: VocabularyResultState): boolean {
  return matchesVocabularyOrigin(item.id, resultState.vocabularyOrigins) && matchesCategoryFilter(item.categoryIds, resultState) && (resultState.itemId === undefined || item.id === resultState.itemId) &&
    (resultState.cefrLevels.length === 0 || resultState.cefrLevels.includes(item.level)) &&
    (resultState.wordTypes.length === 0 || resultState.wordTypes.includes(getWordType(item))) &&
    (resultState.wordStates.length === 0 || resultState.wordStates.includes(item.wordState)) &&
    (resultState.favourites.length === 0 || resultState.favourites.includes(item.isFavourite)) &&
    (resultState.query === '' || getVocabularySearchText(item).toLocaleLowerCase().includes(resultState.query.toLocaleLowerCase()))
}

function toVocabularySortingSources(activeOrderingSources: VocabularySortingSource[]): Array<{ direction: OrderingDirection; source: OrderingSource }> {
  return [
    ...activeOrderingSources,
    ...Object.values(orderingSources)
      .filter((source) => !activeOrderingSources.some((orderingSource) => orderingSource.source === source))
      .map((source) => ({ direction: orderingDirections.none, source })),
  ]
}

function vocabularyOrderingSources(sources: Array<{ direction: OrderingDirection; source: OrderingSource }>): VocabularySortingSource[] {
  return sources.flatMap((source) =>
    source.direction === orderingDirections.none || source.direction === orderingDirections.ascending || source.direction === orderingDirections.descending
      ? [{ direction: source.direction, source: source.source }]
      : [],
  )
}

function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((candidate) => candidate !== value) : [...values, value]
}

function moveOrderingSource<T>(sources: T[], fromIndex: number, toIndex: number): T[] {
  const nextSources = [...sources]
  const [source] = nextSources.splice(fromIndex, 1)
  nextSources.splice(toIndex, 0, source!)
  return nextSources
}

interface VocabularyEditViewProps {
  vocabularyItemId: VocabularyItemId | undefined
  learningData: LearningData
  onBack(): void
  onUnsavedChangesChange(hasChanges: boolean): void
  onSaveVocabularyItem(
    vocabularyItemId: VocabularyItemId,
    germanText: VocabularyItemTextData | undefined,
    translations: string[] | undefined,
    wordState: WordState,
    isFavourite: boolean,
    categoryIds: CategoryId[],
    categorySource: VocabularyItemData,
  ): Promise<void>
}

export function VocabularyEditView({ vocabularyItemId, learningData, onBack, onSaveVocabularyItem, onUnsavedChangesChange }: VocabularyEditViewProps) {
  const { t } = useInterfaceLanguage()
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet(
    vocabularyItemId !== undefined && vocabularyItemId > 0 ? [vocabularyItemId] : [],
  )

  if (vocabularyItemId === undefined) {
    return <VocabularyNotice tone="error">{t('invalidVocabularyItem')}</VocabularyNotice>
  }
  if (vocabularyItemId > 0 && defaultVocabularySet === undefined) {
    return hasLoadError
      ? <VocabularyNotice tone="error">{t('couldNotLoadVocabulary')}</VocabularyNotice>
      : <VocabularyNotice>{t('loadingVocabulary')}</VocabularyNotice>
  }
  if (vocabularyItemId > 0 && hasLoadError) {
    return <VocabularyNotice tone="error">{t('couldNotLoadVocabulary')}</VocabularyNotice>
  }

  const defaultVocabularyItem = defaultVocabularySet?.findLoadedItem(vocabularyItemId)?.toData()
  const userAddedVocabularyItem = learningData.userAddedVocabularyItems.find((item) => item.id === vocabularyItemId)
  const sourceVocabularyItem = defaultVocabularyItem === undefined
    ? userAddedVocabularyItem
    : VocabularyItem.fromData(defaultVocabularyItem)
  if (sourceVocabularyItem === undefined) {
    return <VocabularyNotice tone="error">{t('invalidVocabularyItem')}</VocabularyNotice>
  }

  const learningRecord = learningData.vocabularyLearningRecords.find(
    (record) => record.vocabularyItemId === vocabularyItemId,
  )
  const resolvedVocabularyItem = ResolvedVocabularyItem.fromVocabularyItem(sourceVocabularyItem, learningRecord, learningData.categories).toData()

  return (
    <VocabularyEditForm
      defaultVocabularyItem={defaultVocabularyItem}
      key={vocabularyItemId}
      onBack={onBack}
      onSave={onSaveVocabularyItem}
      onUnsavedChangesChange={onUnsavedChangesChange}
      isFavourite={resolvedVocabularyItem.isFavourite}
      isWordStateLocked={learningData.isVocabularyItemWordStateLocked(vocabularyItemId)}
      learningScore={resolvedVocabularyItem.learningScore}
      learningScoreThreshold={learningData.preferences.learningScoreThreshold}
      learningStatistics={resolvedVocabularyItem.learningStatistics}
      successfulExercises={resolvedVocabularyItem.successfulExercises}
      vocabularyItem={toVocabularyItemData(resolvedVocabularyItem)}
      wordState={resolvedVocabularyItem.wordState}
      categories={learningData.categories}
      categoryIds={resolvedVocabularyItem.categoryIds ?? []}
      categorySource={sourceVocabularyItem.toData()}
    />
  )
}

function VocabularyEditForm({
  defaultVocabularyItem,
  isFavourite,
  isWordStateLocked,
  learningScore,
  learningScoreThreshold,
  learningStatistics,
  successfulExercises,
  onBack,
  onSave,
  onUnsavedChangesChange,
  vocabularyItem,
  wordState,
  categories,
  categoryIds,
  categorySource,
}: {
  categories: LearningData['categories']
  categoryIds: CategoryId[]
  categorySource: VocabularyItemData
  defaultVocabularyItem: VocabularyItemData | undefined
  isFavourite: boolean
  isWordStateLocked: boolean
  learningScore: number
  learningScoreThreshold: number
  learningStatistics: ResolvedVocabularyItemData['learningStatistics']
  successfulExercises: ResolvedVocabularyItemData['successfulExercises']
  onBack(): void
  onSave(vocabularyItemId: VocabularyItemId, germanText: VocabularyItemTextData | undefined, translations: string[] | undefined, wordState: WordState, isFavourite: boolean, categoryIds: CategoryId[], categorySource: VocabularyItemData): Promise<void>
  onUnsavedChangesChange(hasChanges: boolean): void
  vocabularyItem: VocabularyItemData
  wordState: WordState
}) {
  const { t } = useInterfaceLanguage()
  const [item, setItem] = useState(vocabularyItem)
  const [selectedWordState, setSelectedWordState] = useState(wordState)
  const [selectedFavouriteStatus, setSelectedFavouriteStatus] = useState(isFavourite)
  const [selectedCategoryIds, setSelectedCategoryIds] = useState(categoryIds)
  const [isSaving, setIsSaving] = useState(false)
  const saveButton = useRef<HTMLButtonElement>(null)
  const { showError } = useAppPopup()
  const hasDefaultVocabularyItem = defaultVocabularyItem !== undefined
  const { reset: resetPronunciation } = usePronunciation()
  const headword = getGermanHeadword(item)
  useEffect(() => resetPronunciation(), [resetPronunciation, headword])
  const hasChanges = !sameGermanText(toVocabularyItemTextData(item), toVocabularyItemTextData(vocabularyItem))
    || !sameStrings(item.translations, vocabularyItem.translations)
    || selectedWordState !== wordState || selectedFavouriteStatus !== isFavourite
    || selectedCategoryIds.length !== categoryIds.length || selectedCategoryIds.some((id) => !categoryIds.includes(id))

  useEffect(() => {
    onUnsavedChangesChange(hasChanges)
    return () => onUnsavedChangesChange(false)
  }, [hasChanges, onUnsavedChangesChange])

  const save = async () => {
    if (isSaving) return
    const germanText = toVocabularyItemTextData(item)
    const defaultGermanText = defaultVocabularyItem === undefined ? undefined : toVocabularyItemTextData(defaultVocabularyItem)
    const translations = defaultVocabularyItem !== undefined && sameStrings(item.translations, defaultVocabularyItem.translations)
      ? undefined
      : item.translations
    setIsSaving(true)
    try {
      await onSave(item.id, defaultGermanText !== undefined && sameGermanText(germanText, defaultGermanText) ? undefined : germanText, translations, selectedWordState, selectedFavouriteStatus, selectedCategoryIds, categorySource)
      onUnsavedChangesChange(false)
      onBack()
    } catch {
      showError({ title: t('couldNotSaveChangesTitle'), description: t('couldNotSaveChanges'), actionLabel: t('ok'), returnFocus: saveButton.current ?? undefined })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6" inert={isSaving}>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-blue-700">{t('navigationVocabulary')}</p>
        <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-950">{t('editVocabularyItem')}<VocabularyOriginBadge vocabularyItemId={item.id} /></h2>
        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
          <Metadata label={t('vocabularyItemId')} value={String(item.id)} />
          <Metadata label={t('cefrLevel')} value={item.level} />
          <Metadata label={t('wordType')} value={t(wordTypeMessageKeys[getWordType(item)])} />
          <Metadata label={t('learningScore')} value={`${learningScore} / ${learningScoreThreshold}`} />
          <Metadata label={t('cardShows')} value={String(learningStatistics.cardShows)} />
          <Metadata label={t('correctAssessments')} value={String(learningStatistics.correctAssessments)} />
          <Metadata label={t('incorrectAssessments')} value={String(learningStatistics.incorrectAssessments)} />
        </dl>
        {wordState === wordStates.learning ? <ExerciseCoverage successfulExercises={successfulExercises} scoreReady={learningScore >= learningScoreThreshold} /> : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <fieldset><legend className="mb-5 text-xl font-bold tracking-tight text-slate-950">{t('categories')}</legend><CategoryChoices categories={categories} selectedIds={selectedCategoryIds} onChange={setSelectedCategoryIds} /></fieldset>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h3 className="text-xl font-bold tracking-tight text-slate-950">{t('wordState')}</h3>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          <label className="text-sm font-semibold text-slate-700">{t('wordState')}<select aria-describedby={isWordStateLocked ? 'word-state-lock' : undefined} className="mt-2 block rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-950 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" onChange={(event) => { if (isWordStateLocked) { showError({ title: t('wordStateLockedTitle'), description: t('wordStateLocked'), actionLabel: t('ok'), returnFocus: event.currentTarget }); return }; setSelectedWordState(event.target.value as WordState) }} value={selectedWordState}>{Object.values(wordStates).map((state) => <option key={state} value={state}>{t(wordStateMessageKeys[state])}</option>)}</select></label>
          <label className="mt-6 flex items-center gap-2 text-sm font-semibold text-slate-700"><input checked={selectedFavouriteStatus} onChange={(event) => setSelectedFavouriteStatus(event.target.checked)} type="checkbox" />{t('favourite')}</label>
        </div>
        {isWordStateLocked ? <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600" id="word-state-lock">{t('wordStateLocked')}</p> : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><h3 className="text-xl font-bold tracking-tight text-slate-950">{t('germanText')}</h3><PronunciationButton text={getGermanHeadword(item)} /></div>
          {hasDefaultVocabularyItem ? <button className="font-semibold text-blue-700 underline decoration-blue-300 underline-offset-4 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setItem((currentItem) => ({ ...defaultVocabularyItem, translations: currentItem.translations }))} type="button">{t('resetGerman')}</button> : null}
        </div>
        <GermanTextFields item={item} onChange={setItem} /><VocabularySensesEditor senses={item.senses} onChange={(senses) => setItem({ ...item, senses })} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold tracking-tight text-slate-950">{t('russianTranslations')}</h3>
          {hasDefaultVocabularyItem ? <button className="font-semibold text-blue-700 underline decoration-blue-300 underline-offset-4 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setItem((currentItem) => ({ ...currentItem, translations: [...defaultVocabularyItem.translations] }))} type="button">{t('resetTranslations')}</button> : null}
        </div>
        <div className="mt-5 space-y-3">
          {item.translations.map((translation, index) => (
            <div className="flex flex-wrap gap-2" key={`${index}-${translation}`}>
              <label className="sr-only" htmlFor={`translation-${index}`}>{t('russianTranslation')}</label>
              <input className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-slate-950 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" id={`translation-${index}`} onChange={(event) => setItem((currentItem) => ({ ...currentItem, translations: currentItem.translations.map((currentTranslation, currentIndex) => currentIndex === index ? event.target.value : currentTranslation) }))} value={translation} />
              <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-45 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={index === 0} onClick={() => setItem((currentItem) => ({ ...currentItem, translations: moveItem(currentItem.translations, index, index - 1) }))} type="button">{t('moveUp')}</button>
              <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-45 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={index === item.translations.length - 1} onClick={() => setItem((currentItem) => ({ ...currentItem, translations: moveItem(currentItem.translations, index, index + 1) }))} type="button">{t('moveDown')}</button>
              <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setItem((currentItem) => ({ ...currentItem, translations: currentItem.translations.filter((_, currentIndex) => currentIndex !== index) }))} type="button">{t('removeTranslation')}</button>
            </div>
          ))}
        </div>
        <button className="mt-4 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setItem((currentItem) => ({ ...currentItem, translations: [...currentItem.translations, ''] }))} type="button">{t('addTranslation')}</button>
      </section>

      <div className="flex flex-wrap justify-end gap-3">
        <button className="rounded-xl border border-slate-300 px-4 py-2.5 font-semibold text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={onBack} type="button">{t('cancel')}</button>
        <button className="rounded-xl bg-blue-700 px-4 py-2.5 font-semibold text-white active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-200" ref={saveButton} onClick={save} type="button">{t('saveChanges')}</button>
      </div>
    </div>
  )
}

export function GermanTextFields({ item, onChange }: { item: VocabularyItemData; onChange(item: VocabularyItemData): void }) {
  const { t } = useInterfaceLanguage()
  const inputClassName = 'mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-950 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100'

  if ('headword' in item) return <label className="mt-5 block text-sm font-semibold text-slate-700">{t('headword')}<input className={inputClassName} value={item.headword} onChange={(event) => onChange({ ...item, headword: event.target.value })} /></label>
  if ('nominative' in item) {
    return <div className="mt-5 grid gap-4 sm:grid-cols-3"><label className="text-sm font-semibold text-slate-700">{t('nominative')}<input className={inputClassName} onChange={(event) => onChange({ ...item, nominative: event.target.value })} value={item.nominative} /></label><label className="text-sm font-semibold text-slate-700">{t('nounGender')}<select className={inputClassName} onChange={(event) => onChange({ ...item, gender: event.target.value as typeof item.gender })} value={item.gender}>{Object.values(nounGenders).map((gender) => <option key={gender} value={gender}>{gender}</option>)}</select></label><label className="text-sm font-semibold text-slate-700">{t('nounPlural')}<input className={inputClassName} onChange={(event) => onChange({ ...item, plural: event.target.value })} value={item.plural} /></label></div>
  }
  if ('positive' in item) {
    return <div className="mt-5 grid gap-4 sm:grid-cols-3">{(['positive', 'comparative', 'superlative'] as const).map((field) => <label className="text-sm font-semibold text-slate-700" key={field}>{t(field)}<input className={inputClassName} onChange={(event) => onChange({ ...item, [field]: event.target.value })} value={item[field] ?? ''} /></label>)}</div>
  }
  return <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">{t('infinitive')}<input className={inputClassName} onChange={(event) => onChange({ ...item, infinitive: event.target.value })} value={item.infinitive} /></label><label className="text-sm font-semibold text-slate-700">{t('verbHelperVerb')}<select className={inputClassName} onChange={(event) => onChange({ ...item, helper_verb: event.target.value as typeof item.helper_verb })} value={item.helper_verb}>{Object.values(verbHelperVerbs).map((helperVerb) => <option key={helperVerb} value={helperVerb}>{helperVerb}</option>)}</select></label><label className="text-sm font-semibold text-slate-700">{t('verbConjugationType')}<select className={inputClassName} onChange={(event) => onChange({ ...item, conjugation_type: event.target.value as typeof item.conjugation_type })} value={item.conjugation_type}>{Object.values(verbConjugationTypes).map((conjugationType) => <option key={conjugationType} value={conjugationType}>{conjugationType}</option>)}</select></label><label className="text-sm font-semibold text-slate-700">{t('verbPresent')}<input className={inputClassName} onChange={(event) => onChange({ ...item, present: event.target.value })} value={item.present} /></label><label className="text-sm font-semibold text-slate-700">{t('verbPreterite')}<input className={inputClassName} onChange={(event) => onChange({ ...item, preterite: event.target.value })} value={item.preterite} /></label><label className="text-sm font-semibold text-slate-700">{t('verbPerfect')}<input className={inputClassName} onChange={(event) => onChange({ ...item, perfect: event.target.value })} value={item.perfect} /></label></div>
}

function CheckboxGroup<T extends string>({ label, labels, values, selectedValues, onToggle }: { label: string; labels?: Partial<Record<T, string>>; values: readonly T[]; selectedValues: T[]; onToggle(value: T): void }) {
  return <div><p className="text-sm font-semibold text-slate-700">{label}</p><div className="mt-3 flex flex-wrap gap-3">{values.map((value) => <label className="flex items-center gap-2 text-sm text-slate-700" key={value}><input checked={selectedValues.includes(value)} type="checkbox" onChange={() => onToggle(value)} />{labels?.[value] ?? value}</label>)}</div></div>
}

function VocabularyNotice({ children, tone = 'normal' }: { children: string; tone?: 'error' | 'normal' }) {
  return <p className={`rounded-2xl border p-6 shadow-sm ${tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-slate-200 bg-white text-slate-600'}`}>{children}</p>
}

function Metadata({ label, value }: { label: string; value: string }) {
  return <div><dt className="font-medium text-slate-600">{label}</dt><dd className="mt-1 font-semibold text-slate-950">{value}</dd></div>
}

const wordTypeMessageKeys = { [wordTypes.adjective]: 'adjective', [wordTypes.noun]: 'noun', [wordTypes.verb]: 'verb', [wordTypes.adverb]: 'adverb', [wordTypes.preposition]: 'preposition', [wordTypes.conjunction]: 'conjunction', [wordTypes.pronoun]: 'pronoun', [wordTypes.numeral]: 'numeral', [wordTypes.expression]: 'expression' } as const
const wordStateMessageKeys = { [wordStates.new]: 'wordStateNew', [wordStates.learning]: 'wordStateLearning', [wordStates.known]: 'wordStateKnown', [wordStates.excluded]: 'wordStateExcluded' } as const
function getVocabularySearchText(item: ResolvedVocabularyItemData): string {
  const grammar = 'nominative' in item ? [item.gender, item.plural] : 'positive' in item ? [item.comparative, item.superlative] : 'infinitive' in item ? [item.helper_verb, item.conjugation_type, item.present, item.preterite, item.perfect] : []
  return [getGermanHeadword(item), ...item.translations, ...grammar, ...(item.senses ?? []).flatMap(sense => [sense.label, sense.construction, ...sense.grammarNotes])].join(' ')
}

function toVocabularyItemData(item: ResolvedVocabularyItemData): VocabularyItemData {
  const { wordState: _, learningScore: __, learningStatistics: ___, isFavourite: ____, lastUpdatedAt: _____, successfulExercises: ______, ...vocabularyItem } = item
  return vocabularyItem
}

function toVocabularyItemTextData(item: VocabularyItemData): VocabularyItemTextData {
  if ('headword' in item) return { wordType: item.wordType, headword: item.headword, senses: item.senses }
  if ('nominative' in item) return { senses: item.senses, wordType: wordTypes.noun, nominative: item.nominative, gender: item.gender, plural: item.plural }
  if ('positive' in item) return { wordType: wordTypes.adjective, positive: item.positive, comparative: item.comparative, superlative: item.superlative, senses: item.senses }
  return { senses: item.senses, wordType: wordTypes.verb, infinitive: item.infinitive, helper_verb: item.helper_verb, conjugation_type: item.conjugation_type, present: item.present, preterite: item.preterite, perfect: item.perfect }
}

function sameGermanText(left: VocabularyItemTextData, right: VocabularyItemTextData): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function sameStrings(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

function moveItem(items: string[], fromIndex: number, toIndex: number): string[] {
  const nextItems = [...items]
  const [item] = nextItems.splice(fromIndex, 1)
  nextItems.splice(toIndex, 0, item)
  return nextItems
}
