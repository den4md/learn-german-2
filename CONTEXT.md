# Learn German

This glossary describes a public browser-based language-learning app with local Learning data. Optional Google Drive sync stores an explicitly connected Cloud copy.

## User and data

**User**:
The person using the app in one browser. A user may have no app account or profile.
_Avoid_: visitor, account holder

**Learning data**:
The user's Preferences, Vocabulary learning records, User-added vocabulary items, personal Category catalog, an optional Active session, completed Sessions, and Daily streak history. It does not include the Default vocabulary set, built-in Category definitions, notes, uploaded files, or profile data.
_Avoid_: account data

**Preferences**:
The user's saved choices outside an individual Session, including Visual style, Colour scheme, last used Session type and settings for each type, Interface language, date and time formats, time zone, Learning-score threshold, Pronunciation speeds, and the Limited-session finishing delay of zero, two, five, or ten seconds, with five as the default. Automatic date/time choices follow each device; named months follow the Interface language, and Daily streak days follow the selected time zone.
_Avoid_: session settings, profile

**Local copy**:
The browser-specific copy of learning data. It belongs to one website origin and can exist without cloud sync.
_Avoid_: cache, backup

**Cloud copy**:
The optional copy of Learning data in the app's hidden Google Drive application-data folder.
_Avoid_: Google account, Drive backup

**Sync connection**:
The browser permission to read and write the Cloud copy. It is not an app account or a user profile.
_Avoid_: login, account connection

**Data document**:
The single JSON record that contains one copy of learning data and identifies that copy's logical document and last update.
_Avoid_: database, file set

**Real progress**:
Learning data that differs from the default empty state, including changed Preferences. A clean Local copy can accept a Cloud copy automatically; differing populated copies without a shared sync base require an explicit Data replacement.
_Avoid_: non-empty data

**Data replacement**:
An explicit user choice to copy the Local copy to the Cloud copy or the Cloud copy to the Local copy. It never merges the two copies.
_Avoid_: sync merge, reconciliation

## Vocabulary

**Category**:
A flat topic shared by any number of Vocabulary items. Its German name is required; optional English and Russian names fall back to German in the Interface language. Built-in Category IDs are stable positive integers with ID 1 retired; user-created IDs are negative, decrease monotonically, and are never reused. Zero is not a Category ID. The built-in catalog covers fifteen broad topics, with base assignments supplemented by personal changes.
_Avoid_: folder, Word type, language-specific category

**Category catalog**:
The app's built-in Category definitions combined with the user's categories, per-language built-in name replacements, and remembered deletions in Learning data. A built-in deletion survives app updates. An app update may introduce duplicate displayed names; both categories and their assignments remain available until the user resolves the conflict by renaming.
_Avoid_: category preferences, category snapshots

**Category assignment**:
An effective Category membership computed from a Vocabulary item's base assignments plus the additions and exclusions in its Vocabulary learning record, restricted to available categories. Assigning or removing a category changes no Word state, Learning score, Learning statistics, or Last updated. An action on unchanged membership does not create a personal replacement. Categories shown in ended-session history are current, and neither flashcard side displays them.
_Avoid_: progress, Session category snapshot

**Category filter**:
A Vocabulary or Session-settings criterion matching any selected Category ID or the independent Uncategorized choice, combined with other criteria using AND. Only no choices means unrestricted; selecting all current categories retains that literal set. Unavailable selected IDs remain restrictive and removable. Existing Limited selections and the current Unlimited Candidate page are fixed; subsequent pages use current assignments.
_Avoid_: Category ID zero, all-categories wildcard

**Vocabulary selection**:
A temporary set of concrete Vocabulary item IDs retained in the Vocabulary view across searches, filters, sorting, pagination, and successful category operations. Selecting all matches captures that moment's IDs across pages. Show selected ignores search and filters but keeps sorting; returning restores the prior results page. Leaving or reloading clears the set. A bulk category operation, including creating and assigning a category, saves one Data document atomically and keeps the selection on failure or success.
_Avoid_: saved filter, predicate selection

