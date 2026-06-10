import type { SpecCandidate } from './types';

export type Message =
  | { type: 'GET_CANDIDATES'; tabId: number }
  | { type: 'CLEAR_CANDIDATES'; tabId: number };

export interface CandidatesResponse {
  candidates: SpecCandidate[];
}

export async function getCandidates(tabId: number): Promise<SpecCandidate[]> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'GET_CANDIDATES',
      tabId,
    } satisfies Message)) as CandidatesResponse | undefined;
    return res?.candidates ?? [];
  } catch {
    return [];
  }
}

export async function clearCandidates(tabId: number): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: 'CLEAR_CANDIDATES', tabId } satisfies Message);
  } catch {
    /* background may be asleep; ignore */
  }
}
