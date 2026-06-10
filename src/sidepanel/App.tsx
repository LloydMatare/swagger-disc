import { useEffect, useMemo, useRef, useState } from 'react';
import { compactSpec, parseSpec, type ParsedSpec } from '../lib/openapi';
import { generateArchitecture } from '../lib/openai';
import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged } from '../lib/settings';
import type { ArchitectureDoc, CompactResult, Settings, SpecCandidate } from '../lib/types';
import { ResultView } from './components/ResultView';
import { detectActiveTab, fetchSpecText, type DetectResult } from './detect';
import { downloadMarkdown, openPrintableHtml } from './exporters';

interface ParseState {
  parsed: ParsedSpec;
  compact: CompactResult;
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [detecting, setDetecting] = useState(false);
  const [detectResult, setDetectResult] = useState<DetectResult | null>(null);

  const [specText, setSpecText] = useState('');
  const [specSource, setSpecSource] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [pasteInput, setPasteInput] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<ArchitectureDoc | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    loadSettings().then(setSettings);
    return onSettingsChanged(setSettings);
  }, []);

  const parseState = useMemo<{ value: ParseState | null; error: string | null }>(() => {
    if (!specText.trim()) return { value: null, error: null };
    try {
      const parsed = parseSpec(specText);
      const compact = compactSpec(parsed, {
        maxChars: settings.maxSpecChars,
        redact: settings.redact,
      });
      return { value: { parsed, compact }, error: null };
    } catch (e) {
      return { value: null, error: (e as Error).message };
    }
  }, [specText, settings.maxSpecChars, settings.redact]);

  async function withBusy<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
    setError(null);
    setBusy(label);
    try {
      return await fn();
    } catch (e) {
      setError((e as Error).message);
      return undefined;
    } finally {
      setBusy(null);
    }
  }

  async function handleDetect() {
    setDetecting(true);
    setError(null);
    try {
      const result = await detectActiveTab();
      setDetectResult(result);
      if (result.inlineSpec) {
        setSpecText(result.inlineSpec);
        setSpecSource(result.inlineSpecSource ?? 'Detected on page');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDetecting(false);
    }
  }

  async function loadFromUrl(url: string, source: string) {
    const text = await withBusy('Fetching spec…', () => fetchSpecText(url));
    if (text != null) {
      setSpecText(text);
      setSpecSource(source);
    }
  }

  async function handleGenerate() {
    if (!parseState.value) return;
    if (!settings.apiKey) {
      setError('Add your OpenAI API key in the extension options first.');
      return;
    }
    setDoc(null);
    abortRef.current = new AbortController();
    await withBusy('Generating architecture…', async () => {
      const result = await generateArchitecture({
        settings,
        specText: parseState.value!.compact.text,
        truncated: parseState.value!.compact.truncated,
        signal: abortRef.current!.signal,
      });
      setDoc(result);
    });
  }

  function cancelGenerate() {
    abortRef.current?.abort();
    setBusy(null);
  }

  const stats = parseState.value?.compact.stats;

  return (
    <div className="app">
      <header className="topbar">
        <h1>Swagger → Architecture</h1>
        <button className="btn ghost small" onClick={() => chrome.runtime.openOptionsPage()}>
          Settings
        </button>
      </header>

      {!settings.apiKey && (
        <div className="banner warn">
          No OpenAI API key set.{' '}
          <a onClick={() => chrome.runtime.openOptionsPage()}>Open options</a> to add one.
        </div>
      )}

      <div className="card">
        <h2>1. Get a spec</h2>
        <button className="btn" onClick={handleDetect} disabled={detecting}>
          {detecting ? 'Detecting…' : 'Detect from current page'}
        </button>
        {detectResult && (
          <DetectionResults
            result={detectResult}
            onUse={(c) => loadFromUrl(c.url, `Detected: ${c.url}`)}
          />
        )}

        <div className="field">
          <label>Spec URL</label>
          <div className="row">
            <input
              type="text"
              placeholder="https://api.example.com/openapi.json"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <button
              className="btn"
              disabled={!urlInput.trim() || busy != null}
              onClick={() => loadFromUrl(urlInput.trim(), `URL: ${urlInput.trim()}`)}
            >
              Load
            </button>
          </div>
        </div>

        <div className="field">
          <label>Or paste JSON / YAML</label>
          <textarea
            rows={4}
            placeholder="Paste an OpenAPI/Swagger document…"
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
          />
          <button
            className="btn"
            disabled={!pasteInput.trim()}
            onClick={() => {
              setSpecText(pasteInput);
              setSpecSource('Pasted');
            }}
          >
            Use pasted spec
          </button>
        </div>
      </div>

      {parseState.error && <div className="banner error">Spec error: {parseState.error}</div>}

      {stats && (
        <div className="card">
          <h2>2. Review &amp; generate</h2>
          <p className="muted">{specSource}</p>
          <ul className="stats">
            <li>{stats.version}</li>
            <li>
              <strong>{stats.pathCount}</strong> paths
            </li>
            <li>
              <strong>{stats.operationCount}</strong> operations
            </li>
            <li>
              <strong>{stats.schemaCount}</strong> schemas
            </li>
          </ul>
          {parseState.value?.compact.truncated && (
            <div className="banner warn">
              Spec was truncated to {settings.maxSpecChars.toLocaleString()} chars to fit the model
              context. Increase the limit in Settings if needed.
            </div>
          )}
          {busy === 'Generating architecture…' ? (
            <button className="btn danger" onClick={cancelGenerate}>
              Cancel
            </button>
          ) : (
            <button className="btn primary" onClick={handleGenerate} disabled={busy != null}>
              Generate architecture
            </button>
          )}
        </div>
      )}

      {busy && <div className="banner info">{busy}</div>}
      {error && <div className="banner error">{error}</div>}

      {doc && (
        <div className="card">
          <div className="result-header">
            <h2>3. Result</h2>
            <div className="row">
              <button className="btn small" onClick={() => downloadMarkdown(doc)}>
                Export .md
              </button>
              <button className="btn small" onClick={() => openPrintableHtml(doc)}>
                Export PDF
              </button>
            </div>
          </div>
          <ResultView doc={doc} />
        </div>
      )}
    </div>
  );
}

function DetectionResults({
  result,
  onUse,
}: {
  result: DetectResult;
  onUse: (c: SpecCandidate) => void;
}) {
  return (
    <div className="detect">
      {result.tabUrl && <p className="muted ellipsis">Page: {result.tabUrl}</p>}
      {result.inlineSpec && (
        <p className="ok">✓ Loaded inline spec from {result.inlineSpecSource}.</p>
      )}
      {result.candidates.length === 0 && !result.inlineSpec && (
        <p className="muted">No spec references found. Try a URL or paste below.</p>
      )}
      {result.candidates.length > 0 && (
        <>
          <p className="muted">Candidates:</p>
          <ul className="candidates">
            {result.candidates.map((c) => (
              <li key={c.url}>
                <button className="link" title={c.url} onClick={() => onUse(c)}>
                  {c.url}
                </button>
                <span className="reason">{c.reason}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
