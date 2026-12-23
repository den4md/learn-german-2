import type { VocabularyItemId } from './identifiers'
import { defaultCategories, effectiveCategoryIds, normalizeCategoryIds } from './categories'
import type { CategoryData, CategoryId } from './categories'
import type { SelfAssessment, SessionType } from './session'
import { isRecallSelfAssessment } from './session'
import { hasCompleteExerciseCoverage, normalizeExercisePasses } from './exercise-coverage'
import type { ExercisePass } from './exercise-coverage'
import {
  recallSelfAssessments,
  sessionTypes,
  wordStates,
  wordTypes,
} from './constants'
import type {
  CefrLevel,
  NounGender,
  VerbConjugationType,
  VerbHelperVerb,
  WordState,
  WordType,
} from './constants'

export type {
  CefrLevel,
  NounGender,
  VerbConjugationType,
  VerbHelperVerb,
  WordState,
  WordType,
} from './constants'

export interface VocabularyItemBaseData {
  id: VocabularyItemId
  level: CefrLevel
  translations: string[]
  categoryIds?: CategoryId[]
  senses?: VocabularySenseData[]
}

export interface VocabularySenseData {
  label: string
  construction: string
  grammarNotes: string[]
}

export interface NounVocabularyItemData extends VocabularyItemBaseData {
  nominative: string
  gender: NounGender
  plural: string
}

export interface AdjectiveVocabularyItemData extends VocabularyItemBaseData {
  positive: string
  comparative?: string
  superlative?: string
}

export interface VerbVocabularyItemData extends VocabularyItemBaseData {
  infinitive: string
  helper_verb: VerbHelperVerb
  conjugation_type: VerbConjugationType
  present: string
  preterite: string
  perfect: string
}

export type VocabularyItemData =
  | NounVocabularyItemData
  | AdjectiveVocabularyItemData
  | VerbVocabularyItemData
  | OtherVocabularyItemData

export interface OtherVocabularyItemData extends VocabularyItemBaseData {
  headword: string
  wordType: Exclude<WordType, 'noun' | 'adjective' | 'verb'>
  legacyAdjective?: boolean
}

export type VocabularyItemTextData = (
  | ({ wordType: typeof wordTypes.noun } & Omit<NounVocabularyItemData, keyof VocabularyItemBaseData>)
  | ({ wordType: typeof wordTypes.adjective } & Omit<AdjectiveVocabularyItemData, keyof VocabularyItemBaseData>)
  | ({ wordType: typeof wordTypes.verb } & Omit<VerbVocabularyItemData, keyof VocabularyItemBaseData>)
  | Omit<OtherVocabularyItemData, keyof VocabularyItemBaseData | 'legacyAdjective'>
) & { senses?: VocabularySenseData[] }

export interface LearningStatisticsData {
  cardShows: number
  correctAssessments: number
  incorrectAssessments: number
}

export interface VocabularyLearningRecordData {
  successfulExercises?: ExercisePass[]
  vocabularyItemId: VocabularyItemId
  wordState: WordState
  learningScore: number
  learningStatistics: LearningStatisticsData
  isFavourite: boolean
  lastUpdatedAt?: string
  germanText?: VocabularyItemTextData
  translations?: string[]
  addedCategoryIds?: CategoryId[]
  excludedCategoryIds?: CategoryId[]
}

export interface DefaultVocabularySetIndexRangeData {
  wordType: WordType
  level: CefrLevel
  firstVocabularyItemId: VocabularyItemId
  lastVocabularyItemId: VocabularyItemId
}

export interface DefaultVocabularySetIndexData {
  ranges: DefaultVocabularySetIndexRangeData[]
}

export type ResolvedVocabularyItemData = VocabularyItemData & {
  successfulExercises?: ExercisePass[]
  wordState: WordState
  learningScore: number
  learningStatistics: LearningStatisticsData
  isFavourite: boolean
  lastUpdatedAt?: string
}

export class VocabularyItem {
  private readonly data: VocabularyItemData

  private constructor(data: VocabularyItemData) {
    this.data = data
  }

  static fromData(data: VocabularyItemData): VocabularyItem {
    return new VocabularyItem(copyVocabularyItemData(data))
  }

  get id(): VocabularyItemId {
    return this.data.id
  }

  get wordType(): WordType {
    return getWordType(this.data)
  }

  get level(): CefrLevel {
    return this.data.level
  }

  get translations(): string[] {
    return [...this.data.translations]
  }

  toData(): VocabularyItemData {
    return copyVocabularyItemData(this.data)
  }
}

export class VocabularyLearningRecord {
  private readonly data: VocabularyLearningRecordData

  private constructor(data: VocabularyLearningRecordData) {
    this.data = data
  }

