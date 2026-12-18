---
name: sauteing
description: Shared interview process behind saute-me, saute-me-md, and saute-me-vox; writes a plan file at the repository root.
disable-model-invocation: true
---

# Sauteing

Interview the user relentlessly until you reach a shared understanding, then write the agreed plan to a file at the repository root. You are planning, not building. The plan, and any questionnaire the answer mode keeps, are the only files you write, even when the mode allows edits and every step is agreed. Building waits until the user asks for it.

## Answer mode

The entry skill loads an **answer mode** before this file. It supplies three things: how to deliver the ready frontier, how to read answers back, and how to raise a setup blocker (unknown destination, read-only harness, missing tool). Every question in this process and in [JIRA-CONTEXT.md](JIRA-CONTEXT.md) goes through it. A file-based mode pauses the interview across turns; on resume, rebuild the frontier from the file's answers.

If no answer mode is loaded, ask the user to invoke `saute-me` (native UI), `saute-me-md` (editable questionnaire), or `saute-me-vox` (chat) and stop.

## 1. Establish context

Resolve the working repository root with `git rev-parse --show-toplevel` in the current worktree. If there is no repository or the root is ambiguous, ask the user to choose one. The destination is the repository the plan is for, not a skill folder or a reference repository.

Start an **inventory** of every Jira ticket, screenshot, and reference repository mentioned so far, including material from before this invocation. For each, record where it is, what it shows, and which decisions it informs. Add to the inventory whenever a new reference appears.

## 2. Fetch Jira context

If the inventory holds a Jira key or URL, read [JIRA-CONTEXT.md](JIRA-CONTEXT.md) and complete its investigation before asking questions that depend on the ticket. Repeat for tickets introduced later.

## 3. Work the design tree

Map the plan as a **design tree**: every decision branches into the decisions that hang off it. Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are settled, so you can ask it now without guessing another answer. Deliver the whole frontier each round through the answer mode. Each question carries one decision, concrete alternatives where they exist, and your recommended answer with its reason. Then wait.

Each round of answers reshapes the tree. Recompute the frontier, carry unanswered questions forward, and ask what the new answers unblocked. A question that depends on another still-open question belongs to a later round. When an earlier answer changes, reopen its dependents and mark affected plan details for revision.

Finding facts is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, tickets), dispatch a sub-agent to find it. A running exploration is an unsettled prerequisite: only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now, unless the answer mode holds the round. Decisions are the user's: put each to them and wait.

Cover goals, scope, constraints, behavior, design choices, failure cases, testing, and rollout where they apply. Keep three lists distinct: agreed decisions, rejected alternatives with rationale, and open questions. Only an explicit answer from the user settles a decision; a blank, or your own recommendation, leaves it open.

The tree is done when every branch is settled or the user has explicitly deferred it. Record deferred items that block implementation as blockers. A frontier emptied by pending research or unanswered prerequisites still has work in flight; wait for it.

## 4. Reconcile the inventory

Check the inventory against the whole session, including any questionnaire answers. Every screenshot and reference repository gets a record in the shape [PLAN-FORMAT.md](PLAN-FORMAT.md) describes, whether or not it changed the design. Verify local paths with tools. For a pasted image with no visible path, check attachment metadata first, then ask for the saved path through the answer mode. Copying assets or cloning repositories needs separate approval.

Done when every inventory item has a recorded location or a user-acknowledged note that none is available.

## 5. Write and verify the plan

An empty frontier and a reconciled inventory confirm the plan, not the build. Read [PLAN-FORMAT.md](PLAN-FORMAT.md) and write the plan in the same turn.

Save to `<repository-root>/saute-<topic>.md` with a short lowercase hyphenated topic, or to the filename the user requested at the root. On collision, pick an unused numeric suffix; updating an existing file needs the user's explicit permission after you read it.

If the harness is read-only, ask the user to enable writing this one document and stop. If the user has stopped the session, stop without writing.

Read the saved plan back. Verify its location, its agreement with the user's decisions, its validation criteria, and its coverage of every ticket, screenshot, reference repository, and acknowledged blocker in the inventory. Fix omissions. Report the plan path and remaining blockers. Stop.
