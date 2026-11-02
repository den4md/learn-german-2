# Optional Google token broker

One Cloudflare Worker, no database and no runtime dependencies. The website stays on GitHub Pages. The Worker only exchanges Google authorization codes and renews access tokens; the browser still reads and writes Learning data directly in Drive.

The public endpoint for this deployment is `https://learn-german-auth.denisstarr.workers.dev`. Use Workers Free and the included workers.dev address; no purchased domain is needed. Free currently includes 100,000 requests/day and 10 ms CPU/request, excluding time waiting for Google. Exhausting the daily quota returns an error, and the app falls back to user-driven Connect. Do not upgrade the Workers plan for this service.

## First deployment

1. Deploy `worker/wrangler.jsonc` through the Cloudflare MCP or `pnpm dlx wrangler@4.156.0 deploy --config worker/wrangler.jsonc` after authenticating Wrangler. The MCP and Wrangler use separate credentials.
2. In Cloudflare, open the `learn-german-auth` Worker, Settings, Variables and Secrets. Add `GOOGLE_CLIENT_SECRET` as **Secret**, using the secret belonging to `GOOGLE_CLIENT_ID`. Add `CONNECTION_KEY` as **Secret**, a base64-encoded, cryptographically random 32-byte key. Initial setup through Codex generates the connection key directly in Cloudflare; do not replace it when adding the Google secret. Never put either secret in a `VITE_` variable or GitHub source.
3. Keep the Google OAuth client's authorized JavaScript origins registered for the website and development origins listed in `wrangler.jsonc`. GIS popup code exchange uses the calling page's origin as `redirect_uri`; there is no Worker callback URL to register.
4. Set `VITE_GOOGLE_TOKEN_BROKER_URL=https://learn-german-auth.denisstarr.workers.dev` in `.env.local` and in GitHub Actions **Repository variables**, alongside `VITE_GOOGLE_CLIENT_ID`. Restart Vite/rebuild Pages. Leave the broker URL empty to use the original short-lived Google connection.
5. In Settings, Connect Google again to obtain a renewable connection. Existing short-lived sessions work until expiry but do not gain refresh permission automatically. Test reload and renewal with a real account before relying on it.

For local development, put `GOOGLE_CLIENT_SECRET` and `CONNECTION_KEY` in `worker/.dev.vars`, run `pnpm --dir worker install` once, and start both servers with `pnpm dev --with-worker`. The Worker uses port 8787 by default; use `pnpm dev --with-worker --worker-port=8788` to choose another. The command points Vite at the local Worker for that run without changing `.env.local`; the Google client ID must still be configured there. Both `.dev.vars` and Wrangler's state are ignored. Generate a development key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Keep the key between runs so existing connections remain usable. Do not copy secrets into tracked files. After changing the broker URL, connect Google again. Stop both servers with Ctrl+C.

## Automatic deployment

`.github/workflows/deploy-google-token-broker.yml` runs the Worker's self-check and deploys changes under `worker/` on `master`. It can also be started manually. In GitHub Actions **Repository secrets**, add:

- `CLOUDFLARE_ACCOUNT_ID`: `1572d74350d32cc22fdec21463e02ff9`.
- `CLOUDFLARE_API_TOKEN`: create an account-scoped Cloudflare API token using the documented **Edit Cloudflare Workers** template, limited to this account. The Codex MCP authorization is separate and cannot authenticate GitHub Actions. Never paste the token into chat.

Keep the Google secret and connection key in Cloudflare only. Normal code deployments preserve existing secrets. The frontend URL variable takes effect only after a Pages build. No workflow subscribes to a paid plan.

## Connection and failure behavior

- `GET /health` is for manual diagnostics only; the app never calls it. Each Connect tries a GIS code popup and `/exchange` when a broker URL is configured. If exchange fails after consent, an app dialog offers explicit temporary access for about an hour. Its confirmation starts a new Google token popup without the Worker. Cancel starts no popup, and the next ordinary Connect always tries the broker again.
- `POST /exchange` accepts a one-use GIS popup code. `POST /refresh` accepts an opaque credential. Both require an exact allowed Origin, JSON, and `X-Requested-With: XmlHttpRequest`; requests are bounded to 16 KiB. No cookies are used.
- The AES-GCM credential contains a refresh token and fixed expiry 30 days after Connect. Authentication binds it to the website origin and OAuth client. Renewal may rotate the encrypted token but never extends expiry. Google may reject it earlier; testing-mode Google OAuth apps can issue refresh tokens that expire after seven days. If Google supplies no refresh token, reconnect through Google's permission controls rather than reusing a credential from a possibly different account.
- Short-lived access is stored in tab session storage; the encrypted connection is in local storage and is a bearer credential accessible to JavaScript. A stolen credential can be used until expiry or Google revocation. The Worker intentionally has no per-device session store. Disconnect deletes the browser's stored credential; other open tabs may retain their in-memory tokens. Revoke Google's app permission to stop all access, or rotate `CONNECTION_KEY` to invalidate all encrypted connections.
- Local expiry renews access before a Drive request. An early Drive 401 clears rejected access and retries once after renewal. A temporary broker failure retains the credential but stops sync and asks for Connect. A permanent rejection removes the credential. A successful new manual Connect replaces the previous connection, preventing an old Google account from returning. Local saves and explicit whole-copy replacement rules are unchanged.

Do not log OAuth bodies, Google responses or credentials. The service sends them only in POST bodies and disables response caching and query-string logging.

## Checks and references

Run `pnpm check:google-sync` for the existing sync checks, Worker's self-check and `scripts/verify-google-token-broker.ts`. The checks cover OAuth exchange, encryption/tampering, origin/CSRF checks, bounded inputs, fixed expiry, rotated refresh tokens, reload, 401 renewal, outage fallback, account replacement and cancellation. Both the Worker and Pages deployment workflows run the relevant checks.

[Google code model](https://developers.google.com/identity/oauth2/web/guides/use-code-model), [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/), [Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/), [GitHub Actions deployment](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).
