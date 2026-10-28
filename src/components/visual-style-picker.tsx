import { visualStyles } from '../domain/preferences'
import type { VisualStyle } from '../domain/preferences'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function VisualStylePicker({ value, onChange }: { value: VisualStyle; onChange(value: VisualStyle): void }) {
  const { t } = useInterfaceLanguage()
  return <fieldset className="mt-8 border-t border-slate-100 pt-6">
    <legend className="float-left mb-2 w-full text-lg font-bold text-slate-950">{t('visualStyle')}</legend>
    <p className="clear-both max-w-2xl text-sm leading-6 text-slate-600">{t('visualStyleDescription')}</p>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">{visualStyles.map((style) => <label className="style-option cursor-pointer" data-selected={value === style} key={style}>
      <span aria-hidden="true" className={`style-sample style-sample-${style}`}><span className="style-sample-word" lang="de">das Wort</span><span className="style-sample-lines"><i /><i /></span><span className="style-sample-action" /></span>
      <span className="flex items-start gap-3 p-4"><input checked={value === style} className="mt-1 size-4 shrink-0 accent-blue-700" name="visual-style" onChange={() => onChange(style)} type="radio" value={style} /><span><span className="block font-bold text-slate-950">{t(style === 'study' ? 'studyStyle' : 'playfulStyle')}</span><span className="mt-1 block text-sm leading-6 text-slate-600">{t(style === 'study' ? 'studyStyleDescription' : 'playfulStyleDescription')}</span></span></span>
    </label>)}</div>
  </fieldset>
}
