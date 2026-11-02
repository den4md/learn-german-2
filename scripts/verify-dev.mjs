import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

for (const args of [
  ['--worker-port=8787'],
  ['--with-worker', '--worker-port=0'],
  ['--with-worker', '--worker-port=65536'],
  ['--with-worker', '--worker-port=abc'],
  ['--with-worker', '--worker-port=8787', '--worker-port=8788'],
]) {
  const result = spawnSync(process.execPath, ['scripts/dev.mjs', ...args], { encoding: 'utf8' })
  assert.equal(result.status, 1, `Expected an error for ${args.join(' ')}`)
  assert.match(result.stderr, /worker.port|Worker port/i)
}
console.log('PASS: invalid Worker port arguments are rejected')
