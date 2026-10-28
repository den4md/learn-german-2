import { CloudSyncError } from '../storage/cloud-copy-store'

export const driveAppDataScope = 'https://www.googleapis.com/auth/drive.appdata'
interface TokenResponse { access_token?: string; expires_in?: number; scope?: string; error?: string }
interface TokenClient { requestAccessToken(options: { prompt: string }): void }
interface GoogleIdentity {
  accounts: { oauth2: {
    initTokenClient(options: { client_id: string; scope: string; include_granted_scopes: boolean; callback(response: TokenResponse): void; error_callback(): void }): TokenClient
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

  private readonly clientId: string
  constructor(clientId: string) { this.clientId = clientId }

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

  // Called directly by the Connect button after prepare(), keeping the popup user-driven.
  authorize(): Promise<boolean> {
    if (!this.identity || this.pending) return Promise.reject(new CloudSyncError('access'))
    const generation = this.generation
    return new Promise<void>((resolve, reject) => {
      const pending = { resolve, reject }
      this.pending = pending
      const google = this.identity!
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.clientId, scope: driveAppDataScope, include_granted_scopes: false,
        callback: (response) => {
          if (this.pending !== pending || generation !== this.generation) return
          this.pending = undefined
          if (response.error || !response.access_token || !google.accounts.oauth2.hasGrantedAllScopes(response, driveAppDataScope)) { reject(new CloudSyncError('access')); return }
          this.token = response.access_token
          this.expiresAt = Date.now() + Math.max(0, Number(response.expires_in ?? 0) - 60) * 1000
          resolve()
        },
        error_callback: () => { if (this.pending === pending) { this.pending = undefined; reject(new CloudSyncError('access')) } },
      })
      client.requestAccessToken({ prompt: 'select_account' })
    }).then(() => generation === this.generation)
  }

  accessToken = (): string => {
    if (!this.token || Date.now() >= this.expiresAt) { this.token = undefined; throw new CloudSyncError('access') }
    return this.token
  }

  disconnect(): void {
    this.generation++
    this.token = undefined
    this.expiresAt = 0
    this.pending?.reject(new CloudSyncError('access'))
    this.pending = undefined
  }
}