**Default vocabulary set**:
The curated set of German vocabulary items shipped with the app.
_Avoid_: hard-coded words, master list

**Vocabulary origin**:
Whether a Vocabulary item belongs to the Default vocabulary set or was added by the user. Personal edits to a Default vocabulary item preserve its origin; user-added items carry an Added by me marker.
_Avoid_: Favourite status, edited by me, creation date

**Vocabulary-origin filter**:
A Vocabulary or Session-settings criterion selecting Default vocabulary items, User-added vocabulary items, or both. Selecting neither or both leaves origin unrestricted; it combines with other criteria using AND.
_Avoid_: date-added filter, personal-text filter

**Vocabulary item ID**:
The stable integer identifier assigned by the app to a Vocabulary item. A Default vocabulary item has a positive ID that it keeps in later Default-vocabulary-set releases. A User-added vocabulary item has a negative ID and keeps it through local and cloud copying.
_Avoid_: source ID, MongoDB ID

**Vocabulary learning record**:
The user's sparse record for one Vocabulary item. It references either a Default vocabulary item or a User-added vocabulary item, and stores the item's Word state, Learning score, Learning statistics, Favourite status, Last updated time, personal Category additions and exclusions, successful exercise/direction combinations, and optional complete replacements for German text or Russian translations. Its absence for a Default vocabulary item means New, score and statistics of zero, not favourite, and inherited Category assignments.
_Avoid_: personal vocabulary override, user-specific word, word object

**Favourite status**:
A user-owned marker in a Vocabulary learning record. It does not affect the item's Word state, Learning score, or Learning statistics. The user may toggle it and use it in filters and item ordering.
_Avoid_: rating, priority

**Favourite-status filter**:
The filter that selects all vocabulary items, favourites only, or non-favourites only. Include favourites and Include non-favourites are independent choices; selecting neither or both includes all items.
_Avoid_: favourite ordering

**Vocabulary filter**:
A temporary criterion used only to browse Vocabulary items. A user may filter by search text, CEFR level, Word type, Word state, Favourite status, Categories, or Vocabulary origin. Multiple selected values in one criterion match any selected value, while different criteria narrow the same result set. Selecting no values or all values leaves the fixed-choice criteria unrestricted; the Category filter retains its literal choices. A Vocabulary filter is neither a Preference nor a Session setting.
_Avoid_: session filter, saved filter

**Vocabulary sorting**:
A temporary, prioritised order for Vocabulary results. It uses CEFR level, Word type, German translation, Favourite status, Vocabulary origin, and Last updated as criteria; each criterion may have no sorting or one of two directions. German translation sorts alphabetically, ignoring a noun’s initial German article while retaining it in display and pronunciation. Vocabulary origin can put Default or User-added vocabulary items first. Word type sorts the supported names alphabetically or in reverse. With no active criterion, results retain their imported Default-vocabulary-set order. Vocabulary sorting does not shuffle results.
_Avoid_: Vocabulary ordering, Session sorting, sort preset

**Last updated**:
The most recent time a Vocabulary item's Word state changed or the user recorded or replaced a Self-assessment for it. Changing Favourite status, German text, Russian translations, or Category assignments, or merely showing a card, does not change this time. Items without a recorded time count as oldest when sorting.
_Avoid_: last edit, last shown

**Vocabulary item**:
One German word or expression in a vocabulary set. It contains grammatical and translation data appropriate to its Word type and optional base Category assignments, but no user's learning state or progress.
_Avoid_: card, question

**CEFR level**:
The Common European Framework of Reference language-proficiency level assigned to a Vocabulary item. The current Default vocabulary set represents A1 through C1. Users can also add C2 items. Levels are editorial learning estimates, including inherited assignments, rather than certification of an individual word.
_Avoid_: difficulty score

**German text**:
The German headword and the Word-type-specific grammatical forms or attributes that describe a Vocabulary item. A Vocabulary learning record may completely replace it for that user.
_Avoid_: word spelling

