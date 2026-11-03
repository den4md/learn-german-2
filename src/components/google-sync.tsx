import { useEffect, useState } from 'react'
import type { GoogleDriveAccess } from '../app/google-drive-access'
import { GoogleTokenBrokerError } from '../app/google-drive-access'
import { syncPostponeMinutes } from '../app/local-first-sync'
import type { LocalFirstSync, SyncState } from '../app/local-first-sync'
import { GoogleDriveCopyStore } from '../storage/google-drive-copy-store'
import { CloudSyncError } from '../storage/cloud-copy-store'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { AppDialog, useAppPopup } from './app-popup'
import type { MessageKey } from '../i18n/messages'

interface SyncActionsProps { state: SyncState; sync: LocalFirstSync; allowReplacement(): Promise<boolean> }
const button = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-45'

export function GoogleSyncChoices({ state, sync, allowReplacement }: SyncActionsProps) {
  const { t, formatDateTime } = useInterfaceLanguage()
  if (!state.needsChoice) return null
  return <aside aria-label={t('syncChoiceTitle')} className="my-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-950" role="status">
    <h3 className="font-bold">{t(state.status === 'choice' ? 'syncChoiceTitle' : 'syncConflictTitle')}</h3>
    <p className="mt-2 text-sm leading-6">{t('syncChoiceDescription')}</p>
    <SyncCopyDates state={state} />
    {state.postponedUntil && state.postponedUntil > Date.now() ? <p className="mt-3 text-sm">{t('syncPostponedUntil').replace('{time}', formatDateTime(new Date(state.postponedUntil).toISOString()))}</p> : null}
    {state.replacementChanged ? <p className="mt-3 font-semibold" role="alert">{t('syncCopiesChanged')}</p> : null}
    <GoogleSyncCopyActions state={state} sync={sync} allowReplacement={allowReplacement} />
  </aside>
}

function SyncCopyDates({ state }: { state: SyncState }) {
  const { t, formatDateTime } = useInterfaceLanguage()
  return <dl className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2"><div><dt className="text-slate-600">{t('syncLocalCopy')}</dt><dd className="mt-1 font-semibold tabular-nums text-slate-950">{state.localUpdatedAt ? formatDateTime(state.localUpdatedAt) : '…'}</dd></div><div><dt className="text-slate-600">{t('syncCloudCopy')}</dt><dd className="mt-1 font-semibold tabular-nums text-slate-950">{state.cloudUpdatedAt ? formatDateTime(state.cloudUpdatedAt) : t('syncNoCloudCopy')}</dd></div></dl>
}

function GoogleSyncCopyActions({ state, sync, allowReplacement }: SyncActionsProps) {
  const { t, formatDateTime } = useInterfaceLanguage()
  const { confirmAction } = useAppPopup()
  const [busy, setBusy] = useState(false)
  const replace = async (download: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      if (download && !await allowReplacement()) return
      const confirmation = await sync.prepareReplacement()
      if (!confirmation || download && !confirmation.cloudUpdatedAt) return
      const title = t(download ? 'syncDownload' : confirmation.cloudUpdatedAt ? 'syncUpload' : 'syncCreateCloud')
      const dates = `\n${t('syncLocalCopy')}: ${confirmation.localUpdatedAt ? formatDateTime(confirmation.localUpdatedAt) : '…'}\n${t('syncCloudCopy')}: ${confirmation.cloudUpdatedAt ? formatDateTime(confirmation.cloudUpdatedAt) : t('syncNoCloudCopy')}`
      if (await confirmAction({ title, description: t(download ? 'syncDownloadConfirm' : 'syncUploadConfirm') + dates, actionLabel: title, cancelLabel: t('cancel'), destructive: true })) {
        if (download) await sync.replaceLocal(confirmation)
        else await sync.replaceCloud(confirmation)
      }
    } finally { setBusy(false) }
  }
  const disabled = busy || state.replacing || !state.connected
  return <div className="mt-4 flex flex-wrap gap-3"><button className={button} disabled={disabled || !state.cloudUpdatedAt} onClick={() => void replace(true)} type="button">{t('syncDownload')}</button><button className={button} disabled={disabled} onClick={() => void replace(false)} type="button">{t(state.cloudUpdatedAt ? 'syncUpload' : 'syncCreateCloud')}</button></div>
}

