import type { VocabularySenseData } from '../domain/vocabulary'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function VocabularySenses({ senses, headword }: { senses?: VocabularySenseData[]; headword?: string }) {
  if (!senses?.length) return null
  return <dl className="mt-5 space-y-4 text-sm">{senses.map((sense, index) => <div className="border-l-2 border-slate-200 pl-4" key={index}>
    <dt className={sense.label === headword ? 'sr-only' : 'font-semibold text-slate-950'} lang="de">{sense.label}</dt>
    {sense.construction !== headword && sense.construction !== sense.label ? <dd className="mt-1 text-slate-700" lang="de">{sense.construction}</dd> : null}
    {sense.grammarNotes.length ? <dd className="mt-1 text-slate-600" lang="de">{sense.grammarNotes.join('; ')}</dd> : null}
  </div>)}</dl>
}

export function VocabularySensesEditor({ senses = [], onChange }: { senses?: VocabularySenseData[]; onChange(senses: VocabularySenseData[]): void }) {
  const { t } = useInterfaceLanguage()
  const inputClass = 'mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-950'
  const change = (index: number, patch: Partial<VocabularySenseData>) => onChange(senses.map((sense, current) => current === index ? { ...sense, ...patch } : sense))
  return <fieldset className="mt-6 border-t border-slate-100 pt-5"><legend className="float-left font-semibold text-slate-700">{t('vocabularySenses')}</legend>
    <div className="clear-both space-y-5 pt-4">{senses.map((sense, index) => <div className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2" key={index}>
      <label className="text-sm text-slate-700">{t('senseLabel')}<input className={inputClass} value={sense.label} onChange={(event) => change(index, { label: event.target.value })} /></label>
      <label className="text-sm text-slate-700">{t('construction')}<input className={inputClass} value={sense.construction} onChange={(event) => change(index, { construction: event.target.value })} /></label>
      <label className="text-sm text-slate-700 sm:col-span-2">{t('grammarNotes')}<textarea className={inputClass} rows={2} value={sense.grammarNotes.join('\n')} onChange={(event) => change(index, { grammarNotes: event.target.value.split('\n') })} /></label>
      <button className="w-fit rounded-lg px-3 py-2 text-sm font-semibold text-red-700" type="button" onClick={() => onChange(senses.filter((_, current) => current !== index))}>{t('removeTranslation')}</button>
    </div>)}</div>
    <button className="mt-4 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700" type="button" onClick={() => onChange([...senses, { label: '', construction: '', grammarNotes: [] }])}>{t('addSense')}</button>
  </fieldset>
}
