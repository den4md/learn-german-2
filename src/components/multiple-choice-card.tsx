import { CheckedAnswerActions } from './checked-answer-actions'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { cardSides, recallSelfAssessments, sessionTypes, wordStates } from '../domain/constants'
import type { SelfAssessment, SessionType } from '../domain/constants'
import type { SessionEntryData } from '../domain/session'
import { getWordType } from '../domain/vocabulary'
import type { ResolvedVocabularyItemData } from '../domain/vocabulary'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { VocabularyOriginBadge } from './vocabulary-origin-badge'
import { PronunciationButton, SpeakerIcon, usePronunciation } from './pronunciation'

interface MultipleChoiceCardProps {
  item: ResolvedVocabularyItemData
  entry: SessionEntryData
  sessionType: SessionType
  requestedCount: number
  disabled: boolean
  answerDetails: ReactNode
  actionMenu: ReactNode
  onSubmit(index: number | undefined): void
  onAssess(assessment: SelfAssessment, advance?: boolean): void
  threshold: number
  onMarkKnown(): void
  onContinue(): void
  onChangeFavouriteStatus(): void
}

export function MultipleChoiceCard({ item, entry, sessionType, requestedCount, disabled, answerDetails, actionMenu, onSubmit, onAssess, onContinue, threshold, onMarkKnown, onChangeFavouriteStatus }: MultipleChoiceCardProps) {
  const { t } = useInterfaceLanguage()
  const { stop, available, play, playingText } = usePronunciation()
  const submitted = useRef(false)
  const firstOption = useRef<HTMLButtonElement>(null)
  const nextAction = useRef<HTMLButtonElement>(null)
  const question = entry.multipleChoice
  const checked = question?.verdict !== undefined
  const knowledgeCheck = sessionType === sessionTypes.knowledgeCheck
  const unavailable = question !== undefined && question.options.length < 2
  const skipped = !unavailable && question?.verdict === 'revealed'
  const explicitAssessment = unavailable
  const completed = entry.selfAssessment !== undefined || entry.manualWordState !== undefined
  const countedCorrect = entry.selfAssessment === recallSelfAssessments.correct || entry.selfAssessment === undefined && !!entry.manualWordState && question?.verdict === 'correct'
  const secondary = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-45'
  const stateLabels = { new: 'wordStateNew', learning: 'wordStateLearning', known: 'wordStateKnown', excluded: 'wordStateExcluded' } as const

  useEffect(() => () => stop(), [checked, stop])
  useEffect(() => {
    if (checked) nextAction.current?.focus({ preventScroll: true })
    else firstOption.current?.focus({ preventScroll: true })
  }, [checked, question !== undefined])

  const choose = (index: number | undefined) => {
    if (submitted.current || checked || disabled) return
    submitted.current = true
    onSubmit(index)
  }

  if (question === undefined) return <p className="mt-8 text-slate-600">{t('loadingCard')}</p>
  return <article className="compact-layout mt-3 rounded-2xl border border-slate-200 bg-white shadow-sm" onKeyDown={(event) => {
    if (!event.defaultPrevented && !(event.target instanceof Element && event.target.closest('[role="menu"], [aria-haspopup="menu"]')) && !checked && !unavailable && /^[0-9]$/u.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const index = event.key === '0' ? 9 : Number(event.key) - 1
      if (index < question.options.length) { event.preventDefault(); choose(index) }
    }
  }}>
    <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 sm:px-6">
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600">{item.level} / {t(getWordType(item))}<VocabularyOriginBadge vocabularyItemId={item.id} /></span>
      <div className="flex items-center gap-2"><button aria-label={t(item.isFavourite ? 'removeFavourite' : 'addFavourite')} className={`card-action ${item.isFavourite ? 'text-yellow-500' : 'text-slate-700'}`} disabled={disabled} onClick={onChangeFavouriteStatus} type="button">{item.isFavourite ? '★' : '☆'}</button>{actionMenu}</div>
    </header>
    <div className="space-y-4 px-4 pb-4 pt-1 sm:px-6 sm:pb-6">
      <div><div className="flex items-start gap-2"><h3 className="min-w-0 flex-1 text-2xl font-bold leading-snug text-slate-950 wrap-anywhere sm:text-3xl" lang={question.promptSide}>{question.questionText}</h3>{question.promptSide === cardSides.german ? <PronunciationButton text={question.questionText} /> : null}</div></div>
      {unavailable ? <p className="text-sm leading-6 text-slate-600">{t('choiceNoOptions')}</p> : <fieldset disabled={disabled}>
        <legend className="sr-only">{t('choiceChooseTranslation')}</legend>
        {question.options.length < requestedCount ? <p className="mb-3 text-sm text-slate-600">{t('choiceReducedOptions').replace('{count}', String(question.options.length))}</p> : null}
        <div className="grid gap-2 sm:grid-cols-2">{question.options.map((option, index) => {
          const german = question.promptSide === cardSides.russian
          const correct = index === question.correctOptionIndex
          const playback = checked && german && correct
          return <button key={index}
          disabled={checked && (!playback || !available)}
          aria-label={playback ? t('pronounce') + ': ' + option : undefined}
          aria-pressed={playback ? undefined : checked ? question.selectedOptionIndex === index : false}
          className={`flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-2 text-left font-semibold wrap-anywhere focus:outline-none focus:ring-4 focus:ring-blue-100 ${checked && (index === question.correctOptionIndex || index === question.selectedOptionIndex) ? 'recorded-assessment border-current' : 'border-slate-300 text-slate-800 enabled:hover:bg-slate-50'}`}
          data-accent={checked ? index === question.correctOptionIndex ? 'learning' : index === question.selectedOptionIndex ? 'unknown' : undefined : undefined}
          onClick={() => playback ? play(option) : choose(index)} ref={index === 0 ? firstOption : undefined} type="button">
          <kbd aria-hidden="true" className="hidden shrink-0 rounded border border-current/20 px-1.5 text-sm opacity-70 pointer-fine:block">{index === 9 ? 0 : index + 1}</kbd><span className="min-w-0" lang={question.promptSide === cardSides.german ? cardSides.russian : cardSides.german}>{option}</span>
          {german && <span aria-hidden="true" className="w-6 shrink-0">
            {playback && <span className={playingText === option ? 'block animate-pulse' : 'block'}><SpeakerIcon size="session" /></span>}
          </span>}
          <span aria-hidden="true" className="ml-auto w-4 shrink-0">{checked && (correct ? '✓' : index === question.selectedOptionIndex ? '✗' : null)}</span>
        </button>
        })}</div>
      </fieldset>}
      {!checked ? <button className={secondary} disabled={disabled} onClick={() => choose(undefined)} ref={unavailable ? firstOption : undefined} type="button">{t(unavailable ? 'revealAnswer' : 'typingReveal')}</button> : <>
        <span className="sr-only" role="status">{t(question.verdict === 'revealed' ? 'typingRevealedUnassessed' : countedCorrect ? 'typingCorrect' : 'choiceIncorrect')} · {question.options[question.correctOptionIndex]}</span>
        {entry.manualWordState && (!knowledgeCheck || unavailable) ? <p className="font-semibold text-slate-700">{t('manualDecision')}: {t(stateLabels[entry.manualWordState])}</p> : null}
        {unavailable && question.promptSide === cardSides.german ? <p className="text-xl font-semibold text-slate-950 wrap-anywhere" lang="ru">{question.options[question.correctOptionIndex]}</p> : null}
        <div className="border-t border-slate-100 pt-2 has-[>div:empty]:hidden">{answerDetails}</div>
        {!unavailable ? <CheckedAnswerActions entry={entry} isNew={knowledgeCheck} threshold={threshold} skipped={skipped} nextRef={nextAction} onContinue={onContinue} onAssess={onAssess} onMarkKnown={onMarkKnown} disabled={disabled} /> : completed ? <button className={secondary} disabled={disabled} onClick={onContinue} ref={nextAction} type="button">{t('nextCard')}</button> : null}
        {explicitAssessment ? <fieldset disabled={disabled}><legend className="mb-3 font-semibold text-slate-700">{t('selfAssessment')}</legend><div className="flex flex-wrap gap-3">{(knowledgeCheck ? [[wordStates.known, 'iKnowIt'], [wordStates.learning, 'iRecogniseItAndWantToLearn'], [wordStates.new, 'iDoNotKnowIt'], [wordStates.excluded, 'exclude']] : [[recallSelfAssessments.correct, 'correctAssessments'], [recallSelfAssessments.incorrect, 'incorrectAssessments']]).filter(([value]) => !skipped || value !== wordStates.known).map(([value, label], index) => <button aria-pressed={entry.selfAssessment === value} className={secondary} key={value} onClick={() => onAssess(value as SelfAssessment)} ref={!completed && index === 0 ? nextAction : undefined} type="button">{t(label as 'iKnowIt' | 'iRecogniseItAndWantToLearn' | 'iDoNotKnowIt' | 'exclude' | 'correctAssessments' | 'incorrectAssessments')}</button>)}</div></fieldset> : null}
      </>}
    </div>
  </article>
}
