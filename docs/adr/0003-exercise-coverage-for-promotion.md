# Require exercise coverage in both directions for automatic promotion

Automatic Learning-to-Known promotion requires the existing score threshold and
one successful recall in each of the three exercises in both directions. Six
explicit requirements respect the user's bidirectional-learning requirement;
future exercises cannot silently add new requirements. The existing consecutive
score remains the repetition requirement instead of inventing another count.

Coverage is saved only at Session end from its final decision. A final mistake
removes the failed exercise/direction, leaving the other evidence intact. A new
Learning cycle resets all six. Explicit manual/classification Known choices
remain user decisions. Existing Known items and scores are preserved; older
Learning records have no inferred passes because history does not reliably
identify their current Learning cycle. Old ended history remains unchanged.

German and Russian typing share the existing exercise identifier. An optional
typing-direction field enables German prompts while absent fields preserve old
German-answer behavior, including Active sessions. Russian accepts one recorded
translation with case/е/ё and optional note normalization; German keeps strict
spelling. Revealed typed/choice answers and insufficient-choice fallback cannot
earn coverage. Flashcard recall remains a self-assessment after reveal. A final
user correction of a submitted answer can qualify; retries replace the original
decision rather than add successes. Pronunciation playback is not an assessed
exercise and grants no coverage.
