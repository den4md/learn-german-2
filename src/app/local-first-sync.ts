import { createEmptyDataDocument, normalizeDataDocument } from '../domain/data-document'
import type { DataDocument } from '../domain/data-document'
import type { DataDocumentStore } from '../storage/data-document-store'
import { CloudSyncError } from '../storage/cloud-copy-store'
import type { CloudCopy, CloudCopyStore } from '../storage/cloud-copy-store'
import { BrowserSyncState } from '../storage/browser-sync-state'
import type { SyncCheckpoint } from '../storage/browser-sync-state'

export interface SyncState {
  status: 'disconnected' | 'checking' | 'choice' | 'ready' | 'saving' | 'conflict' | 'error' | 'deferred'
  connected: boolean
  replacing: boolean
  localChangedElsewhere?: boolean
  needsChoice?: boolean
  replacementChanged?: boolean
  postponedUntil?: number
  error?: CloudSyncError['code']
  lastSyncedAt?: string
  localUpdatedAt?: string
  cloudUpdatedAt?: string
}
export interface ReplacementConfirmation { generation: number; local: string; cloudRevision?: string; localUpdatedAt?: string; cloudUpdatedAt?: string }
export const syncPostponeMinutes = [10, 30, 60, 480, 1440] as const
function contents(document: DataDocument): string { return JSON.stringify(normalizeDataDocument(document).learningData) }
function meaningful(document: DataDocument): boolean { return contents(document) !== contents(createEmptyDataDocument(document.documentId, document.updatedAt)) }
async function fingerprint(document: DataDocument): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(contents(document)))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// Storage, authentication and the view are separate ports. Local transactions never wait for Google.
export class LocalFirstSync implements DataDocumentStore {
  private state: SyncState = { status: 'disconnected', connected: false, replacing: false }
  private listeners = new Set<() => void>()
  private cloud: CloudCopyStore | undefined
  private current: DataDocument | undefined
  private generation = 0
  private localQueue = Promise.resolve()
  private operation = Promise.resolve()
  private timer: ReturnType<typeof setTimeout> | undefined
  private localSaveCount = 0
  private localSaveFailed = false
  private localChangedElsewhere = false
  private checkpoint: SyncCheckpoint | undefined
  private reminderCloudId: string | undefined
  onReplacement: ((document: DataDocument) => void) | undefined
  canReplaceLocal: () => boolean = () => true
  private readonly local: DataDocumentStore
  readonly browserState: BrowserSyncState
  constructor(local: DataDocumentStore, browserState = new BrowserSyncState()) { this.local = local; this.browserState = browserState; this.checkpoint = browserState.checkpoint() }
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  snapshot = (): SyncState => this.state
  get hasPendingLocalSaves(): boolean { return this.localSaveCount > 0 }
  get hasFailedLocalSave(): boolean { return this.localSaveFailed }
  async load(): Promise<DataDocument | undefined> { this.current = await this.local.load(); this.localChangedElsewhere = false; return this.current }

  save(document: DataDocument): Promise<void> {
    if (this.localChangedElsewhere) return Promise.reject(new CloudSyncError('localChanged'))
    const copy = normalizeDataDocument(document)
    this.localSaveCount++
    const saved = this.localQueue.then(async () => {
      if (this.localChangedElsewhere) throw new CloudSyncError('localChanged')
      if (this.local.saveIfUnchanged) {
        if (!await this.local.saveIfUnchanged(this.current, copy)) this.rejectStaleLocalCopy()
      } else {
        // Stores without atomic writes are used by the in-memory fixtures.
        const stored = await this.local.load()
        if (JSON.stringify(stored && normalizeDataDocument(stored)) !== JSON.stringify(this.current && normalizeDataDocument(this.current))) this.rejectStaleLocalCopy()
        await this.local.save(copy)
      }
      this.current = copy; this.localSaveFailed = false
      this.publish({ localUpdatedAt: copy.updatedAt }); this.schedule()
    }).catch((error) => { this.localSaveFailed = true; throw error }).finally(() => { this.localSaveCount-- })
    this.localQueue = saved.catch(() => {})
    return saved
  }

