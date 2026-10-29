import { createEmptyDataDocument, normalizeDataDocument } from '../domain/data-document'
import type { DataDocument } from '../domain/data-document'
import type { DataDocumentStore } from '../storage/data-document-store'
import { CloudSyncError } from '../storage/cloud-copy-store'
import type { CloudCopy, CloudCopyStore } from '../storage/cloud-copy-store'

export interface SyncState {
  status: 'disconnected' | 'checking' | 'choice' | 'ready' | 'saving' | 'conflict' | 'error'
  connected: boolean
  replacing: boolean
  error?: CloudSyncError['code']
  lastSyncedAt?: string
  localUpdatedAt?: string
  cloudUpdatedAt?: string
}

function contents(document: DataDocument): string { return JSON.stringify(normalizeDataDocument(document).learningData) }
function meaningful(document: DataDocument): boolean { return contents(document) !== contents(createEmptyDataDocument(document.documentId, document.updatedAt)) }

// Storage, authentication and the view are separate ports. Local transactions never wait for Google.
export class LocalFirstSync implements DataDocumentStore {
  private state: SyncState = { status: 'disconnected', connected: false, replacing: false }
  private listeners = new Set<() => void>()
  private cloud: CloudCopyStore | undefined
  private observed: CloudCopy | undefined
  private current: DataDocument | undefined
  private dirty = false
  private generation = 0
  private localQueue = Promise.resolve()
  private operation = Promise.resolve()
  private timer: ReturnType<typeof setTimeout> | undefined
  private localSaveCount = 0
  private localSaveFailed = false
  onReplacement: ((document: DataDocument) => void) | undefined

  private readonly local: DataDocumentStore
  constructor(local: DataDocumentStore) { this.local = local }
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  snapshot = (): SyncState => this.state
  get hasPendingLocalSaves(): boolean { return this.localSaveCount > 0 }
  get hasFailedLocalSave(): boolean { return this.localSaveFailed }

  async load(): Promise<DataDocument | undefined> { this.current = await this.local.load(); return this.current }

  save(document: DataDocument): Promise<void> {
    const copy = normalizeDataDocument(document)
    this.localSaveCount++
    const saved = this.localQueue.then(async () => { await this.local.save(copy); this.current = copy; this.localSaveFailed = false; this.dirty = true; this.schedule() }).catch((error) => { this.localSaveFailed = true; throw error }).finally(() => { this.localSaveCount-- })
    this.localQueue = saved.catch(() => {})
    return saved
  }

  async connect(cloud: CloudCopyStore): Promise<void> {
    this.disconnect()
    this.cloud = cloud
    await this.exclusive(async () => {
      this.publish({ status: 'checking', connected: true })
      await this.localQueue
      this.assertConnected(cloud)
      const remote = await cloud.read()
      this.assertConnected(cloud)
      this.observed = remote
      if (!this.current) throw new CloudSyncError('document')
      if (remote && contents(remote.document) !== contents(this.current) && meaningful(remote.document) && meaningful(this.current)) {
        this.publish({ status: 'choice', localUpdatedAt: this.current.updatedAt, cloudUpdatedAt: remote.document.updatedAt })
      } else if (remote && meaningful(remote.document) && !meaningful(this.current)) {
        // Still offer a directional choice: a changed local document must never be replaced silently.
        this.publish({ status: 'choice', localUpdatedAt: this.current.updatedAt, cloudUpdatedAt: remote.document.updatedAt })
      } else if (!remote || contents(remote.document) !== contents(this.current)) {
        this.dirty = true
        await this.upload(cloud)
      } else { this.dirty = false; this.publish({ status: 'ready', lastSyncedAt: new Date().toISOString() }) }
    })
  }

  disconnect(): void {
    this.generation++
    this.cloud?.disconnect?.()
    this.cloud = undefined; this.observed = undefined
    if (this.timer) clearTimeout(this.timer)
    this.publish({ status: 'disconnected', connected: false, replacing: false, error: undefined, lastSyncedAt: undefined })
  }

