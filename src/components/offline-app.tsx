import type { PwaCoordinator, PwaState } from '../app/pwa'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

const button = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-45'

export function OfflineAppNotice({ state, pwa }: { state: PwaState; pwa: PwaCoordinator }) {
  const { t } = useInterfaceLanguage()
  if (!state.updateAvailable && !state.applying && !['downloading', 'error', 'incomplete'].includes(state.status) && state.online) return null
  return <aside aria-label={t('offlineApp')} className="mb-6 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700" aria-live="polite">
    {state.applying ? <p className="font-semibold">{t('pwaApplying')}</p> : <>
      {state.status === 'downloading' ? <><p className="font-semibold">{t('pwaDownloading').replace('{completed}', String(state.completed)).replace('{total}', state.total ? String(state.total) : '…')}</p><progress aria-label={t('pwaDownloadProgress')} className="mt-3 h-2 w-full accent-blue-700" max={state.total || 1} value={state.completed} /></> : null}
      {state.status === 'error' || state.status === 'incomplete' ? <div className="flex flex-wrap items-center justify-between gap-3"><p>{t(state.offlineReady ? 'pwaUpdateFailed' : 'pwaDownloadFailed')}</p><button className={button} onClick={() => void pwa.retryDownload()} type="button">{t('pwaRetry')}</button></div> : null}
      {!state.online ? <p className="mt-2">{t(state.offlineReady ? 'pwaOfflineReady' : 'pwaOfflineIncomplete')}</p> : null}
      {state.updateAvailable ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="font-semibold">{t('pwaUpdateAvailable')}</p><button className={button} onClick={pwa.applyUpdate} type="button">{t('pwaApplyUpdate')}</button></div> : null}
      {state.updateBlocked ? <p className="mt-3 text-amber-900">{t('pwaUpdateBlocked')}</p> : null}
    </>}
  </aside>
}

export function OfflineAppPanel({ state, pwa }: { state: PwaState; pwa: PwaCoordinator }) {
  const { t } = useInterfaceLanguage()
  return <section aria-label={t('offlineApp')} className="mt-8 border-t border-slate-100 pt-6">
    <h3 className="text-lg font-bold text-slate-950">{t('offlineApp')}</h3>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{t('pwaDescription')}</p>
    <p className="mt-3 font-semibold text-slate-700" role="status">{t(state.status === 'development' ? 'pwaDevelopment' : state.status === 'unsupported' ? 'pwaUnsupported' : state.offlineReady ? 'pwaReady' : state.status === 'downloading' ? 'pwaDownloadingShort' : state.status === 'error' ? 'pwaDownloadFailed' : 'pwaPreparing')}</p>
    <div className="mt-4 flex flex-wrap gap-3">
      {state.installation === 'available' ? <button className={button} onClick={() => void pwa.install()} type="button">{t('pwaInstall')}</button> : state.installation === 'installed' ? <span className="py-2.5 text-sm font-semibold text-slate-700">{t('pwaInstalled')}</span> : null}
      {!['development', 'unsupported'].includes(state.status) ? <button className={button} disabled={state.applying || state.status === 'downloading'} onClick={() => void pwa.checkForUpdates()} type="button">{t('pwaCheckUpdates')}</button> : null}
    </div>
    <details className="mt-4"><summary className="w-fit cursor-pointer rounded text-sm font-semibold text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100">{t('pwaInstallHelp')}</summary><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{t('pwaInstallInstructions')}</p></details>
  </section>
}