**Russian translations**:
The ordered Russian translations of a Vocabulary item. A Vocabulary learning record may completely replace them for that user.
_Avoid_: translation language

**User-added vocabulary item**:
A Vocabulary item created and owned by the user, stored in Learning data under its own stable negative Vocabulary item ID. Its headword may match another item; duplicate warnings do not prohibit saving it.
_Avoid_: personal word, custom override

**Word type**:
Noun, adjective, verb, adverb, numeral or expression. Correcting the type of an existing Default vocabulary item preserves its ID and progress; supported legacy German-text replacements still apply.
_Avoid_: Category, Word state

**Noun gender**:
The grammatical category recorded for a noun Vocabulary item. The only stored values are Male, Female, Neutral, and Plural.
_Avoid_: gender identity

**Word state**:
The part of a Vocabulary learning record that says where the item is in the user's learning. The only Word states are New, Learning, Known, and Excluded.
_Avoid_: initial learning state, first answer

**New**:
A Word state for a Vocabulary item that the user has not classified yet. New items are eligible for a New words session.
_Avoid_: unlearned, untouched

**Learning**:
A Word state for a Vocabulary item that the user is practising. Learning items are eligible for a Learning session when they match its Session settings.
_Avoid_: in progress, practising state

**Known**:
A Word state for a Vocabulary item that the user considers familiar. Known items are eligible for a Repetition session when they match its Session settings.
_Avoid_: mastered, learned

**Excluded**:
A Word state that keeps a Vocabulary item in Learning data but makes it ineligible for new Session selections. An already Selected word remains available in its Active session.
_Avoid_: deleted, removed

## Sessions and assessment

**Exercise mode**:
How a Session presents an item: Flashcards, typing an answer, or choosing a translation, each in German-to-Russian or Russian-to-German direction. It is independent of the Session type and its eligible Word states; older typing Sessions still ask for German.
_Avoid_: Session type, learning state

**Multiple-choice question**:
A German or Russian prompt with one recorded correct translation and distinct alternatives. The requested option count is two to ten, default four. Known shared translations and identical headwords are excluded from alternatives, favouring related categories, word types and spelling. The prompt, options and their order remain fixed after first display. A smaller safe pool reduces the count; fewer than two options requires explicit self-assessment after reveal, without an automatic penalty. Checked choices and corrections replace previous statistics; New words receive an automatic assessment when a choice is available. Learning score and Word state change at Session end.
_Avoid_: Session type, independent mastery evidence

**Typed answer**:
The fixed checked input, expected answer, language and result recorded in a Session entry. German matching preserves case, articles, umlauts and ß while allowing an explicitly optional leading (sich); Russian matching accepts any recorded translation, ignores case and optional parenthesized notes, and treats е and ё equally. Submitting a typed answer or translation choice locks the response, including across undo and navigation. The user can correct its assessment. Choosing Don't know locks the entry without a correct override.
_Avoid_: automatic state transition, calculated score

**Exercise coverage**:
The six successful combinations of Flashcards, typing and choosing a translation with German-to-Russian and Russian-to-German direction, accumulated across Sessions within a Learning cycle. Each needs one final correct recall assessment in a completed exercise; revealed typed/choice answers and choice fallbacks earn no new combination, while a final incorrect recall removes that combination.
_Avoid_: Learning score, lifetime achievement

**Learning cycle**:
A period of practising a Learning item, whose Exercise coverage is cleared on a move to New or a return to Learning from any other Word state. Existing Known items stay Known, explicit classifications and manual Known choices bypass automatic promotion, and older Learning items start with no assumed Exercise coverage.
_Avoid_: Session, review interval


**Self-assessment**:
The user's judgement after revealing a vocabulary item's other card side. On a New word flashcard, the user may say that they know the item, recognise it but want to learn it, do not know it, or exclude it. In Learning and Repetition sessions, they assess recall as correct or incorrect. A manual Word-state change is also a completed self-assessment, but does not record a correct or incorrect assessment.
_Avoid_: automatic answer check, grade

