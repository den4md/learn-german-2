# Learn German

Learn German is a browser app for Russian speakers practising German with flashcards, typed answers and translation choices. The interface supports English, German, and Russian. It is a personal practice project developed with AI agents.

## Available now

- **Vocabulary** searches the shipped German/Russian set and User-added vocabulary items. Filters, sorting, pagination, favourites, text edits, and manual Word-state changes are available. User-added items receive stable negative IDs. A duplicate headword produces a warning and links to existing items, while adding another meaning remains allowed.
- **Sessions** include Knowledge-check for New words, Learning for words being practised, and Repetition for Known words. Choose filters, ordering, a Limited or Unlimited size, exercise, and translation direction. The German side shows all noun/verb grammar fields; there are no grammar-field selectors.
- **Progression** shows recent Sessions and previews of Learning and Known words. The Sessions browser adds filters, sorting, and pagination. Ended-session details use Vocabulary cards with the recorded decision and historical changes.
- **Settings** saves the Interface language, Learning-score threshold from 1 to 20 with 4 as the default, and Limited-session finishing delay. Learning data persists locally in IndexedDB and resumes after refresh. No app account or backend is required.
- **Daily streak** uses five distinct correct Session entries per calendar date in the time zone selected in Settings; automatic uses the device's zone. New study days begin at local midnight, including daylight-saving changes. Already earned dates stay valid after corrections and time-zone changes; older UTC dates keep their recorded labels. Changing the zone can move today forward or backward immediately; skipped dates follow the usual pause rules. One missed day can be pause-protected, but two consecutive missed days cannot. The flame gently pulses while waiting for today's goal, then pulses more actively with a pause cutout on the protected second day. Select it to browse the monthly calendar; Settings saves the first day of the week. Reduced motion disables the pulse.
- **Pronunciation** uses an available German browser voice. Listen to headwords in Vocabulary, editors, Progression, and Session history; the visible German Session card also offers individual grammatical forms. Consecutive repeats alternate normal/slower speeds until the text, page, or card changes. Settings save both speeds, defaulting to 1.0/0.8. Playback interrupts earlier audio and stops when leaving the page or hiding German. Missing German voices disable the buttons; failures are logged without popups. Voice quality and offline availability depend on the browser/device. A better source remains a TODO if this quality is insufficient.

## Answers, review, and finishing

Reveal the other side before assessing a card or using its in-session manual Word-state controls. Back/Next revisits cards or skips an unanswered card. The URL identifies the Session and exact card, so browser Back/Forward and refresh preserve the position and reveal state. Revisiting does not add Shows. Replacing a decision saves the latest choice and replaces the earlier assessment statistic. Active entries keep their original baseline without calculating a future state or score; Session end applies the latest choice and records the actual result for history.

Shift+Left/Right uses Back/Next in every exercise. Ctrl+Z or Undo last action restores the previous session action and its card, including reveal, answers, assessments, manual Word-state changes and favourites, with the previous statistics and Daily streak history. Navigation and automatic card preparation do not add undo steps. Up to 50 actions stay in memory; refresh, session end, data replacement or edits outside the session clear them. Shortcuts leave text fields and editable content alone and pause while menus or popups are open. Ctrl+Z also cancels assessment feedback before restoring the card.

Answers, Shows, Correct/Incorrect counts, and Daily streak progress save immediately. Word state, Learning score and Exercise coverage stay committed during the Active session; the latest recorded choices apply when it ends. A correct Learning answer promotes the word to Known only when its final score reaches the threshold configured at Session end and all six exercise/direction combinations are passed. Changing the threshold alone preserves scores and Word states. The Knowledge-check choice "I recognise it, but want to learn it" keeps Learning even at threshold 1; manual decisions also remain explicit. An incorrect Repetition answer moves a word back to Learning with score zero and empty coverage.

A Limited session keeps its original selected total. After the last card, unanswered cards are revisited first. When every card is completed, its finishing screen waits for the saved duration: immediately, 2, 5, or 10 seconds, with 5 as the default. Space or the finish button skips the wait. The countdown and bar pause for inactive documents/windows, menus, popups, and other app views. Returning from card review or refreshing starts a full new wait; returning from another app view resumes the remaining wait.

An Unlimited session selects Candidate pages of up to ten words. It selects another page only after the current one is answered, using the current filters and excluding every previously presented word. Its total is the unique union of presented words, selected candidates, and eligible unselected words at start and each new page selection. It ends when there is no next page or the user ends it.

