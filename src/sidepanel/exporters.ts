import { docToMarkdown, docToPrintableHtml } from '../lib/markdown';
import type { ArchitectureDoc } from '../lib/types';

function safeFilename(name: string): string {
  return (name || 'architecture').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();
}

/** Trigger a Markdown download via the downloads API. */
export async function downloadMarkdown(doc: ArchitectureDoc): Promise<void> {
  const md = docToMarkdown(doc);
  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  try {
    await chrome.downloads.download({
      url,
      filename: `${safeFilename(doc.overview.title)}-architecture.md`,
      saveAs: true,
    });
  } finally {
    // Revoke after a delay so the download can start.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/** Open a printable HTML rendering in a new tab; the page auto-invokes print → save as PDF. */
export function openPrintableHtml(doc: ArchitectureDoc): void {
  const html = docToPrintableHtml(doc);
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
