import type { WeekStartsOn } from './preferences'

// UTC is only an arithmetic anchor for date labels. Study-day boundaries use the chosen time zone.
export function streakMonthDates(month: string, weekStartsOn: WeekStartsOn): (string | undefined)[][] {
  const first = new Date(`${month}-01T00:00:00.000Z`)
  const offset = (first.getUTCDay() - weekStartsOn + 7) % 7
  const end = new Date(first)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  const count = end.getUTCDate()
  return Array.from({ length: Math.ceil((offset + count) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - offset + 1
      return day > 0 && day <= count ? `${month}-${String(day).padStart(2, '0')}` : undefined
    }),
  )
}

export function shiftStreakMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T00:00:00.000Z`)
  date.setUTCMonth(date.getUTCMonth() + offset)
  return date.toISOString().slice(0, 7)
}

export function calendarWeekdays(weekStartsOn: WeekStartsOn, language: string) {
  const long = new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' })
  const short = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' })
  return Array.from({ length: 7 }, (_, index) => {
    const value = (weekStartsOn + index) % 7
    const date = new Date(Date.UTC(2026, 10, 1 + value)) // Sunday, then Monday, etc.
    return { value, long: long.format(date), short: short.format(date) }
  })
}
