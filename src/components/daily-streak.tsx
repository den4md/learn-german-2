import { useEffect, useState } from 'react'
import type { DailyStreakHistory } from '../domain/learning-progress'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { AppDialog } from './app-popup'
import { StreakCalendar } from './streak-calendar'
import { StreakFlame } from './streak-flame'

export function DailyStreak({ dailyStreakHistory }: { dailyStreakHistory: DailyStreakHistory }) {
  const { t } = useInterfaceLanguage()
  const [currentTimestamp, setCurrentTimestamp] = useState(() => new Date().toISOString())
  const [isOpen, setIsOpen] = useState(false)
  const history = dailyStreakHistory.asOf(currentTimestamp)
  const state = history.stateAt(currentTimestamp)

  useEffect(() => {
    const currentDate = new Date()
    const nextUtcDate = new Date(currentDate)
    nextUtcDate.setUTCHours(24, 0, 1, 0)
    const timeout = window.setTimeout(() => setCurrentTimestamp(new Date().toISOString()), nextUtcDate.getTime() - currentDate.getTime())
    return () => window.clearTimeout(timeout)
  }, [currentTimestamp])

  useEffect(() => {
    const refresh = () => setCurrentTimestamp(new Date().toISOString())
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const status = t(streakStateMessageKeys[state])
  return <>
    <button aria-label={`${t('currentStreak')}: ${history.currentLength} ${t('days')}. ${status}`} aria-haspopup="dialog" className="inline-flex items-center gap-1 rounded-lg py-1 text-lg font-bold tabular-nums text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" type="button" onClick={() => { setCurrentTimestamp(new Date().toISOString()); setIsOpen(true) }}>
      <StreakFlame state={state} established={history.currentLength >= 3} animated />
      <span>{history.currentLength}</span>
    </button>
    {isOpen ? <AppDialog title={t('streakHistory')} onDismiss={() => setIsOpen(false)}>
      <div className="mt-4 flex items-center gap-3 border-b border-slate-100 pb-4">
        <span className="streak-summary-flame"><StreakFlame state={state} established={history.currentLength >= 3} /></span>
        <div><p className="font-semibold text-slate-950">{t('currentStreak')}: {history.currentLength} {t('days')}</p><p className="mt-1 text-sm text-slate-600">{status}</p></div>
      </div>
      <StreakCalendar history={history} currentTimestamp={currentTimestamp} />
      <p className="mt-4 text-sm leading-6 text-slate-600">{t('streakGoalHint')} {t('streakUtcNotice')}</p>
      <button className="mt-4 rounded-xl bg-slate-950 px-4 py-2.5 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-slate-300" data-dialog-initial type="button" onClick={() => setIsOpen(false)}>{t('close')}</button>
    </AppDialog> : null}
  </>
}

const streakStateMessageKeys = {
  inactive: 'streakInactive', completed: 'streakDayValid', pending: 'streakPending', paused: 'streakPaused',
} as const
