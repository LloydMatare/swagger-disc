import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../lib/settings';
import type { Settings } from '../lib/types';

const MODEL_SUGGESTIONS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1', 'gpt-4.1-mini', 'o4-mini'];

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
  }, []);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function handleSave() {
    await saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!loaded) return <div className="wrap">Loading…</div>;

  return (
    <div className="wrap">
      <h1>Swagger → Architecture</h1>
      <p className="muted">
        Settings are stored locally via <code>chrome.storage.local</code>. Your API key never
        leaves your browser except in requests you make directly to OpenAI.
      </p>

      <div className="group">
        <label htmlFor="apiKey">OpenAI API key</label>
        <input
          id="apiKey"
          type="password"
          autoComplete="off"
          placeholder="sk-…"
          value={settings.apiKey}
          onChange={(e) => update('apiKey', e.target.value)}
        />
        <small>
          Create one at{' '}
          <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">
            platform.openai.com/api-keys
          </a>
          .
        </small>
      </div>

      <div className="group">
        <label htmlFor="model">Model</label>
        <input
          id="model"
          list="model-list"
          value={settings.model}
          onChange={(e) => update('model', e.target.value)}
        />
        <datalist id="model-list">
          {MODEL_SUGGESTIONS.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <small>Any model that supports JSON Schema structured outputs.</small>
      </div>

      <div className="group">
        <label htmlFor="baseUrl">API base URL</label>
        <input
          id="baseUrl"
          value={settings.baseUrl}
          onChange={(e) => update('baseUrl', e.target.value)}
        />
        <small>Change only for an OpenAI-compatible proxy or gateway.</small>
      </div>

      <div className="two-col">
        <div className="group">
          <label htmlFor="temperature">Temperature</label>
          <input
            id="temperature"
            type="number"
            step="0.1"
            min="0"
            max="2"
            placeholder="(model default)"
            value={settings.temperature}
            onChange={(e) => update('temperature', e.target.value)}
          />
          <small>Leave blank to omit (some models only allow the default).</small>
        </div>
        <div className="group">
          <label htmlFor="maxTokens">Max output tokens</label>
          <input
            id="maxTokens"
            type="number"
            min="1"
            placeholder="(model default)"
            value={settings.maxOutputTokens}
            onChange={(e) => update('maxOutputTokens', e.target.value)}
          />
          <small>Leave blank to use the model default.</small>
        </div>
      </div>

      <div className="group">
        <label htmlFor="maxSpecChars">Max spec characters sent</label>
        <input
          id="maxSpecChars"
          type="number"
          min="2000"
          step="1000"
          value={settings.maxSpecChars}
          onChange={(e) => update('maxSpecChars', Number(e.target.value) || DEFAULT_SETTINGS.maxSpecChars)}
        />
        <small>The compacted spec is truncated to this many characters before sending.</small>
      </div>

      <div className="group checkbox">
        <label>
          <input
            type="checkbox"
            checked={settings.redact}
            onChange={(e) => update('redact', e.target.checked)}
          />
          Redact server URLs from the spec before sending
        </label>
      </div>

      <div className="actions">
        <button className="btn primary" onClick={handleSave}>
          {saved ? 'Saved ✓' : 'Save settings'}
        </button>
      </div>
    </div>
  );
}
