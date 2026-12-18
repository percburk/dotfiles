---
name: code-review
description: Review committed changes since a branch, tag or commit. Check repository standards and the supplied or discoverable requirements independently. Use for branch and PR reviews or requests to review since a fixed point.
---

# Code review

Review the same committed diff on two independent axes. Standards checks how the code is written. Spec checks whether it does what was requested. Keep their findings separate.

## Pin the comparison

Use the fixed point the user supplied, or the PR base for a named PR. Ask if the base is unclear. Run from the repository root. Resolve the base and `HEAD` to full commit IDs with `git rev-parse --verify --end-of-options '<ref>^{commit}'`, passing each revision as one safely quoted argument. If reviewing a PR, verify the local head matches the requested revision.

Record `git merge-base <base> <head>`, `git diff --name-status <base>...<head>` and `git log --oneline <base>..<head>` using those IDs. Stop on an unresolved revision, missing merge base or empty diff. Uncommitted files are outside this comparison. Never switch branches, fetch or modify files to run a review.

## Prepare the two briefs

- **Standards:** Find applicable repo guidance at the pinned head, including contributing guides, coding standards and directory-specific instructions. Pass the relevant paths and the full [standards baseline](references/standards.md). For each violation cite the documented rule and changed code. For each possible smell quote the hunk and label it a judgement call. Repo rules take precedence. Skip checks enforced by tooling.
- **Spec:** Start with the user's requirements or supplied file. Otherwise use the PR description, clearly linked issues or a matching local spec. Use available read-only integrations for explicit references. Pass the relevant text with source labels, or tracked paths at the pinned commit. Ask the agent to report missing, partial, incorrect and unrequested behavior, citing the requirement and code for each finding. Distinguish inaccessible sources from absent requirements. If no usable spec exists, skip this axis and report `no spec available`.

## Run the review

Launch one Pi `code-review-axis` subagent per available axis in parallel, with fresh context and `cwd` set to the repository root. Under Cursor use `pi__subagent`. Give each only its own brief, the full `base`, `head` and merge-base SHAs, and the commit summary. Ask for evidence with paths and line numbers in under 400 words per axis, plus any gaps in coverage.

The agent inspects the repository through `git_read` only. Use `files` and `diff` with `base` and `head` for the three-dot comparison. Narrow by `path` and page as needed. Use `show` or `search` at the pinned head or the merge base for old lines. Supply external requirements in the brief. Do not ask children to run shell commands, fetch issues or read the working tree.

## Report

Present `## Standards` and `## Spec` separately. Keep the reports intact apart from light editing. Mark failed or incomplete reviews explicitly, never as clean. End with a one-line summary of finding counts and the worst issue within each completed axis. Do not merge or rank findings across axes.
