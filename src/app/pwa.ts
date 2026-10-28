export interface PwaState {
  status: 'development' | 'unsupported' | 'starting' | 'downloading' | 'ready' | 'incomplete' | 'error'
  offlineReady: boolean
  completed: number
  total: number
  updateAvailable: boolean
  updateBlocked: boolean
  applying: boolean
  installation: 'manual' | 'available' | 'installed'
  online: boolean
}
interface InstallEvent extends Event { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }

export class PwaCoordinator {
  private state: PwaState = { status: 'development', offlineReady: false, completed: 0, total: 0, updateAvailable: false, updateBlocked: false, applying: false, installation: 'manual', online: true }
  private listeners = new Set<() => void>()
  private registration: ServiceWorkerRegistration | undefined
  private installEvent: InstallEvent | undefined
  private base = ''
  private hadController = false
  private generation = 0
  private detachRegistration: (() => void) | undefined
  canApplyUpdate: () => boolean = () => false
  beforeReload: () => void = () => {}
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  snapshot = (): PwaState => this.state

  connect(base: string, enabled: boolean): () => void {
    const generation = ++this.generation
    this.base = base
    if (!enabled) { this.publish({ status: 'development' }); return () => {} }
    if (!('serviceWorker' in navigator) || !window.isSecureContext) { this.publish({ status: 'unsupported' }); return () => {} }
    this.hadController = navigator.serviceWorker.controller !== null
    this.publish({ status: 'starting', online: navigator.onLine, installation: window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone ? 'installed' : 'manual' })
    navigator.serviceWorker.addEventListener('message', this.onMessage)
    navigator.serviceWorker.addEventListener('controllerchange', this.onControllerChange)
    window.addEventListener('beforeinstallprompt', this.onInstallAvailable)
    window.addEventListener('appinstalled', this.onInstalled)
    window.addEventListener('online', this.onOnlineChange)
    window.addEventListener('offline', this.onOnlineChange)
    const onFocus = () => { if (navigator.onLine) void this.checkForUpdates(); this.askStatus() }
    window.addEventListener('focus', onFocus)
    void this.registerWorker(generation)
    return () => {
      this.generation++
      this.detachRegistration?.()
      navigator.serviceWorker.removeEventListener('message', this.onMessage)
      navigator.serviceWorker.removeEventListener('controllerchange', this.onControllerChange)
      window.removeEventListener('beforeinstallprompt', this.onInstallAvailable)
      window.removeEventListener('appinstalled', this.onInstalled)
      window.removeEventListener('online', this.onOnlineChange)
      window.removeEventListener('offline', this.onOnlineChange)
      window.removeEventListener('focus', onFocus)
    }
  }

  private async registerWorker(generation = this.generation): Promise<void> {
    await navigator.serviceWorker.register(`${this.base}sw.js`, { scope: this.base, updateViaCache: 'none' }).then(registration => {
      if (generation !== this.generation) return
      this.registration = registration
      const watch = () => {
        const worker = registration.installing
        if (!worker) return
        this.publish({ status: 'downloading', completed: 0, total: 0 })
        worker.addEventListener('statechange', () => {
          if (generation !== this.generation) return
          if (worker.state === 'installed') { this.publish({ updateAvailable: registration.waiting !== null, status: this.state.offlineReady ? 'ready' : 'starting' }); this.askStatus() }
          if (worker.state === 'redundant') this.publish({ status: 'error' })
        })
      }
      this.detachRegistration?.()
      registration.addEventListener('updatefound', watch)
      this.detachRegistration = () => registration.removeEventListener('updatefound', watch)
      watch()
      if (registration.waiting) this.publish({ updateAvailable: true })
      this.askStatus()
    }).catch(() => { if (generation === this.generation) this.publish({ status: 'error' }) })
  }

  checkForUpdates = async (): Promise<void> => {
    try { await this.registration?.update(); this.askStatus() } catch { this.publish({ status: 'error' }) }
  }

  retryDownload = async (): Promise<void> => {
    this.publish({ status: 'downloading', completed: 0, total: 0 })
    if (!this.registration) await this.registerWorker()
    else if (this.registration.active && !this.state.offlineReady) this.registration.active.postMessage({ type: 'PWA_REPAIR' })
    else await this.checkForUpdates()
  }

  applyUpdate = (): void => {
    if (!this.canApplyUpdate()) { this.publish({ updateBlocked: true }); return }
    this.registration?.waiting?.postMessage({ type: 'PWA_APPLY_UPDATE' })
  }

  install = async (): Promise<void> => {
    const event = this.installEvent
    if (!event) return
    this.installEvent = undefined
    this.publish({ installation: 'manual' })
    // oxlint-disable-next-line no-restricted-properties -- PWA installation API; this is not Window.prompt or a replacement for an app popup.
    try { await event.prompt() } catch { this.publish({ installation: 'manual' }) }
  }

  private askStatus(): void { (navigator.serviceWorker.controller ?? this.registration?.active)?.postMessage({ type: 'PWA_GET_STATUS' }) }
  private onOnlineChange = (): void => { this.publish({ online: navigator.onLine }); if (navigator.onLine) this.askStatus() }
  private onInstallAvailable = (event: Event): void => { event.preventDefault(); this.installEvent = event as InstallEvent; this.publish({ installation: 'available' }) }
  private onInstalled = (): void => { this.installEvent = undefined; this.publish({ installation: 'installed' }) }
  private onControllerChange = (): void => {
    if (this.hadController && this.state.applying) { this.beforeReload(); window.location.reload(); return }
    this.hadController = navigator.serviceWorker.controller !== null
    this.publish({ applying: false, updateAvailable: false })
    this.askStatus()
  }
  private onMessage = (event: MessageEvent): void => {
    const source = event.source as ServiceWorker | null
    if (!source?.scriptURL || new URL(source.scriptURL).origin !== window.location.origin || new URL(source.scriptURL).pathname !== `${this.base}sw.js`) return
    const data = event.data
    if (data?.type === 'PWA_CAN_UPDATE') {
      const safe = this.canApplyUpdate()
      if (safe) this.publish({ applying: true, updateBlocked: false })
      event.ports[0]?.postMessage({ safe })
    } else if (data?.type === 'PWA_UPDATE_BLOCKED') this.publish({ applying: false, updateBlocked: true })
    else if (data?.type === 'PWA_DOWNLOADING') this.publish({ status: 'downloading', completed: data.completed, total: data.total })
    else if (data?.type === 'PWA_DOWNLOAD_FAILED') this.publish({ status: 'error' })
    else if (data?.type === 'PWA_DOWNLOADED') { this.askStatus(); this.publish({ updateAvailable: this.registration?.waiting !== null && this.registration?.waiting !== undefined }) }
    else if (data?.type === 'PWA_STATUS' && (source === navigator.serviceWorker.controller || source === this.registration?.active)) this.publish({ offlineReady: data.ready === true, status: data.ready ? 'ready' : 'incomplete', total: data.total, completed: data.ready ? data.total : this.state.completed })
  }
  private publish(patch: Partial<PwaState>): void { this.state = { ...this.state, ...patch }; this.listeners.forEach(listener => listener()) }
}
