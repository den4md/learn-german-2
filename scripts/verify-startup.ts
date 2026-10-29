import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const guard = html.match(/<script>([\s\S]*?)<\/script>/)![1]
class ScriptElement {}
class StartupError extends Event {}

function startup() {
  const window = new EventTarget()
  const dataset: { appState?: string } = {}
  runInNewContext(guard, {
    window,
    document: { documentElement: { dataset } },
    ErrorEvent: StartupError,
    HTMLScriptElement: ScriptElement,
  })
  return { window, dataset }
}

for (const event of [new StartupError('error'), new Event('unhandledrejection')]) {
  const { window, dataset } = startup()
  window.dispatchEvent(event)
  assert.equal(dataset.appState, 'error', 'Startup exceptions show the error message')
  window.dispatchEvent(new Event('app-ready'))
  assert.equal(dataset.appState, 'error', 'A startup failure is not hidden by a late mount')
}

{
  const { window, dataset } = startup()
  const failedScript = new Event('error')
  Object.defineProperty(failedScript, 'target', { value: new ScriptElement() })
  window.dispatchEvent(failedScript)
  assert.equal(dataset.appState, 'error', 'A failed module download shows the error message')
}

{
  const { window, dataset } = startup()
  window.dispatchEvent(new Event('error'))
  assert.equal(dataset.appState, undefined, 'Other resource errors do not stop startup')
  window.dispatchEvent(new Event('app-ready'))
  assert.equal(dataset.appState, 'ready', 'The first React commit dismisses the loading message')
  window.dispatchEvent(new StartupError('error'))
  window.dispatchEvent(new Event('unhandledrejection'))
  assert.equal(dataset.appState, 'ready', 'Ordinary runtime errors do not replace the interface')
  window.dispatchEvent(new Event('app-error'))
  assert.equal(dataset.appState, 'error', 'A fatal React failure shows the error message after startup')
}

console.log('PASS: startup failures, module errors, ready cleanup and fatal React errors')
