---
name: fixup-push-v2
description: >
  Use when the user invokes /fixup-push-v2 to publish a reviewed fixup pass for an open GitHub PR. Do NOT use for ordinary commits or pushes.
disable-model-invocation: true
---

# Fixup push v2

Publish only the changes and replies approved for this pass. On failure or ambiguity, stop, report progress and retain the ledger and patch for retry.

## 1. Confirm the review

Load the current branch's ledger per the [review reference](../fixup-start-v2/references/review.md). Stop if missing. Repeat only the PR identity checks in step 1 of the [pass procedure](../fixup-start-v2/SKILL.md). Match the repository, PR, branch, viewer, local HEAD and reviewed patch or merge tree against the ledger, including recorded progress.

Fetch the PR branch from `origin`. Require the fetched tip and live PR head to agree and match either the original remote head or the recorded fixup commit. On mismatch, stop for fresh review without integrating changes. For interrupted publication, follow Recovery in the review reference before checking reply targets.

Compare each remaining target on the verified PR with the reviewed discussion and recorded replies. Look up threads by ID, including resolved ones. When the live head matches the recorded fixup commit, accept moved or outdated lines from that push on any thread. A Bugbot thread becoming resolved is also expected. Stop for material changes to the discussion.

Apply answers to Ask items. If questions remain or fixes or drafts change, repeat step 5 of the pass and stop for a new `/fixup-push-v2`.

## 2. Publish the reviewed changes

For replies alone or a verified push, go to step 3. Preserve unrelated edits and staging throughout. Stop if you cannot isolate the reviewed changes.

1. Rerun every recorded check on the reviewed changes alone. Use a temporary worktree if needed and remove it afterward. On failure show the command and output.
2. If no commit is recorded, commit only the reviewed patch or pending merge in one commit. Record its SHA immediately.
3. Verify the parents and exact diff or resolved merge tree against the review. Confirm user work is intact and only reviewed changes would go out. Push with `git push origin "HEAD:refs/heads/$branch"`. Never force.
4. Confirm the live PR head matches the pushed commit, then record push success even if there are no replies.

## 3. Post replies

Before posting, require the live PR head to match the verified commit or, for replies alone, the original remote head. Replace `{sha}` with the verified short SHA. Stop on leftover placeholders or unverified citations.

Follow Replies in the review reference. Repeat step 1's target check before each reply or resolution. Post each approved reply once, even on an already resolved Bugbot thread. Leave teammate threads open.

After recording the reply URL, resolve only still-open Bugbot threads. If another actor resolves one during the attempt, recheck by ID. Confirm `isResolved: true`, record it and continue without asking.

## 4. Resume the loop

Once all approved actions succeed, remove the ledger and patch. Report the PR link, published SHA if any and reply results. After a verified push, including on retry, resume the pass procedure at step 6. For replies alone, resume at step 1. Prepare further fixes locally and pause before publishing again.
