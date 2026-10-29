import { exerciseModes } from '../domain/constants'
import { normalizeExercisePasses, requiredExercisePasses } from '../domain/exercise-coverage'
import type { ExercisePass } from '../domain/exercise-coverage'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import type { MessageKey } from '../i18n/messages'

const modeLabels = { [exerciseModes.flashcards]: 'flashcardsMode', [exerciseModes.typingGerman]: 'typingMode', [exerciseModes.multipleChoice]: 'multipleChoiceMode' } as const

export function exerciseCoverageText(passes: readonly ExercisePass[] | undefined, t: (key: MessageKey) => string): string {
  if (passes === undefined) return t('notRecorded')
  const labels = normalizeExercisePasses(passes).map(pass => {
    const [mode, side] = pass.split(':') as [keyof typeof modeLabels, string]
    return `${t(modeLabels[mode])} ${side === 'de' ? 'DE→RU' : 'RU→DE'}`
  })
  return labels.length ? labels.join(', ') : t('noExercisePasses')
}

export function ExerciseCoverage({ successfulExercises, compact = false, deferred = false, scoreReady = false }: { successfulExercises?: readonly ExercisePass[]; compact?: boolean; deferred?: boolean; scoreReady?: boolean }) {
  const { t } = useInterfaceLanguage()
  const passes = normalizeExercisePasses(successfulExercises)
  const title = `${t('exerciseCoverage')}: ${passes.length} / ${requiredExercisePasses.length}`
  const table = <table className="mt-3 w-full table-fixed text-left text-sm text-slate-700">
    <caption className={compact ? 'sr-only' : 'mb-3 text-left font-semibold text-slate-950'}>{title}</caption>
    <thead><tr className="border-b border-slate-200"><th className="w-2/5 pb-2 font-medium" scope="col">{t('exerciseMode')}</th><th className="pb-2 text-center font-medium" scope="col">DE→RU</th><th className="pb-2 text-center font-medium" scope="col">RU→DE</th></tr></thead>
    <tbody>{Object.values(exerciseModes).map(mode => <tr key={mode}><th className="py-2 pr-2 font-medium wrap-anywhere" scope="row">{t(modeLabels[mode])}</th>{(['de', 'ru'] as const).map(side => {
      const passed = passes.includes(`${mode}:${side}`)
      return <td className={`px-1 py-2 text-center wrap-anywhere ${passed ? 'font-semibold text-blue-700' : 'text-slate-600'}`} data-passed={passed} key={side}>{t(passed ? 'exercisePassed' : 'exerciseRemaining')}</td>
    })}</tr>)}</tbody>
  </table>
  return <div className="mt-4 border-t border-slate-100 pt-3" data-exercise-coverage>
    {compact ? <details><summary className="w-fit cursor-pointer rounded text-sm font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100">{title}</summary>{table}</details> : table}
    {scoreReady && passes.length < requiredExercisePasses.length ? <p className="mt-2 text-sm text-slate-600">{t('promotionNeedsExercises')}</p> : null}
    {deferred ? <p className="mt-2 text-xs text-slate-600">{t('coverageSavedAtSessionEnd')}</p> : null}
  </div>
}