Already selected words stay in the Session despite later eligibility changes. Their Word state is locked against outside changes until the Session ends, including Vocabulary, editors, Progression, and actions in older history. Text and Favourite status remain editable. A blocked editor action preserves the previous state and text draft.

Manual ending keeps every presented card, including unanswered cards, and discards unpresented selections. History preserves the original Limited total and each presented entry's before/after state, score, and statistics. Only changed fields use an arrow; missing older snapshots show Not recorded. History displays current word text and actions without rewriting the ended Session's result. Ended results cannot be corrected.

## Popups and local data

Confirmations for ending/replacing a Session, clearing Learning data, and discarding unsaved edits use app popups. Cancellation preserves data and drafts. Popups trap keyboard focus, restore their trigger, and block card shortcuts. Browser Back/Forward also asks before discarding a dirty editor. The browser-owned unload warning remains for refresh/tab-close with unsaved edits or a save in progress.

Clearing data removes the local Learning data and Preferences after confirmation; the shipped vocabulary remains available. Native `alert()`, `confirm()`, and `prompt()` calls are forbidden in app source and rejected by lint and the normal build.

## Planned and retired scope

Optional Google Drive sync is implemented. [Setup and privacy notes](docs/google-drive-sync.md) describe the OAuth client configuration and the data sent. The app saves locally first and uses only the hidden app-data folder. An optional [Cloudflare token broker](worker/README.md) renews access using an encrypted browser connection valid for up to 30 days; without it, Connect uses short-lived access. Copies are replaced in full with explicit direction controls; there is no merging or app account. Real Google authorization requires the deployment owner's OAuth client.

Selectable grammar fields remain retired. The stage 2 corpus update adds validation and curated expansion, superseding the earlier deferral of vocabulary-generation checks. Duplicate-headword warning and allowed-save behavior are retained.

## Learning in both directions

Automatic Learning-to-Known promotion needs the configured consecutive-correct
score and one successful recall in each of six combinations: Flashcards,
Type answer and Choose translation, each DE→RU and RU→DE. One direction cannot
stand in for the other. Progression/Vocabulary lists and the word editor show
which combinations remain; Session cards label this as saved progress because
coverage changes only when the Session ends. History records before/after passes.

A wrong final answer removes only its combination and resets the score. Returning
to Learning from Known, New or Excluded starts fresh coverage. Exclusion itself
preserves it; moving to New clears both score and coverage. Manual Known and
Knowledge-check Known remain explicit user choices. Existing Known words stay
Known and old Learning scores stay intact, with no invented historical passes.
Future exercises are not automatically mandatory. Pronunciation playback is not
an assessed exercise.

Type answer now supports both directions. RU→DE keeps the strict German check;
DE→RU accepts any recorded Russian translation, ignoring case, е/ё differences
and optional parenthesized notes. Old typing Sessions still ask for German.
Typed/choice reveal and insufficient-choice fallback cannot earn a new pass.
A corrected submitted answer can pass; retries replace that entry's result.

`scripts/verify-exercise-coverage.ts` proves the six-way gate, resets, old-data
compatibility, corrections and storage/history isolation. With the single dev
server running, `/learn-german-2/scripts/verify-exercise-coverage.html` runs all
six exercises through the real App with in-memory data, including Russian input
and automatic promotion only after the sixth combination. See
[ADR 0003](docs/adr/0003-exercise-coverage-for-promotion.md) for the policy choices.

## Translation choices

Session setup offers Choose translation alongside Flashcards and Type answer.
Choose German to Russian or Russian to German, with 2-10 answer options, default
4. Number keys 1-9 and 0 choose the corresponding option while the card has focus.
Choices favour shared topics, the same word type and similar spelling. Known
shared translations, repeated headwords and duplicate options are excluded.
This uses recorded vocabulary data; an unrecorded synonym can still need a
manual correction through Count as correct or Count as incorrect.

Questions save their prompt and shuffled options when first shown. Reloads and
later word edits preserve that snapshot, and history keeps the selected and
expected answers. A smaller distinct pool reduces the option count. Fewer than
two options falls back to reveal and explicit self-assessment without a penalty.
Wrong answers and revealing an available question count as incorrect recall in
Learning/Repetition. Knowledge-check items still need explicit classification.
Retrying or correcting replaces earlier statistics. Word state and score change
at Session end, using the same rules as the other exercises.

