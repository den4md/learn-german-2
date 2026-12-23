import type { Ref } from 'react'
import { recallSelfAssessments } from '../domain/constants'
import type { SelfAssessment } from '../domain/constants'
import type { SessionEntryData } from '../domain/session'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

interface CheckedAnswerActionsProps {
  entry: SessionEntryData
  isNew: boolean
  threshold: number
  skipped: boolean
  disabled?: boolean
  nextRef: Ref<HTMLButtonElement>
  onContinue(): void
  onMarkKnown(): void
  onAssess(assessment: SelfAssessment, advance?: boolean): void
}

export function CheckedAnswerActions({ entry, isNew, threshold, skipped, disabled, nextRef, onContinue, onMarkKnown, onAssess }: CheckedAnswerActionsProps) {
  const { t } = useInterfaceLanguage()
  const correct = entry.selfAssessment === recallSelfAssessments.correct
  const secondary = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-45'
  const stateLabels = { new: 'wordStateNew', learning: 'wordStateLearning', known: 'wordStateKnown', excluded: 'wordStateExcluded' } as const
  return <>
    {isNew ? <p className="text-sm font-semibold text-slate-700" role="status">
      {t('wordStateNew')} → {t(stateLabels[entry.manualWordState ?? 'learning'])}
      {!entry.manualWordState && <> · {t('score')} {correct ? 1 : 0} / {threshold}</>}
    </p> : null}
    <div className="flex flex-wrap gap-3">
      <button className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:opacity-45" disabled={disabled} onClick={onContinue} ref={nextRef} type="button">{t('nextCard')}</button>
      {isNew && correct && !entry.manualWordState && !skipped && <button className={secondary} disabled={disabled} onClick={onMarkKnown} type="button">{t('markAsKnown')}</button>}
      {!skipped && !entry.manualWordState && <button className={secondary} disabled={disabled} onClick={() => onAssess(correct ? recallSelfAssessments.incorrect : recallSelfAssessments.correct, false)} type="button">{t(correct ? 'choiceCountIncorrect' : 'typingCountCorrect')}</button>}
    </div>
  </>
}
