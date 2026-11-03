import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const args = process.argv.slice(2)
const withWorker = args.includes('--with-worker')
const ports = args.filter(arg => arg.startsWith('--worker-port='))
if (ports.length > 1 || (ports.length && !withWorker)) {
  console.error('Use --worker-port=<port> once, together with --with-worker.')
  process.exit(1)
}
const port = ports.length ? ports[0].slice('--worker-port='.length) : '8787'
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  console.error('Worker port must be an integer between 1 and 65535.')
  process.exit(1)
}
const viteArgs = args.filter(arg => arg !== '--with-worker' && !arg.startsWith('--worker-port='))
const require = createRequire(import.meta.url)
const vite = resolve(dirname(require.resolve('vite/package.json')), 'bin/vite.js')
if (!withWorker) {
  const child = spawn(process.execPath, [vite, ...viteArgs], { stdio: 'inherit' })
  child.on('exit', code => process.exit(code ?? 1))
} else {
  const wrangler = resolve('worker/node_modules/wrangler/bin/wrangler.js')
  if (!existsSync('worker/.dev.vars') || !existsSync(wrangler)) {
    console.error('Create worker/.dev.vars and run pnpm --dir worker install before starting the local Worker.')
    process.exit(1)
  }
  const children = []
  let stopping = false
  function stop(code) {
    if (stopping) return
    stopping = true
    for (const child of children) {
      if (!child.pid) continue
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' })
      else { try { process.kill(-child.pid, 'SIGTERM') } catch { /* Already exited. */ } }
    }
    process.exit(code)
  }
  function start(file, parameters, env = process.env) {
    const child = spawn(process.execPath, [file, ...parameters], { stdio: 'inherit', env, detached: process.platform !== 'win32' })
    children.push(child)
    child.on('error', error => { console.error(error.message); stop(1) })
    child.on('exit', code => { if (!stopping) { console.error(`Development process exited (${code ?? 'signal'}).`); stop(code || 1) } })
  }
  process.on('SIGINT', () => stop(0))
  process.on('SIGTERM', () => stop(0))
  // Wrangler's interactive shortcuts enable raw terminal mode and intercept Ctrl+C.
  start(wrangler, ['dev', '--config', 'worker/wrangler.jsonc', '--ip', 'localhost', '--port', port, '--show-interactive-dev-session=false'])
  start(vite, viteArgs, { ...process.env, VITE_GOOGLE_TOKEN_BROKER_URL: `http://localhost:${port}` })
}
