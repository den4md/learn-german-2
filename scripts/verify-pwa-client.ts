import assert from 'node:assert/strict'
import { PwaCoordinator } from '../src/app/pwa'

const previousWindow = globalThis.window
const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
const browser = new EventTarget() as EventTarget & { isSecureContext: boolean; location: { origin: string; reload(): void }; matchMedia(): { matches: boolean } }
let reloads = 0, installs = 0, requests = 0
const order: string[] = [], sent: unknown[] = []
const worker = { scriptURL: 'https://example.test/app/sw.js', postMessage: (value: unknown) => sent.push(value) }
const registration = Object.assign(new EventTarget(), { active: worker, installing: null, waiting: worker, update: async () => {} })
const serviceWorker = Object.assign(new EventTarget(), { controller: worker as typeof worker | null, register: async () => { requests++; return registration } })
Object.assign(browser, { isSecureContext: true, location: { origin: 'https://example.test', reload: () => { reloads++; order.push('reload') } }, matchMedia: () => ({ matches: false }) })
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker, onLine: true } })
globalThis.window = browser as unknown as Window & typeof globalThis
const message = (data: unknown, source = worker, ports: unknown[] = []) => {
  const event = Object.assign(new Event('message'), { data, source, ports })
  serviceWorker.dispatchEvent(event)
}
try {
  const pwa = new PwaCoordinator()
  pwa.connect('/app/', false); assert.equal(requests, 0, 'Development must not register a production worker')
  const disconnect = pwa.connect('/app/', true)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(requests, 1)
  pwa.canApplyUpdate = () => false
  pwa.applyUpdate(); assert.equal(pwa.snapshot().updateBlocked, true)
  assert(!sent.some(value => (value as { type: string }).type === 'PWA_APPLY_UPDATE'))
  let answer: { safe: boolean } | undefined
  message({ type: 'PWA_CAN_UPDATE' }, worker, [{ postMessage: (value: typeof answer) => { answer = value } }]); assert.equal(answer!.safe, false)
  pwa.canApplyUpdate = () => true
  pwa.applyUpdate(); assert(sent.some(value => (value as { type: string }).type === 'PWA_APPLY_UPDATE'))
  message({ type: 'PWA_CAN_UPDATE' }, worker, [{ postMessage: (value: typeof answer) => { answer = value } }]); assert.equal(answer!.safe, true); assert.equal(pwa.snapshot().applying, true)
  message({ type: 'PWA_UPDATE_BLOCKED' }); assert.equal(pwa.snapshot().applying, false)
  message({ type: 'PWA_CAN_UPDATE' }, worker, [{ postMessage: () => {} }])
  pwa.beforeReload = () => order.push('unlock')
  serviceWorker.dispatchEvent(new Event('controllerchange')); assert.deepEqual(order, ['unlock','reload']); assert.equal(reloads, 1)
  const install = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { installs++; return { outcome: 'accepted' } } })
  browser.dispatchEvent(install); assert.equal(pwa.snapshot().installation, 'available')
  await pwa.install(); await pwa.install(); assert.equal(installs, 1, 'A browser installation event is single use')
  disconnect()
  serviceWorker.controller = null
  const initial = new PwaCoordinator(), stop = initial.connect('/app/', true)
  await new Promise(resolve => setTimeout(resolve, 0))
  serviceWorker.controller = worker; serviceWorker.dispatchEvent(new Event('controllerchange')); assert.equal(reloads, 1, 'First offline installation does not reload or interrupt work')
  stop()
} finally {
  if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window'); else globalThis.window = previousWindow
  if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor); else Reflect.deleteProperty(globalThis, 'navigator')
}
console.log('PASS: production-only registration, busy/idle update acknowledgements, blocked-update unlock, clearing reload lock before reload, single-use browser installation and noninterrupting first activation')
