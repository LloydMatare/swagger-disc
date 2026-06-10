# Swagger → Architecture

A Chrome (Manifest V3) extension that captures an OpenAPI/Swagger specification from any
website and uses the OpenAI API to generate a **detailed system architecture** and
**feature specifications**, rendered in an interactive side panel with Markdown/PDF export.

## Features

- **Three ways to get a spec**
  - Auto-detect from the open page (Swagger UI `window.ui`, Redoc `spec-url`, inline config, `<script>` references).
  - Paste a spec URL, or raw JSON/YAML.
  - Network sniffing: the background worker records request URLs that look like a spec (e.g. `/v3/api-docs`, `*.json` with a JSON content type) so you can load them with one click.
- **Robust parsing** of OpenAPI 3.x and Swagger 2.0 (JSON or YAML), with a compaction pass that keeps the structure (paths, operations, parameters, request/response schema shapes, schema names, security) within a token budget.
- **Structured generation** via OpenAI Structured Outputs (JSON Schema), producing a typed document: overview, architecture (components, data entities, integrations, security, cross-cutting concerns, Mermaid diagrams) and per-feature specs (user stories, business rules, acceptance criteria, dependencies, edge cases).
- **Interactive side panel** with tabs, collapsible cards, and rendered Mermaid diagrams.
- **Export** to Markdown (download) or PDF (printable view → "Save as PDF").

## Prerequisites

- Node.js 18+ (developed on Node 22)
- Google Chrome / Chromium 116+ (for `chrome.sidePanel.open` and `world: 'MAIN'` scripting)
- An OpenAI API key

## Install & build

```bash
npm install
npm run build      # outputs the unpacked extension to dist/
# or, for development with HMR:
npm run dev
```

Then load it in the browser:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder (after `npm run build`).
   - For `npm run dev`, CRXJS writes a live `dist/` that hot-reloads.

## Usage

1. Click the extension's toolbar icon to open the side panel.
2. Open **Settings** and paste your OpenAI API key (and optionally pick a model).
3. On a page with API docs, click **Detect from current page** — or paste a URL / JSON / YAML.
4. Review the parsed summary, then click **Generate architecture**.
5. Browse the result tabs and **Export .md** or **Export PDF**.

## Architecture

Four cooperating contexts:

- `src/background/index.ts` — service worker: enables open-on-action-click for the side
  panel and records candidate spec URLs via `chrome.webRequest` (response bodies are not
  exposed by `webRequest`, so the panel re-fetches the chosen URL).
- `src/sidepanel/*` — the main React UI. Detection injects functions into the page via
  `chrome.scripting.executeScript` (ISOLATED world for the DOM, MAIN world for Swagger UI
  globals). Spec fetching and OpenAI calls run here; as an extension page with host
  permissions it is exempt from page CORS.
- `src/options/*` — settings (API key, model, base URL, limits) stored in `chrome.storage.local`.
- `src/lib/*` — shared logic: `openapi.ts` (parse/compact), `openai.ts` (client),
  `architectureSchema.ts` (prompt + JSON schema), `markdown.ts` (Markdown/printable HTML),
  `settings.ts`, `messages.ts`, `types.ts`.

## Permissions

- `sidePanel` — host the UI in the browser side panel.
- `storage` — persist settings.
- `scripting` + `activeTab` + `tabs` — inject detection functions into the active tab and read its URL.
- `webRequest` — observe request URLs to suggest spec candidates (read-only; no blocking).
- `downloads` — save the exported Markdown file.
- `host_permissions: <all_urls>` — fetch specs from any origin and observe requests across sites.

## Notes & limitations

- **API key storage:** the key lives in `chrome.storage.local`. This is appropriate for a
  personal/developer tool but cannot be fully hidden from someone with local access. For a
  distributed product, route requests through a backend proxy and set the **API base URL**
  to that proxy.
- **Large specs** are compacted and, if still over the character budget, truncated. Increase
  the limit in Settings or generate per-tag if needed.
- **YAML/JSON only**; `$ref`s are reduced to schema names rather than fully dereferenced —
  sufficient context for the model without exploding token usage.
- The PDF export opens a new tab that renders Markdown + Mermaid (via CDN) and triggers the
  print dialog; choose "Save as PDF".
