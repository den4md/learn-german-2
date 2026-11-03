import type { DailyStreakState } from '../domain/learning-progress'

const flame = 'M13 1C14 6 20 7 21 13C22 15 23 17 23 20C23 24.5 18.7 28 12 28C5.3 28 1 24.5 1 19C1 15 3 12 6 9C5 13 7 14 8 14C12 13 8 6 13 1Z'
const pauseCutout = 'M8.5 16H11V22H8.5ZM13 16H15.5V22H13Z'

export function StreakFlame({ state, established = true, animated = false }: { state: DailyStreakState; established?: boolean; animated?: boolean }) {
  const tone = established && state === 'completed' ? 'warm' : established && state === 'paused' ? 'blue' : 'muted'
  return <svg aria-hidden="true" className="streak-flame" data-state={state} data-tone={tone} data-animated={animated} viewBox="0 0 24 28" fill="none">
    <path fill="currentColor" fillRule="evenodd" d={flame + (state === 'paused' ? pauseCutout : '')} />
    {state === 'completed' && established ? <path fill="#fff0a6" d="M12 15C13 18 17 19 17 22C17 25 15 26 12 26C9 26 7 24 7 22C7 19 10 19 12 15Z" /> : null}
  </svg>
}
