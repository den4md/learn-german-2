import { useMemo, useState } from 'react'
import { dateFormats, timeFormats, weekStartDays } from '../domain/preferences'
import type { DateTimePreferences, Preferences, WeekStartsOn } from '../domain/preferences'
import { calendarWeekdays } from '../domain/streak-calendar'
import { formatDate, formatDateTime, formatTime, timeZoneOffset } from '../domain/date-time-format'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

const control = 'mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-normal text-slate-950 focus:outline-none focus:ring-4 focus:ring-blue-100'

export function DateTimeSettings({ preferences, onChange }: { preferences: Preferences; onChange(preferences: Preferences): void }) {
  const { interfaceLanguage, t } = useInterfaceLanguage()
  const [search, setSearch] = useState('')
  const [example] = useState(() => new Date().toISOString())
  const settings = preferences.dateTime
  const zones = useMemo(() => {
    try { return Intl.supportedValuesOf('timeZone') } catch { return [Intl.DateTimeFormat().resolvedOptions().timeZone] }
  }, [])
  const choices = [...new Set([...zones, settings.timeZone])].filter((zone) => zone !== 'auto' && zone !== 'UTC' && (zone === settings.timeZone || zone.toLowerCase().replaceAll('_', ' ').includes(search.toLowerCase().replaceAll('_', ' '))))
  const change = (patch: Partial<DateTimePreferences>) => onChange(preferences.withDateTime({ ...settings, ...patch }))

  return <fieldset className="mt-8 border-t border-slate-100 pt-6">
    <legend className="float-left mb-2 w-full text-lg font-bold text-slate-950">{t('dateTimeDisplay')}</legend>
    <p className="clear-both max-w-2xl text-sm leading-6 text-slate-600">{t('dateTimeDescription')}</p>
    <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
      <label className="text-sm font-semibold text-slate-700">{t('dateFormat')}<select className={control} value={settings.dateFormat} onChange={(event) => change({ dateFormat: event.target.value as DateTimePreferences['dateFormat'] })}>{dateFormats.map((dateFormat) => <option key={dateFormat} value={dateFormat}>{dateFormat === 'auto' ? `${t('automaticBrowser')} · ` : ''}{formatDate(example, { ...settings, dateFormat }, interfaceLanguage)}</option>)}</select></label>
      <label className="text-sm font-semibold text-slate-700">{t('timeFormat')}<select className={control} value={settings.timeFormat} onChange={(event) => change({ timeFormat: event.target.value as DateTimePreferences['timeFormat'] })}>{timeFormats.map((timeFormat) => <option key={timeFormat} value={timeFormat}>{timeFormat === 'auto' ? `${t('automaticBrowser')} · ` : ''}{formatTime(example, { ...settings, timeFormat })}</option>)}</select></label>
      <label className="text-sm font-semibold text-slate-700">{t('searchTimeZones')}<input className={control} type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label className="text-sm font-semibold text-slate-700">{t('timeZone')}<select className={control} value={settings.timeZone} onChange={(event) => change({ timeZone: event.target.value })}><option value="auto">{t('automaticDevice')}</option><option value="UTC">UTC</option>{choices.map((zone) => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="text-sm font-semibold text-slate-700">{t('firstDayOfWeek')}<select className={control} value={preferences.weekStartsOn} onChange={(event) => onChange(preferences.withWeekStartsOn(Number(event.target.value) as WeekStartsOn))}>{calendarWeekdays(weekStartDays[0], interfaceLanguage).map((day) => <option key={day.value} value={day.value}>{day.long}</option>)}</select></label>
    </div>
    <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3">
      <p className="text-sm text-slate-600">{t('dateTimePreview')}</p>
      <output aria-live="polite" className="mt-1 block font-semibold tabular-nums text-slate-950">{formatDateTime(example, settings, interfaceLanguage)} <span className="font-normal text-slate-600">{timeZoneOffset(example, settings.timeZone)}</span></output>
    </div>
    <p className="mt-2 text-sm leading-6 text-slate-600">{t('streakTimeZoneNotice').replace('{timeZone}', (settings.timeZone === 'auto' ? Intl.DateTimeFormat().resolvedOptions().timeZone : settings.timeZone).replaceAll('_', ' '))} {t('streakTimeZoneHistoryNotice')}</p>
  </fieldset>
}
