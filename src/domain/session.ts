import type { SessionId, VocabularyItemId } from './identifiers'
import { normalizeCategoryIds } from './categories'
import type { CategoryFilter } from './categories'
import type { CefrLevel, LearningStatisticsData, WordState, WordType } from './vocabulary'
import { normalizeVocabularyOrigins } from './vocabulary-origin'
import type { TypedAnswerData } from './typed-answer'
import type { ExercisePass } from './exercise-coverage'
import { copyMultipleChoice } from './multiple-choice'
import type { MultipleChoiceData } from './multiple-choice'
import { validBalancedMix } from './balanced-selection'
import type { BalancedMix } from './balanced-selection'
import {
  allCefrLevels,
  allNounGermanSideHeaderFields,
  allVerbGermanSideHeaderFields,
  allWordTypes,
  cardSides,
  favouriteStatusFilters,
  orderingDirections,
  orderingSources,
  recallSelfAssessments,
  sessionEndReasons,
  sessionTypes,
  wordStates,
  exerciseModes,
} from './constants'
import type {
  CardSide,
  FavouriteStatusFilter,
  NounGermanSideHeaderField,
  OrderingDirection,
  OrderingSource,
  RecallSelfAssessment,
  SelfAssessment,
  SessionType,
  SessionEndReason,
  VerbGermanSideHeaderField,
  VocabularyOrigin,
  ExerciseMode,
} from './constants'

export type {
  CardSide,
  FavouriteStatusFilter,
  KnowledgeCheckSelfAssessment,
  NounGermanSideHeaderField,
  OrderingDirection,
  OrderingSource,
  RecallSelfAssessment,
  SelfAssessment,
  SessionType,
  SessionEndReason,
  VerbGermanSideHeaderField,
} from './constants'

export interface OrderingSourceData {
  source: OrderingSource
  direction: OrderingDirection
}

export interface SessionSettingsData extends CategoryFilter {
  balancedMix?: BalancedMix
  exerciseMode?: ExerciseMode
  multipleChoiceOptionCount?: number
  typingPromptSide?: CardSide
  vocabularyOrigins?: VocabularyOrigin[]
  cefrLevels: CefrLevel[]
  wordTypes: WordType[]
  favouriteStatusFilter: FavouriteStatusFilter
  orderingSources: OrderingSourceData[]
  itemLimit?: number
  firstCardSide: CardSide
  nounGermanSideHeaderFields: NounGermanSideHeaderField[]
  verbGermanSideHeaderFields: VerbGermanSideHeaderField[]
}

export interface SessionEntryData {
  multipleChoice?: MultipleChoiceData
  typedAnswer?: TypedAnswerData
  vocabularyItemId: VocabularyItemId
  shownAt?: string
  revealedAt?: string
  selfAssessment?: SelfAssessment
  manualWordState?: WordState
  selfAssessedAt?: string
  baseline?: SessionEntryBaselineData
  transition?: SessionEntryTransitionData
}

export interface SessionEntryBaselineData {
  wordState: WordState
  learningScore: number
  learningStatistics?: LearningStatisticsData
}

export interface SessionEntryTransitionData {
  beforeSuccessfulExercises?: ExercisePass[]
  afterSuccessfulExercises?: ExercisePass[]
  beforeWordState: WordState
  beforeLearningScore: number
  beforeLearningStatistics?: LearningStatisticsData
  afterWordState: WordState
  afterLearningScore: number
  afterLearningStatistics?: LearningStatisticsData
}

export interface SessionData {
  id: SessionId
  type: SessionType
  settings: SessionSettingsData
  entries: SessionEntryData[]
  deferredOutcomes?: boolean
  selectedItemCount?: number
  totalItemCount?: number
  candidateVocabularyItemIds?: VocabularyItemId[]
  currentEntryIndex: number
  startedAt: string
  lastActionAt: string
  endedAt?: string
  endReason?: SessionEndReason
}

export const unlimitedSessionCandidatePageSize = 10

export class SessionSettings {
  private readonly data: SessionSettingsData