export function useGoogleSyncReminder(state: SyncState, sync: LocalFirstSync, eligible: boolean): boolean {
  const { isPopupOpen } = useAppPopup()
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const [now, setNow] = useState(Date.now)
  const [open, setOpen] = useState(false)
  const [otherDialog, setOtherDialog] = useState(false)
  useEffect(() => {
    const visibility = () => { setVisible(document.visibilityState === 'visible'); setNow(Date.now()) }
    const storage = (event: StorageEvent) => { if (sync.browserState.ownsKey(event.key)) sync.refreshPostponement() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('storage', storage)
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('storage', storage) }
  }, [sync])
  useEffect(() => {
    if (!state.needsChoice || !eligible) { setOtherDialog(false); return }
    // Streak history predates AppPopupProvider; respect its modal too.
    const readDialogs = () => setOtherDialog(document.querySelector('[aria-modal="true"]:not(#google-sync-dialog)') !== null)
    const observer = new MutationObserver(readDialogs)
    observer.observe(document.body, { childList: true, subtree: true }); readDialogs()
    return () => observer.disconnect()
  }, [state.needsChoice, eligible])
  useEffect(() => {
    if (!state.postponedUntil) return
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, state.postponedUntil - Date.now()))
    return () => clearTimeout(timer)
  }, [state.postponedUntil])
  useEffect(() => {
    const due = !state.postponedUntil || state.postponedUntil <= now
    if (!state.needsChoice || !state.connected || !eligible || !visible || !due) setOpen(false)
    else if (!isPopupOpen && !otherDialog && !document.querySelector('[aria-modal="true"]:not(#google-sync-dialog)')) setOpen(true)
  }, [state.needsChoice, state.connected, state.postponedUntil, eligible, visible, now, isPopupOpen, otherDialog])
  return open && eligible && visible && !!state.needsChoice && state.connected && (!state.postponedUntil || state.postponedUntil <= now)
}

export function GoogleSyncDialog({ state, sync, allowReplacement }: SyncActionsProps) {
  const { t } = useInterfaceLanguage()
  const { isPopupOpen } = useAppPopup()
  const [minutes, setMinutes] = useState(30)
  useEffect(() => { void sync.prepareReplacement() }, [sync])
  return <AppDialog id="google-sync-dialog" active={!isPopupOpen} title={t(state.cloudUpdatedAt ? 'syncChoiceTitle' : 'syncCloudMissingTitle')} description={t('syncChoiceDescription')}>
    <SyncCopyDates state={state} />
    {state.replacementChanged ? <p className="mt-3 font-semibold text-amber-800" role="alert">{t('syncCopiesChanged')}</p> : null}
    {state.status === 'error' ? <p className="mt-3 text-sm text-red-700" role="alert">{t(syncStatusMessage(state))}</p> : null}
    <GoogleSyncCopyActions state={state} sync={sync} allowReplacement={allowReplacement} />
    <div className="mt-6 border-t border-slate-200 pt-4"><label className="block text-sm font-semibold text-slate-700" htmlFor="sync-postpone">{t('syncRemindLater')}</label><div className="mt-2 flex flex-wrap gap-3"><select className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:outline-none focus:ring-4 focus:ring-blue-100" data-dialog-initial id="sync-postpone" value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>{syncPostponeMinutes.map((value) => <option key={value} value={value}>{t(postponeLabels[value])}</option>)}</select><button className={button} type="button" disabled={state.replacing} onClick={() => sync.postpone(minutes)}>{t('syncPostpone')}</button></div><p className="mt-2 text-sm leading-6 text-slate-600">{t('syncPostponeDescription')}</p></div>
  </AppDialog>
}

const postponeLabels = { 10: 'syncIn10Minutes', 30: 'syncIn30Minutes', 60: 'syncIn1Hour', 480: 'syncIn8Hours', 1440: 'syncIn1Day' } as const
export function syncStatusMessage(state: SyncState): MessageKey {
  if (state.status === 'error') return ({ rateLimited: 'syncRateLimited', expired: 'syncTokenExpired', unauthenticated: 'syncTokenRejected', forbidden: 'syncRequestForbidden', access: 'syncAccessExpired', document: 'syncInvalidDocument', duplicates: 'syncDuplicateCopies', network: 'syncNetworkError', local: 'syncLocalSaveFailed', localChanged: 'syncLocalChanged' } as const)[state.error ?? 'network']
  if (state.needsChoice) return 'syncWaiting'
  return ({ ready: 'syncReady', saving: 'syncSaving', checking: 'syncChecking', deferred: 'syncDeferred', disconnected: 'syncDisconnected', choice: 'syncWaiting', conflict: 'syncWaiting' } as const)[state.status]
}

