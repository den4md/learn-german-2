import type { Plugin, ResolvedConfig } from 'vite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

export function pwaPlugin(version: string): Plugin {
  let config: ResolvedConfig
  return {
    name: 'learn-german-offline', enforce: 'post',
    configResolved(value) { config = value },
    writeBundle(_options, bundle) {
      if (!config.base.startsWith('/') || !config.base.endsWith('/')) throw new Error('Offline builds require an absolute same-origin path base.')
      const output = resolve(config.root, config.build.outDir)
      const staticFiles = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'radix-icons-LICENSE.txt', 'vocabulary-sources.txt', 'privacy.html']
      // Read final bytes: Vite rewrites dynamic-import preload lists after
      // generateBundle. Hashing an earlier chunk object breaks offline installs.
      const files = Object.keys(bundle).filter(name => !name.endsWith('.map')).map(name => ({ path: `${config.base}${name}`, content: readFileSync(resolve(output, name)) }))
      for (const name of staticFiles) files.push({ path: `${config.base}${name}`, content: readFileSync(resolve(config.publicDir, name)) })
      if (!files.some(file => file.path === `${config.base}index.html`)) throw new Error('The offline build must include index.html')
      const assets = files.map(({ path, content }) => ({ path, sha256: createHash('sha256').update(content).digest('hex') })).sort((left, right) => left.path.localeCompare(right.path))
      const cachePrefix = `learn-german-pwa:${config.base}:`
      const cacheName = `${cachePrefix}${createHash('sha256').update(JSON.stringify(assets)).update(version).digest('hex').slice(0, 20)}`
      const settings = { version, base: config.base, cachePrefix, cacheName, assets }
      const source = readFileSync(resolve(config.root, 'scripts/service-worker.js'), 'utf8').replace('__PWA_CONFIG__', JSON.stringify(settings))
      writeFileSync(resolve(output, 'sw.js'), source)
    },
    // Production-build verification is served by the existing dev instance under
    // a dedicated worker scope. It never controls the normal development app.
    configureServer(server) {
      const prefix = `${config.base}__pwa_verify__/`
      const root = resolve(config.root, 'node_modules/.tmp/pwa-check')
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
        if (!pathname.startsWith(prefix)) { next(); return }
        let relative: string
        try { relative = decodeURIComponent(pathname.slice(prefix.length)) } catch { response.statusCode = 400; response.end(); return }
        if (relative === '__fixture.html') { response.setHeader('Content-Type', 'text/html'); response.end(readFileSync(resolve(config.root, 'scripts/verify-pwa.html'))); return }
        const path = resolve(root, relative || 'index.html')
        if (!path.startsWith(`${root}${sep}`)) { response.statusCode = 403; response.end(); return }
        if (existsSync(resolve(root, '.network-offline')) && relative !== 'sw.js') { response.statusCode = 503; response.end('Verification origin unavailable'); return }
        if (!existsSync(path) || !statSync(path).isFile()) { response.statusCode = 404; response.end(); return }
        const extension = path.slice(path.lastIndexOf('.'))
        response.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain' } as Record<string,string>)[extension] ?? 'application/octet-stream')
        response.setHeader('Cache-Control', 'no-store')
        response.end(readFileSync(path))
      })
    },
  }
}
