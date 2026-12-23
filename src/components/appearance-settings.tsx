import { useLayoutEffect } from 'react'
import { colourSchemes } from '../domain/preferences'
import type { ColourScheme, Preferences } from '../domain/preferences'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function useColourScheme(value: ColourScheme, visualStyle?: Preferences['visualStyle']) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const previous = root.dataset.colourScheme
    const previousStyle = root.dataset.visualStyle
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const previousColour = theme?.content
    if (visualStyle !== undefined) root.dataset.visualStyle = visualStyle
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => {
      root.dataset.colourScheme = value === 'system' ? (media.matches ? 'dark' : 'light') : value
      if (theme) theme.content = getComputedStyle(document.body).backgroundColor
    }
    update()
    media.addEventListener('change', update)
    return () => {
      media.removeEventListener('change', update)
      if (theme && previousColour !== undefined) theme.content = previousColour
      if (previousStyle === undefined) delete root.dataset.visualStyle
      else root.dataset.visualStyle = previousStyle
      if (previous === undefined) delete root.dataset.colourScheme
      else root.dataset.colourScheme = previous
    }
  }, [value, visualStyle])
}

export function AppearanceSettings({ preferences, onChange }: { preferences: Preferences; onChange(preferences: Preferences): void }) {
  const { t } = useInterfaceLanguage()
  return <fieldset className="mt-8 border-t border-slate-100 pt-6">
    <legend className="float-left mb-3 w-full text-lg font-bold text-slate-950">{t('colourScheme')}</legend>
    <div className="clear-both flex flex-wrap gap-3">{colourSchemes.map((scheme) => <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 py-3 text-slate-700" key={scheme}>
      <input checked={preferences.colourScheme === scheme} name="colour-scheme" onChange={() => onChange(preferences.withColourScheme(scheme))} type="radio" value={scheme} />{t(scheme)}
    </label>)}</div>
    <p className="mt-2 text-sm leading-6 text-slate-600">{t('colourSchemeDescription')}</p>
  </fieldset>
}
