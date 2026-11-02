import { CloudSyncError } from '../storage/cloud-copy-store'

export const driveAppDataScope = 'https://www.googleapis.com/auth/drive.appdata'
interface TokenResponse { access_token?: string; expires_in?: number; scope?: string; error?: string }
interface TokenClient { requestAccessToken(options: { prompt: string }): void }
interface CodeResponse { code?: string; scope?: string; error?: string }
type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
interface BrokerResponse { access_token?: unknown; expires_in?: unknown; credential?: unknown; connection_expires_at?: unknown }
export class GoogleTokenBrokerError extends Error {}
interface GoogleIdentity {
  accounts: { oauth2: {
    initTokenClient(options: { client_id: string; scope: string; include_granted_scopes: boolean; callback(response: TokenResponse): void; error_callback(): void }): TokenClient
    initCodeClient(options: { client_id: string; scope: string; include_granted_scopes: boolean; ux_mode: 'popup'; select_account: boolean; callback(response: CodeResponse): void; error_callback(): void }): { requestCode(): void }
    hasGrantedAllScopes(response: TokenResponse, scope: string): boolean
  } }
}

export class GoogleDriveAccess {
  private identity: GoogleIdentity | undefined
  private token: string | undefined
  private expiresAt = 0
  private pending: { resolve(): void; reject(error: Error): void } | undefined
  private preparation: Promise<void> | undefined
  private generation = 0
  private refresh: Promise<string> | undefined
  private brokerRetryAt = 0
  private connection: { credential: string; expiresAt: number } | undefined
  private readonly brokerUrl: string
  private readonly connectionKey: string
  private readonly connectionStorage: BrowserStorage | undefined

  private readonly clientId: string
  private readonly sessionKey: string
  private readonly storage: BrowserStorage | undefined
  constructor(clientId: string, storage?: BrowserStorage, broker?: { url: string; storage?: BrowserStorage }) {
    this.clientId = clientId
    this.sessionKey = `learn-german:google-drive-access:${clientId}`
    try { this.storage = storage ?? window.sessionStorage } catch { /* Session storage may be unavailable; memory-only access still works. */ }
    this.brokerUrl = broker?.url.replace(/\/+$/, '') ?? ''
    this.connectionKey = `learn-german:google-drive-connection:${clientId}:${this.brokerUrl}`
    if (this.brokerUrl) {
      try { this.connectionStorage = broker?.storage ?? window.localStorage } catch { /* A connection can still last in memory. */ }
    }
  }

  restore(): boolean {
    if (this.token && Date.now() < this.expiresAt) return true
    try {
      const saved = JSON.parse(this.storage?.getItem(this.sessionKey) ?? 'null') as { token?: unknown; expiresAt?: unknown } | null
      if (saved && typeof saved.token === 'string' && saved.token && typeof saved.expiresAt === 'number' && Number.isFinite(saved.expiresAt) && Date.now() < saved.expiresAt) {
        this.token = saved.token
        this.expiresAt = saved.expiresAt
        return true
      }
    } catch { /* Invalid or inaccessible session data is discarded below. */ }
    this.clearToken()
    return this.restoreConnection()
  }

  prepare(): Promise<void> {
    if (this.preparation) return this.preparation
    this.preparation = new Promise<void>((resolve, reject) => {
      if (!this.clientId) { reject(new CloudSyncError('access')); return }
      const initialize = () => {
        const google = (window as Window & { google?: GoogleIdentity }).google
        if (!google) { reject(new CloudSyncError('access')); return }
        this.identity = google
        resolve()
      }
      if ((window as Window & { google?: GoogleIdentity }).google) { initialize(); return }
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      const timeout = window.setTimeout(() => { script.remove(); reject(new CloudSyncError('network')) }, 15000)
      script.onload = () => { window.clearTimeout(timeout); initialize() }
      script.onerror = () => { window.clearTimeout(timeout); script.remove(); reject(new CloudSyncError('network')) }
      document.head.append(script)
    }).catch((error) => { this.preparation = undefined; throw error })
    return this.preparation
  }