  private constructor(data: SessionSettingsData) {
    const optionCount = data.multipleChoiceOptionCount ?? 4
    if (!Number.isInteger(optionCount) || optionCount < 2 || optionCount > 10) throw new Error('Choose between two and ten answer options.')
    if (data.balancedMix && !validBalancedMix(data.balancedMix)) throw new Error('Choose at least one positive Daily mix share.')
    if (data.itemLimit !== undefined && (!Number.isSafeInteger(data.itemLimit) || data.itemLimit <= 0)) {
      throw new Error('The Item limit must be a positive whole number.')
    }
    this.data = data
  }

  static createDefault(): SessionSettings {
    return new SessionSettings({
      cefrLevels: [...allCefrLevels],
      wordTypes: [...allWordTypes],
      favouriteStatusFilter: favouriteStatusFilters.all,
      orderingSources: [
        { source: orderingSources.cefrLevel, direction: orderingDirections.ascending },
        { source: orderingSources.wordType, direction: orderingDirections.none },
        { source: orderingSources.vocabularyItem, direction: orderingDirections.ascending },
        { source: orderingSources.favouriteStatus, direction: orderingDirections.none },
        { source: orderingSources.lastUpdated, direction: orderingDirections.none },
        { source: orderingSources.vocabularyOrigin, direction: orderingDirections.none },
      ],
      firstCardSide: cardSides.german,
      nounGermanSideHeaderFields: [...allNounGermanSideHeaderFields],
      verbGermanSideHeaderFields: [...allVerbGermanSideHeaderFields],
    })
  }

  static fromData(data: SessionSettingsData): SessionSettings {
    return new SessionSettings(copySessionSettingsData(data))
  }

  toData(): SessionSettingsData {
    return copySessionSettingsData(this.data)
  }

  get itemLimit(): number | undefined {
    return this.data.itemLimit
  }
}

export class SessionEntry {
  private readonly data: SessionEntryData

  private constructor(data: SessionEntryData) {
    this.data = data
  }

  static fromData(data: SessionEntryData): SessionEntry {
    return new SessionEntry({ ...data, multipleChoice: copyMultipleChoice(data.multipleChoice), typedAnswer: data.typedAnswer === undefined ? undefined : { ...data.typedAnswer }, baseline: copySessionEntryBaseline(data.baseline), transition: copySessionEntryTransition(data.transition) })
  }

  get vocabularyItemId(): VocabularyItemId {
    return this.data.vocabularyItemId
  }

  get shownAt(): string | undefined {
    return this.data.shownAt
  }

  get selfAssessment(): SelfAssessment | undefined {
    return this.data.selfAssessment
  }

  get manualWordState(): WordState | undefined {
    return this.data.manualWordState
  }

  get revealedAt(): string | undefined {
    return this.data.revealedAt
  }

  get selfAssessedAt(): string | undefined {
    return this.data.selfAssessedAt
  }

  get transition(): SessionEntryTransitionData | undefined {
    return copySessionEntryTransition(this.data.transition)
  }

  get baseline(): SessionEntryBaselineData | undefined {
    return copySessionEntryBaseline(this.data.baseline)
  }

  get isCompleted(): boolean {
    return this.data.selfAssessment !== undefined || this.data.manualWordState !== undefined
  }

  withShownAt(shownAt: string, baseline: SessionEntryBaselineData): SessionEntry {
    if (this.data.shownAt !== undefined) {
      return this
    }
    return SessionEntry.fromData({ ...this.data, shownAt, baseline })
  }

  withRevealedAt(revealedAt: string): SessionEntry {
    if (this.data.revealedAt !== undefined) {
      return this
    }
    return new SessionEntry({ ...this.data, revealedAt })
  }

  withSelfAssessment(selfAssessment: SelfAssessment, selfAssessedAt: string): SessionEntry {
    return SessionEntry.fromData({ ...this.data, selfAssessment, manualWordState: undefined, selfAssessedAt })
  }

  withManualWordState(wordState: WordState, selfAssessedAt: string): SessionEntry {
    // Marking a newly checked word as known changes its destination, not the recorded recall.
    if (this.data.baseline?.wordState === wordStates.new && this.data.selfAssessment !== undefined &&
      isRecallSelfAssessment(this.data.selfAssessment) && (this.data.typedAnswer || this.data.multipleChoice)) {
      return SessionEntry.fromData({ ...this.data, manualWordState: wordState })
    }
    return SessionEntry.fromData({ ...this.data, selfAssessment: undefined, manualWordState: wordState, selfAssessedAt })
  }

