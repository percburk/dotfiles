# Plan format

Record what was decided and why. Add a section only when it earns its space. A fresh implementation session should be able to act on the plan without reading the interview.

Start with this:

```markdown
# <Topic>

<1 to 3 sentences: what will change, why, and the agreed scope.>

## Plan
1. <Concrete implementation step, with affected paths and dependencies where known.>

## Validation
- <Observable acceptance criterion and how to test it.>
```

Add scope exclusions, decision rationale, rejected alternatives, risks, and deferred work only where they affect implementation or explain a non-obvious choice. Always list unresolved implementation blockers. Mark assumptions as assumptions.

## References

When the inventory has entries, add a compact `## References` list. One entry per item; omit empty categories.

- Jira ticket: key, title, URL. Carry its requirements and acceptance criteria into the plan, and note approved departures and retrieval limits.
- Screenshot: root-relative path when inside the working repository, absolute path when outside, or URL, with a short description. Label a path unverified when tools could not reach it, temporary when it is an attachment path, and unavailable when the user acknowledged no location exists.
- Reference repository: local root when known, remote URL when supplied, relevant file paths, and intended use. Note when no local checkout is known.
