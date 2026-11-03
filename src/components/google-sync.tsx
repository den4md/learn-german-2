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
  return <button aria-label={description} title={description} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus:outline-none focus:ring-4 focus:ring-blue-100 active:translate-y-px ${error ? 'text-red-700' : state.needsChoice ? 'text-amber-800' : 'text-blue-700'}`} onClick={onOpenSettings} type="button">
    <svg aria-hidden="true" width="34" height="30" viewBox="0 0 32 28" fill="none">
      <path d="M7 23h18a5.5 5.5 0 0 0 .2-11 9 9 0 0 0-17.3-1.4A6.2 6.2 0 0 0 7 23Z" fill="currentColor" />
      {/* Status icons: Radix Icons, MIT license in /radix-icons-LICENSE.txt. */}
      <svg x="9" y="8" width="14" height="14" viewBox="0 0 15 15"><g className={busy && !error && !state.needsChoice ? 'motion-safe:animate-spin' : undefined} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
        <path d={error || state.needsChoice ? "M7.49915 0.877045C11.1566 0.877045 14.1218 3.84178 14.1222 7.49911C14.1222 11.1568 11.1568 14.1222 7.49915 14.1222C3.84181 14.1218 0.877075 11.1565 0.877075 7.49911C0.877486 3.84203 3.84206 0.877456 7.49915 0.877045ZM7.49915 1.82626C4.36673 1.82667 1.8267 4.3667 1.82629 7.49911C1.82629 10.6319 4.36648 13.1716 7.49915 13.172C10.6321 13.172 13.172 10.6321 13.172 7.49911C13.1716 4.36645 10.6319 1.82626 7.49915 1.82626ZM7.50012 9.72568C7.91422 9.72568 8.24994 10.0616 8.25012 10.4757C8.25012 10.8899 7.91434 11.2257 7.50012 11.2257C7.08591 11.2257 6.75012 10.8899 6.75012 10.4757C6.7503 10.0616 7.08602 9.72568 7.50012 9.72568ZM7.50012 3.78622C7.88229 3.78622 8.18766 4.10453 8.17297 4.48642L8.01965 8.4874C8.00874 8.76622 7.7792 8.98642 7.50012 8.98642C7.22105 8.98641 6.9915 8.76621 6.98059 8.4874L6.82727 4.48642C6.81258 4.10454 7.11796 3.78624 7.50012 3.78622Z" : busy ? "M7.98779 1.56268C8.0409 1.27989 8.3134 1.09275 8.59619 1.14569L8.86475 1.20233C11.6292 1.83955 14.0531 4.23823 14.0532 7.70331C14.0532 9.23977 13.3539 10.4478 12.5376 11.3664C11.9526 12.0246 11.2828 12.5586 10.7446 12.968L12.3823 12.968C12.6583 12.9681 12.8822 13.192 12.8823 13.468C12.8823 13.744 12.6583 13.9678 12.3823 13.968L9.38232 13.968C9.10618 13.968 8.88232 13.7441 8.88232 13.468L8.88232 10.468C8.88242 10.1919 9.10624 9.96796 9.38232 9.96796C9.65828 9.96811 9.88223 10.192 9.88232 10.468L9.88232 12.3137L10.064 12.176C10.5978 11.7712 11.2158 11.2844 11.7583 10.674C12.4727 9.87007 13.0102 8.89839 13.0103 7.70331C13.0101 4.69155 10.8502 2.63051 8.40381 2.17108L8.30225 2.14081C8.07811 2.04924 7.94169 1.80992 7.98779 1.56268ZM0.86084 7.29706C0.860904 5.76062 1.56016 4.55258 2.37646 3.63397C2.96144 2.97579 3.63128 2.44174 4.16943 2.03241L2.53174 2.03241C2.25581 2.03224 2.03185 1.80835 2.03174 1.53241C2.03174 1.25637 2.25574 1.03258 2.53174 1.03241L5.53174 1.03241C5.80788 1.03241 6.03174 1.25627 6.03174 1.53241L6.03174 4.53241C6.03162 4.80845 5.80781 5.03241 5.53174 5.03241C5.25581 5.03224 5.03185 4.80835 5.03174 4.53241L5.03174 2.68671L4.8501 2.8244C4.3163 3.22913 3.6983 3.71593 3.15576 4.32635C2.44134 5.13029 1.90387 6.10199 1.90381 7.29706C1.90397 10.3411 4.11093 12.4148 6.58936 12.8439C6.87264 12.8932 7.06302 13.1631 7.01416 13.4465C6.96499 13.7298 6.69498 13.92 6.41162 13.8713C3.50004 13.3671 0.860998 10.9128 0.86084 7.29706Z" : "M7.49915 0.877045C11.1566 0.877045 14.1218 3.84178 14.1222 7.49911C14.1222 11.1568 11.1568 14.1222 7.49915 14.1222C3.84181 14.1218 0.877075 11.1565 0.877075 7.49911C0.877486 3.84203 3.84206 0.877456 7.49915 0.877045ZM7.49915 1.82626C4.36673 1.82667 1.8267 4.3667 1.82629 7.49911C1.82629 10.6319 4.36648 13.1716 7.49915 13.172C10.6321 13.172 13.172 10.6321 13.172 7.49911C13.1716 4.36645 10.6319 1.82626 7.49915 1.82626ZM9.34094 4.96201C9.49988 4.73626 9.81241 4.68202 10.0382 4.84091C10.2639 4.99988 10.3182 5.31242 10.1593 5.53818L6.99231 10.0382C6.90692 10.1594 6.7719 10.236 6.62415 10.2481C6.47636 10.2602 6.33063 10.2064 6.22668 10.1007L4.64368 8.4874L5.00012 8.13779L5.35657 7.7872L6.51965 8.97079L9.34094 4.96201ZM4.64954 7.78036C4.84653 7.58696 5.16309 7.5903 5.35657 7.7872L4.64368 8.4874C4.45023 8.29035 4.4525 7.97382 4.64954 7.78036Z"} fill="var(--app-surface)" />
      </g></svg>
    </svg>
  </button>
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