  toData(): SessionEntryData {
    return { ...this.data, multipleChoice: copyMultipleChoice(this.data.multipleChoice), typedAnswer: this.data.typedAnswer === undefined ? undefined : { ...this.data.typedAnswer }, baseline: copySessionEntryBaseline(this.data.baseline), transition: copySessionEntryTransition(this.data.transition) }
  }
}

export class Session {
  private readonly data: SessionData

  private constructor(data: SessionData) {
    this.data = data
  }

  static start(
    id: SessionId,
    type: SessionType,
    settings: SessionSettings,
    vocabularyItemIds: VocabularyItemId[],
    startedAt: string,
  ): Session {
    const itemLimit = settings.itemLimit
    if (vocabularyItemIds.length === 0) {
      throw new Error('There are no Vocabulary items that match the Session settings.')
    }

    if (itemLimit === undefined) {
      return new Session({
        id,
        type,
        settings: settings.toData(),
        entries: [],
        deferredOutcomes: true,
        totalItemCount: new Set(vocabularyItemIds).size,
        candidateVocabularyItemIds: vocabularyItemIds.slice(0, unlimitedSessionCandidatePageSize),
        currentEntryIndex: 0,
        startedAt,
        lastActionAt: startedAt,
      })
    }

    return new Session({
      id,
      type,
      settings: settings.toData(),
      entries: vocabularyItemIds.slice(0, itemLimit).map((vocabularyItemId) => ({ vocabularyItemId })),
      deferredOutcomes: true,
      selectedItemCount: Math.min(vocabularyItemIds.length, itemLimit),
      currentEntryIndex: 0,
      startedAt,
      lastActionAt: startedAt,
    })
  }

  static fromData(data: SessionData): Session {
    return new Session({
      ...data,
      settings: SessionSettings.fromData(data.settings).toData(),
      entries: (data.entries ?? []).map((entry) => SessionEntry.fromData(entry).toData()),
      selectedItemCount: data.settings.itemLimit === undefined ? undefined : data.selectedItemCount ?? (data.entries ?? []).length,
      candidateVocabularyItemIds: data.candidateVocabularyItemIds === undefined ? undefined : [...data.candidateVocabularyItemIds],
      currentEntryIndex: data.currentEntryIndex ?? 0,
    })
  }

  get id(): SessionId {
    return this.data.id
  }

  get type(): SessionType {
    return this.data.type
  }

  get entries(): SessionEntry[] {
    return this.data.entries.map(SessionEntry.fromData)
  }

  get candidateVocabularyItemIds(): VocabularyItemId[] {
    return this.data.candidateVocabularyItemIds === undefined ? [] : [...this.data.candidateVocabularyItemIds]
  }

  get isUnlimited(): boolean {
    return this.data.settings.itemLimit === undefined
  }

  get isEnded(): boolean {
    return this.data.endedAt !== undefined
  }

  get isComplete(): boolean {
    return !this.isUnlimited && this.entries.every((entry) => entry.isCompleted)
  }

  get isCandidatePageComplete(): boolean {
    return this.isUnlimited && this.candidateVocabularyItemIds.length === 0 && this.entries.every((entry) => entry.isCompleted)
  }

  entryAt(index: number): SessionEntry {
    const entry = this.data.entries[index]
    if (entry === undefined) {
      throw new Error('The Session entry does not exist.')
    }
    return SessionEntry.fromData(entry)
  }

  nextEntryIndexAfter(index: number): number {
    this.entryAt(index)
    return nextSessionEntryIndex(this.data.entries, index, this.candidateVocabularyItemIds.length > 0)
  }

  selectFinishingPosition(selectedAt: string): Session {
    this.assertActive()
    if (!this.isComplete) throw new Error('Only a fully answered Limited session has a finishing position.')
    return new Session({ ...this.data, currentEntryIndex: this.data.entries.length, lastActionAt: selectedAt })
  }

  showEntry(index: number, shownAt: string, baseline: SessionEntryBaselineData): Session {
    this.assertActive()
    const entries = this.data.entries.map((entry, entryIndex) =>
      entryIndex === index ? SessionEntry.fromData(entry).withShownAt(shownAt, baseline).toData() : entry,
    )
    this.entryAt(index)
    return new Session({ ...this.data, entries, currentEntryIndex: index, lastActionAt: shownAt })
  }

