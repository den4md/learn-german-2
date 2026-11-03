import { dailyStreakDayStatuses } from './constants'
import type { DailyStreakDayStatus } from './constants'
import { createStudyDateFormatter } from './study-date'

export type { DailyStreakDayStatus } from './constants'

export interface DailyStreakDayData {
  // Legacy storage key: this is a date label in the selected study time zone.
  utcDate: string
  status: DailyStreakDayStatus
}

export interface DailyStreakHistoryData {
  days: DailyStreakDayData[]
}

export type DailyStreakState = 'inactive' | 'completed' | 'pending' | 'paused'

export class DailyStreakHistory {
  private readonly data: DailyStreakHistoryData

  private constructor(data: DailyStreakHistoryData) {
    this.data = data
  }

  static createEmpty(): DailyStreakHistory {
    return new DailyStreakHistory({ days: [] })
  }

  static fromData(data: DailyStreakHistoryData): DailyStreakHistory {
    const daysByDate = new Map(
      (data.days ?? []).map((day) => [day.utcDate, { ...day }]),
    )
    return new DailyStreakHistory({
      days: [...daysByDate.values()].sort((left, right) => left.utcDate.localeCompare(right.utcDate)),
    })
  }

  get days(): DailyStreakDayData[] {
    return this.data.days.map((day) => ({ ...day }))
  }

  get currentLength(): number {
    let length = 0
    let laterDate: string | undefined

    for (const day of [...this.data.days].reverse()) {
      if (day.status === dailyStreakDayStatuses.broken) {
        break
      }
      if (laterDate !== undefined && addCalendarDays(day.utcDate, 1) !== laterDate) {
        break
      }
      length += 1
      laterDate = day.utcDate
    }

    return length
  }

  asOf(currentTimestamp: string, timeZone: string): DailyStreakHistory {
    // shortcut: zone changes keep earned date labels; skipped dates follow normal pause rules.
    const currentDate = createStudyDateFormatter(timeZone)(currentTimestamp)
    const history = this.data.days.some((day) => day.utcDate > currentDate)
      ? DailyStreakHistory.fromData({ days: this.data.days.filter((day) => day.utcDate <= currentDate) })
      : this
    return history.withAutomaticStreakPauses(currentTimestamp, timeZone)
  }

  stateAt(currentTimestamp: string, timeZone: string): DailyStreakState {
    const history = this.asOf(currentTimestamp, timeZone)
    const currentDate = createStudyDateFormatter(timeZone)(currentTimestamp)
    const lastDay = history.data.days.at(-1)
    if (lastDay?.utcDate === currentDate && lastDay.status === dailyStreakDayStatuses.valid) return 'completed'
    if (history.currentLength === 0) return 'inactive'
    return lastDay?.status === dailyStreakDayStatuses.pauseProtected ? 'paused' : 'pending'
  }

  withAutomaticStreakPauses(currentTimestamp: string, timeZone: string): DailyStreakHistory {
    const currentDate = createStudyDateFormatter(timeZone)(currentTimestamp)
    const lastDay = this.data.days.findLast((day) => day.utcDate <= currentDate)

    if (
      lastDay === undefined ||
      lastDay.status === dailyStreakDayStatuses.broken ||
      lastDay.utcDate >= currentDate
    ) {
      return this
    }

    let history: DailyStreakHistory = DailyStreakHistory.fromData(this.data)
    let previousDay = lastDay
    let date = addCalendarDays(lastDay.utcDate, 1)

    while (date < currentDate) {
      const status: DailyStreakDayStatus =
        previousDay.status === dailyStreakDayStatuses.valid
          ? dailyStreakDayStatuses.pauseProtected
          : dailyStreakDayStatuses.broken
      history = history.withDay({ utcDate: date, status })
      if (status === dailyStreakDayStatuses.broken) {
        return history
      }
      previousDay = { utcDate: date, status }
      date = addCalendarDays(date, 1)
    }

    return history
  }

  withValidDate(date: string): DailyStreakHistory {
    const existingDay = this.data.days.find((day) => day.utcDate === date)
    if (existingDay?.status === dailyStreakDayStatuses.valid) {
      return this
    }
    return this.withDay({ utcDate: date, status: dailyStreakDayStatuses.valid })
  }

  toData(): DailyStreakHistoryData {
    return { days: this.days }
  }

  private withDay(day: DailyStreakDayData): DailyStreakHistory {
    const days = this.data.days.filter((candidate) => candidate.utcDate !== day.utcDate)
    return new DailyStreakHistory({
      days: [...days, { ...day }].sort((left, right) => left.utcDate.localeCompare(right.utcDate)),
    })
  }
}

function addCalendarDays(dateLabel: string, days: number): string {
  const date = new Date(`${dateLabel}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
