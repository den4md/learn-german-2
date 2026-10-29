# Use local-first Google Drive sync

The app keeps learning data in a single local JSON document and lets a visitor opt into an optional Google Drive `appDataFolder` copy. It does not use a browser extension, an app backend, app accounts, user profiles, data merging, app-managed cloud snapshots, or client-side encryption. This fits a small public app where progress and preferences are the only stored data.

## Considered options

- Chrome extension storage, rejected because the app must work in Chrome, Firefox, and mobile browsers without an extension.
- A backend with app authentication, rejected because it adds account, server, and token-management work that the app does not need.
- Automatic merging and version snapshots, rejected in favour of clear manual replacement controls and last-write-wins behaviour.

## Consequences

Cloud sync needs an explicit Google action to obtain short-lived access. Refreshing the same tab resumes sync while that token remains valid. Following the 2026-10-29 request to preserve connections across reloads, tokens are kept in tab-scoped session storage as well as memory, replacing the previous memory-only choice. No refresh tokens, backend or automatic authorization popups are introduced. Explicit Disconnect and token expiry remove the saved token; browser storage restrictions fall back to memory-only access.

The app saves locally first, then saves to Drive after meaningful changes. Changes to the Google copy in a parallel session pause uploads and offer explicit whole-copy replacement directions. Users control data with these directional actions and a confirmed action that clears both copies. The public app needs a stable HTTPS origin, a production Google OAuth configuration, and a privacy notice explaining the Drive storage.