  showCandidate(vocabularyItemId: VocabularyItemId, shownAt: string, baseline: SessionEntryBaselineData): Session {
    this.assertActive()
    if (!this.isUnlimited || !this.candidateVocabularyItemIds.includes(vocabularyItemId)) {
      throw new Error('The Vocabulary item is not in the current Candidate page.')
    }
    const entries = [...this.data.entries, SessionEntry.fromData({ vocabularyItemId, shownAt, baseline }).toData()]
    return new Session({
      ...this.data,
      entries,
      candidateVocabularyItemIds: this.candidateVocabularyItemIds.filter((id) => id !== vocabularyItemId),
      currentEntryIndex: entries.length - 1,
      lastActionAt: shownAt,
    })
  }

  revealEntry(index: number, revealedAt: string): Session {
    this.assertActive()
    const entry = this.entryAt(index)
    if (entry.shownAt === undefined) {
      throw new Error('Show the Session entry before revealing it.')
    }
    const entries = this.data.entries.map((candidate, entryIndex) =>
      entryIndex === index ? entry.withRevealedAt(revealedAt).toData() : candidate,
    )
    return new Session({ ...this.data, entries, currentEntryIndex: index, lastActionAt: revealedAt })
  }

  selectNextCandidatePage(vocabularyItemIds: VocabularyItemId[], selectedAt: string): Session {
    this.assertActive()
    if (!this.isCandidatePageComplete) {
      throw new Error('Complete the current Candidate page before selecting another.')
    }
    if (vocabularyItemIds.length === 0) {
      return this.complete(selectedAt)
    }
    const presentedVocabularyItemIds = new Set(this.data.entries.map((entry) => entry.vocabularyItemId))
    if (vocabularyItemIds.some((id) => presentedVocabularyItemIds.has(id))) {
      throw new Error('A Candidate page cannot contain a Vocabulary item already presented in the Session.')
    }
    return new Session({
      ...this.data,
      candidateVocabularyItemIds: vocabularyItemIds.slice(0, unlimitedSessionCandidatePageSize),
      totalItemCount: new Set([...presentedVocabularyItemIds, ...vocabularyItemIds]).size,
      lastActionAt: selectedAt,
    })
  }

  prepareMultipleChoice(index: number, question: MultipleChoiceData): Session {
    this.assertActive()
    if (this.data.settings.exerciseMode !== exerciseModes.multipleChoice) throw new Error('This Session does not use multiple choice.')
    const entry = this.entryAt(index)
    if (entry.shownAt === undefined || question.vocabularyItemId !== entry.vocabularyItemId) throw new Error('Show the matching Session entry before preparing choices.')
    if (entry.toData().multipleChoice !== undefined) return this
    return new Session({ ...this.data, entries: this.data.entries.map((item, position) => position === index ? { ...item, multipleChoice: copyMultipleChoice(question) } : item) })
  }

  answerMultipleChoice(index: number, selectedOptionIndex: number | undefined, checkedAt: string): Session {
    this.assertActive()
    if (this.data.settings.exerciseMode !== exerciseModes.multipleChoice) throw new Error('This Session does not use multiple choice.')
    const entry = this.entryAt(index)
    const question = entry.toData().multipleChoice
    if (entry.shownAt === undefined || question === undefined) throw new Error('Prepare the question before answering.')
    if (question.verdict !== undefined) throw new Error('This answer is final.')
    if (selectedOptionIndex !== undefined && (!Number.isInteger(selectedOptionIndex) || selectedOptionIndex < 0 || selectedOptionIndex >= question.options.length)) throw new Error('Choose an available answer option.')
    const multipleChoice: MultipleChoiceData = { ...question, selectedOptionIndex, checkedAt, verdict: selectedOptionIndex === undefined ? 'revealed' : selectedOptionIndex === question.correctOptionIndex ? 'correct' : 'incorrect' }
    return new Session({ ...this.data, entries: this.data.entries.map((item, position) => position === index ? { ...entry.withRevealedAt(checkedAt).toData(), multipleChoice } : item), currentEntryIndex: index, lastActionAt: checkedAt })
  }

