# Corpus release 2026-10-stage2

The release contains 11,625 records, including 262 new records and 245 C2 learning
entries. All 11,363 original IDs and headwords remain present. Matching expansion
entries update their existing IDs rather than create duplicate cards. No learning
record, Session, favourite or personal replacement is rewritten by this build.

The corpus supports nouns, adjectives, verbs, adverbs, prepositions, conjunctions,
pronouns, numerals and fixed expressions. Forty-nine inherited numeral records
now use the numeral type; legacy adjective-shaped personal text remains usable.
Adjectives can carry comparative/superlative forms. Construction notes belong to
their specific German use, including reflexive pronouns and governed cases.
Blank comparison/plural fields mean unrecorded or inapplicable, not invented forms.

Sixteen built-in topics use stable positive IDs. The expansion is tagged directly.
Legacy topic assignments use conservative keyword matches over German/Russian
text; unmatched items belong to General language. These broad machine-produced
tags are browsing aids, not a semantic taxonomy verified by a lexicographer.
Personal category additions, exclusions, names and deletions continue to override
the built-in catalog without changing learning state.

`node scripts/rebuild-vocabulary-corpus.mjs` applies the tracked TSV, focused
corrections and topic rules, then rebuilds chunks, range indexes and audit data.
It checks identities before writing. Run it twice; the second run must produce
no diff. The old ignored generator would discard this expansion and must not
replace the released corpus.

`audit.json` records the actual totals, level/type/topic coverage, missing recorded
plurals and repeated headwords. The repeated old headwords are different parts
of speech and keep their IDs. The build rejects duplicate same-type headwords,
invalid levels, missing text/translations, article/gender mismatches, unknown
categories and missing verb forms. `verify-vocabulary-corpus.ts` exercises the
real model, filters and personal-replacement compatibility.

Review scope is explicit. The whole inherited corpus received structural and
identity checks. The expansion received an AI editorial review; selected inherited
items received corrections and grammar enrichment. There has been no independent
line-by-line linguistic or source-rights certification of all inherited entries.
CEFR labels and generated topic assignments should be refined through usage and
future editorial review. This release does not claim an exhaustive C2 dictionary.

The tracked legacy identity list is a compatibility fixture. Add new items through
stable source keys; never renumber to restore alphabetical or CEFR grouping.
Retiring or splitting an old meaning requires an explicit migration design.

See [source notes](../research/vocabulary-sources.md) and the shipped
[attribution file](../../public/vocabulary-sources.txt).
