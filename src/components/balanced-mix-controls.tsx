import { balancedQuotas, balancedStates, validBalancedMix } from '../domain/balanced-selection'
import type { BalancedMix } from '../domain/balanced-selection'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function BalancedMixControls({ value, onChange }: { value: BalancedMix; onChange(value: BalancedMix): void }) {
  const { t } = useInterfaceLanguage()
  const valid = validBalancedMix(value)
  const percentages = valid ? balancedQuotas({ new: 100, learning: 100, known: 100 }, value, 100) : { new: 0, learning: 0, known: 0 }
  const labels = { new: 'wordStateNew', learning: 'wordStateLearning', known: 'wordStateKnown' } as const
  return <fieldset className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
    <legend className="px-1 text-lg font-bold text-slate-950">{t('balancedMix')}</legend>
    <p className="text-sm leading-6 text-slate-600">{t('balancedMixDescription')}</p>
    <div className="mt-5 grid gap-5 sm:grid-cols-3">{balancedStates.map((state) => <label className="block text-sm font-semibold text-slate-700" key={state}><span className="flex justify-between gap-3"><span>{t(labels[state])}</span><output>{percentages[state]}%</output></span><input aria-label={t(labels[state])} className="mt-3 min-h-6 w-full accent-blue-700" max="100" min="0" onChange={(event) => onChange({ ...value, [state]: Number(event.target.value) })} step="1" type="range" value={value[state]} /></label>)}</div>
    <p className="mt-4 text-sm leading-6 text-slate-600">{t('balancedSelectionHint')}</p>
    {!valid ? <p className="mt-3 text-sm text-red-700" role="alert">{t('balancedMixRequired')}</p> : null}
  </fieldset>
}