  recordTypedAnswer(index: number, answer: TypedAnswerData): Session {
    this.assertActive()
    if (this.data.settings.exerciseMode !== exerciseModes.typingGerman) throw new Error('This Session does not use typed German answers.')
    const entry = this.entryAt(index)
    if (entry.shownAt === undefined) throw new Error('Show the Session entry before checking an answer.')
    if (entry.toData().typedAnswer !== undefined) throw new Error('This answer is final.')
    return new Session({
      ...this.data,
      entries: this.data.entries.map((item, position) => position === index ? { ...entry.withRevealedAt(answer.checkedAt).toData(), typedAnswer: { ...answer } } : item),
      currentEntryIndex: index,
      lastActionAt: answer.checkedAt,
    })
  }

  assessEntry(index: number, selfAssessment: SelfAssessment, assessedAt: string): Session {
    this.assertActive()
    const entry = this.entryAt(index)
    if (entry.revealedAt === undefined) {
      throw new Error('Reveal the other card side before recording a Self-assessment.')
    }
    const { typedAnswer, multipleChoice } = entry.toData()
    const skipped = typedAnswer?.verdict === 'revealed' || (multipleChoice?.verdict === 'revealed' && multipleChoice.options.length >= 2)
    if (skipped && (selfAssessment === recallSelfAssessments.correct || selfAssessment === wordStates.known)) throw new Error('A skipped answer cannot be counted as correct.')
    const autoChecked = typedAnswer !== undefined || (multipleChoice?.verdict !== undefined && multipleChoice.options.length >= 2)
    const assessmentType = sessionAssessmentType(this.data.type, entry.baseline?.wordState)
    assertSelfAssessmentMatchesSessionType(autoChecked ? sessionTypes.learning : assessmentType, selfAssessment)
    const entries = this.data.entries.map((candidate, entryIndex) =>
      entryIndex === index ? entry.withSelfAssessment(selfAssessment, assessedAt).toData() : candidate,
    )
    const nextEntryIndex = nextSessionEntryIndex(entries, index, this.candidateVocabularyItemIds.length > 0)

    return new Session({
      ...this.data,
      entries,
      currentEntryIndex: nextEntryIndex,
      lastActionAt: assessedAt,
    })
  }

  manuallySetEntryWordState(index: number, wordState: WordState, assessedAt: string): Session {
    this.assertActive()
    const entry = this.entryAt(index)
    if (entry.revealedAt === undefined) {
      throw new Error('Reveal the other card side before changing this entry.')
    }
    const entries = this.data.entries.map((candidate, entryIndex) =>
      entryIndex === index ? entry.withManualWordState(wordState, assessedAt).toData() : candidate,
    )
    const nextEntryIndex = nextSessionEntryIndex(entries, index, this.candidateVocabularyItemIds.length > 0)

    return new Session({
      ...this.data,
      entries,
      currentEntryIndex: nextEntryIndex,
      lastActionAt: assessedAt,
    })
  }

  complete(endedAt: string): Session {
    this.assertActive()
    if (!(this.isUnlimited ? this.isCandidatePageComplete : this.isComplete)) {
      throw new Error('Complete every Session entry before finishing the Session.')
    }
    return new Session({ ...this.data, totalItemCount: this.isUnlimited ? new Set(this.data.entries.map((entry) => entry.vocabularyItemId)).size : this.data.totalItemCount, candidateVocabularyItemIds: undefined, lastActionAt: endedAt, endedAt, endReason: this.isUnlimited ? sessionEndReasons.allWordsCompleted : sessionEndReasons.completed })
  }

  end(endedAt: string): Session {
    this.assertActive()
    return new Session({ ...this.data, entries: this.data.entries.filter((entry) => entry.shownAt !== undefined || SessionEntry.fromData(entry).isCompleted), candidateVocabularyItemIds: undefined, lastActionAt: endedAt, endedAt, endReason: sessionEndReasons.userEnded })
  }

  toData(): SessionData {
    return {
      ...this.data,
      settings: SessionSettings.fromData(this.data.settings).toData(),
      entries: this.data.entries.map((entry) => SessionEntry.fromData(entry).toData()),
      candidateVocabularyItemIds: this.data.candidateVocabularyItemIds === undefined ? undefined : [...this.data.candidateVocabularyItemIds],
    }
  }

