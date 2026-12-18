#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const [cssPath, bundlePath, outputPath, ...specPairs] = process.argv.slice(2);

if (
  !cssPath ||
  !bundlePath ||
  !outputPath ||
  specPairs.length < 2 ||
  specPairs.length % 2 !== 0
) {
  console.error(
    "Usage: render-swagger.js <swagger.css> <swagger-bundle.js> <output.html> <source> <spec.json> [...]",
  );
  process.exit(2);
}

const css = fs
  .readFileSync(cssPath, "utf8")
  .replace(/<\/style/gi, "<\\/style");
const bundle = fs
  .readFileSync(bundlePath, "utf8")
  .replace(/<\/script/gi, "<\\/script");

function titleCase(value) {
  return value
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

const definitions = [];
for (let index = 0; index < specPairs.length; index += 2) {
  const sourcePath = specPairs[index];
  const specPath = specPairs[index + 1];
  const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
  const fileName = path.basename(sourcePath, path.extname(sourcePath));
  const documentTitle = String(spec.info?.title || titleCase(fileName));
  const label = documentTitle.replace(/\s+(BFF\s+)?API$/i, "").trim();

  definitions.push({
    id: `api-${definitions.length}`,
    label: label || documentTitle,
    title: documentTitle,
    version: String(spec.info?.version || ""),
    openapi: String(spec.openapi || spec.swagger || ""),
    spec,
  });
}

const embeddedDefinitions = JSON.stringify(definitions).replace(/</g, "\\u003c");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>OpenAPI Preview</title>
  <script>
    (() => {
      let savedTheme;
      try {
        savedTheme = localStorage.getItem("openapi-preview-theme");
      } catch {}
      const theme = savedTheme === "light" ? "light" : "dark";
      document.documentElement.dataset.theme = theme;
      document.documentElement.classList.toggle("dark-mode", theme === "dark");
    })();
  </script>
  <style>${css}</style>
  <style>
    :root {
      color-scheme: light;
      --brand: #5835d0;
      --brand-dark: #2b1b69;
      --surface: #fafafa;
      --panel: #ffffff;
      --panel-muted: #f3f1f8;
      --ink: #172033;
      --muted: #5c667a;
      --line: #dedbea;
      --input: #ffffff;
      --code: #2e2551;
      --shadow: rgb(31 23 63 / 10%);
      --header-start: #231755;
      --header-end: #2b1b69;
      --header-glow: #7a5bea;
      --tab-active-bg: #ffffff;
      --tab-active-ink: #30206f;
    }
    :root[data-theme="dark"] {
      color-scheme: dark;
      --brand: #49cc90;
      --brand-dark: #151a1e;
      --surface: #1b2023;
      --panel: #20262a;
      --panel-muted: #272e33;
      --ink: #f1f3f5;
      --muted: #b9c0c6;
      --line: #3b444a;
      --input: #12171a;
      --code: #e6edf3;
      --shadow: rgb(0 0 0 / 32%);
      --header-start: #171c20;
      --header-end: #242b30;
      --header-glow: #175b3e;
      --tab-active-bg: #49cc90;
      --tab-active-ink: #101613;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--surface);
      color: var(--ink);
      transition: background 120ms ease, color 120ms ease;
    }
    .page-header {
      background:
        radial-gradient(circle at 85% 0%, var(--header-glow) 0, transparent 32rem),
        linear-gradient(125deg, var(--header-start), var(--header-end));
      color: white;
      padding: 1.75rem max(1.25rem, calc((100vw - 1460px) / 2));
    }
    .page-header__top {
      display: flex;
      gap: 1rem;
      align-items: flex-start;
      justify-content: space-between;
    }
    .page-header__eyebrow {
      margin: 0 0 0.5rem;
      color: #d8cffb;
      font: 700 0.75rem/1.2 system-ui, sans-serif;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .page-header h1 {
      margin: 0;
      font: 750 clamp(1.8rem, 4vw, 2.6rem)/1.15 system-ui, sans-serif;
    }
    .page-header__meta {
      margin-top: 0.7rem;
      color: #eeeaff;
      font: 0.9rem/1.4 system-ui, sans-serif;
    }
    .api-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
      margin-top: 1.35rem;
    }
    .api-tabs button {
      border: 1px solid rgb(255 255 255 / 35%);
      border-radius: 8px;
      padding: 0.7rem 0.9rem;
      background: rgb(255 255 255 / 9%);
      color: white;
      cursor: pointer;
      font: 650 0.88rem/1 system-ui, sans-serif;
    }
    .api-tabs button:hover { background: rgb(255 255 255 / 17%); }
    .api-tabs button[aria-selected="true"] {
      border-color: var(--tab-active-bg);
      background: var(--tab-active-bg);
      color: var(--tab-active-ink);
    }
    .theme-toggle {
      display: inline-flex;
      flex: 0 0 auto;
      gap: 0.45rem;
      align-items: center;
      border: 1px solid rgb(255 255 255 / 35%);
      border-radius: 8px;
      padding: 0.65rem 0.8rem;
      background: rgb(255 255 255 / 9%);
      color: white;
      cursor: pointer;
      font: 650 0.88rem/1 system-ui, sans-serif;
    }
    .theme-toggle:hover { background: rgb(255 255 255 / 17%); }
    .swagger-ui {
      max-width: 1500px;
      margin: 0 auto;
      padding: 1rem;
    }
    .swagger-ui .topbar { display: none; }

    :root[data-theme="dark"] .page-header__eyebrow { color: #9fe3c3; }
  </style>
</head>
<body>
  <header class="page-header">
    <div class="page-header__top">
      <div>
        <p class="page-header__eyebrow">OpenAPI Preview</p>
        <h1 id="api-title"></h1>
      </div>
      <button id="theme-toggle" class="theme-toggle" type="button">
        <span class="theme-toggle__icon" aria-hidden="true"></span>
        <span class="theme-toggle__label"></span>
      </button>
    </div>
    <div id="api-meta" class="page-header__meta"></div>
    <nav id="api-tabs" class="api-tabs" aria-label="API document"></nav>
  </header>
  <div id="swagger-ui"></div>
  <script>${bundle}</script>
  <script>
    const definitions = ${embeddedDefinitions};
    const operationMethods = new Set([
      "get", "put", "post", "delete", "options", "head", "patch", "trace"
    ]);
    const tabs = document.getElementById("api-tabs");
    const themeToggle = document.getElementById("theme-toggle");

    function renderThemeToggle() {
      const isDark = document.documentElement.dataset.theme === "dark";
      themeToggle.setAttribute("aria-pressed", String(isDark));
      themeToggle.querySelector(".theme-toggle__icon").textContent =
        isDark ? "☀" : "☾";
      themeToggle.querySelector(".theme-toggle__label").textContent =
        isDark ? "Light mode" : "Dark mode";
    }

    themeToggle.addEventListener("click", () => {
      const nextTheme =
        document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = nextTheme;
      document.documentElement.classList.toggle(
        "dark-mode",
        nextTheme === "dark"
      );
      try {
        localStorage.setItem("openapi-preview-theme", nextTheme);
      } catch {}
      renderThemeToggle();
    });
    renderThemeToggle();

    function operationCount(spec) {
      return Object.values(spec.paths || {}).reduce(
        (total, pathItem) =>
          total + Object.keys(pathItem || {}).filter((key) =>
            operationMethods.has(key.toLowerCase())
          ).length,
        0
      );
    }

    function renderApi(index) {
      const selected = definitions[index];
      document.getElementById("api-title").textContent = selected.title;
      document.getElementById("api-meta").textContent = [
        operationCount(selected.spec) + " operations",
        selected.openapi ? "OpenAPI " + selected.openapi : "",
        selected.version ? "Version " + selected.version : ""
      ].filter(Boolean).join(" • ");
      document.title = selected.title + " — OpenAPI Preview";

      document.querySelectorAll(".api-tabs button").forEach((button, buttonIndex) => {
        button.setAttribute("aria-selected", String(buttonIndex === index));
      });

      document.getElementById("swagger-ui").replaceChildren();
      window.ui = SwaggerUIBundle({
        spec: selected.spec,
        dom_id: "#swagger-ui",
        deepLinking: false,
        displayOperationId: true,
        displayRequestDuration: true,
        docExpansion: "list",
        filter: true,
        showExtensions: true,
        showCommonExtensions: true,
        supportedSubmitMethods: [],
        validatorUrl: null
      });
    }

    definitions.forEach((definition, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = definition.label;
      button.setAttribute("role", "tab");
      button.addEventListener("click", () => renderApi(index));
      tabs.appendChild(button);
    });

    renderApi(0);
  </script>
</body>
</html>
`;

fs.writeFileSync(outputPath, html);