  check = async (): Promise<void> => {
    if (!this.cloud || ['choice', 'conflict'].includes(this.state.status)) return
    await this.exclusive(async () => {
      // A prior queued check may just have discovered a conflict. Never let the
      // next timer/focus event turn its newly observed revision into permission.
      if (!this.cloud || ['choice', 'conflict'].includes(this.state.status)) return
      const cloud = this.cloud!
      await this.localQueue
      this.assertConnected(cloud)
      this.publish({ status: 'checking', error: undefined })
      const remote = await cloud.read()
      this.assertConnected(cloud)
      if (remote?.revision !== this.observed?.revision) {
        this.observed = remote
        if (remote && this.current && contents(remote.document) === contents(this.current)) { this.dirty = false; this.publish({ status: 'ready' }); return }
        this.publish({ status: 'conflict', localUpdatedAt: this.current?.updatedAt, cloudUpdatedAt: remote?.document.updatedAt })
        return
      }
      if (this.dirty) await this.upload(cloud)
      else this.publish({ status: 'ready' })
    })
  }

  replaceCloud = async (): Promise<void> => {
    await this.exclusive(async () => {
      if (!this.cloud) return
      const cloud = this.cloud
      await this.localQueue
      this.assertConnected(cloud)
      this.publish({ status: 'saving', error: undefined })
      await cloud.read() // Resolve the current file, including deletion on another device.
      this.assertConnected(cloud)
      this.dirty = true
      await this.upload(cloud)
    })
  }

  replaceLocal = async (): Promise<void> => {
    await this.exclusive(async () => {
      if (!this.cloud) return
      const cloud = this.cloud
      this.publish({ status: 'checking', replacing: true, error: undefined })
      await this.localQueue
      this.assertConnected(cloud)
      const remote = await cloud.read()
      this.assertConnected(cloud)
      if (!remote) { this.publish({ status: 'conflict' }); return }
      await this.local.save(remote.document)
      this.current = remote.document; this.observed = remote; this.dirty = false
      this.onReplacement?.(remote.document)
      this.publish({ status: 'ready', lastSyncedAt: new Date().toISOString() })
    })
  }

  clearBoth = async (empty: DataDocument): Promise<void> => {
    await this.exclusive(async () => {
      if (!this.cloud) throw new CloudSyncError('access')
      const cloud = this.cloud
      this.publish({ status: 'saving', replacing: true, error: undefined })
      await this.save(empty)
      this.onReplacement?.(empty)
      this.assertConnected(cloud)
      await cloud.read()
      this.assertConnected(cloud)
      await this.upload(cloud)
    })
  }

  private async upload(cloud: CloudCopyStore): Promise<void> {
    if (!this.current) throw new CloudSyncError('document')
    const document = this.current
    this.publish({ status: 'saving' })
    const uploaded = await cloud.write(document)
    this.assertConnected(cloud)
    this.observed = uploaded
    this.dirty = this.current !== document
    this.publish({ status: 'ready', lastSyncedAt: new Date().toISOString() })
    if (this.dirty) this.schedule()
  }

  private schedule(): void {
    if (!this.cloud) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => { void this.check() }, 500)
  }

  private assertConnected(cloud: CloudCopyStore): void { if (this.cloud !== cloud) throw new CloudSyncError('access') }

  private exclusive(action: () => Promise<void>): Promise<void> {
    const generation = this.generation
    const run = this.operation.then(async () => {
      if (generation !== this.generation) return
      try { await action() } catch (error) {
        if (generation === this.generation) {
          const code = error instanceof CloudSyncError ? error.code : 'network'
          if (['access', 'expired', 'unauthenticated'].includes(code)) {
            this.cloud?.disconnect?.()
            this.cloud = undefined; this.observed = undefined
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
