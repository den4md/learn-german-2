# Use local-first Google Drive sync

The app keeps learning data in a single local JSON document and lets a visitor opt into an optional Google Drive `appDataFolder` copy. It does not use a browser extension, app accounts, user profiles, data merging, app-managed cloud snapshots, or encryption of the Data document. An optional token-only backend is permitted by the 2026-10-29 decision below.

## Considered options

- Chrome extension storage, rejected because the app must work in Chrome, Firefox, and mobile browsers without an extension.
- A backend with app authentication, rejected because it adds account, server, and token-management work that the app does not need.
- Automatic merging and version snapshots, rejected in favour of clear manual replacement controls and last-write-wins behaviour.

## Consequences

Cloud sync starts with an explicit Google action. Short-lived access tokens remain in tab-scoped session storage and memory, separately from Learning data. Without a broker, expiry or a rejected token requires another user-driven Connect.

On 2026-10-29, the owner chose an optional Cloudflare Worker to exchange authorization codes and renew access tokens, superseding the previous no-backend/no-refresh-token restriction. The site stays on GitHub Pages, and Learning data still travels directly between the browser and Drive. The Worker keeps the OAuth client secret and an AES-GCM key as Cloudflare Secrets. It has no database: it encrypts the refresh token in an opaque bearer credential saved in the browser's local storage. The credential is authenticated against the calling origin and OAuth client and expires 30 days after Connect; renewal never extends that deadline. Google can reject permission earlier.

The browser renews expired access and retries a Drive 401 once with fresh access. Rejected access tokens are removed. A rejected or expired connection credential is forgotten; a temporary broker outage preserves it but stops sync and offers a user-driven Connect. Following the 2026-10-30 decision, the app makes no preliminary health request: each Connect with a broker configured starts Google's code popup and attempts code exchange. On exchange failure, an app dialog offers a temporary direct Google connection for about an hour. Only accepting that dialog starts the token popup; cancellation opens nothing, and every later ordinary Connect tries the broker again. `/health` remains for manual diagnostics. Any successful manual Connect replaces the old credential, including when a different Google account is selected. There are no automatic popups. Disconnect forgets the browser's credential without revoking Google's grant. Already open tabs may retain in-memory access.

The encrypted credential is available to JavaScript and acts as a bearer credential despite hiding its refresh token. Without server storage, individual credentials cannot be centrally revoked: use Google's permission controls or rotate the encryption key to invalidate all broker connections. This tradeoff was accepted for the project's scale. Worker source lives in the same repository; its workflow deploys relevant Worker changes on master after its self-check. Secrets never enter the repository or frontend build.

The app saves locally first, then saves to Drive after meaningful changes. Changes to the Google copy in a parallel session pause uploads and offer explicit whole-copy replacement directions. Users control data with these directional actions and a confirmed action that clears both copies. The public app needs a stable HTTPS origin, a production Google OAuth configuration, and a privacy notice explaining the Drive storage.