  // Called by Connect or the explicit temporary-access confirmation, keeping popups user-driven.
  authorize(temporary = false): Promise<boolean> {
    if (!this.identity || this.pending) return Promise.reject(new CloudSyncError('access'))
    if (this.brokerUrl && !temporary && Date.now() < this.brokerRetryAt) return Promise.reject(new CloudSyncError('rateLimited'))
    const generation = ++this.generation
    this.refresh = undefined
    return new Promise<void>((resolve, reject) => {
      const pending = { resolve, reject }
      this.pending = pending
      const google = this.identity!
      const fail = (error: Error = new CloudSyncError('access')) => { if (this.pending === pending) { this.pending = undefined; reject(error) } }
      if (this.brokerUrl && !temporary) {
        const client = google.accounts.oauth2.initCodeClient({
          client_id: this.clientId, scope: driveAppDataScope, include_granted_scopes: false, ux_mode: 'popup', select_account: true,
          callback: (response) => {
            if (this.pending !== pending || generation !== this.generation) return
            if (response.error || !response.code || !response.scope?.split(' ').includes(driveAppDataScope)) { fail(); return }
            void this.brokerRequest('/exchange', { code: response.code }).then((tokens) => {
              if (this.pending !== pending || generation !== this.generation) return
              this.saveBrokerTokens(tokens)
              this.pending = undefined
              resolve()
            }).catch((error: unknown) => {
              if (this.pending === pending) fail(new GoogleTokenBrokerError('Google token broker exchange failed', { cause: error }))
            })
          },
          error_callback: () => fail(),
        })
        client.requestCode()
        return
      }
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.clientId, scope: driveAppDataScope, include_granted_scopes: false,
        callback: (response) => {
          if (this.pending !== pending || generation !== this.generation) return
          this.pending = undefined
          if (response.error || !response.access_token || !google.accounts.oauth2.hasGrantedAllScopes(response, driveAppDataScope)) { reject(new CloudSyncError('access')); return }
          this.forgetConnection()
          this.saveToken(response.access_token, Number(response.expires_in ?? 0))
          resolve()
        },
        error_callback: () => { if (this.pending === pending) { this.pending = undefined; reject(new CloudSyncError('access')) } },
      })
      client.requestAccessToken({ prompt: 'select_account' })
    }).then(() => generation === this.generation)
  }

  accessToken = (): string => {
    if (!this.token || !Number.isFinite(this.expiresAt) || Date.now() >= this.expiresAt) {
      this.clearToken()
      throw new CloudSyncError('expired')
    }
    return this.token
  }

  getToken = async (): Promise<string> => {
    if (this.pending) throw new CloudSyncError('access')
    try { return this.accessToken() } catch { /* A broker connection may renew expired access. */ }
    if (this.refresh) return this.refresh
    if (!this.restoreConnection()) throw new CloudSyncError('expired')
    const generation = this.generation
    const credential = this.connection!.credential
    const refresh = this.brokerRequest('/refresh', { credential }).then((tokens) => {
      if (generation !== this.generation) throw new CloudSyncError('access')
      this.saveBrokerTokens(tokens)
      return this.accessToken()
    }).catch((error: unknown) => {
      if (generation === this.generation && error instanceof CloudSyncError && error.code === 'unauthenticated') this.forgetConnection()
      throw error instanceof CloudSyncError ? error : new CloudSyncError('expired')
    }).finally(() => { if (this.refresh === refresh) this.refresh = undefined })
    this.refresh = refresh
    return refresh
  }

  private restoreConnection(): boolean {
    if (!this.brokerUrl) return false
    try {
      const saved = this.connection ?? JSON.parse(this.connectionStorage?.getItem(this.connectionKey) ?? 'null') as { credential?: unknown; expiresAt?: unknown } | null
      if (saved && typeof saved.credential === 'string' && /^v1\.[A-Za-z0-9_-]+$/.test(saved.credential) && saved.credential.length <= 16000 && typeof saved.expiresAt === 'number' && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now()) {
        this.connection = { credential: saved.credential, expiresAt: saved.expiresAt }
        return true
      }
    } catch { /* Invalid browser data must not prevent local learning. */ }
    this.forgetConnection()
    return false
  }

  private async brokerRequest(path: string, body: { code: string } | { credential: string }): Promise<BrokerResponse> {
    if (Date.now() < this.brokerRetryAt) throw new CloudSyncError('rateLimited')
    let response: Response
    try {
      response = await fetch(`${this.brokerUrl}${path}`, { method: 'POST', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XmlHttpRequest' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) })
    } catch { throw new CloudSyncError('expired') }
    if (response.status === 429) {
      this.brokerRetryAt = Date.now() + 60000
      throw new CloudSyncError('rateLimited')
    }
    if (response.status === 401) throw new CloudSyncError('unauthenticated')
    if (!response.ok) throw new CloudSyncError('expired')
    return response.json() as Promise<BrokerResponse>
  }

  private saveBrokerTokens(tokens: BrokerResponse): void {
    if (typeof tokens.access_token !== 'string' || !tokens.access_token || typeof tokens.expires_in !== 'number' || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 60 || typeof tokens.credential !== 'string' || !/^v1\.[A-Za-z0-9_-]+$/.test(tokens.credential) || typeof tokens.connection_expires_at !== 'number' || !Number.isFinite(tokens.connection_expires_at) || tokens.connection_expires_at <= Date.now()) throw new CloudSyncError('access')
    this.connection = { credential: tokens.credential, expiresAt: tokens.connection_expires_at }
    try { this.connectionStorage?.setItem(this.connectionKey, JSON.stringify(this.connection)) } catch { /* Keep the connection in memory if persistent storage is blocked. */ }
    this.saveToken(tokens.access_token, tokens.expires_in)
  }

  private saveToken(token: string, expiresIn: number): void {
    this.token = token
    this.expiresAt = Date.now() + Math.max(0, expiresIn - 60) * 1000
    try { this.storage?.setItem(this.sessionKey, JSON.stringify({ token, expiresAt: this.expiresAt })) } catch { /* Keep working in memory if storage is blocked or full. */ }
  }

  private clearToken(): void {
    this.token = undefined
    this.expiresAt = 0
    try { this.storage?.removeItem(this.sessionKey) } catch { /* Browser storage can be unavailable. */ }
  }

  private forgetConnection(): void {
    this.connection = undefined
    try { this.connectionStorage?.removeItem(this.connectionKey) } catch { /* Browser storage can be unavailable. */ }
  }

  disconnect(): void {
    this.release()
    this.clearToken()
    this.forgetConnection()
  }

  rejectToken = (token: string): void => {
    // A response to an older request must not clear a newer authorization.
    if (this.token === token) this.clearToken()
  }

  // App teardown must cancel in-flight authorization without forgetting a valid tab session.
  release(): void {
    this.generation++
    this.token = undefined
    this.expiresAt = 0
    this.connection = undefined
    this.refresh = undefined
    this.pending?.reject(new CloudSyncError('access'))
    this.pending = undefined
  }
}
