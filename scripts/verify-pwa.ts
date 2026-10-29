import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash, webcrypto } from 'node:crypto'
import { runInNewContext } from 'node:vm'
import { MessageChannel } from 'node:worker_threads'

const source = readFileSync('scripts/service-worker.js', 'utf8')
const origin = 'https://example.test', base = '/learn-german-2/'
const bodies = new Map([['index.html','<main>offline app</main>'],['assets/words.js','export default ["das Haus"]'],['privacy.html','<h1>Privacy policy</h1>']])
const assets = [...bodies].map(([path, body]) => ({ path: `${base}${path}`, sha256: createHash('sha256').update(body).digest('hex') }))
const cachePrefix = `learn-german-pwa:${base}:`
const stored = new Map<string, Map<string, Response>>()
const caches = {
  open: async (name: string) => { if (!stored.has(name)) stored.set(name, new Map()); const cache = stored.get(name)!; return { put: async (url: string, response: Response) => { cache.set(url, response.clone()) }, match: async (url: string) => cache.get(url)?.clone() } },
  keys: async () => [...stored.keys()], delete: async (name: string) => stored.delete(name),
}
let failing = false, corrupt = false, skipped = 0, claimed = 0, safe = false
const messages: Record<string,unknown>[] = []
const client = { url: `${origin}${base}settings`, postMessage: (message: { type: string }, ports: { postMessage(value: unknown): void; close(): void }[] = []) => { messages.push(message); if (message.type === 'PWA_CAN_UPDATE') { ports[0]!.postMessage({ safe }); ports[0]!.close() } } }
const privacyClient = { url: `${origin}${base}privacy.html?from=footer#contact`, postMessage: () => { throw new Error('Static privacy pages must not block app updates') } }
function worker(name: string) {
  const handlers = new Map<string, (event: Record<string,unknown>) => void>()
  const self = { location: { origin }, clients: { matchAll: async () => [client, privacyClient], claim: async () => { claimed++ } }, addEventListener: (name: string, callback: (event: Record<string,unknown>) => void) => handlers.set(name, callback), skipWaiting: async () => { skipped++ } }
  runInNewContext(source.replace('__PWA_CONFIG__', JSON.stringify({ base, version: name, cachePrefix, cacheName: `${cachePrefix}${name}`, assets })), { self, caches, URL, crypto: webcrypto, Uint8Array, MessageChannel, setTimeout, clearTimeout, fetch: async (url: string) => {
    if (failing) throw new Error('Offline')
    const path = String(url).slice(`${origin}${base}`.length)
    return new Response(corrupt ? 'wrong deployment bytes' : bodies.get(path), { status: bodies.has(path) ? 200 : 404 })
  } })
  return async (type: string, event: Record<string,unknown> = {}) => {
    const waits: Promise<unknown>[] = []; let response: Promise<Response> | undefined
    handlers.get(type)!({ ...event, waitUntil: (value: Promise<unknown>) => waits.push(value), respondWith: (value: Promise<Response>) => { response = value } })
    await Promise.all(waits)
    return response === undefined ? undefined : await response
  }
}
stored.set('other-app-cache', new Map())
const first = worker('one')
await first('install'); assert.equal(skipped, 0, 'Install must never force activation')
await first('activate'); assert.equal(claimed, 1)
failing = true
assert.match(await (await first('fetch', { request: { method: 'GET', mode: 'navigate', url: `${origin}${base}session/active?card=7` } }))!.text(), /offline app/)
assert.match(await (await first('fetch', { request: { method: 'GET', mode: 'navigate', url: `${origin}${base}privacy.html?from=footer` } }))!.text(), /Privacy policy/)
assert.match(await (await first('fetch', { request: { method: 'GET', mode: 'cors', url: `${origin}${base}assets/words.js` } }))!.text(), /das Haus/)
assert.equal(await first('fetch', { request: { method: 'GET', mode: 'cors', url: 'https://www.googleapis.com/drive/v3/files' } }), undefined)
const second = worker('two')
await assert.rejects(second('install'))
assert(stored.has(`${cachePrefix}one`) && !stored.has(`${cachePrefix}two`), 'Failed install preserves the complete old version')
failing = false; corrupt = true
await assert.rejects(second('install')); assert(!stored.has(`${cachePrefix}two`), 'Integrity mismatch cannot install')
corrupt = false; await second('install')
await second('message', { data: { type: 'PWA_APPLY_UPDATE' } }); assert.equal(skipped, 0); assert(messages.some(message => message.type === 'PWA_UPDATE_BLOCKED'))
safe = true; await second('message', { data: { type: 'PWA_APPLY_UPDATE' } }); assert.equal(skipped, 1)
await second('activate'); assert(!stored.has(`${cachePrefix}one`) && stored.has('other-app-cache'))
stored.get(`${cachePrefix}two`)!.delete(`${origin}${base}assets/words.js`)
await second('message', { data: { type: 'PWA_GET_STATUS' }, source: client }); assert(messages.some(message => message.type === 'PWA_STATUS' && message.ready === false), 'Eviction invalidates readiness')
await second('message', { data: { type: 'PWA_REPAIR' } }); assert(stored.get(`${cachePrefix}two`)!.has(`${origin}${base}assets/words.js`))

// Inspect the real production output, including every lazy vocabulary chunk.
const built = readFileSync('dist/sw.js','utf8')
const config = JSON.parse(built.match(/const config = (.+);/)![1]!) as { base: string; assets: { path: string; sha256: string }[] }
assert(config.assets.some(asset => asset.path === `${config.base}privacy.html`), 'Privacy policy must be available offline')
for (const file of readdirSync('dist/assets')) assert(config.assets.some(asset => asset.path === `${config.base}assets/${file}`), `Missing offline asset: ${file}`)
for (const asset of config.assets) {
  const content = readFileSync(`dist/${asset.path.slice(config.base.length)}`)
  assert.equal(createHash('sha256').update(content).digest('hex'), asset.sha256, asset.path)
}
const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'))
assert.equal(manifest.display, 'standalone'); assert(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable'))
console.log('PASS: complete/integrity-checked production precache (all vocabulary chunks), offline app/privacy navigation, static pages do not block updates, no Google caching, failed-install rollback, busy/idle client update handshake, scoped cleanup, eviction and repair')
