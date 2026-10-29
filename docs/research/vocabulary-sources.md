# Vocabulary sources

Checked 29 October 2026. This is a record of source notices and implementation choices.

The user confirmed that the inherited `.words` inputs were scraped from
verbformen.de. The neighbouring `../learn-german/verb-formen-de-scraping/`
contains the Python collectors, and `../learn-german/temp/words/` contains
MongoDB BSON dumps. The local JSON export has 2,086 adjective-shaped records,
6,934 nouns and 2,343 verbs. Every one of their 11,363 original source IDs maps
to its shipped positive ID. These local inputs are ignored and are not release
dependencies.

All three final collectors explicitly exclude C2, explaining its absence in the
inherited corpus. They collect only nouns, adjectives and verbs; the adjective
export also includes numerals. Re-running those scripts unchanged would retain
both gaps. The collectors connect to MongoDB and perform network requests, so
they were inspected without executing them.

The export has no retrieval dates, original page URLs or per-entry rights notices.
Those gaps cannot be reconstructed by assigning guessed URLs.

The [Netzverb dictionary footer](https://www.verbformen.de/de-ru/) publishes a
CC BY-SA 4.0 notice for original content, subject to exceptions. Its
[terms](https://www.netzverb.de/impressum.htm) request the source author/domain,
a link to the domain and the [licence](https://creativecommons.org/licenses/by-sa/4.0/).
The app now includes these in its distributed attribution file and footer.
The original exception status of individual scraped records remains unknown.
No new bulk extraction was performed, and this note makes no legal conclusion
about the entire old export. The project code's licence remains unselected.

The tracked `data/vocabulary/expansion.tsv` contains AI-authored learning entries,
translations and editorial level estimates. It is not copied dictionary prose.
The original source IDs are retained for matching old words; new entries have
named authored-source keys in the same monotonic ID map. The expansion is part
of the modified corpus, with its changes disclosed in the attribution file.

The [Council of Europe describes CEFR through proficiency descriptors](https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-descriptors).
Its [vocabulary-range scale](https://rm.coe.int/16802fc1bf) describes advanced
lexical breadth and idiomatic use. This supports including varied expressions
in the C2 learning selection, but does not validate an individual word's label.
All corpus levels remain editorial estimates. Inherited labels were checked
for validity, not independently certified by an examination provider.

Grammar fact checks used the [IDS valency entry for erinnern](https://grammis.ids-mannheim.de/verbs/view/400523/2),
the [IDS explanation of helfen and dative objects](https://grammis.ids-mannheim.de/fragen/6923),
and [Duden's comparison guidance](https://www.duden.de/sprachwissen/sprachratgeber/steigerung-komparation-deutsche-adjektive).
Only short independently expressed grammar facts are recorded in the corpus;
the sources' definitions and example sentences were not imported.

[Kaikki's source notice](https://kaikki.org/dewiktionary/) identifies its data as
Wiktionary-derived with attribution/share-alike requirements. It was considered
as a future structured input, but was not imported or silently mixed into this
release. Source selection does not establish rights for unrelated datasets.
