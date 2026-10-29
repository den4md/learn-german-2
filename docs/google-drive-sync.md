# Google Drive connection

The deployment owner supplies a Google OAuth **Web application** client. No OAuth project, public application or credentials are created by this implementation.

1. Enable Google Drive API in that Google Cloud project and configure the consent screen for the intended audience. A testing app may need test users.
2. Register the exact JavaScript origins, including scheme and port: development uses `http://127.0.0.1:4177`; production uses its stable HTTPS origin. Paths such as `/learn-german-2/` are not part of an origin. Register `localhost` separately if used.
3. Copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID` to the public client ID. For deployment, set the same build-time variable and rebuild. Never add a client secret. Vite requires a restart after changing environment configuration; reuse the existing dev instance.
4. In Settings, select Connect Google and grant only `https://www.googleapis.com/auth/drive.appdata`. The app uses Google Identity Services' token popup, not an app login or server callback. A blocked popup or expired permission requires another explicit connection action.

## Data and privacy

The public home page is `https://den4md.github.io/learn-german-2/`. The app's privacy policy is `https://den4md.github.io/learn-german-2/privacy.html`, a static English page linked from the home page, app footer and Google sync settings. Use these URLs in Google Auth Platform Branding after deploying them. The policy is also included in the offline build. It identifies Denis / `@den4md` as the maintainer and links to the project's public GitHub contact channels; no private email address is published.

Google receives the complete Data document: Preferences, personal words and text replacements, Categories, learning records, checked answers, Active and ended Sessions, and streak history. The built-in vocabulary is not uploaded. One JSON file, `learn-german-data.json`, lives in this app's hidden `appDataFolder`; the app does not request access to ordinary Drive files. The Google Identity script loads when configured Settings are opened. There is no application backend, analytics, app account, refresh token or browser-persisted access token. Tokens remain in memory until disconnect, expiry or page reload. Google processes the authorization and Drive requests under its own privacy policy. The website operator must supply their own applicable operator/contact/privacy information before publication; this document is a technical data description.

Learning is always local first. Serialized IndexedDB transactions complete before a cloud upload is scheduled. Network failures retain local changes. Connection with differing copies offers explicit directions; changed Google data pauses sending and offers loading Google data or keeping the local copy. Directional replacement is whole-document last-write-wins, not merging. A check before an upload detects observed parallel edits; edits racing between the check and upload can still be overwritten. Avoid simultaneous study on several devices when preserving both sets of changes matters.

Disconnect preserves both copies. Local Clear data disconnects first and keeps Google data. Clear local and Google copies replaces both with an empty document after confirmation; if Google is unavailable the local clear remains saved and the error is shown. Older disconnected devices can upload their old data again later. No app-managed version snapshots exist. Unsupported or malformed cloud documents and duplicate app files pause sync rather than overwriting them automatically.

## Verification

`scripts/verify-google-sync.ts` exercises the real coordinator and HTTP adapter against in-memory stores and injected HTTP responses. The browser fixture at `/learn-german-2/scripts/verify-google-sync.html` checks replacement choices and app confirmations without contacting Google. Live consent, browser popup policies, account restrictions and production origin configuration must be checked with the deployment owner's actual client ID.

Primary API references: [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [JavaScript authorization API](https://developers.google.com/identity/oauth2/web/reference/js-reference), [Drive app data](https://developers.google.com/workspace/drive/api/guides/appdata), [Drive uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads).
