import { normalizeDataDocument } from '../domain/data-document'
import type { DataDocument } from '../domain/data-document'
import type { DataDocumentStore } from './data-document-store'

const databaseName = 'learn-german'
const databaseVersion = 1
const dataDocumentStoreName = 'data-document'
const dataDocumentKey = 'current'

export class IndexedDbDataDocumentStore implements DataDocumentStore {
  private readonly databaseName: string
  constructor(name = databaseName) { this.databaseName = name }
  async load(): Promise<DataDocument | undefined> {
    const database = await this.openDatabase()

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(dataDocumentStoreName, 'readonly')
      transaction.addEventListener('complete', () => database.close())
      transaction.addEventListener('abort', () => database.close())
      const request = transaction.objectStore(dataDocumentStoreName).get(dataDocumentKey)

      request.addEventListener('success', () => {
        const dataDocument = request.result as DataDocument | undefined
        try {
          resolve(dataDocument === undefined ? undefined : normalizeDataDocument(dataDocument))
        } catch (error: unknown) {
          reject(error)
        }
      })
      request.addEventListener('error', () => reject(request.error))
    })
  }

  async save(dataDocument: DataDocument): Promise<void> {
    const database = await this.openDatabase()

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(dataDocumentStoreName, 'readwrite')
      transaction.objectStore(dataDocumentStoreName).put(normalizeDataDocument(dataDocument), dataDocumentKey)

      transaction.addEventListener('complete', () => { database.close(); resolve() })
      transaction.addEventListener('error', () => { database.close(); reject(transaction.error) })
      transaction.addEventListener('abort', () => { database.close(); reject(transaction.error) })
    })
  }

  async saveIfUnchanged(expected: DataDocument | undefined, replacement: DataDocument): Promise<boolean> {
    const database = await this.openDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(dataDocumentStoreName, 'readwrite')
      const store = transaction.objectStore(dataDocumentStoreName)
      const request = store.get(dataDocumentKey)
      let replaced = false
      request.addEventListener('success', () => {
        try {
          const stored = request.result === undefined ? undefined : normalizeDataDocument(request.result)
          if (JSON.stringify(stored) === JSON.stringify(expected === undefined ? undefined : normalizeDataDocument(expected))) {
            store.put(normalizeDataDocument(replacement), dataDocumentKey); replaced = true
          }
        } catch { transaction.abort() }
      })
      transaction.addEventListener('complete', () => { database.close(); resolve(replaced) })
      transaction.addEventListener('error', () => { database.close(); reject(transaction.error) })
      transaction.addEventListener('abort', () => { database.close(); reject(transaction.error) })
    })
  }

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.databaseName, databaseVersion)

      request.addEventListener('upgradeneeded', () => {
        if (!request.result.objectStoreNames.contains(dataDocumentStoreName)) {
          request.result.createObjectStore(dataDocumentStoreName)
        }
      })
      request.addEventListener('success', () => resolve(request.result))
      request.addEventListener('error', () => reject(request.error))
    })
  }
}
