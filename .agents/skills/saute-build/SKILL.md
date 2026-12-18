---
name: saute-build
description: Implement a saute plan file written by saute-me, saute-me-md, or saute-me-vox.
disable-model-invocation: true
---

# Saute build

Build the plan. Its decisions are settled; when the code contradicts it or a step needs a decision it leaves open, ask the user and give your recommendation.

1. Find the plan: the path given, else the plan written this session, else the only `saute-*.md` at the repository root. If there are none or several, ask which.
2. If it lists unresolved blockers, ask whether to build around them or stop.
3. Implement the `## Plan` steps.
4. Run the `## Validation` checks and fix failures. Report each result, including checks you could not run.
