# Markdown answer mode

Collect answers in one questionnaire file. It is scratch: a title and the questions, nothing else. The plan sauteing writes at the end is the record, and the questionnaire is deleted once the plan verifies.

## The questionnaire file

Path: `saute-<topic>-questions.md` at the repository root sauteing established, with a short lowercase hyphenated topic. Honor an explicit path. On collision, pick an unused numeric suffix. Keep this path distinct from the plan path.

Create the file when sauteing first needs an answer. Resolve an unknown destination or a read-only harness before that, through the question UI or chat, since the file cannot exist yet.

When the user supplies a questionnaire path, or the session already names one, read that file in full instead of creating a new one. Its answered questions are accepted decisions; its blank ones are open. Rebuild the frontier from there. If the file sits under a different repository root than the current one, settle that with the user before editing anything.

## Writing a round

When sauteing has a ready frontier, append it to the file in the [question format](../sauteing/QUESTION-FORMAT.md), with a blank `Answer:` line after each recommendation. The file opens with `# <Topic>`.

Read the saved file back to check the round. In chat, report the exact path and how to answer: an option letter, a freeform answer, or "Defer" with a reason on the Answer line; comma-separated letters for a multi-select question; blank leaves the question open. Then end the turn.

## Reading answers back

When the user says the file is ready or invokes `saute-me-md` with its path, read the latest file from disk in full.

Match answers to their question numbers. An option letter, a clear freeform answer, or an explicit "Defer" settles a question. A blank line, a deleted question, or conflicting letters leaves it open. Keep any extra notes the user wrote.

Compare with decisions accepted earlier in the session. When an earlier answer changed, reopen that decision and its dependents, and mark plan details built on them for revision. A deferral stays visible, with whether it blocks implementation.

Edit the file in place: preserve prior questions and the user's answer text; append only new questions and clarifications. Open questions stay where they are, without a duplicate.

Return the parsed answers to sauteing to recompute the frontier.

## Finishing

When the last substantive answer is read, continue in the same turn to sauteing's inventory reconciliation and plan write. The plan is a new file written from `PLAN-FORMAT.md`; every answer folds into it. Once sauteing has read the plan back and verified it, delete the questionnaire and say so in the same message as the plan path. If the user stopped the session, end without writing and leave the questionnaire as is.
