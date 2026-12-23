# Built-in vocabulary

The app ships 11,363 German entries with Russian translations, covering A1–C1.
The set contains 6,934 nouns, 2,343 verbs, 2,037 adjectives and 49 numerals.
Users can also add adverbs, expressions and C2 entries.

## Edit and check the vocabulary

1. Edit the [numbered JSON files](../../src/default-vocabulary-set/vocabulary-items/).
   Each file name is the upper ID boundary of a group of 1,000.
   Use IDs from the [category list](../../src/default-vocabulary-set/categories.json).
2. Keep existing IDs attached to the same words. Progress, personal edits and
   session history refer to them. For a new entry, allocate the next unused ID in
   [the ID map](../../src/default-vocabulary-set/vocabulary-item-ids.json),
   record its stable key and advance `nextVocabularyItemId`.
3. From the repository root, run `node scripts/rebuild-vocabulary-corpus.mjs`.
   Review the generated index and chunk manifest alongside your edits.
   The local report in `docs/vocabulary/audit.json` is excluded from Git.

The [corpus checks](../../scripts/verify-vocabulary-corpus.ts) cover index ranges
and compatibility with personal edits, including numerals once stored as adjectives.
Structural checks cannot verify translations or level estimates.

Read the [source notes](sources.md) and [distributed notice](../../public/vocabulary-sources.txt)
before changing the data.
