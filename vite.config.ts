import { defineConfig, isFileLoadingAllowed, normalizePath } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pwaPlugin } from './build/pwa-plugin.ts'

const packageJson = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  base: '/learn-german-2/',
  server: {
    fs: {
      // Keep Vite's default protections and also deny Wrangler's local secret files.
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.dev.vars*'],
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  plugins: [
    {
      name: 'hide-private-files',
      configureServer(server) {
        const missing = `__missing-${crypto.randomUUID()}`
        server.middlewares.use((request, _response, next) => {
          let pathname: string
          try { pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname) } catch { next(); return }
          const hasBase = pathname.startsWith(server.config.base)
          const relative = hasBase ? pathname.slice(server.config.base.length) : pathname.replace(/^\/+/, '')
          const file = relative.startsWith('@fs/') ? relative.slice(4) : resolve(server.config.root, relative)
          // Use the ordinary missing-route fallback before Vite checks whether a private file exists.
          if (!isFileLoadingAllowed(server.config, normalizePath(file))) request.url = `${hasBase ? server.config.base : '/'}${missing}`
          next()
        })
      },
    },
    react(), tailwindcss(), pwaPlugin(packageJson.version),
  ],
})