  async connect(cloud: CloudCopyStore): Promise<void> {
    this.disconnect(false)
    this.cloud = cloud
    await this.exclusive(async () => {
      this.publish({ status: 'checking', connected: true, needsChoice: false, error: undefined, postponedUntil: this.browserState.postponedUntil(), lastSyncedAt: this.checkpoint?.syncedAt })
      await this.localQueue
      this.assertConnected(cloud)
      const remote = await cloud.read()
      this.assertConnected(cloud)
      await this.synchronize(cloud, remote, true)
    })
  }

  disconnect(clearReminder = true): void {
    this.generation++
    this.cloud?.disconnect?.(); this.cloud = undefined
    if (this.timer) clearTimeout(this.timer)
    if (clearReminder) this.browserState.postpone()
    this.publish({ status: 'disconnected', connected: false, replacing: false, needsChoice: false, error: undefined, lastSyncedAt: undefined, postponedUntil: this.browserState.postponedUntil(), replacementChanged: false })
  }
  postpone = (minutes: number): void => {
    if (!syncPostponeMinutes.includes(minutes as typeof syncPostponeMinutes[number]) || !this.state.needsChoice) return
    this.browserState.postpone(Date.now() + minutes * 60000, this.reminderCloudId); this.refreshPostponement()
  }
  refreshPostponement = (): void => { this.publish({ postponedUntil: this.browserState.postponedUntil(this.reminderCloudId) }) }
  forgetSyncBase(): void { this.checkpoint = undefined; this.browserState.clearCheckpoint() }

  check = async (): Promise<void> => {
    if (!this.cloud || this.state.needsChoice || this.localChangedElsewhere) return
    await this.exclusive(async () => {
      // Queued focus/poll calls cannot turn a newly found conflict into permission.
      if (!this.cloud || this.state.needsChoice) return
      const cloud = this.cloud
      await this.localQueue
      this.assertConnected(cloud)
      this.publish({ status: 'checking', error: undefined })
      const remote = await cloud.read()
      this.assertConnected(cloud)
      await this.synchronize(cloud, remote)
    })
  }

  prepareReplacement = async (): Promise<ReplacementConfirmation | undefined> => {
    let confirmation: ReplacementConfirmation | undefined
    await this.exclusive(async () => {
      if (!this.cloud) return
      const cloud = this.cloud
      const remote = await cloud.read()
      await this.localQueue
      this.assertConnected(cloud)
      await this.verifyLocalCopy()
      this.assertConnected(cloud)
      if (this.localSaveFailed) throw new CloudSyncError('local')
      if (!this.current) return
      if (!remote && this.checkpoint) this.offerChoice(remote)
      this.publish({ ...(this.state.needsChoice ? { status: this.state.status === 'choice' ? 'choice' : 'conflict', error: undefined } : {}), localUpdatedAt: this.current.updatedAt, cloudUpdatedAt: remote?.document.updatedAt, replacementChanged: false })
      confirmation = { generation: this.generation, local: JSON.stringify(this.current), cloudRevision: remote?.revision, localUpdatedAt: this.current.updatedAt, cloudUpdatedAt: remote?.document.updatedAt }
    })
    return confirmation
  }

  replaceCloud = async (confirmation: ReplacementConfirmation): Promise<void> => {
    await this.exclusive(async () => {
      if (!this.cloud) return
      const cloud = this.cloud
      this.publish({ status: 'saving', replacing: true, error: undefined })
      const remote = await cloud.read()
      await this.localQueue
      this.assertConnected(cloud)
      await this.verifyLocalCopy()
      this.assertConnected(cloud)
      if (this.matchesConfirmation(confirmation, remote)) await this.upload(cloud)
    })
  }

