import type { CandidatesResponse, Message } from '../lib/messages';

// Open the side panel when the toolbar icon is clicked.
function enableActionPanel() {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => console.warn('[swagger-disc] setPanelBehavior failed', err));
}
chrome.runtime.onInstalled.addListener(enableActionPanel);
chrome.runtime.onStartup.addListener(enableActionPanel);
enableActionPanel();

// --- Network sniffing: remember URLs that look like an API spec, per tab. ---

// tabId -> (url -> reason)
const candidates = new Map<number, Map<string, string>>();

const SPEC_URL_RE =
  /(\/v[23]\/api-docs)|(api-docs)|(openapi(\.json|\.ya?ml)?)|(swagger(\.json|\.ya?ml)?)|(\/openapi\b)/i;
const URL_HINT_RE = /(api|docs|spec|swagger|openapi)/i;

function addCandidate(tabId: number, url: string, reason: string) {
  if (tabId < 0 || !url.startsWith('http')) return;
  let perTab = candidates.get(tabId);
  if (!perTab) {
    perTab = new Map();
    candidates.set(tabId, perTab);
  }
  if (!perTab.has(url)) perTab.set(url, reason);
}

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (details.tabId < 0) return;
    // Note: fetch() requests are reported as 'xmlhttprequest' by the webRequest API.
    const isData =
      details.type === 'xmlhttprequest' ||
      details.type === 'main_frame' ||
      details.type === 'other';
    if (!isData) return;

    const contentType =
      details.responseHeaders
        ?.find((h) => h.name.toLowerCase() === 'content-type')
        ?.value?.toLowerCase() ?? '';

    if (SPEC_URL_RE.test(details.url)) {
      addCandidate(details.tabId, details.url, 'URL looks like a spec');
    } else if (/json|yaml/.test(contentType) && URL_HINT_RE.test(details.url)) {
      addCandidate(details.tabId, details.url, `${contentType.split(';')[0]} + URL hint`);
    }
  },
  { urls: ['<all_urls>'] },
  ['responseHeaders'],
);

// Reset candidates when a tab starts loading a new page.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading' && changeInfo.url) candidates.delete(tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => candidates.delete(tabId));

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  if (message.type === 'GET_CANDIDATES') {
    const perTab = candidates.get(message.tabId);
    const response: CandidatesResponse = {
      candidates: perTab ? [...perTab].map(([url, reason]) => ({ url, reason })) : [],
    };
    sendResponse(response);
    return true;
  }
  if (message.type === 'CLEAR_CANDIDATES') {
    candidates.delete(message.tabId);
    sendResponse({ ok: true });
    return true;
  }
  return false;
});