  private assertActive(): void {
    if (this.isEnded) {
      throw new Error('An ended Session is read-only.')
    }
  }
}

function nextSessionEntryIndex(entries: SessionEntryData[], index: number, hasCandidates: boolean): number {
  if (index + 1 < entries.length || hasCandidates) return index + 1
  const unansweredIndex = entries.findIndex((entry) => !SessionEntry.fromData(entry).isCompleted)
  return unansweredIndex === -1 ? entries.length : unansweredIndex
}

function copySessionEntryBaseline(baseline: SessionEntryBaselineData | undefined): SessionEntryBaselineData | undefined {
  return baseline === undefined ? undefined : {
    ...baseline,
    learningStatistics: baseline.learningStatistics === undefined ? undefined : { ...baseline.learningStatistics },
  }
}

function copySessionEntryTransition(transition: SessionEntryTransitionData | undefined): SessionEntryTransitionData | undefined {
  return transition === undefined ? undefined : {
    ...transition,
    beforeSuccessfulExercises: transition.beforeSuccessfulExercises === undefined ? undefined : [...transition.beforeSuccessfulExercises],
    afterSuccessfulExercises: transition.afterSuccessfulExercises === undefined ? undefined : [...transition.afterSuccessfulExercises],
    beforeLearningStatistics: transition.beforeLearningStatistics === undefined ? undefined : { ...transition.beforeLearningStatistics },
    afterLearningStatistics: transition.afterLearningStatistics === undefined ? undefined : { ...transition.afterLearningStatistics },
  }
}

export function isRecallSelfAssessment(
  selfAssessment: SelfAssessment,
): selfAssessment is RecallSelfAssessment {
  return (
    selfAssessment === recallSelfAssessments.correct ||
    selfAssessment === recallSelfAssessments.incorrect
  )
}

function assertSelfAssessmentMatchesSessionType(
  sessionType: SessionType,
  selfAssessment: SelfAssessment,
): void {
  if (selfAssessment === wordStates.excluded) {
    return
  }

  const isKnowledgeCheckAssessment =
    selfAssessment === wordStates.known ||
    selfAssessment === wordStates.learning ||
    selfAssessment === wordStates.new

  if ((sessionType === sessionTypes.knowledgeCheck) !== isKnowledgeCheckAssessment) {
    throw new Error('The Self-assessment does not match the Session type.')
  }
}

function copySessionSettingsData(data: SessionSettingsData): SessionSettingsData {
  const exerciseMode = Object.values(exerciseModes).includes(data.exerciseMode!) ? data.exerciseMode! : exerciseModes.flashcards
  return {
    ...data,
    balancedMix: data.balancedMix === undefined ? undefined : { ...data.balancedMix },
    exerciseMode,
    multipleChoiceOptionCount: data.multipleChoiceOptionCount ?? 4,
    // Older typing Sessions always asked for German, regardless of their old card-side value.
    firstCardSide: exerciseMode === exerciseModes.typingGerman ? data.typingPromptSide === cardSides.german ? cardSides.german : cardSides.russian : data.firstCardSide,
    vocabularyOrigins: normalizeVocabularyOrigins(data.vocabularyOrigins),
    categoryIds: normalizeCategoryIds(data.categoryIds),
    uncategorized: data.uncategorized === true,
    cefrLevels: [...data.cefrLevels],
    wordTypes: [...data.wordTypes],
    orderingSources: data.orderingSources.map((source) => ({ ...source })),
    nounGermanSideHeaderFields: [...data.nounGermanSideHeaderFields],
    verbGermanSideHeaderFields: [...data.verbGermanSideHeaderFields],
  }
}

export function sessionAssessmentType(type: SessionType, originalState?: WordState): SessionType {
  if (type !== sessionTypes.balancedDaily) return type
  if (originalState === wordStates.new) return sessionTypes.knowledgeCheck
  if (originalState === wordStates.learning) return sessionTypes.learning
  if (originalState === wordStates.known) return sessionTypes.repetition
  throw new Error('A Daily mix answer needs the entry’s original Word state.')
}