  replaceLocal = async (confirmation: ReplacementConfirmation): Promise<void> => {
    await this.exclusive(async () => {
      if (!this.cloud) return
      const cloud = this.cloud
      this.publish({ status: 'checking', replacing: true, error: undefined })
      const remote = await cloud.read()
      await this.localQueue
      this.assertConnected(cloud)
      await this.verifyLocalCopy()
      this.assertConnected(cloud)
      if (!this.matchesConfirmation(confirmation, remote)) return
      if (!remote) { this.offerChoice(remote); return }
      await this.download(cloud, remote)
    })
  }

  clearBoth = async (empty: DataDocument): Promise<void> => {
    await this.exclusive(async () => {
      if (!this.cloud) throw new CloudSyncError('access')
      const cloud = this.cloud
      this.publish({ status: 'saving', replacing: true, error: undefined })
      await this.save(empty)
      this.assertConnected(cloud)
      this.onReplacement?.(empty)
      await cloud.read()
      this.assertConnected(cloud)
      await this.upload(cloud)
    })
  }

  private async synchronize(cloud: CloudCopyStore, remote: CloudCopy | undefined, connecting = false): Promise<void> {
    await this.localQueue
    this.assertConnected(cloud)
    await this.verifyLocalCopy()
    this.assertConnected(cloud)
    if (this.localSaveFailed) throw new CloudSyncError('local')
    if (!this.current) throw new CloudSyncError('document')
    const document = this.current
    // Another tab's newer checkpoint is not the base of this tab's in-memory copy.
    const checkpoint = this.checkpoint
    if (!remote) {
      if (checkpoint) this.offerChoice(remote)
      else await this.upload(cloud)
      return
    }
    if (contents(document) === contents(remote.document)) { await this.remember(cloud, remote, document); return }
    const [localHash, cloudHash] = await Promise.all([fingerprint(document), fingerprint(remote.document)])
    this.assertConnected(cloud)
    if (document !== this.current || this.hasPendingLocalSaves) { await this.synchronize(cloud, remote, connecting); return }
    const hasBase = checkpoint?.documentId === document.documentId && checkpoint.cloudId === (remote.id ?? remote.document.documentId)
    if (((!checkpoint || checkpoint.documentId !== document.documentId) && !meaningful(document)) || (hasBase && localHash === checkpoint.fingerprint)) {
      if (!this.canReplaceLocal()) { this.publish({ status: 'deferred', needsChoice: false }); return }
      await this.download(cloud, remote)
    } else if (hasBase && cloudHash === checkpoint.fingerprint) await this.upload(cloud)
    else this.offerChoice(remote, connecting ? 'choice' : 'conflict')
  }

  private offerChoice(remote: CloudCopy | undefined, status: 'choice' | 'conflict' = 'conflict'): void {
    this.reminderCloudId = remote?.id ?? remote?.document.documentId ?? this.checkpoint?.cloudId
    this.publish({ status, needsChoice: true, localUpdatedAt: this.current?.updatedAt, cloudUpdatedAt: remote?.document.updatedAt, postponedUntil: this.browserState.postponedUntil(this.reminderCloudId) })
  }
  private matchesConfirmation(confirmation: ReplacementConfirmation, remote: CloudCopy | undefined): boolean {
    if (!confirmation || confirmation.generation !== this.generation || confirmation.local !== JSON.stringify(this.current) || confirmation.cloudRevision !== remote?.revision) {
      this.offerChoice(remote); this.publish({ replacementChanged: true }); return false
    }
    if (this.localSaveFailed) throw new CloudSyncError('local')
    return true
  }