export function GoogleSyncIndicator({ state, onOpenSettings }: { state: SyncState; onOpenSettings(): void }) {
  const { t, formatDateTime } = useInterfaceLanguage()
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  if (!state.connected && state.status !== 'error') return null
  const error = !online || state.status === 'error'
  const busy = ['checking', 'saving', 'deferred'].includes(state.status)
  const description = `${t('googleSync')}: ${t(!online ? 'syncOffline' : syncStatusMessage(state))}${state.lastSyncedAt ? `\n${t('syncLastSaved')}: ${formatDateTime(state.lastSyncedAt)}` : ''}`
  return <button aria-label={description} title={description} className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus:outline-none focus:ring-4 focus:ring-blue-100 active:translate-y-px ${error ? 'text-red-700' : state.needsChoice ? 'text-amber-800' : 'text-blue-700'}`} onClick={onOpenSettings} type="button"><span aria-hidden="true" className="text-3xl leading-none">☁︎</span><span aria-hidden="true" className={`absolute bottom-0.5 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-white text-xs font-bold ${busy && !error && !state.needsChoice ? 'motion-safe:animate-spin' : ''}`}>{error || state.needsChoice ? '!' : busy ? '↻' : '✓'}</span></button>
}

export function GoogleSyncPanel({ state, sync, access, configured, allowReplacement, onClearBoth }: SyncActionsProps & { access: GoogleDriveAccess; configured: boolean; onClearBoth(): Promise<void> }) {
  const { t, formatDateTime } = useInterfaceLanguage()
  const { confirmAction } = useAppPopup()
  const [prepared, setPrepared] = useState(false)
  const [preparationFailed, setPreparationFailed] = useState(false)
  const [authorizing, setAuthorizing] = useState(false)
  const [accessFailed, setAccessFailed] = useState<'connection' | 'rateLimited'>()
  const prepare = () => { setPreparationFailed(false); void access.prepare().then(() => setPrepared(true)).catch(() => setPreparationFailed(true)) }
  useEffect(() => { if (configured) prepare() }, [access, configured])
  const busy = ['checking', 'saving'].includes(state.status) || authorizing
  const connect = () => {
    setAuthorizing(true); setAccessFailed(undefined)
    void access.authorize().catch(async (error: unknown) => {
      if (!(error instanceof GoogleTokenBrokerError)) throw error
      if (error.cause instanceof CloudSyncError && error.cause.code === 'rateLimited') setAccessFailed('rateLimited')
      if (!await confirmAction({ title: t('syncTemporaryTitle'), description: t('syncTemporaryDescription'), actionLabel: t('syncTemporaryConnect'), cancelLabel: t('cancel') })) return false
      return access.authorize(true)
    }).then(async (authorized) => { if (authorized) { setAccessFailed(undefined); await sync.connect(new GoogleDriveCopyStore(access.getToken, fetch, access.rejectToken)) } }).catch((error: unknown) => setAccessFailed(error instanceof CloudSyncError && error.code === 'rateLimited' ? 'rateLimited' : 'connection')).finally(() => setAuthorizing(false))
  }
  useEffect(() => { if (location.hash === '#google-sync') document.getElementById('google-sync')?.scrollIntoView({ block: 'start' }) }, [])
  return <section aria-label={t('googleSync')} id="google-sync" className="mt-8 scroll-mt-6 border-t border-slate-100 pt-6">
    <h3 className="text-lg font-bold text-slate-950">{t('googleSync')}</h3>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{t('syncPrivacy')} <a className="font-semibold text-blue-700 underline" href={`${import.meta.env.BASE_URL}privacy.html`} rel="noreferrer" target="_blank">{t('privacyPolicy')}</a> · <a className="font-semibold text-blue-700 underline" href="https://policies.google.com/privacy" rel="noreferrer" target="_blank">{t('syncGooglePrivacy')}</a></p>
    {!configured ? <p className="mt-3 text-sm text-slate-600">{t('syncNotConfigured')}</p> : <>
      <p aria-live="polite" className="mt-3 font-medium text-slate-700">{t(syncStatusMessage(state))}</p>
      {state.lastSyncedAt ? <p className="mt-1 text-sm text-slate-600">{t('syncLastSaved')}: {formatDateTime(state.lastSyncedAt)}</p> : null}
      {accessFailed || preparationFailed ? <p className="mt-3 text-sm text-red-700" role="alert">{t(accessFailed === 'rateLimited' ? 'syncRateLimited' : 'syncConnectionFailed')}</p> : null}
      <div className="mt-4 flex flex-wrap gap-3">
        {!state.connected || state.error === 'access' ? preparationFailed ? <button className={button} onClick={prepare} type="button">{t('syncRetry')}</button> : <button className={button} disabled={!prepared || busy} onClick={connect} type="button">{t(!prepared ? 'syncPreparing' : 'syncConnect')}</button> : null}
        {state.connected || state.status === 'error' ? <button className={button} disabled={busy} onClick={() => { access.disconnect(); sync.disconnect() }} type="button">{t('syncDisconnect')}</button> : null}
        {state.connected ? <button className={button} disabled={busy || state.needsChoice} onClick={() => void sync.check()} type="button">{t('syncCheckNow')}</button> : null}
      </div>
      <GoogleSyncChoices state={state} sync={sync} allowReplacement={allowReplacement} />
      {state.connected && !state.needsChoice ? <details className="mt-5"><summary className="w-fit cursor-pointer rounded text-sm font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100">{t('syncCopyControls')}</summary><GoogleSyncCopyActions state={state} sync={sync} allowReplacement={allowReplacement} /><button className={`${button} mt-3 text-red-700`} disabled={busy} onClick={async () => { if (await allowReplacement() && await confirmAction({ title: t('syncClearBoth'), description: t('syncClearBothConfirm'), actionLabel: t('syncClearBoth'), cancelLabel: t('cancel'), destructive: true })) await onClearBoth() }} type="button">{t('syncClearBoth')}</button></details> : null}
    </>}
  </section>
}
