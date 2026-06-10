import type { ArchitectureDoc } from './types';

function bullets(items: string[], indent = ''): string {
  if (!items?.length) return `${indent}- _none_\n`;
  return items.map((i) => `${indent}- ${i}`).join('\n') + '\n';
}

/** Convert an architecture document into a Markdown string. */
export function docToMarkdown(doc: ArchitectureDoc): string {
  const { overview, architecture, features } = doc;
  const out: string[] = [];

  out.push(`# ${overview.title || 'System Architecture'}\n`);

  out.push(`## Overview\n`);
  out.push(`**Purpose:** ${overview.purpose}\n`);
  out.push(`**Domain:** ${overview.domain}\n`);
  out.push(`**Actors:**\n${bullets(overview.actors)}`);
  out.push(`**System context:** ${overview.systemContext}\n`);

  out.push(`## Architecture\n`);
  out.push(`### Components\n`);
  for (const c of architecture.components) {
    out.push(`#### ${c.name}\n`);
    out.push(`${c.responsibility}\n`);
    out.push(`- **Endpoints:**\n${bullets(c.endpoints, '  ')}`);
    out.push(`- **Dependencies:**\n${bullets(c.dependencies, '  ')}`);
  }

  out.push(`### Data Entities\n`);
  for (const e of architecture.dataEntities) {
    out.push(`#### ${e.name}\n`);
    out.push(`${e.description}\n`);
    out.push(`- **Key fields:**\n${bullets(e.keyFields, '  ')}`);
    out.push(`- **Relationships:**\n${bullets(e.relationships, '  ')}`);
  }

  if (architecture.integrations.length) {
    out.push(`### External Integrations\n`);
    for (const i of architecture.integrations) out.push(`- **${i.name}:** ${i.description}`);
    out.push('');
  }

  if (architecture.security.length) {
    out.push(`### Security\n`);
    for (const s of architecture.security) out.push(`- **${s.scheme}:** ${s.description}`);
    out.push('');
  }

  if (architecture.crossCuttingConcerns.length) {
    out.push(`### Cross-cutting Concerns\n${bullets(architecture.crossCuttingConcerns)}`);
  }

  if (architecture.diagrams.length) {
    out.push(`### Diagrams\n`);
    for (const d of architecture.diagrams) {
      out.push(`#### ${d.title}\n`);
      out.push('```mermaid');
      out.push(d.mermaid.trim());
      out.push('```\n');
    }
  }

  out.push(`## Feature Specifications\n`);
  features.forEach((f, idx) => {
    out.push(`### ${idx + 1}. ${f.name}\n`);
    out.push(`${f.description}\n`);
    out.push(`**Related endpoints:**\n${bullets(f.relatedEndpoints)}`);
    out.push(`**User stories:**\n${bullets(f.userStories)}`);
    out.push(`**Business rules:**\n${bullets(f.businessRules)}`);
    out.push(`**Acceptance criteria:**\n${bullets(f.acceptanceCriteria)}`);
    out.push(`**Dependencies:**\n${bullets(f.dependencies)}`);
    out.push(`**Edge cases:**\n${bullets(f.edgeCases)}`);
  });

  return out.join('\n');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Build a standalone HTML document that renders the architecture (including
 * Mermaid diagrams) and auto-opens the print dialog. Intended to be opened in a
 * new tab and "printed" to PDF by the user.
 */
export function docToPrintableHtml(doc: ArchitectureDoc): string {
  const md = docToMarkdown(doc);
  const title = doc.overview.title || 'System Architecture';
  // Render Mermaid client-side; pass the raw Markdown to marked + mermaid via CDN.
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; line-height: 1.55; max-width: 880px; margin: 2rem auto; padding: 0 1.5rem; color: #1a1a1a; }
  h1 { border-bottom: 2px solid #eee; padding-bottom: .3rem; }
  h2 { border-bottom: 1px solid #eee; padding-bottom: .2rem; margin-top: 2rem; }
  code { background: #f4f4f5; padding: .1rem .3rem; border-radius: 4px; }
  pre { background: #f4f4f5; padding: 1rem; border-radius: 8px; overflow: auto; }
  .mermaid { background: #fff; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
<div id="content"></div>
<script type="module">
  import { marked } from 'https://cdn.jsdelivr.net/npm/marked@14/lib/marked.esm.js';
  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
  const source = ${JSON.stringify(md)};
  // Convert fenced mermaid blocks into <pre class="mermaid"> so mermaid can render them.
  marked.use({ renderer: { code(code, lang) {
    if (lang === 'mermaid') return '<pre class="mermaid">' + code + '</pre>';
    return '<pre><code>' + code.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</code></pre>';
  } } });
  document.getElementById('content').innerHTML = marked.parse(source);
  mermaid.initialize({ startOnLoad: false });
  await mermaid.run({ querySelector: '.mermaid' }).catch(() => {});
  setTimeout(() => window.print(), 400);
</script>
</body>
</html>`;
}
