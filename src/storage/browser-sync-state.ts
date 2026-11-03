export interface SyncCheckpoint { documentId: string; cloudId: string; fingerprint: string; syncedAt: string }

// Only fingerprints and reminder times live here; Learning data stays in IndexedDB.
export class BrowserSyncState {
  private memory = new Map<string, string>()
  private readonly prefix: string
  private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined
  private storageFailed = false

  constructor(scope = '', storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
    this.prefix = `learn-german:sync:${scope}:`
    try { this.storage = storage ?? window.localStorage } catch { /* Restricted storage falls back to this tab. */ }
  }

  checkpoint(): SyncCheckpoint | undefined {
    try {
      const value = JSON.parse(this.read('checkpoint') ?? 'null')
      if (value && typeof value.documentId === 'string' && typeof value.cloudId === 'string' && typeof value.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(value.fingerprint) && typeof value.syncedAt === 'string' && Number.isFinite(Date.parse(value.syncedAt))) return value
    } catch { /* Invalid metadata requires a fresh copy choice. */ }
    return undefined
  }

  saveCheckpoint(checkpoint: SyncCheckpoint): void { this.write('checkpoint', JSON.stringify(checkpoint)) }
  clearCheckpoint(): void { this.write('checkpoint', undefined) }
  postponedUntil(cloudId?: string): number | undefined {
    try {
      const value = JSON.parse(this.read('postponed-until') ?? 'null')
      return value && typeof value.until === 'number' && Number.isFinite(value.until) && value.until > 0 && (!cloudId || !value.cloudId || value.cloudId === cloudId) ? value.until : undefined
    } catch { return undefined }
  }
  postpone(until?: number, cloudId?: string): void { this.write('postponed-until', until === undefined ? undefined : JSON.stringify({ until, cloudId })) }
  ownsKey(key: string | null): boolean { return key === null || key.startsWith(this.prefix) }

  private read(key: string): string | undefined {
    try { if (this.storage && !this.storageFailed) return this.storage.getItem(this.prefix + key) ?? undefined } catch { this.storageFailed = true }
    return this.memory.get(key)
  }

  private write(key: string, value: string | undefined): void {
    if (value === undefined) this.memory.delete(key)
    else this.memory.set(key, value)
    try {
      if (value === undefined) this.storage?.removeItem(this.prefix + key)
      else this.storage?.setItem(this.prefix + key, value)
    } catch { this.storageFailed = true }
  }
}
