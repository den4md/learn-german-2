# Installation, offline learning and updates

A production build includes a web app manifest, regular and maskable PNG icons, an Apple touch icon and `sw.js`. Serve the complete output over HTTPS (loopback HTTP works for local verification). Keep `sw.js` at the same URL across releases; prefer revalidation/no-cache for that file. Deploy every file in the build together. The configured base is an absolute same-origin path ending in `/`, currently `/learn-german-2/`.

On first use the service worker downloads the app and all built-in vocabulary chunks. The app shows progress and reports offline readiness only once all resources are present. Closing the browser or losing connectivity before completion can interrupt installation; reconnect and retry. Insufficient device/browser storage also produces an incomplete download. Learning data already saved in IndexedDB stays separate. Browsers may later evict offline files or all site storage; offline caching is not a backup of learning data. Repair re-downloads static resources without clearing learning records.

When supported, Settings offers Install app after the browser provides its installation event. Other browsers can use their own menu. On iPhone/iPad, open the site in Safari and use Share → Add to Home Screen. Exact installation and standalone behavior depend on the platform. Installing is optional for offline use. Speech voices depend on the browser/OS and may require connectivity; Google sync requires internet and an explicit connection.

A complete new build waits while the current version remains usable. Apply update checks all open app windows: finish Active sessions, save/discard drafts and close unresponsive app tabs first. Prepared windows lock briefly and reload together. No update deletes or resets Preferences, personal words/text, Categories, answers, sessions or progress. A failed or integrity-mismatched update keeps the old offline version. Reopening after every old app window is closed also allows the browser to activate a waiting complete version.

## Verification with one dev instance

Development mode does not register a production worker, so hot reload remains independent. The build plugin serves an isolated verification build through the existing dev server:

1. Run `pnpm build`, then run `scripts/verify-pwa.ts` through the Vite module runner. It verifies final output hashes, complete vocabulary coverage, rollback, navigation fallback, update guards and repair with the real worker source.
2. Build with `pnpm exec vite build --base=/learn-german-2/__pwa_verify__/ --outDir=node_modules/.tmp/pwa-check`. Open `/learn-german-2/__pwa_verify__/__fixture.html` on the existing dev port. It registers a worker only within that verification scope.
3. Once ready, create the empty marker `node_modules/.tmp/pwa-check/.network-offline`. That scope's server then returns 503 for app resources. The fixture verifies every cached hash and opens the real production app through offline navigation. It can continue existing local sessions without resetting their data.
4. Modify only the ignored verification copy's cache name to simulate a new worker. With the marker present, installing it fails and preserves the old version. Remove the marker, check again, and exercise busy/idle update guards. The fixture can remove its own registration and caches afterwards; it never clears IndexedDB.

No second dev or preview server is needed. These checks do not claim an Android/iOS OS-level installation test.

Primary references: [Service-worker lifecycle](https://web.dev/articles/service-worker-lifecycle), [Installable PWAs](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable), [Browser installation event](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event).
