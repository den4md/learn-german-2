const scope = 'https://www.googleapis.com/auth/drive.appdata'
const lifetime = 30 * 24 * 60 * 60 * 1000
const maxBody = 16384
const encoder = new TextEncoder()
// shortcut: stateless credentials cannot be revoked individually; add storage when per-device revocation is needed.

function decode(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
}

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

async function readBody(request) {
  const reader = request.body?.getReader()
  if (!reader) throw new Error('body')
  let size = 0
  const chunks = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > maxBody) { await reader.cancel(); throw new Error('body') }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  const value = JSON.parse(new TextDecoder().decode(bytes))
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('body')
  return value
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean)
    const headers = { 'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff' }
    const reply = (body, status = 200) => Response.json(body, { status, headers })
    if (!origin || !allowed.includes(origin)) return reply({ error: 'origin' }, 403)
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Content-Type, X-Requested-With'
    headers['Access-Control-Expose-Headers'] = 'Retry-After'
    const path = new URL(request.url).pathname
    if (!['/health', '/exchange', '/refresh'].includes(path)) return reply({ error: 'route' }, 404)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    try {
      const ip = request.headers.get('CF-Connecting-IP')
      if (!ip || !env.REQUEST_RATE_LIMITER || !env.EXCHANGE_RATE_LIMITER) throw new Error('configuration')
      // shortcut: counts are approximate and local to each Cloudflare location; use edge rules for pre-Worker protection.
      if (!(await env.REQUEST_RATE_LIMITER.limit({ key: ip })).success || path === '/exchange' && request.method === 'POST' && !(await env.EXCHANGE_RATE_LIMITER.limit({ key: ip })).success) {
        headers['Retry-After'] = '60'
        return reply({ error: 'rate_limited' }, 429)
      }
    } catch { return reply({ error: 'unavailable' }, 503) }
    let key
    try {
      const raw = decode(env.CONNECTION_KEY ?? '')
      if (raw.length !== 32 || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new Error('configuration')
      key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
    } catch { return reply({ error: 'unavailable' }, 503) }
    if (path === '/health' && request.method === 'GET') return reply({ ready: true })
    if (path === '/health' || request.method !== 'POST') return reply({ error: 'method' }, 405)
    if (request.headers.get('X-Requested-With') !== 'XmlHttpRequest' || request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') return reply({ error: 'request' }, 400)
    let body
    try { body = await readBody(request) } catch { return reply({ error: 'request' }, 400) }
    const aad = encoder.encode(JSON.stringify(['learn-german:v1', env.GOOGLE_CLIENT_ID, origin]))
    let connection
    const parameters = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET })
    if (path === '/exchange') {
      if (typeof body.code !== 'string' || !body.code || body.code.length > 4096) return reply({ error: 'request' }, 400)
      parameters.set('grant_type', 'authorization_code')
      parameters.set('code', body.code)
      // GIS popup codes are bound to the calling page's origin, not the Worker URL.
      parameters.set('redirect_uri', origin)
    } else {
      try {
        if (typeof body.credential !== 'string' || !/^v1\.[A-Za-z0-9_-]+$/.test(body.credential)) throw new Error('credential')
        const bytes = decode(body.credential.slice(3))
        const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: aad }, key, bytes.slice(12))
        connection = JSON.parse(new TextDecoder().decode(plaintext))
        if (!connection || typeof connection.refreshToken !== 'string' || !connection.refreshToken || !Number.isFinite(connection.expiresAt) || connection.expiresAt <= Date.now() || connection.expiresAt > Date.now() + lifetime) throw new Error('credential')
      } catch { return reply({ error: 'reconnect' }, 401) }
      parameters.set('grant_type', 'refresh_token')
      parameters.set('refresh_token', connection.refreshToken)
    }
    try {
      const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: parameters, signal: AbortSignal.timeout(15000) })
      const tokens = await response.json()
      if (!response.ok) return reply({ error: tokens.error === 'invalid_grant' ? 'reconnect' : 'unavailable' }, tokens.error === 'invalid_grant' ? 401 : 503)
      if (typeof tokens.access_token !== 'string' || !tokens.access_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 60 || tokens.token_type?.toLowerCase() !== 'bearer' || (path === '/exchange' || tokens.scope !== undefined) && !tokens.scope?.split(' ').includes(scope)) return reply({ error: 'unavailable' }, 503)
      if (!connection) {
        if (typeof tokens.refresh_token !== 'string' || !tokens.refresh_token) return reply({ error: 'reconnect' }, 401)
        connection = { refreshToken: tokens.refresh_token, expiresAt: Date.now() + lifetime }
      } else if (typeof tokens.refresh_token === 'string' && tokens.refresh_token) {
        connection.refreshToken = tokens.refresh_token
      }
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, encoder.encode(JSON.stringify(connection))))
      const bytes = new Uint8Array(iv.length + ciphertext.length)
      bytes.set(iv); bytes.set(ciphertext, iv.length)
      return reply({ access_token: tokens.access_token, expires_in: tokens.expires_in, credential: `v1.${encode(bytes)}`, connection_expires_at: connection.expiresAt })
    } catch {
      // OAuth request bodies and Google responses can contain secrets; never log them.
      return reply({ error: 'unavailable' }, 503)
    }
  },
}