  private async download(cloud: CloudCopyStore, remote: CloudCopy): Promise<void> {
    this.publish({ status: 'checking', replacing: true })
    const expected = this.current!
    // Join the edit queue so a local transaction cannot overtake replacement.
    const saved = this.localQueue.then(async () => {
      this.assertConnected(cloud)
      if (this.local.saveIfUnchanged) {
        if (!await this.local.saveIfUnchanged(expected, remote.document)) this.rejectStaleLocalCopy()
      } else await this.local.save(remote.document)
      this.current = remote.document
    })
    this.localQueue = saved.catch(() => {})
    try { await saved } catch (error) { throw error instanceof CloudSyncError ? error : new CloudSyncError('local') }
    await this.localQueue
    this.assertConnected(cloud)
    if (this.localSaveFailed) throw new CloudSyncError('local')
    this.onReplacement?.(this.current!)
    if (this.current !== remote.document) { this.offerChoice(remote); return }
    await this.remember(cloud, remote, remote.document)
  }
  private async verifyLocalCopy(): Promise<void> {
    if (this.localChangedElsewhere) throw new CloudSyncError('localChanged')
    const current = this.current
    let stored: DataDocument | undefined
    try { stored = await this.local.load() } catch { throw new CloudSyncError('local') }
    await this.localQueue
    if (current !== this.current) { await this.verifyLocalCopy(); return }
    if (JSON.stringify(stored && normalizeDataDocument(stored)) !== JSON.stringify(current && normalizeDataDocument(current))) this.rejectStaleLocalCopy()
  }
  private rejectStaleLocalCopy(): never {
    this.localChangedElsewhere = true
    if (this.timer) clearTimeout(this.timer)
    this.publish({ status: 'error', error: 'localChanged', localChangedElsewhere: true, needsChoice: false })
    throw new CloudSyncError('localChanged')
  }
  private async upload(cloud: CloudCopyStore): Promise<void> {
    this.assertConnected(cloud)
    if (this.localSaveFailed) throw new CloudSyncError('local')
    if (!this.current) throw new CloudSyncError('document')
    const document = this.current
    this.publish({ status: 'saving' })
    const uploaded = await cloud.write(document)
    this.assertConnected(cloud)
    await this.remember(cloud, uploaded, document)
    if (this.current !== document) this.schedule()
  }
  private async remember(cloud: CloudCopyStore, remote: CloudCopy, document: DataDocument): Promise<void> {
    const hash = await fingerprint(document)
    this.assertConnected(cloud)
    const syncedAt = new Date().toISOString()
    this.checkpoint = { documentId: document.documentId, cloudId: remote.id ?? remote.document.documentId, fingerprint: hash, syncedAt }
    this.browserState.saveCheckpoint(this.checkpoint)
    this.browserState.postpone()
    this.publish({ status: this.localSaveFailed ? 'error' : 'ready', needsChoice: false, replacementChanged: false, postponedUntil: undefined, lastSyncedAt: syncedAt, localUpdatedAt: this.current?.updatedAt, cloudUpdatedAt: remote.document.updatedAt, error: this.localSaveFailed ? 'local' : undefined })
  }
  private schedule(): void {
    if (!this.cloud || this.localChangedElsewhere) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => { void this.check() }, 500)
  }
  private assertConnected(cloud: CloudCopyStore): void {
    if (this.localChangedElsewhere) throw new CloudSyncError('localChanged')
    if (this.cloud !== cloud) throw new CloudSyncError('access')
  }

  private exclusive(action: () => Promise<void>): Promise<void> {
    const generation = this.generation
    const run = this.operation.then(async () => {
      if (generation !== this.generation || this.localChangedElsewhere) return
      try { await action() } catch (error) {
        if (generation === this.generation) {
          const code = error instanceof CloudSyncError ? error.code : this.localSaveFailed ? 'local' : 'network'
          if (['access', 'expired', 'unauthenticated'].includes(code)) {
            this.cloud?.disconnect?.(); this.cloud = undefined
            if (this.timer) clearTimeout(this.timer)
            this.publish({ connected: false })
          }
          this.publish({ status: 'error', error: code })
        }
      } finally { if (generation === this.generation && this.state.replacing) this.publish({ replacing: false }) }
    })
    this.operation = run.catch(() => {})
    return run
  }
  private publish(patch: Partial<SyncState>): void { this.state = { ...this.state, ...patch }; this.listeners.forEach((listener) => listener()) }
}