  static createNew(vocabularyItemId: VocabularyItemId): VocabularyLearningRecord {
    return new VocabularyLearningRecord({
      vocabularyItemId,
      wordState: wordStates.new,
      learningScore: 0,
      learningStatistics: createEmptyLearningStatistics(),
      isFavourite: false,
    })
  }

  static fromData(data: VocabularyLearningRecordData): VocabularyLearningRecord {
    return new VocabularyLearningRecord(copyVocabularyLearningRecordData(data))
  }

  get vocabularyItemId(): VocabularyItemId {
    return this.data.vocabularyItemId
  }

  get wordState(): WordState {
    return this.data.wordState
  }

  get learningScore(): number {
    return this.data.learningScore
  }

  get successfulExercises(): ExercisePass[] {
    return normalizeExercisePasses(this.data.successfulExercises)
  }

  get learningStatistics(): LearningStatisticsData {
    return { ...this.data.learningStatistics }
  }

  get isFavourite(): boolean {
    return this.data.isFavourite
  }

  withFavouriteStatus(isFavourite: boolean): VocabularyLearningRecord {
    return new VocabularyLearningRecord({ ...this.data, isFavourite })
  }

  withGermanText(germanText: VocabularyItemTextData | undefined): VocabularyLearningRecord {
    return new VocabularyLearningRecord({
      ...this.data,
      germanText: germanText === undefined ? undefined : { ...germanText, ...(germanText.senses === undefined ? {} : { senses: copySenses(germanText.senses) }) },
    })
  }

  withTranslations(translations: string[] | undefined): VocabularyLearningRecord {
    return new VocabularyLearningRecord({
      ...this.data,
      translations: translations === undefined ? undefined : [...translations],
    })
  }

  withCategoryAssignments(baseIds: CategoryId[] | undefined, ids: CategoryId[], add: boolean, categories: readonly CategoryData[]): VocabularyLearningRecord {
    const effective = new Set(effectiveCategoryIds(baseIds, this.data.addedCategoryIds, this.data.excludedCategoryIds, categories))
    const additions = new Set(this.data.addedCategoryIds)
    const exclusions = new Set(this.data.excludedCategoryIds)
    let changed = false
    for (const id of new Set(ids)) {
      if (effective.has(id) === add) continue
      changed = true
      if (add) {
        exclusions.delete(id)
        if (!baseIds?.includes(id)) additions.add(id)
      } else {
        additions.delete(id)
        if (baseIds?.includes(id)) exclusions.add(id)
      }
    }
    return changed ? new VocabularyLearningRecord({ ...this.data, addedCategoryIds: [...additions], excludedCategoryIds: [...exclusions] }) : this
  }

  withWordState(wordState: WordState, changedAt = new Date().toISOString()): VocabularyLearningRecord {
    return new VocabularyLearningRecord({
      ...this.data,
      wordState,
      lastUpdatedAt: wordState === this.data.wordState ? this.data.lastUpdatedAt : changedAt,
      learningScore: wordState === wordStates.new ? 0 : this.data.learningScore,
      successfulExercises: wordState === wordStates.new || wordState === wordStates.learning && this.data.wordState !== wordStates.learning ? [] : this.successfulExercises,
    })
  }

  withSessionEntryShown(): VocabularyLearningRecord {
    return new VocabularyLearningRecord({
      ...this.data,
      learningStatistics: {
        ...this.data.learningStatistics,
        cardShows: this.data.learningStatistics.cardShows + 1,
      },
    })
  }

  withSessionAssessmentStatistics(
    selfAssessment: SelfAssessment | undefined,
    replacedSelfAssessment?: SelfAssessment,
    assessedAt = new Date().toISOString(),
  ): VocabularyLearningRecord {
    let learningStatistics = { ...this.data.learningStatistics }

    if (isRecallSelfAssessment(replacedSelfAssessment ?? wordStates.new)) {
      if (replacedSelfAssessment === recallSelfAssessments.correct) {
        learningStatistics.correctAssessments -= 1
      } else {
        learningStatistics.incorrectAssessments -= 1
      }
    }

    if (selfAssessment !== undefined && isRecallSelfAssessment(selfAssessment)) {
      if (selfAssessment === recallSelfAssessments.correct) {
        learningStatistics.correctAssessments += 1
      } else {
        learningStatistics.incorrectAssessments += 1
      }
    }

    return new VocabularyLearningRecord({
      ...this.data,
      lastUpdatedAt: selfAssessment !== undefined || replacedSelfAssessment !== undefined ? assessedAt : this.data.lastUpdatedAt,
      learningStatistics,
    })
  }

  withSessionOutcome(sessionType: SessionType, selfAssessment: SelfAssessment, learningScoreThreshold: number, exercise: ExercisePass = 'flashcards:de', successfulExercise = true): VocabularyLearningRecord {
    return new VocabularyLearningRecord({
      ...this.data,
      ...applyAutomaticStateTransition(this.data, sessionType, selfAssessment, learningScoreThreshold, exercise, successfulExercise),
    })
  }

