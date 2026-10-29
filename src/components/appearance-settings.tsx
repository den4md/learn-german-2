import { useLayoutEffect } from 'react'
import { colourSchemes } from '../domain/preferences'
import type { ColourScheme, Preferences } from '../domain/preferences'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function useColourScheme(value: ColourScheme) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const previous = root.dataset.colourScheme
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => { root.dataset.colourScheme = value === 'system' ? (media.matches ? 'dark' : 'light') : value }
    update()
    media.addEventListener('change', update)
    return () => {
      media.removeEventListener('change', update)
      if (previous === undefined) delete root.dataset.colourScheme
      else root.dataset.colourScheme = previous
    }
  }, [value])
}

export function AppearanceSettings({ preferences, onChange }: { preferences: Preferences; onChange(preferences: Preferences): void }) {
  const { t } = useInterfaceLanguage()
  return <fieldset className="mt-8 border-t border-slate-100 pt-6">
    <legend className="float-left mb-3 w-full text-lg font-bold text-slate-950">{t('colourScheme')}</legend>
    <div className="clear-both flex flex-wrap gap-3">{colourSchemes.map((scheme) => <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 py-3 text-slate-700" key={scheme}>
      <input checked={preferences.colourScheme === scheme} name="colour-scheme" onChange={() => onChange(preferences.withColourScheme(scheme))} type="radio" value={scheme} />{t(scheme)}
    </label>)}</div>
    <p className="mt-2 text-sm leading-6 text-slate-600">{t('colourSchemeDescription')}</p>
    <label className="mt-6 flex cursor-pointer items-start gap-3 text-slate-700"><input checked={preferences.showAchievements} className="mt-1 size-4 shrink-0" onChange={(event) => onChange(preferences.withAchievements(event.target.checked))} type="checkbox" /><span><span className="block font-semibold">{t('showAchievements')}</span><span className="mt-1 block text-sm leading-6 text-slate-600">{t('achievementsDescription')}</span></span></label>
  </fieldset>
}
