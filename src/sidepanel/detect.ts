import { getCandidates } from '../lib/messages';
import type { SpecCandidate } from '../lib/types';

export interface DetectResult {
  tabId: number | null;
  tabUrl: string | null;
  candidates: SpecCandidate[];
  inlineSpec: string | null;
  inlineSpecSource: string | null;
}

interface DomCandidate {
  url: string;
  reason: string;
}

// --- Injected functions (must be self-contained; no outer-scope references) ---

/** Runs in the page's ISOLATED world: scans the DOM for spec references. */
function scanDomForSpecs(): DomCandidate[] {
  const out: DomCandidate[] = [];
  const push = (u: string | null, reason: string) => {
    if (!u) return;
    try {
      out.push({ url: new URL(u, location.href).href, reason });
    } catch {
      /* ignore invalid URL */
    }
  };

  document
    .querySelectorAll('redoc[spec-url]')
    .forEach((el) => push(el.getAttribute('spec-url'), 'Redoc spec-url'));
  document
    .querySelectorAll('link[rel="openapi"], link[type*="openapi"]')
    .forEach((el) => push(el.getAttribute('href'), 'link element'));
  document.querySelectorAll('script[src]').forEach((el) => {
    const src = el.getAttribute('src') || '';
    if (/api-docs|openapi|swagger/i.test(src)) push(src, 'script src');
  });

  const inline = Array.from(document.querySelectorAll('script:not([src])'))
    .map((s) => s.textContent || '')
    .join('\n');
  const re = /url\s*:\s*["'`]([^"'`]+)["'`]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inline))) {
    if (/api-docs|openapi|swagger|\.json|\.ya?ml/i.test(m[1])) push(m[1], 'inline config url');
  }
  return out;
}

/** Runs in the page's MAIN world: reads Swagger UI globals if present. */
function readPageSpecGlobals(): { specStr: string | null; url: string | null } {
  const res: { specStr: string | null; url: string | null } = { specStr: null, url: null };
  try {
    const ui = (window as unknown as { ui?: any }).ui;
    if (ui && ui.specSelectors) {
      if (typeof ui.specSelectors.url === 'function') res.url = ui.specSelectors.url() || null;
      if (typeof ui.specSelectors.specStr === 'function') {
        const str = ui.specSelectors.specStr();
        if (str && String(str).length > 2) res.specStr = String(str);
      }
    }
  } catch {
    /* page globals not accessible */
  }
  return res;
}

function commonEndpointGuesses(tabUrl: string | null): SpecCandidate[] {
  if (!tabUrl) return [];
  try {
    const origin = new URL(tabUrl).origin;
    return ['/v3/api-docs', '/v2/api-docs', '/swagger.json', '/openapi.json', '/swagger/v1/swagger.json'].map(
      (p) => ({ url: origin + p, reason: 'common endpoint (guess)' }),
    );
  } catch {
    return [];
  }
}

/** Detect candidate specs on the active tab using DOM, page globals, and network sniffing. */
export async function detectActiveTab(): Promise<DetectResult> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const result: DetectResult = {
    tabId: tab?.id ?? null,
    tabUrl: tab?.url ?? null,
    candidates: [],
    inlineSpec: null,
    inlineSpecSource: null,
  };
  if (!tab?.id) return result;
  const tabId = tab.id;

  const merged = new Map<string, string>();
  const add = (url: string, reason: string) => {
    if (url && !merged.has(url)) merged.set(url, reason);
  };

  try {
    const res = await chrome.scripting.executeScript({ target: { tabId }, func: scanDomForSpecs });
    (res[0]?.result as DomCandidate[] | undefined)?.forEach((c) => add(c.url, c.reason));
  } catch {
    /* restricted page (chrome://, web store, etc.) */
  }

  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: readPageSpecGlobals,
    });
    const g = res[0]?.result as { specStr: string | null; url: string | null } | undefined;
    if (g?.url) {
      try {
        add(new URL(g.url, tab.url ?? undefined).href, 'Swagger UI config');
      } catch {
        add(g.url, 'Swagger UI config');
      }
    }
    if (g?.specStr) {
      result.inlineSpec = g.specStr;
      result.inlineSpecSource = 'Swagger UI (window.ui)';
    }
  } catch {
    /* main world not accessible */
  }

  (await getCandidates(tabId)).forEach((c) => add(c.url, c.reason));

  // Append low-confidence guesses that the user can try.
  commonEndpointGuesses(tab.url ?? null).forEach((c) => add(c.url, c.reason));

  result.candidates = [...merged].map(([url, reason]) => ({ url, reason }));
  return result;
}

/** Fetch a spec by URL. Extension pages with host permissions are exempt from page CORS. */
export async function fetchSpecText(url: string): Promise<string> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);
  return res.text();
}
