# Learn German

[Open Learn German](https://den4md.github.io/learn-german-2/)

I built this app to practise German with Russian translations. Anyone can use it
in a browser without an account. The interface is available in English, German
and Russian.

## Start practising

Pick a topic or level, then try flashcards, type an answer or choose a
translation. You can practise in either direction. Daily mix combines new words
with words you are learning and words you already know.

- Browse 11,363 built-in words from A1 to C1. Add your own words and expressions,
  edit translations or organise items into categories.
- Listen to German pronunciation when your device has a German voice.
- Review previous sessions and see which exercises you still need to pass for
  each word.

## Keep your progress

Your browser saves your words, answers and settings on this device. Clearing
site data removes that local copy. You can optionally connect Google Drive in
Settings to sync across devices. If two copies conflict, you choose which one
to keep. The app cannot merge them.

Once the app reports that it is ready offline, you can practise without an
internet connection. Google Drive sync requires a connection.

[Privacy policy](https://den4md.github.io/learn-german-2/privacy.html) ·
[Offline use and installation](docs/offline-app.md)

## Run locally

Use Node.js 24 and the pnpm version pinned in [package.json](package.json).

```sh
pnpm install
pnpm dev
```

Open the local URL printed by Vite. Run `pnpm build` to lint, check types and
create a production build in `dist/`.

Local practice works without Google credentials. For sync, see
[Google Drive setup](docs/google-drive-sync.md) and the
[optional token broker](worker/README.md).

## Sources and licences

The [built-in vocabulary](docs/vocabulary/README.md) is adapted from
[Netzverb](https://www.verbformen.de/de-ru/). See the
[source and CC BY-SA 4.0 notice](public/vocabulary-sources.txt).

The speaker icon comes from Radix Icons, © 2022 WorkOS
([MIT licence](public/radix-icons-LICENSE.txt)).
No licence has been selected for the application code.