**Learning score**:
The count in a Vocabulary learning record of consecutive correct recall judgements for a Learning item. Choosing "I recognise it, but want to learn it" in a New words session starts or increases the score. A manual move to Learning or Known preserves the score, a move to New resets it to zero, and excluding an item preserves it.
_Avoid_: total correct answers, mastery percentage

**Automatic state transition**:
The app's rule for determining a Session outcome from a Self-assessment. A correct Learning assessment moves Learning to Known at Session end only when its resulting score reaches the Learning-score threshold and all six Exercise-coverage combinations are passed; an incorrect Repetition assessment moves Known to Learning and resets its score and Exercise coverage.
_Avoid_: suggestion, optional promotion

**Learning-score threshold**:
The saved Preference from one to twenty, defaulting to four, used at Session end to decide automatic Learning-to-Known promotion. Changing it alone preserves scores and Word states; New words classifications and manual decisions remain explicit choices even when their scores reach the threshold.
_Avoid_: mastery score, Session threshold

**Session outcome**:
The Word state, Learning score and Exercise coverage calculated and applied at Session end from a Session entry's latest Self-assessment or in-session manual decision and the current Preferences. It is separate from Learning statistics and Daily streak effects, which are recorded during the Active session.
_Avoid_: answer, Session end reason

## Progress

**Streak pause**:
The automatic one-day protection for a missed daily streak goal. It is always available, protects one missed study date in the selected time zone, and never protects two consecutive missed study dates.
_Avoid_: manual pause, earned pause

**Progression view**:
The default main view, showing recent Sessions including the Active session, Learning vocabulary items, and Known vocabulary items. Each list previews up to five rows and opens its full browsing view through Show all; recent Sessions use start date from newest to oldest.
_Avoid_: dashboard, analytics

**Sessions view**:
The browsing view for ended Sessions and the optional Active session, with filters, sorting, and paginated results. It shares the Progression view's Session summaries and provides Continue for an Active session and Details for an ended Session.
_Avoid_: session dashboard, completed-sessions view

**Session-details view**:
The historical view of one ended Session, showing its presented Session entries, recorded decisions, and available before-and-after Word state, Learning score, and Learning statistics. These results are read-only, while German text, Russian translations, Favourite status, Categories, and word actions refer to the current Vocabulary item.
_Avoid_: Session editor, progress snapshot

**Session filter**:
A temporary browsing criterion for Session type, status, start date, or Limited versus Unlimited size. Values selected within one criterion match any selected value, while different criteria narrow the same results; start-date endpoints are independently optional and include the entire calendar day in the selected display time zone.
_Avoid_: Session setting, saved preference

**Session sorting**:
The temporary start-date order of Sessions in the Sessions view, either newest first or oldest first. The default is newest first, and the Active session follows the same order as ended Sessions.
_Avoid_: Session ordering, Session-entry sorting, Sorting criterion

**Daily streak**:
The user's consecutive streak days, calculated from Daily streak history and displayed on main views. A date in the selected time zone becomes valid after five distinct correct Session-entry self-assessments, excluding manual actions; later result changes cannot revoke it.
_Avoid_: login streak, activity streak

**Daily streak history**:
The stored result for each study date that affects the Daily streak: valid, pause-protected, or broken. Dates use the selected time zone when earned and remain on their recorded dates after later answer corrections or time-zone changes, including older UTC-based days.
_Avoid_: derived streak, streak cache

**Streak popup**:
The monthly calendar opened by selecting the daily streak. It distinguishes valid study dates, pause-protected missed days, non-streak days and streak breaks, with a saved first day of the week and today determined in the selected time zone.
_Avoid_: streak history page

## Sessions

**Session entry**:
One Vocabulary item that a Session has presented, recording its reveal state, latest Self-assessment or manual decision, and baseline before the first card show. It has no calculated outcome while active; Session end adds the actual before-and-after Word state, Learning score, and available Learning statistics for history, while unavailable older statistics remain unknown.
_Avoid_: card progress, question state

