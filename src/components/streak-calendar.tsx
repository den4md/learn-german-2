import { useState } from 'react'
import type { DailyStreakHistory } from '../domain/learning-progress'
import { createStudyDateFormatter } from '../domain/study-date'
import { calendarWeekdays, shiftStreakMonth, streakMonthDates } from '../domain/streak-calendar'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { StreakFlame } from './streak-flame'

const statusMessages = { valid: 'streakDayValid', 'pause-protected': 'streakDayPauseProtected', broken: 'streakDayBroken', none: 'streakDayNone' } as const
const navButton = 'streak-calendar-nav rounded-lg border border-slate-200 text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-30'

export function StreakCalendar({ history, currentTimestamp }: { history: DailyStreakHistory; currentTimestamp: string }) {
  const { dateTime, interfaceLanguage, weekStartsOn, formatDate, t } = useInterfaceLanguage()
  const today = createStudyDateFormatter(dateTime.timeZone)(currentTimestamp)
  const currentMonth = today.slice(0, 7)
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const month = selectedMonth > currentMonth ? currentMonth : selectedMonth
  const daysByDate = new Map(history.days.map((day) => [day.utcDate, day.status]))
  const weeks = streakMonthDates(month, weekStartsOn)
  const weekdays = calendarWeekdays(weekStartsOn, interfaceLanguage)
  const monthLabel = new Intl.DateTimeFormat(interfaceLanguage, { month: 'long', year: 'numeric', timeZone: 'UTC', calendar: 'gregory' }).format(new Date(`${month}-01T00:00:00Z`))
  const validCount = history.days.filter((day) => day.utcDate.startsWith(month) && day.status === 'valid').length

  return <div className="streak-calendar mt-5">
    <div className="flex items-center justify-between gap-2">
      <h4 aria-live="polite" className="text-lg font-bold text-slate-950">{monthLabel}</h4>
      <div className="flex shrink-0 items-center gap-2">
        <button aria-label={t('previousMonth')} className={navButton} type="button" onClick={() => setSelectedMonth(shiftStreakMonth(month, -1))}>‹</button>
        <button aria-label={t('nextMonth')} className={navButton} disabled={month >= currentMonth} type="button" onClick={() => setSelectedMonth(shiftStreakMonth(month, 1))}>›</button>
      </div>
    </div>
    <div className="mt-1 flex min-h-8 flex-wrap items-center justify-between gap-x-3 text-sm">
      <p className="text-slate-600">{t('streakMonthGoals')}: <span className="font-semibold tabular-nums text-slate-950">{validCount}</span></p>
      {month !== currentMonth ? <button className="rounded px-1 py-1 font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100" type="button" onClick={() => setSelectedMonth(currentMonth)}>{t('currentMonth')}</button> : null}
    </div>
    <table className="mt-3 w-full table-fixed border-separate text-center" aria-label={monthLabel}>
      <thead><tr>{weekdays.map((day) => <th className="pb-2 text-xs font-semibold text-slate-600" scope="col" key={day.value}><abbr className="no-underline" title={day.long}>{day.short}</abbr></th>)}</tr></thead>
      <tbody>{weeks.map((week, index) => <tr key={index}>{week.map((date, weekday) => {
        if (!date) return <td key={weekday} />
        const status = daysByDate.get(date) ?? 'none'
        const future = date > today
        return <td key={date} aria-label={`${formatDate(`${date}T00:00:00Z`, true)}: ${t(future ? 'streakFutureDay' : statusMessages[status])}`}>
          <div className="streak-calendar-day" data-status={status} data-today={date === today} data-future={future}>
            <time dateTime={date} aria-current={date === today ? 'date' : undefined}>{Number(date.slice(-2))}</time>
            <span className="streak-calendar-mark" aria-hidden="true">{status === 'valid' ? <StreakFlame state="completed" /> : status === 'pause-protected' ? 'Ⅱ' : status === 'broken' ? '×' : date === today ? '·' : ''}</span>
          </div>
        </td>
      })}</tr>)}</tbody>
    </table>
    <div className="streak-calendar-legend mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700">
      <span><StreakFlame state="completed" />{t('streakDayValid')}</span>
      <span><i className="streak-legend-pause" aria-hidden="true">Ⅱ</i>{t('streakDayPauseProtected')}</span>
      <span><i className="streak-legend-break" aria-hidden="true">×</i>{t('streakDayBroken')}</span>
    </div>
  </div>
}
