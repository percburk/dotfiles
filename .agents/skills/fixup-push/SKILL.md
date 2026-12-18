---
name: fixup-push
description: >
  Use when the user invokes /fixup-push to publish a reviewed fixup pass for an open GitHub PR. Do NOT use for ordinary commits or pushes.
disable-model-invocation: true
---

# Fixup push

This invocation approves only the reviewed changes and replies for one pass. Read the [pass procedure](../fixup-start/SKILL.md) and the [review reference](../fixup-start/references/review.md).

## 1. Confirm the review

Load the current branch's ledger. Stop if missing. Run only the live reads and PR identity checks from step 1 of the pass. Confirm repository, branch, PR, local HEAD, patch or merge tree and remaining reply targets still match the review or recorded retry state. Stop for review on drift. Preserve unrelated staged, unstaged and untracked work.

Apply user answers to Ask entries. If an answer changes code, regenerate the fixup-only patch or resolved merge tree and repeat step 5 of the pass, including verification. For any revised fixes, changed drafts, or remaining questions, save the updated review, show it, and stop. Publication requires another `/fixup-push`.

## 2. Integrate and verify

Fetch the PR branch from `origin`. Require the fetched tip and live PR head to agree.

- If the tip matches the recorded fixup commit, mark the push verified even if the last attempt timed out. Skip the push, but still complete step 3.
- If the tip matches the original remote head and no push was verified, continue with the pending work.
- Otherwise stop for reconciliation. Only on a first attempt with a clean, strictly behind branch and no pending merge, fast-forward with `git merge --ff-only origin/<branch>` and stop for a fresh review. Never integrate unexpected commits during a retry.

Rerun every recorded check before committing or pushing. If unrelated edits are present, use a temporary detached worktree. Check out the recorded commit if one exists. Otherwise use the reviewed starting HEAD with only the saved patch applied. For an uncommitted merge, stop if the checkout no longer matches the resolved tree. Run checks in the corresponding directories there. Remove only the temporary worktree you created. If isolation is unavailable, stop and ask. On failure, show the command and output, keep the ledger and stop.

## 3. Commit only the reviewed changes

For replies alone, skip commit creation. If a commit is already recorded, verify it against HEAD, the expected parents, and the reviewed patch or merge tree. Skip commit creation and continue with index reconciliation and reply checks below.

For a new merge commit, verify both parents and `git write-tree` against the ledger and confirm no unresolved entries. Commit the reviewed merge without staging anything else. Record the SHA immediately.

For new ordinary fixes, make one commit with a summary and one bullet per fix:

1. Record the real index tree with `git write-tree`. In a temporary `GIT_INDEX_FILE`, use `git read-tree` on that tree, apply the reviewed patch with `git apply --cached`, and record the expected updated tree with `git write-tree`. Scope the temporary index to individual commands. Stop if the patch overlaps user work or cannot be isolated.
2. Reinitialize the temporary index with `git read-tree HEAD`. Apply only the reviewed patch with `git apply --cached` and compare the staged diff to the review. Stop on mismatch.
3. Commit with the temporary index. Record the SHA immediately. Remove only the temporary index.

For every ordinary commit, including retries, compare the real `git write-tree` to the saved trees. If it still matches the original, apply the patch once with `git apply --cached`. If it already matches the expected result, leave it alone. Otherwise stop and ask. Require the expected tree, the reviewed commit diff, and preserved staged and unstaged user edits before continuing. On failure, retain the ledger and patch for recovery.

Replace each fixup `{sha}` with the recorded commit's short SHA. Stop if any placeholder remains or any reply cites an unverified fix. Complete these checks even on a reply-only retry.

## 4. Publish the pass

Confirm only reviewed commits would go out. Push a pending commit with `git push origin "HEAD:refs/heads/$branch"` using the verified branch. Never force. Before posting, confirm the live PR head matches the verified commit, or the original remote head for a replies-only pass. On rejection or uncertain state, stop and retain the ledger.

Post remaining drafts per Replies in the review reference. Resolve only Bugbot threads. Leave teammate threads open. On any failure, report progress and keep the ledger for `/fixup-push` to retry. Delete the ledger and patch only after all approved actions succeed.

## 5. Report and resume

Report the PR link, published SHA if any and reply results. After a push, follow step 6 of the pass procedure for the new head, then refresh from step 1. For replies alone refresh immediately. Prepare new fixes locally without asking first. Pause for a new `/fixup-push` before any further publication.
