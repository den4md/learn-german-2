import { normalizeDataDocument } from '../domain/data-document'
import type { DataDocument } from '../domain/data-document'
import { allCefrLevels, sessionTypes, wordStates } from '../domain/constants'
import type { SessionData } from '../domain/session'
import { CloudSyncError } from './cloud-copy-store'
import type { CloudCopy, CloudCopyStore } from './cloud-copy-store'

const fileName = 'learn-german-data.json'
const api = 'https://www.googleapis.com/drive/v3/files'
const upload = 'https://www.googleapis.com/upload/drive/v3/files'

const validId = (value: unknown): boolean => Number.isSafeInteger(value) && value !== 0
const validCount = (value: unknown): boolean => Number.isSafeInteger(value) && Number(value) >= 0
function validSession(session: SessionData): boolean {
  return !!session && typeof session.id === 'string' && Object.values(sessionTypes).includes(session.type) && !!session.settings && Array.isArray(session.settings.cefrLevels) && Array.isArray(session.settings.wordTypes) && Array.isArray(session.settings.orderingSources) && Array.isArray(session.entries) && session.entries.every((entry) => !!entry && validId(entry.vocabularyItemId) && (!entry.typedAnswer || (typeof entry.typedAnswer.input === 'string' && typeof entry.typedAnswer.expected === 'string' && ['correct', 'incorrect', 'revealed'].includes(entry.typedAnswer.verdict))))
}

export function parseCloudDataDocument(value: unknown): DataDocument {
  const record = value as Partial<DataDocument> | null
  const data = record?.learningData
  if (!record || record.schemaVersion !== 1 || typeof record.documentId !== 'string' || !record.documentId || typeof record.updatedAt !== 'string' || !Number.isFinite(Date.parse(record.updatedAt)) || !data || !data.preferences || !['en', 'de', 'ru'].includes(data.preferences.interfaceLanguage) || !Array.isArray(data.vocabularyLearningRecords) || !Array.isArray(data.userAddedVocabularyItems) || !Array.isArray(data.sessions)) throw new CloudSyncError('document')
  if (data.vocabularyLearningRecords.some((item) => !item || !validId(item.vocabularyItemId) || !Object.values(wordStates).includes(item.wordState) || !validCount(item.learningScore) || !item.learningStatistics || !Object.values(item.learningStatistics).every(validCount)) || data.userAddedVocabularyItems.some((item) => !item || !validId(item.id) || item.id >= 0 || !allCefrLevels.includes(item.level) || !Array.isArray(item.translations) || !item.translations.every((text) => typeof text === 'string')) || data.sessions.some((session) => !validSession(session)) || data.activeSession !== undefined && !validSession(data.activeSession)) throw new CloudSyncError('document')
  try { return normalizeDataDocument(record as DataDocument) } catch { throw new CloudSyncError('document') }
}

export class GoogleDriveCopyStore implements CloudCopyStore {
  private fileId: string | undefined
  private readonly abort = new AbortController()
  private readonly token: () => string | Promise<string>
  private readonly request: typeof fetch
  private readonly rejectToken: ((token: string) => void) | undefined
  constructor(token: () => string | Promise<string>, request: typeof fetch = fetch, rejectToken?: (token: string) => void) { this.token = token; this.request = request; this.rejectToken = rejectToken }

  async read(): Promise<CloudCopy | undefined> {
    const query = new URLSearchParams({ spaces: 'appDataFolder', q: `name = '${fileName}' and trashed = false`, fields: 'files(id),nextPageToken', pageSize: '2' })
    const response = await this.send(`${api}?${query}`)
    const list = await response.json() as { files?: { id: string }[]; nextPageToken?: string }
    if ((list.files?.length ?? 0) > 1 || list.nextPageToken) throw new CloudSyncError('duplicates')
    this.fileId = list.files?.[0]?.id
    if (!this.fileId) return undefined
    const content = await this.send(`${api}/${encodeURIComponent(this.fileId)}?alt=media`)
    let document: DataDocument
    try { document = parseCloudDataDocument(await content.json()) } catch { throw new CloudSyncError('document') }
    return { document, revision: `${this.fileId}:${JSON.stringify(document)}`, id: this.fileId }
  }

  async write(document: DataDocument): Promise<CloudCopy> {
    const json = JSON.stringify(parseCloudDataDocument(document))
    if (this.fileId) {
      await this.send(`${upload}/${encodeURIComponent(this.fileId)}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json })
    } else {
      const boundary = `learn_german_${crypto.randomUUID().replaceAll('-', '')}`
      const metadata = JSON.stringify({ name: fileName, parents: ['appDataFolder'], mimeType: 'application/json' })
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`
      const response = await this.send(`${upload}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body })
      this.fileId = (await response.json() as { id: string }).id
      if (!this.fileId) throw new CloudSyncError('document')
    }
    return { document, revision: `${this.fileId}:${json}`, id: this.fileId }
  }

  disconnect(): void { this.abort.abort() }

  private async send(url: string, options: RequestInit = {}): Promise<Response> {
    let token = await this.token()
    const request = this.request
    let response: Response
    for (let attempt = 0; ; attempt++) {
      if (this.abort.signal.aborted) throw new CloudSyncError('access')
      try { response = await request(url, { ...options, cache: 'no-store', headers: { ...options.headers, Authorization: `Bearer ${token}` }, signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(30000)]) }) } catch { throw new CloudSyncError('network') }
      if (response.status !== 401) break
      this.rejectToken?.(token)
      if (attempt === 1 || !this.rejectToken) throw new CloudSyncError('unauthenticated')
      const rejected = token
      try { token = await this.token() } catch (error) {
        if (error instanceof CloudSyncError && error.code === 'rateLimited') throw error
        throw new CloudSyncError('unauthenticated')
      }
      if (token === rejected) throw new CloudSyncError('unauthenticated')
    }
    if (response.status === 403) throw new CloudSyncError('forbidden')
    if (!response.ok) throw new CloudSyncError('network')
    return response
  }
}
