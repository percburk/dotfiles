# Native UI answer mode

Every interview question goes through the harness's native question tool when the session exposes one. Pick the tool by what this session exposes, not by the model's provider. Read the matching harness section below before the first call. The exposed schema wins over any example here.

If the current mode disables the tool, stop and tell the user which mode enables it. If the session exposes no question tool at all, use the [chat fallback](#chat-fallback) and mention the mode or extension that would enable the native tool. Switch to Markdown mode only on the user's request.

## Deliver the frontier as a round

Put the whole ready frontier in one call when the tool accepts an array of questions; the user answers them together and you recompute the frontier once. When the tool takes a single question, make one call per frontier question in sequence without recomputing between them, since questions in a round are independent by construction.

Each question gives the verified context, the trade-off, and your recommended answer with its reason. Offer concrete alternatives within the tool's option limit; the tool's freeform input covers custom answers. For a value such as a path, use a freeform-only question if the tool supports one; otherwise offer a verified default against "another location". Use multi-select only for independent selections inside one question, where supported.

Return the answers to sauteing to recompute the frontier. Cancellation, an empty answer, or an unclear one leaves that question open; stop and say so.

## Chat fallback

Post the round as one chat message in the [question format](../sauteing/QUESTION-FORMAT.md), then end the turn.

Match the user's reply to the question numbers. An option letter, a clear freeform answer, or an explicit "Defer" settles a question; a missing, ambiguous, or conflicting answer leaves it open for the next round.

## Setup blockers

Raise an unknown destination or a read-only harness through the same tool, or in chat when the tool itself is what is missing.

## Harness notes

### Pi

Read the installed [ask-user skill](~/.pi/agent/npm/node_modules/pi-ask-user/skills/ask-user/SKILL.md) first, or the location Pi advertises. `ask_user` takes one question per call, so walk the round one call at a time. Set `allowFreeform: true` and `allowMultiple: false` by default. Put the investigated context and recommendation rationale in `context`. Mark the recommended option in its title.

### Cursor (IDE, Agents window, CLI)

Call `AskQuestion` with the round's questions in `questions`, stable question and option IDs, and a `title` naming the round. Options have a label and no description, so put the trade-off in the label. Put the recommended option first with the suffix "(Recommended)". Use the field names the exposed schema shows.

Run in Agent mode, which has both the question tool and file writes. Plan mode writes only its own plan artifact, so the saute plan would hit the read-only branch. Shift+Tab rotates modes on every surface, and the IDE chat also has a mode picker.

The IDE and Agents window may let you keep working while a question is open. Dependent branches still wait for the answer; if the turn ends first, the next turn resumes from the conversation. Cloud agents started from the Agents window show the same picker.

### Codex

Call `request_user_input` with the round's questions in `questions`. Each has a snake_case ID, a header of at most 12 characters, and 2 or 3 mutually exclusive options. Put the recommendation first with the suffix "(Recommended)". The client adds the freeform Other option, so leave it out of yours. For a freeform value, offer real options and let the user supply detail through Other. Ask independent decisions as separate questions.

If unavailable, ask the user to switch to a supported mode, usually `/plan`, and wait.

## Example

A two-question round in the Cursor shape. Replace the facts with verified context from the working repository.

```json
{
  "title": "Cache design, round 1",
  "questions": [
    {
      "id": "cache_location",
      "prompt": "Where should cached results live?",
      "options": [
        { "id": "memory", "label": "In memory, no new infrastructure, one cache per process (Recommended)" },
        { "id": "redis", "label": "Redis, shared across replicas, adds a service to operate" },
        { "id": "none", "label": "No cache yet, measure before adding complexity" }
      ],
      "allow_multiple": false
    },
    {
      "id": "cache_metrics",
      "prompt": "Which cache metrics ship in the first release?",
      "options": [
        { "id": "hit_rate", "label": "Hit rate (Recommended)" },
        { "id": "size", "label": "Entry count and bytes" },
        { "id": "evictions", "label": "Eviction count" }
      ],
      "allow_multiple": true
    }
  ]
}
```

References: [Cursor Agent tools](https://cursor.com/docs/agent/overview), [Cursor Agents window](https://cursor.com/docs/agent/agents-window), [Cursor CLI modes](https://cursor.com/docs/cli/using), [Cursor question schema over ACP](https://cursor.com/docs/cli/acp), [Codex request_user_input spec](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/handlers/request_user_input_spec.rs).
