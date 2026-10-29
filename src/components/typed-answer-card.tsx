import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cardSides, recallSelfAssessments, sessionTypes, wordStates } from '../domain/constants'
import type { CardSide, SelfAssessment, SessionType } from '../domain/constants'
import type { SessionEntryData } from '../domain/session'
import { getGermanHeadword, getWordType } from '../domain/vocabulary'
import type { ResolvedVocabularyItemData } from '../domain/vocabulary'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { VocabularyOriginBadge } from './vocabulary-origin-badge'
import { PronunciationButton, usePronunciation } from './pronunciation'

interface TypedAnswerCardProps {
  item: ResolvedVocabularyItemData
  entry: SessionEntryData
  sessionType: SessionType
  firstCardSide?: CardSide
  answerDetails: ReactNode
  actionMenu: ReactNode
  onSubmit(input: string, reveal: boolean): void
  onAssess(assessment: SelfAssessment, advance?: boolean): void
  onContinue(): void
  onChangeFavouriteStatus(): void
}

export function TypedAnswerCard({ item, entry, sessionType, firstCardSide = cardSides.russian, answerDetails, actionMenu, onSubmit, onAssess, onContinue, onChangeFavouriteStatus }: TypedAnswerCardProps) {
  const { t } = useInterfaceLanguage()
  const { stop } = usePronunciation()
  const [input, setInput] = useState(entry.typedAnswer?.input ?? '')
  const [editing, setEditing] = useState(entry.typedAnswer === undefined)
  const [emptyError, setEmptyError] = useState(false)
  const answerInput = useRef<HTMLInputElement>(null)
  const continueButton = useRef<HTMLButtonElement>(null)
  const pendingCursor = useRef<number | undefined>(undefined)
  const submitted = useRef(false)
  const composing = useRef(false)
  const fieldId = useId()
  const answer = entry.typedAnswer
  const isRussianAnswer = firstCardSide === cardSides.german
  const answerLanguage = answer?.language ?? (isRussianAnswer ? cardSides.russian : cardSides.german)
  const knowledgeCheck = sessionType === sessionTypes.knowledgeCheck
  const completed = entry.selfAssessment !== undefined || entry.manualWordState !== undefined
  const missingHeadword = getGermanHeadword(item).trim() === '' || isRussianAnswer && !item.translations.some(text => text.trim())
  const correct = answer?.verdict === 'correct'
  const countedCorrect = !correct && entry.selfAssessment === recallSelfAssessments.correct
  const stateLabels = { new: 'wordStateNew', learning: 'wordStateLearning', known: 'wordStateKnown', excluded: 'wordStateExcluded' } as const
  const secondaryButton = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100'

  useEffect(() => () => stop(), [editing, stop])
  useEffect(() => {
    if (editing) answerInput.current?.focus({ preventScroll: true })
    else continueButton.current?.focus({ preventScroll: true })
  }, [editing])
  useLayoutEffect(() => {
    if (pendingCursor.current === undefined) return
    answerInput.current?.focus({ preventScroll: true })
    answerInput.current?.setSelectionRange(pendingCursor.current, pendingCursor.current)
    pendingCursor.current = undefined
  }, [input])

  const submit = (reveal: boolean) => {
    if (submitted.current || composing.current || missingHeadword) return
    if (!reveal && input.trim() === '') { setEmptyError(true); answerInput.current?.focus(); return }
    submitted.current = true
    onSubmit(input, reveal)
    setEditing(false)
    setEmptyError(false)
  }
  const insertCharacter = (character: string) => {
    const start = answerInput.current?.selectionStart ?? input.length
    const end = answerInput.current?.selectionEnd ?? start
    pendingCursor.current = start + character.length
    setInput(input.slice(0, start) + character + input.slice(end))
  }

  return <article className="mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-8">
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600">{t(isRussianAnswer ? 'typingRussianMode' : 'typingGermanMode')}<VocabularyOriginBadge vocabularyItemId={item.id} /></span>
      <div className="flex items-center gap-2"><button aria-label={t(item.isFavourite ? 'removeFavourite' : 'addFavourite')} className={secondaryButton} onClick={onChangeFavouriteStatus} type="button">{item.isFavourite ? '★' : '☆'}</button>{actionMenu}</div>
    </header>
    <div className="space-y-6 p-5 sm:p-8">
      <div><p className="text-sm font-medium text-slate-600">{item.level} / {t(getWordType(item))}</p>{isRussianAnswer ? <div className="mt-3 flex items-start gap-2"><h3 className="min-w-0 flex-1 text-2xl font-bold leading-snug text-slate-950 wrap-anywhere sm:text-3xl" lang="de">{getGermanHeadword(item)}</h3><PronunciationButton text={getGermanHeadword(item)} /></div> : <><h3 className="mt-3 text-2xl font-bold leading-snug text-slate-950 wrap-anywhere sm:text-3xl" lang="ru">{item.translations.slice(0, 3).join(', ')}</h3>{item.translations.length > 3 ? <details className="mt-3 text-slate-700"><summary className="w-fit cursor-pointer rounded text-sm font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100">{t('showMore')}</summary><p className="mt-2" lang="ru">{item.translations.slice(3).join(', ')}</p></details> : null}</>}</div>
      {editing ? <form onSubmit={(event) => { event.preventDefault(); submit(false) }}>
        <label className="block text-sm font-semibold text-slate-700" htmlFor={fieldId}>{t(isRussianAnswer ? 'typingRussianAnswer' : 'typingAnswer')}</label>
        <input aria-describedby={`${fieldId}-hint${emptyError ? ` ${fieldId}-error` : ''}`} aria-invalid={emptyError} autoCapitalize="none" autoComplete="off" autoCorrect="off" className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-xl text-slate-950 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" id={fieldId} lang={answerLanguage} onChange={(event) => { setInput(event.target.value); setEmptyError(false) }} onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }} onKeyDown={(event) => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault() }} ref={answerInput} spellCheck={false} value={input} />
        <p className="mt-2 text-sm leading-6 text-slate-600" id={`${fieldId}-hint`}>{t(isRussianAnswer ? 'typingRussianHint' : 'typingStrict')}</p>
        {!isRussianAnswer ? <div aria-label={t('typingCharacters')} className="mt-3 flex flex-wrap gap-2">{['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map((character) => <button aria-label={t('typingInsertCharacter').replace('{character}', character)} className="min-h-10 min-w-10 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-800 focus:outline-none focus:ring-4 focus:ring-blue-100" key={character} onClick={() => insertCharacter(character)} onMouseDown={(event) => event.preventDefault()} type="button">{character}</button>)}</div> : null}
        {emptyError ? <p className="mt-3 text-sm text-red-700" id={`${fieldId}-error`} role="alert">{t('typingEnterAnswer')}</p> : null}
        {missingHeadword ? <p className="mt-3 text-sm text-red-700" role="alert">{t('typingMissingHeadword')}</p> : null}
        <div className="mt-6 flex flex-wrap gap-3"><button className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:opacity-45" disabled={missingHeadword} type="submit">{t('typingCheck')}</button><button className={secondaryButton} disabled={missingHeadword} onClick={() => submit(true)} type="button">{t('typingReveal')}</button>{answer ? <button className={secondaryButton} onClick={() => setEditing(false)} type="button">{t('cancel')}</button> : null}</div>
      </form> : answer ? <>
        <div aria-atomic="true" className={`rounded-xl px-4 py-3 font-semibold ${knowledgeCheck && answer.verdict === 'revealed' ? 'bg-slate-100 text-slate-700' : 'recorded-assessment'}`} data-accent={correct || countedCorrect ? 'learning' : 'unknown'} role="status">{t(countedCorrect ? 'typingCountedCorrect' : answer.verdict === 'correct' ? 'typingCorrect' : answer.verdict === 'revealed' ? knowledgeCheck ? 'typingRevealedUnassessed' : 'typingRevealed' : 'typingIncorrect')}</div>
        {entry.manualWordState ? <p className="font-semibold text-slate-700">{t('manualDecision')}: {t(stateLabels[entry.manualWordState])}</p> : null}
        <div><p className="text-sm font-semibold text-slate-600">{t('typingYourAnswer')}</p><p className="mt-1 text-lg text-slate-950 wrap-anywhere" lang={answerLanguage}>{answer.input || t('typingNoInput')}</p></div>
        <div><p className="text-sm font-semibold text-slate-600">{t('typingExpectedAtCheck')}</p><p className="mt-1 text-lg font-semibold text-slate-950 wrap-anywhere" lang={answerLanguage}>{answer.expected}</p></div>
        <div className="border-t border-slate-100 pt-5">{answerDetails}</div>
        <div className="flex flex-wrap gap-3">{!knowledgeCheck || completed ? <button className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200" onClick={onContinue} ref={continueButton} type="button">{t('nextCard')}</button> : null}<button className={secondaryButton} onClick={() => { submitted.current = false; setEditing(true) }} type="button">{t('typingEditAnswer')}</button>{!knowledgeCheck && entry.selfAssessment !== recallSelfAssessments.correct ? <button className={secondaryButton} onClick={() => onAssess(recallSelfAssessments.correct, false)} type="button">{t('typingCountCorrect')}</button> : null}</div>
        {knowledgeCheck ? <fieldset><legend className="mb-3 font-semibold text-slate-700">{t('selfAssessment')}</legend><div className="flex flex-wrap gap-3">{[[wordStates.known, 'iKnowIt'], [wordStates.learning, 'iRecogniseItAndWantToLearn'], [wordStates.new, 'iDoNotKnowIt'], [wordStates.excluded, 'exclude']].map(([value, label]) => <button aria-pressed={entry.selfAssessment === value} className={entry.selfAssessment === value ? 'rounded-xl border border-blue-700 bg-blue-50 px-4 py-2.5 font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100' : secondaryButton} key={value} onClick={() => onAssess(value as SelfAssessment)} type="button">{t(label as 'iKnowIt' | 'iRecogniseItAndWantToLearn' | 'iDoNotKnowIt' | 'exclude')}</button>)}</div></fieldset> : null}
      </> : null}
    </div>
  </article>
}
