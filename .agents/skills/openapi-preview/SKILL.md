---
name: openapi-preview
description: Generate and open clean standalone Swagger UI documentation from one or more local OpenAPI YAML or JSON files. Use when explicitly invoked with /openapi-preview and @-mentioned API specifications.
disable-model-invocation: true
---

# OpenAPI Preview

Generate a browser-friendly API reference from one or more local OpenAPI
documents. Multiple documents are displayed as tabs in one preview.

## Input

Require at least one existing `.yaml`, `.yml`, or `.json` file. Prefer paths
from `@` mentions. If no file is supplied, ask the user to provide one.

## Run

Execute:

```bash
bash ~/.cursor/skills/openapi-preview/scripts/generate-preview.sh \
  "<spec-path>" ["<additional-spec-path>" ...]
```

The script validates and bundles the document, embeds it and Swagger UI into
one self-contained HTML file, and opens it in the default browser. A single
input creates `<spec-name>-preview.html`; multiple inputs create
`openapi-preview.html` beside the first input. Previews default to dark mode
and include a light/dark toggle that remembers the viewer's preference.

If the script fails, report its error output and do not claim a preview was
created. On success, tell the user the generated HTML path.

Do not modify the source specification.
