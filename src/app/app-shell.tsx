import type { PropsWithChildren, ReactNode } from 'react'
import { appVersion } from '../app-version'
import { PopupMenu } from '../components/popup-menu'
import { DailyStreak } from '../components/daily-streak'
import { BackToTop } from '../components/back-to-top'
import type { DailyStreakHistory } from '../domain/learning-progress'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

interface AppShellProps extends PropsWithChildren {
  syncIndicator?: ReactNode
  dailyStreakHistory: DailyStreakHistory
  hasActiveSession: boolean
  isActiveSessionView: boolean
  hasVocabularyCreateButton: boolean
  onContinueSession(): void
  onOpenProgression(): void
  onOpenSessionSetup(): void
  onOpenSettings(): void
  onOpenSessions(): void
  onOpenVocabulary(): void
  onOpenCategories(): void
}

export function AppShell({ children, syncIndicator, dailyStreakHistory, hasActiveSession, isActiveSessionView, hasVocabularyCreateButton, onContinueSession, onOpenProgression, onOpenSessionSetup, onOpenSettings, onOpenVocabulary, onOpenSessions, onOpenCategories }: AppShellProps) {
  const { t } = useInterfaceLanguage()
  return (
    <div className={`app-shell flex min-h-screen flex-col bg-slate-50 text-slate-950 ${isActiveSessionView ? 'overflow-clip' : ''}`}>
      <a
        className="sr-only rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white focus:absolute focus:left-4 focus:top-4 focus:not-sr-only focus:z-10 focus:outline-none focus:ring-4 focus:ring-blue-200"
        href="#main-content"
      >
        {t('skipToMainContent')}
      </a>
      {isActiveSessionView ? null : <header className="app-header border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="app-wordmark text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"><button className="rounded-lg text-left focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={onOpenProgression} type="button">{t('title')}</button></h1>
              <div className="inline-flex shrink-0 items-center gap-[14px]"><DailyStreak dailyStreakHistory={dailyStreakHistory} />{syncIndicator}</div>
            </div>
            <p className="mt-1 text-sm font-medium text-blue-700">Made by @den4md and Codex · <a className="underline decoration-blue-300 underline-offset-2 focus:outline-none focus:ring-4 focus:ring-blue-100" href="https://github.com/den4md/learn-german-2" target="_blank" rel="noreferrer">Source code</a></p>
          </div>
          <PopupMenu menuAriaLabel={t('navigation')} menuClassName="absolute right-0 z-10 mt-2 grid w-60 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-300/40" triggerAriaLabel={t('openNavigation')} triggerClassName="flex rounded-lg border border-slate-300 bg-white px-3 py-2 text-xl font-bold leading-none text-slate-700 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" triggerContent={<span aria-hidden="true">≣</span>}>
            {(onSelect) => <nav aria-label={t('navigation')}>
              <MenuButton disabled={!hasActiveSession} onClick={() => { onSelect(); onContinueSession() }}>{t('continueSession')}</MenuButton>
              <MenuButton onClick={() => { onSelect(); onOpenSessionSetup() }}>{t('startSession')}</MenuButton>
              <MenuButton onClick={() => { onSelect(); onOpenProgression() }}>{t('progressionTitle')}</MenuButton>
              <MenuButton onClick={() => { onSelect(); onOpenSessions() }}>{t('sessions')}</MenuButton>
              <MenuButton onClick={() => { onSelect(); onOpenVocabulary() }}>{t('navigationVocabulary')}</MenuButton>
              <MenuButton onClick={() => { onSelect(); onOpenCategories() }}>{t('categories')}</MenuButton>
              <MenuButton onClick={() => { onSelect(); onOpenSettings() }}>{t('settings')}</MenuButton>
            </nav>}
          </PopupMenu>
        </div>
      </header>}
      <main className="mx-auto w-full max-w-6xl px-6 py-8 sm:px-10 sm:py-12 has-[.compact-layout]:px-4 has-[.compact-layout]:py-4 sm:has-[.compact-layout]:px-10 sm:has-[.compact-layout]:py-6" id="main-content">
        {children}
      </main>
      <AppFooter />
      <BackToTop aboveCreateButton={hasVocabularyCreateButton} />
    </div>
  )
}

export function AppFooter() {
  const { t } = useInterfaceLanguage()
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto w-full max-w-6xl px-6 py-4 text-sm text-slate-500 sm:px-10">
        Version {appVersion}<a className="ml-4 underline underline-offset-4" href={`${import.meta.env.BASE_URL}vocabulary-sources.txt`} target="_blank" rel="noreferrer">Netzverb vocabulary · CC BY-SA 4.0</a>
        <a className="ml-4 underline underline-offset-4" href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noreferrer">{t('privacyPolicy')}</a>
      </div>
    </footer>
  )
}

function MenuButton({ children, disabled, onClick }: { children: string; disabled?: boolean; onClick(): void }) {
  return <button className="w-full rounded-lg px-3 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={disabled} role="menuitem" type="button" onClick={onClick}>{children}</button>
}
