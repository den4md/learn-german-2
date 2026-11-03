import type { DateTimePreferences } from './preferences'

export function formatDate(timestamp: string, settings: DateTimePreferences, language: string, browserLocale?: string): string {
  const date = new Date(timestamp)
  const timeZone = settings.timeZone === 'auto' ? undefined : settings.timeZone
  if (settings.dateFormat === 'auto') return new Intl.DateTimeFormat(browserLocale, { timeZone }).format(date)
  const parts = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)!.value
  const day = part('day'), month = part('month'), year = part('year')
  switch (settings.dateFormat) {
    case 'dd.MM.yyyy': return `${day}.${month}.${year}`
    case 'dd/MM/yyyy': return `${day}/${month}/${year}`
    case 'MM/dd/yyyy': return `${month}/${day}/${year}`
    case 'yyyy-MM-dd': return `${year}-${month}-${day}`
    case 'dd-MMM-yy': return `${day}-${new Intl.DateTimeFormat(language, { timeZone, month: 'short' }).format(date)}-${year.slice(-2)}`
  }
}

export function formatTime(timestamp: string, settings: DateTimePreferences, browserLocale?: string): string {
  const timeZone = settings.timeZone === 'auto' ? undefined : settings.timeZone
  if (settings.timeFormat === 'auto') return new Intl.DateTimeFormat(browserLocale, { timeZone, timeStyle: 'medium' }).format(new Date(timestamp))
  return new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', ...(settings.timeFormat.includes('ss') ? { second: '2-digit' } : {}), hourCycle: settings.timeFormat.startsWith('HH') ? 'h23' : 'h12' }).format(new Date(timestamp)).replace(/^0(?=\d:)/, settings.timeFormat.startsWith('HH') ? '0' : '')
}

export function formatDateTime(timestamp: string, settings: DateTimePreferences, language: string, browserLocale?: string): string {
  return `${formatDate(timestamp, settings, language, browserLocale)}, ${formatTime(timestamp, settings, browserLocale)}`
}

export function timeZoneOffset(timestamp: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en', { timeZone: timeZone === 'auto' ? undefined : timeZone, timeZoneName: 'longOffset' }).formatToParts(new Date(timestamp)).find((part) => part.type === 'timeZoneName')!.value.replace('GMT', 'UTC')
}

export function sameDisplayDate(first: string, second: string, settings: DateTimePreferences): boolean {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: settings.timeZone === 'auto' ? undefined : settings.timeZone, year: 'numeric', month: 'numeric', day: 'numeric' })
  return format.format(new Date(first)) === format.format(new Date(second))
}