`scripts/verify-multiple-choice.ts` checks selection, persistence, corrections
and deferred outcomes. With the one dev server running,
`/learn-german-2/scripts/verify-multiple-choice.html` checks the real UI using an
in-memory store without modifying browser Learning data.

## Daily mix

Session setup also offers a Daily mix of New, Learning and Known words, initially 20/60/20. Relative-share sliders normalize automatically, zero excludes a group, and depleted groups redistribute only to other enabled groups. Lower-score Learning words are more likely to be selected. Each card follows its original state’s classification or recall rules, in every exercise mode; state and score outcomes still apply at Session end. Limited selection is fixed; Unlimited pages exclude all presented IDs before sampling. This is a balanced Session, without a calendar quota or automatic schedule.

## Appearance

Settings offers Study (green ink and clear reading surfaces) and Playful (bright blue with sunny accents). The saved style covers every view and popup, travels with the Data document, and preserves assessment meanings and learning rules. Both use local system fonts and respect reduced motion. Light, Dark and System colour schemes combine independently with either style. Optional achievements use current learning evidence without changing learning rules.

## Installation and offline use

Production builds are installable PWAs where supported. The app downloads and verifies all static resources and the entire built-in vocabulary before reporting offline readiness. Updates wait for explicit application and cannot interrupt Active sessions, unsaved editors or pending local saves in any app window. Failed updates preserve the working version; IndexedDB Learning data is separate from cache replacement. [Offline behavior and one-server verification](docs/offline-app.md) explains installation, interrupted downloads, repair and platform limits.

## Local development

Use Node.js 24 and the package's pinned pnpm version. Install dependencies with `pnpm install`, start the app with `pnpm dev`, and create a production build with `pnpm build`. The build runs oxlint, TypeScript, and Vite. `pnpm lint` runs the source checks separately. Focused runtime checks live in `scripts/verify-*` and use the existing Vite module runner rather than a separate test framework.

Daily-streak checks are in `scripts/verify-daily-streak.tsx` and `scripts/verify-streak-time-zone.tsx`. With the same dev server running, `/learn-german-2/scripts/verify-daily-streak.html` checks flame states, calendar navigation, keyboard focus, the week-start setting and time-zone changes using test history without accessing saved Learning data.

To run the app with a local Google token broker, install its dependencies with `pnpm --dir worker install` and run `pnpm dev --with-worker`. See [Worker setup](worker/README.md) for secrets and port options.

Pronunciation checks are in `scripts/verify-pronunciation.ts`. With the dev server running, open `/learn-german-2/scripts/verify-pronunciation.html` for browser checks of shared counters, lifecycle cleanup, button interactions, and mobile sizing. These use an injected speech engine; actual voice quality requires listening on the target device. [Browser speech notes](docs/research/pronunciation.md) record the platform constraints.

## Project decisions

- [Domain glossary](CONTEXT.md) defines Learning data, Word states, Sessions, and User-added vocabulary items, and defines optional cloud concepts.
- [ADR 0001](docs/adr/0001-local-first-google-drive-sync.md) records the local-first sync architecture and its consequences.
- [Wayfinder map: Learn German 2 V1](https://github.com/den4md/learn-german-2/issues/1) records product decisions. Its closure did not establish implementation completeness. [Wayfinder map: Session corrections, history, and app popups](https://github.com/den4md/learn-german-2/issues/61) tracks implementation evidence and the final acceptance audit.

## License

No license has been selected yet.

The speaker icon is from Radix Icons, Copyright (c) 2022 WorkOS, under the [MIT license](public/radix-icons-LICENSE.txt). Its license is included in production builds.

Appearance settings independently combine Study or Playful with Light, Dark or System. System follows device changes. Optional achievements on Progression show current milestones from existing correct-assessment statistics and valid study days, without changing learning rules. They are disabled by default.

## Vocabulary corpus

The built-in corpus covers A1–C2 and nine word types, including function words and fixed expressions. Sixteen broad categories support browsing and Session selection. Adjectives can record comparison forms; each meaning/construction can carry its own grammar notes. All legacy IDs and progress remain stable, including personal German replacements on reclassified numerals/adverbs.

Run `node scripts/rebuild-vocabulary-corpus.mjs` to apply the tracked expansion and regenerate chunks, indexes and the audit. Run it twice to check idempotence. Do not use the old ignored generator to replace this corpus. [Corpus method and audit limits](docs/vocabulary/README.md) distinguish whole-corpus structural checks from focused editorial review. [Source notes](docs/research/vocabulary-sources.md) record attribution and the gaps in legacy provenance.