  toData(): VocabularyLearningRecordData {
    return copyVocabularyLearningRecordData(this.data)
  }
}

export class DefaultVocabularySet {
  private readonly items: VocabularyItem[]

  private constructor(items: VocabularyItem[]) {
    this.items = items
  }

  static fromItems(items: VocabularyItem[]): DefaultVocabularySet {
    return new DefaultVocabularySet(items.map((item) => VocabularyItem.fromData(item.toData())))
  }

  get loadedItems(): VocabularyItem[] {
    return this.items.map((item) => VocabularyItem.fromData(item.toData()))
  }

  findLoadedItem(vocabularyItemId: VocabularyItemId): VocabularyItem | undefined {
    const item = this.items.find((candidate) => candidate.id === vocabularyItemId)
    return item === undefined ? undefined : VocabularyItem.fromData(item.toData())
  }
}

export class DefaultVocabularySetIndex {
  private readonly data: DefaultVocabularySetIndexData

  private constructor(data: DefaultVocabularySetIndexData) {
    this.data = data
  }

  static fromData(data: DefaultVocabularySetIndexData): DefaultVocabularySetIndex {
    return new DefaultVocabularySetIndex({ ranges: data.ranges.map(copyDefaultVocabularySetIndexRangeData) })
  }

  findRanges(wordType: WordType, level: CefrLevel): DefaultVocabularySetIndexRangeData[] {
    return this.data.ranges
      .filter((range) => range.wordType === wordType && range.level === level)
      .map(copyDefaultVocabularySetIndexRangeData)
  }

  toData(): DefaultVocabularySetIndexData {
    return { ranges: this.data.ranges.map(copyDefaultVocabularySetIndexRangeData) }
  }
}

export class ResolvedVocabularyItem {
  private readonly data: ResolvedVocabularyItemData

  private constructor(data: ResolvedVocabularyItemData) {
    this.data = data
  }

  static fromVocabularyItem(
    vocabularyItem: VocabularyItem,
    vocabularyLearningRecord?: VocabularyLearningRecord,
    categories: readonly CategoryData[] = defaultCategories,
  ): ResolvedVocabularyItem {
    const itemData = vocabularyItem.toData()
    const recordData = vocabularyLearningRecord?.toData()
    const resolvedItemData = applyGermanText(itemData, recordData?.germanText)

    return new ResolvedVocabularyItem({
      ...resolvedItemData,
      categoryIds: effectiveCategoryIds(itemData.categoryIds, recordData?.addedCategoryIds, recordData?.excludedCategoryIds, categories),
      translations: recordData?.translations ?? resolvedItemData.translations,
      wordState: recordData?.wordState ?? wordStates.new,
      learningScore: recordData?.learningScore ?? 0,
      successfulExercises: normalizeExercisePasses(recordData?.successfulExercises),
      learningStatistics: recordData?.learningStatistics ?? createEmptyLearningStatistics(),
      isFavourite: recordData?.isFavourite ?? false,
      lastUpdatedAt: recordData?.lastUpdatedAt,
    })
  }

  get id(): VocabularyItemId {
    return this.data.id
  }

  get wordType(): WordType {
    return getWordType(this.data)
  }

  get wordState(): WordState {
    return this.data.wordState
  }

  get isFavourite(): boolean {
    return this.data.isFavourite
  }

  toData(): ResolvedVocabularyItemData {
    return {
      ...this.data,
      senses: copySenses(this.data.senses),
      categoryIds: [...(this.data.categoryIds ?? [])],
      translations: [...this.data.translations],
      learningStatistics: { ...this.data.learningStatistics },
      successfulExercises: normalizeExercisePasses(this.data.successfulExercises),
    }
  }
}

export function createEmptyLearningStatistics(): LearningStatisticsData {
  return { cardShows: 0, correctAssessments: 0, incorrectAssessments: 0 }
}