**Session**:
One user-created sequence of Session entries. It has a start timestamp, a last-action timestamp, and an end timestamp and Session end reason when it completes or the user ends it. A user-ended Session may have no Session entries. It remains in session history after ending.
_Avoid_: run, attempt

**Session end reason**:
The recorded reason a Session ended: Completed for a finalized Limited session, completing all words for an exhausted Unlimited session, or user-ended when stopped manually. A user-ended Session retains all presented entries, including unanswered cards, and discards unpresented selections.
_Avoid_: session status, outcome

**No-matching-items start failure**:
A rejected attempt to start a Session because no Vocabulary item matches its Session settings. It creates neither an Active session nor a completed Session.
_Avoid_: empty session

**Active session**:
A Session without an end timestamp, at most one per user, which resumes with its recorded entries, latest choices, and current candidate page when applicable. Answers, Learning statistics, and Daily streak effects are immediate, while Word state, Learning score and Exercise coverage change only when the Session ends and applies those choices; starting another Session requires ending this one first.
_Avoid_: paused session

**New words session**:
A Session for New items. In both New words and Daily mix, a checked typed answer or translation choice starts Learning at Session end. A correct assessment gives one point and the corresponding exercise pass. An error or skip gives zero. Mark as known overrides the transition. Flashcards and choices without distractors retain explicit classification.
_Avoid_: quiz, test

**Learning session**:
A Session that presents Learning Vocabulary items for active recall.
_Avoid_: practice mode

**Repetition session**:
A Session that presents Known Vocabulary items for continued recall.
_Avoid_: review mode

**Daily mix session**:
A Session selecting New, Learning and Known items together, defaulting to relative shares of 20/60/20. Zero disables a group; shortages redistribute among the other enabled groups. With no sorting (the default), Learning selection weights are 1 / (1 + Learning score), with uniform selection in the other groups and no duplicates. With sorting, take the earliest items in the chosen order that fit the group quotas. Each entry uses its original Word state for classification or recall, including in typing exercises; outcomes still apply at Session end. Daily describes the balanced purpose, not a calendar quota or automatic scheduling.
_Avoid_: daily limit, spaced-repetition schedule, Sorting criterion

**Session settings**:
The user's choices for one Session: CEFR-level, Word-type, Favourite-status, Category, and Vocabulary-origin filters; Sorting criteria; Item limit; optional Daily mix shares; Exercise mode and German-to-Russian or Russian-to-German direction. Selecting no values or all values in a fixed-choice checkbox filter leaves that criterion unrestricted; the Category filter retains its literal choices. Each successful start saves the selected type and its settings in Preferences. Switching types keeps drafts until the form closes. Reset restores defaults only for the current draft. Removing a category clears it from saved filters. All available German-side grammar fields are displayed.
_Avoid_: global preferences, session type

**Item limit**:
A positive whole number in Session settings that caps the number of Vocabulary items in a Limited session. Invalid values cannot start a Session.
_Avoid_: page size, batch size

**Limited session**:
A Session with an Item limit that selects one ordered, fixed list at its start and becomes ready to finish when every entry has a Self-assessment or manual decision, remaining Active until finalized. Ending it discards unpresented selections while preserving its original selected total for history; no matching item produces a No-matching-items start failure.
_Avoid_: normal session, capped session

**Finishing wait**:
The Limited session's final review window before applying Session outcomes, controlled by the saved finishing-delay Preference and skippable with Space or the finish action. Inactivity, open menus or popups, and other app views pause the remaining time, which resumes when active again; returning from card review or refreshing starts a full wait.
_Avoid_: persisted deadline, undo window

**Sorting criterion**:
One criterion that sorts Session entries, selected from CEFR level, Word type, German translation, Favourite status, Vocabulary origin, and Last updated. The user sets the priority of the criteria and sets each to no sorting or one of two directions. If every criterion has no sorting, the app shuffles all matching items. An Unlimited session reapplies its Sorting criteria when it selects a Candidate page; shuffle randomizes each new page, while a selected page keeps its order. Outside Daily mix the default is CEFR level A1 to C2, then German translation A to Z, with all other criteria inactive.
_Avoid_: Ordering source, sort preset

