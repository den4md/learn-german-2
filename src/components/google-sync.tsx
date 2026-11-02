import { useEffect, useState } from 'react'
import type { GoogleDriveAccess } from '../app/google-drive-access'
import { GoogleTokenBrokerError } from '../app/google-drive-access'
import type { LocalFirstSync, SyncState } from '../app/local-first-sync'
import { GoogleDriveCopyStore } from '../storage/google-drive-copy-store'
import { CloudSyncError } from '../storage/cloud-copy-store'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { useAppPopup } from './app-popup'

interface SyncActionsProps { state: SyncState; sync: LocalFirstSync; allowReplacement(): Promise<boolean> }
const button = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-45'

export function GoogleSyncChoices({ state, sync, allowReplacement }: SyncActionsProps) {
  const { t } = useInterfaceLanguage()
  const { confirmAction } = useAppPopup()
  if (!['choice', 'conflict'].includes(state.status)) return null
  return <aside aria-label={t('syncChoiceTitle')} className="my-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-950" role="status">
    <h3 className="font-bold">{t(state.status === 'choice' ? 'syncChoiceTitle' : 'syncConflictTitle')}</h3>
    <p className="mt-2 text-sm leading-6">{t('syncChoiceDescription')}</p>
    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><div><dt>{t('syncLocalCopy')}</dt><dd>{state.localUpdatedAt ? new Date(state.localUpdatedAt).toLocaleString() : '—'}</dd></div><div><dt>{t('syncCloudCopy')}</dt><dd>{state.cloudUpdatedAt ? new Date(state.cloudUpdatedAt).toLocaleString() : t('syncNoCloudCopy')}</dd></div></dl>
    <div className="mt-4 flex flex-wrap gap-3"><button className={button} onClick={async () => {
      if (await allowReplacement() && await confirmAction({ title: t('syncDownload'), description: t('syncDownloadConfirm'), actionLabel: t('syncDownload'), cancelLabel: t('cancel'), destructive: true })) await sync.replaceLocal()
    }} type="button">{t('syncDownload')}</button><button className={button} onClick={async () => {
      if (await confirmAction({ title: t('syncUpload'), description: t('syncUploadConfirm'), actionLabel: t('syncUpload'), cancelLabel: t('cancel'), destructive: true })) await sync.replaceCloud()
    }} type="button">{t('syncUpload')}</button></div>
  </aside>
}

export function GoogleSyncPanel({ state, sync, access, configured, allowReplacement, onClearBoth }: SyncActionsProps & { access: GoogleDriveAccess; configured: boolean; onClearBoth(): Promise<void> }) {
  const { t } = useInterfaceLanguage()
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
  return <section aria-label={t('googleSync')} className="mt-8 border-t border-slate-100 pt-6">
    <h3 className="text-lg font-bold text-slate-950">{t('googleSync')}</h3>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{t('syncPrivacy')} <a className="font-semibold text-blue-700 underline" href={`${import.meta.env.BASE_URL}privacy.html`} rel="noreferrer" target="_blank">{t('privacyPolicy')}</a> · <a className="font-semibold text-blue-700 underline" href="https://policies.google.com/privacy" rel="noreferrer" target="_blank">{t('syncGooglePrivacy')}</a></p>
    {!configured ? <p className="mt-3 text-sm text-slate-600">{t('syncNotConfigured')}</p> : <>
      <p aria-live="polite" className="mt-3 font-medium text-slate-700">{t(state.status === 'error' ? state.error === 'rateLimited' ? 'syncRateLimited' : state.error === 'expired' ? 'syncTokenExpired' : state.error === 'unauthenticated' ? 'syncTokenRejected' : state.error === 'forbidden' ? 'syncRequestForbidden' : state.error === 'access' ? 'syncAccessExpired' : state.error === 'document' ? 'syncInvalidDocument' : state.error === 'duplicates' ? 'syncDuplicateCopies' : 'syncNetworkError' : state.status === 'ready' ? 'syncReady' : state.status === 'saving' ? 'syncSaving' : state.status === 'checking' ? 'syncChecking' : state.status === 'choice' || state.status === 'conflict' ? 'syncWaiting' : 'syncDisconnected')}</p>
      {state.lastSyncedAt ? <p className="mt-1 text-sm text-slate-600">{t('syncLastSaved')}: {new Date(state.lastSyncedAt).toLocaleString()}</p> : null}
      {accessFailed || preparationFailed ? <p className="mt-3 text-sm text-red-700" role="alert">{t(accessFailed === 'rateLimited' ? 'syncRateLimited' : 'syncConnectionFailed')}</p> : null}
      <div className="mt-4 flex flex-wrap gap-3">
        {!state.connected || state.error === 'access' ? preparationFailed ? <button className={button} onClick={prepare} type="button">{t('syncRetry')}</button> : <button className={button} disabled={!prepared || busy} onClick={connect} type="button">{t(!prepared ? 'syncPreparing' : 'syncConnect')}</button> : null}
        {state.connected ? <><button className={button} disabled={busy} onClick={() => { access.disconnect(); sync.disconnect() }} type="button">{t('syncDisconnect')}</button><button className={button} disabled={busy || ['choice', 'conflict'].includes(state.status)} onClick={() => void sync.check()} type="button">{t('syncCheckNow')}</button></> : null}
      </div>
      <GoogleSyncChoices state={state} sync={sync} allowReplacement={allowReplacement} />
      {state.connected && !['choice', 'conflict'].includes(state.status) ? <details className="mt-5"><summary className="w-fit cursor-pointer rounded text-sm font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100">{t('syncCopyControls')}</summary><div className="mt-3 flex flex-wrap gap-3"><button className={button} disabled={busy} onClick={async () => { if (await allowReplacement() && await confirmAction({ title: t('syncDownload'), description: t('syncDownloadConfirm'), actionLabel: t('syncDownload'), cancelLabel: t('cancel'), destructive: true })) await sync.replaceLocal() }} type="button">{t('syncDownload')}</button><button className={button} disabled={busy} onClick={async () => { if (await confirmAction({ title: t('syncUpload'), description: t('syncUploadConfirm'), actionLabel: t('syncUpload'), cancelLabel: t('cancel'), destructive: true })) await sync.replaceCloud() }} type="button">{t('syncUpload')}</button><button className={`${button} text-red-700`} disabled={busy} onClick={async () => { if (await allowReplacement() && await confirmAction({ title: t('syncClearBoth'), description: t('syncClearBothConfirm'), actionLabel: t('syncClearBoth'), cancelLabel: t('cancel'), destructive: true })) await onClearBoth() }} type="button">{t('syncClearBoth')}</button></div></details> : null}
    </>}
  </section>
}
