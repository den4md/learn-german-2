import type { DataDocument } from '../domain/data-document'

export interface CloudCopy { document: DataDocument; revision: string; id?: string }
export interface CloudCopyStore {
  read(): Promise<CloudCopy | undefined>
  write(document: DataDocument): Promise<CloudCopy>
  disconnect?(): void
}

export class CloudSyncError extends Error {
  readonly code: 'access' | 'expired' | 'unauthenticated' | 'forbidden' | 'network' | 'document' | 'duplicates' | 'rateLimited' | 'local' | 'localChanged'
  constructor(code: CloudSyncError['code']) { super(`Cloud sync: ${code}`); this.code = code }
}