**Candidate page**:
A snapshot of up to ten Vocabulary items selected for an Unlimited session before it presents them, matching the Session settings at selection and excluding already presented items. Selected candidates stay available despite later eligibility changes; a candidate becomes a Session entry only when presented.
_Avoid_: buffer, queue, batch

**Selected word**:
A Vocabulary item already chosen for the Active session, including unshown Limited entries and the current Unlimited Candidate page. Its Word state is locked against changes outside that Session until the Session ends, while German text, Russian translations, Favourite status, and Category assignments remain editable.
_Avoid_: queued external state change, eligible word

**Unlimited session**:
A Session with no fixed item limit, selecting a new Candidate page after every entry in the current page is completed and ending when no new page matches or the user stops it. Its total counts the unique union of presented words, selected candidates, and currently eligible unselected words at Session start and each new page selection; no matching initial page produces a No-matching-items start failure.
_Avoid_: all-at-once session

## Interface

**Offline readiness**:
Confirmation that this app version and the entire Default vocabulary set have been downloaded and integrity-checked for local study. It is separate from installed status and the Local copy of Learning data. Interrupted downloads are incomplete, and browser eviction can invalidate readiness.
_Avoid_: backup, cloud connection, installed app

**App update**:
A complete downloaded static build waiting to replace the current app version. Applying it requires every open app window to have no Active session, unsaved work or pending local save; prepared windows reload together. It replaces static resources without clearing Learning data or personal text.
_Avoid_: data replacement, Session outcome, dictionary progress reset


**Visual style**:
The saved study-focused or playful appearance of every app view, including forms and popups. Study is the default for older data. Style changes do not change learning rules, data, or assessment meanings; it is independent of Colour scheme.
_Avoid_: dark mode, exercise mode, gamification rules


**Pronunciation**:
User-requested spoken German text: the headword with its existing article or reflexive particle in browsing views, and also individual German forms on the visible German card side. It does not record or assess the user's speech and does not change learning progress.
_Avoid_: pronunciation exercise, pronunciation assessment

**Pronunciation speeds**:
The saved normal and slower repeat speeds, defaulting to 1.0 and 0.8, from 0.5 to 2.0 in steps of 0.1 with the slower value strictly below normal. Consecutive plays of the same text alternate speeds; another text, form, page, or card resets the sequence, which is not saved in Learning data.
_Avoid_: word-specific speed, saved playback counter

**German card side**:
The flashcard side showing the German headword, CEFR level, Word type, and all available available grammatical characteristics, comparisons and construction-specific notes. Grammar fields are not selectable.
_Avoid_: front side, question side

**Russian card side**:
The flashcard side that shows Russian translations. It always shows the CEFR level and word type, presents the first three available translations as its header, and shows any remaining translations below.
_Avoid_: back side, answer side

**Interface language**:
The Preferences value used for the app's buttons, labels, and settings. The app supports English, German, and Russian interface languages, and uses English for a first visit.
_Avoid_: translation language, vocabulary language

## Vocabulary statistics

**Learning statistics**:
The recorded number in a Vocabulary learning record of card shows, correct assessments, and incorrect assessments. A Session counts an item show only the first time it opens the item's card; revisiting it does not add another show. Replacing a completed entry's result replaces its earlier assessment statistic.
_Avoid_: score, mastery percentage

**Colour scheme**:
The saved Light, Dark or System appearance, independently combined with either Visual style. System is the default and follows device changes during use. It changes no learning data beyond this Preference.
_Avoid_: Visual style, exercise mode

**Vocabulary construction**:
A meaning or use distinguished by a German label, a German construction and its own grammar notes, such as the governed case or reflexive use. An item may contain several constructions; they supplement its word forms and remain hidden on the Russian prompt side. German-text replacements include constructions and comparison forms.
_Avoid_: Category, exercise mode
