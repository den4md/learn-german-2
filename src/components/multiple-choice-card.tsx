import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cardSides, recallSelfAssessments, sessionTypes, wordStates } from '../domain/constants'
import type { SelfAssessment, SessionType } from '../domain/constants'
import type { SessionEntryData } from '../domain/session'
import { getWordType } from '../domain/vocabulary'
import type { ResolvedVocabularyItemData } from '../domain/vocabulary'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { VocabularyOriginBadge } from './vocabulary-origin-badge'
import { PronunciationButton, usePronunciation } from './pronunciation'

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
  onContinue(): void
  onChangeFavouriteStatus(): void
}

export function MultipleChoiceCard({ item, entry, sessionType, requestedCount, disabled, answerDetails, actionMenu, onSubmit, onAssess, onContinue, onChangeFavouriteStatus }: MultipleChoiceCardProps) {
  const { t } = useInterfaceLanguage()
  const { stop } = usePronunciation()
  const [retrying, setRetrying] = useState(false)
  const submitted = useRef(false)
  const firstOption = useRef<HTMLButtonElement>(null)
  const nextAction = useRef<HTMLButtonElement>(null)
  const question = entry.multipleChoice
  const checked = question?.verdict !== undefined && !retrying
  const knowledgeCheck = sessionType === sessionTypes.knowledgeCheck
  const unavailable = question !== undefined && question.options.length < 2
  const explicitAssessment = knowledgeCheck || unavailable
  const completed = entry.selfAssessment !== undefined || entry.manualWordState !== undefined
  const countedCorrect = entry.selfAssessment === recallSelfAssessments.correct || knowledgeCheck && question?.verdict === 'correct'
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
    setRetrying(false)
  }

  if (question === undefined) return <p className="mt-8 text-slate-600">{t('loadingCard')}</p>
  return <article className="mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm" onKeyDown={(event) => {
    if (!event.defaultPrevented && !(event.target instanceof Element && event.target.closest('[role="menu"], [aria-haspopup="menu"]')) && !checked && !unavailable && /^[0-9]$/u.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const index = event.key === '0' ? 9 : Number(event.key) - 1
      if (index < question.options.length) { event.preventDefault(); choose(index) }
    }
  }}>
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-8">
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600">{t('multipleChoiceMode')}<VocabularyOriginBadge vocabularyItemId={item.id} /></span>
      <div className="flex items-center gap-2"><button aria-label={t(item.isFavourite ? 'removeFavourite' : 'addFavourite')} className={secondary} disabled={disabled} onClick={onChangeFavouriteStatus} type="button">{item.isFavourite ? '★' : '☆'}</button>{actionMenu}</div>
    </header>
    <div className="space-y-6 p-5 sm:p-8">
      <div><p className="text-sm font-medium text-slate-600">{item.level} / {t(getWordType(item))}</p><div className="mt-3 flex items-start gap-2"><h3 className="min-w-0 flex-1 text-2xl font-bold leading-snug text-slate-950 wrap-anywhere sm:text-3xl" lang={question.promptSide}>{question.questionText}</h3>{question.promptSide === cardSides.german ? <PronunciationButton text={question.questionText} /> : null}</div></div>
      {unavailable ? <p className="text-sm leading-6 text-slate-600">{t('choiceNoOptions')}</p> : <fieldset disabled={checked || disabled}>
        <legend className="mb-3 font-semibold text-slate-700">{t('choiceChooseTranslation')}</legend>
        {question.options.length < requestedCount ? <p className="mb-3 text-sm text-slate-600">{t('choiceReducedOptions').replace('{count}', String(question.options.length))}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">{question.options.map((option, index) => <button
          aria-pressed={checked ? question.selectedOptionIndex === index : false}
          className={`flex min-h-14 items-start gap-3 rounded-xl border px-4 py-3 text-left font-semibold wrap-anywhere focus:outline-none focus:ring-4 focus:ring-blue-100 ${checked && (index === question.correctOptionIndex || index === question.selectedOptionIndex) ? 'recorded-assessment border-current' : 'border-slate-300 text-slate-800 enabled:hover:bg-slate-50'}`}
          data-accent={checked ? index === question.correctOptionIndex ? 'learning' : index === question.selectedOptionIndex ? 'unknown' : undefined : undefined}
          key={index} onClick={() => choose(index)} ref={index === 0 ? firstOption : undefined} type="button">
          <kbd aria-hidden="true" className="shrink-0 rounded border border-current/20 px-1.5 text-sm opacity-70">{index === 9 ? 0 : index + 1}</kbd><span lang={question.promptSide === cardSides.german ? cardSides.russian : cardSides.german}>{option}</span>
        </button>)}</div>
      </fieldset>}
      {!checked ? <button className={secondary} disabled={disabled} onClick={() => choose(undefined)} ref={unavailable ? firstOption : undefined} type="button">{t('typingReveal')}</button> : <>
        <div aria-atomic="true" className={`rounded-xl px-4 py-3 font-semibold ${explicitAssessment && question.verdict === 'revealed' ? 'bg-slate-100 text-slate-700' : 'recorded-assessment'}`} data-accent={countedCorrect ? 'learning' : 'unknown'} role="status">{t(explicitAssessment && question.verdict === 'revealed' ? 'typingRevealedUnassessed' : countedCorrect ? question.verdict === 'correct' ? 'typingCorrect' : 'typingCountedCorrect' : question.verdict === 'revealed' ? 'typingRevealed' : 'choiceIncorrect')}</div>
        {entry.manualWordState ? <p className="font-semibold text-slate-700">{t('manualDecision')}: {t(stateLabels[entry.manualWordState])}</p> : null}
        <dl className="space-y-3 text-slate-700"><div><dt className="text-sm font-semibold">{t('choiceSelected')}</dt><dd className="mt-1 wrap-anywhere">{question.selectedOptionIndex === undefined ? t('typingNoInput') : question.options[question.selectedOptionIndex]}</dd></div><div><dt className="text-sm font-semibold">{t('choiceExpected')}</dt><dd className="mt-1 font-semibold wrap-anywhere">{question.options[question.correctOptionIndex]}</dd></div></dl>
        <div className="border-t border-slate-100 pt-5">{answerDetails}</div>
        <div className="flex flex-wrap gap-3">{!explicitAssessment || completed ? <button className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:opacity-45" disabled={disabled} onClick={onContinue} ref={nextAction} type="button">{t('nextCard')}</button> : null}{!unavailable ? <button className={secondary} disabled={disabled} onClick={() => { submitted.current = false; setRetrying(true) }} type="button">{t('choiceRetry')}</button> : null}{!explicitAssessment ? <button className={secondary} disabled={disabled} onClick={() => onAssess(countedCorrect ? recallSelfAssessments.incorrect : recallSelfAssessments.correct, false)} type="button">{t(countedCorrect ? 'choiceCountIncorrect' : 'typingCountCorrect')}</button> : null}</div>
        {explicitAssessment ? <fieldset disabled={disabled}><legend className="mb-3 font-semibold text-slate-700">{t('selfAssessment')}</legend><div className="flex flex-wrap gap-3">{(knowledgeCheck ? [[wordStates.known, 'iKnowIt'], [wordStates.learning, 'iRecogniseItAndWantToLearn'], [wordStates.new, 'iDoNotKnowIt'], [wordStates.excluded, 'exclude']] : [[recallSelfAssessments.correct, 'correctAssessments'], [recallSelfAssessments.incorrect, 'incorrectAssessments']]).map(([value, label], index) => <button aria-pressed={entry.selfAssessment === value} className={secondary} key={value} onClick={() => onAssess(value as SelfAssessment)} ref={!completed && index === 0 ? nextAction : undefined} type="button">{t(label as 'iKnowIt' | 'iRecogniseItAndWantToLearn' | 'iDoNotKnowIt' | 'exclude' | 'correctAssessments' | 'incorrectAssessments')}</button>)}</div></fieldset> : null}
      </>}
    </div>
  </article>
}