function applyAutomaticStateTransition(
  data: VocabularyLearningRecordData,
  sessionType: SessionType,
  selfAssessment: SelfAssessment,
  learningScoreThreshold: number,
  exercise: ExercisePass,
  successfulExercise: boolean,
): Pick<VocabularyLearningRecordData, 'wordState' | 'learningScore' | 'successfulExercises'> {
  const successfulExercises = normalizeExercisePasses(data.successfulExercises)
  if (selfAssessment === wordStates.excluded) {
    return { wordState: wordStates.excluded, learningScore: data.learningScore }
  }

  if (sessionType === sessionTypes.knowledgeCheck) {
    if (selfAssessment === recallSelfAssessments.correct) {
      return { wordState: wordStates.learning, learningScore: 1, successfulExercises: successfulExercise ? [exercise] : [] }
    }
    if (selfAssessment === wordStates.learning) {
      return { wordState: wordStates.learning, learningScore: data.learningScore + 1, successfulExercises: [] }
    }
    if (selfAssessment === wordStates.known) {
      return { wordState: wordStates.known, learningScore: data.learningScore }
    }
    return { wordState: wordStates.learning, learningScore: 0, successfulExercises: [] }
  }

  if (selfAssessment === recallSelfAssessments.correct) {
    const learningScore =
      sessionType === sessionTypes.learning ? data.learningScore + 1 : data.learningScore
    const coverage = sessionType === sessionTypes.learning && successfulExercise
      ? normalizeExercisePasses([...successfulExercises, exercise]) : successfulExercises
    return {
      wordState: sessionType === sessionTypes.learning && learningScore >= learningScoreThreshold && hasCompleteExerciseCoverage(coverage) ? wordStates.known : data.wordState,
      learningScore,
      successfulExercises: coverage,
    }
  }

  return {
    wordState: wordStates.learning,
    learningScore: 0,
    successfulExercises: sessionType === sessionTypes.repetition ? [] : successfulExercises.filter(pass => pass !== exercise),
  }
}

export function getGermanHeadword(item: VocabularyItemData): string {
  return 'nominative' in item ? item.nominative : 'positive' in item ? item.positive : 'infinitive' in item ? item.infinitive : item.headword
}

export function getWordType(vocabularyItem: VocabularyItemData): WordType {
  if ('headword' in vocabularyItem) return vocabularyItem.wordType
  if ('nominative' in vocabularyItem) {
    return wordTypes.noun
  }
  if ('positive' in vocabularyItem) {
    return wordTypes.adjective
  }
  return wordTypes.verb
}

export function resolveVocabularyItems(
  defaultVocabularySet: DefaultVocabularySet,
  userAddedVocabularyItems: VocabularyItem[],
  vocabularyLearningRecords: VocabularyLearningRecord[],
  categories: readonly CategoryData[] = defaultCategories,
): ResolvedVocabularyItem[] {
  const recordsByVocabularyItemId = new Map(
    vocabularyLearningRecords.map((record) => [record.vocabularyItemId, record]),
  )
  const vocabularyItems = [...defaultVocabularySet.loadedItems, ...userAddedVocabularyItems]

  return vocabularyItems.map((item) =>
    ResolvedVocabularyItem.fromVocabularyItem(item, recordsByVocabularyItemId.get(item.id), categories),
  )
}

function applyGermanText(
  item: VocabularyItemData,
  germanText: VocabularyItemTextData | undefined,
): VocabularyItemData {
  // Earlier exports stored numerals/adverbs as adjectives. Keep their personal
  // headword replacements when the same ID receives its corrected word type.
  if ('headword' in item && item.legacyAdjective && germanText?.wordType === wordTypes.adjective) {
    return { ...item, headword: germanText.positive, senses: copySenses(germanText.senses) }
  }
  if (germanText === undefined || getWordType(item) !== germanText.wordType) {
    return item
  }

  const { wordType: _, ...textData } = germanText
  if ('positive' in item && germanText.wordType === wordTypes.adjective) {
    return { ...item, ...textData, comparative: germanText.comparative, superlative: germanText.superlative, senses: copySenses(germanText.senses) } as VocabularyItemData
  }
  return { ...item, ...textData, senses: copySenses(germanText.senses) } as VocabularyItemData
}

function copyVocabularyItemData(data: VocabularyItemData): VocabularyItemData {
  return { ...data, translations: [...data.translations], categoryIds: normalizeCategoryIds(data.categoryIds), senses: copySenses(data.senses) }
}

function copySenses(senses: VocabularySenseData[] | undefined): VocabularySenseData[] | undefined {
  return senses?.map((sense) => ({ ...sense, grammarNotes: [...sense.grammarNotes] }))
}

function copyVocabularyLearningRecordData(
  data: VocabularyLearningRecordData,
): VocabularyLearningRecordData {
  return {
    ...data,
    learningStatistics: { ...data.learningStatistics },
    successfulExercises: data.successfulExercises === undefined ? undefined : normalizeExercisePasses(data.successfulExercises),
    germanText: data.germanText === undefined ? undefined : { ...data.germanText, ...(data.germanText.senses === undefined ? {} : { senses: copySenses(data.germanText.senses) }) },
    translations: data.translations === undefined ? undefined : [...data.translations],
    addedCategoryIds: normalizeCategoryIds(data.addedCategoryIds),
    excludedCategoryIds: normalizeCategoryIds(data.excludedCategoryIds),
  }
}

function copyDefaultVocabularySetIndexRangeData(
  data: DefaultVocabularySetIndexRangeData,
): DefaultVocabularySetIndexRangeData {
  return { ...data }
}
