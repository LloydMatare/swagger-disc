import { ARCHITECTURE_SCHEMA, SYSTEM_PROMPT, buildUserPrompt } from './architectureSchema';
import type { ArchitectureDoc, Settings } from './types';

export interface GenerateParams {
  settings: Settings;
  specText: string;
  truncated: boolean;
  signal?: AbortSignal;
}

/**
 * Call the OpenAI Chat Completions API with Structured Outputs and return the
 * parsed architecture document. Runs from an extension page (side panel), which
 * has host permissions and is therefore not subject to page CORS.
 */
export async function generateArchitecture({
  settings,
  specText,
  truncated,
  signal,
}: GenerateParams): Promise<ArchitectureDoc> {
  const { apiKey, model } = settings;
  if (!apiKey) throw new Error('Missing OpenAI API key. Add it in the extension options.');

  const baseUrl = (settings.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');

  const body: Record<string, unknown> = {
    model: model || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(specText, truncated) },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'architecture_doc', strict: true, schema: ARCHITECTURE_SCHEMA },
    },
  };

  const temperature = settings.temperature.trim();
  if (temperature !== '') body.temperature = Number(temperature);

  const maxTokens = settings.maxOutputTokens.trim();
  if (maxTokens !== '') body.max_completion_tokens = Number(maxTokens);

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    throw new Error(await describeError(res, model || 'gpt-4o-mini'));
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string; refusal?: string } }>;
  };
  const message = json.choices?.[0]?.message;
  if (message?.refusal) throw new Error(`The model refused the request: ${message.refusal}`);

  const content = message?.content;
  if (!content) throw new Error('OpenAI returned an empty response.');

  try {
    return JSON.parse(content) as ArchitectureDoc;
  } catch {
    throw new Error('Could not parse the model response as JSON.');
  }
}

/** Build a friendly, actionable message from a failed OpenAI response. */
async function describeError(res: Response, model: string): Promise<string> {
  const raw = await res.text().catch(() => '');
  let code = '';
  let message = '';
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: string; message?: string } };
    code = parsed.error?.code ?? '';
    message = parsed.error?.message ?? '';
  } catch {
    message = raw;
  }

  switch (res.status) {
    case 401:
      return 'OpenAI rejected your API key (401). Check the key in the extension options.';
    case 403:
      return `OpenAI denied access (403). Your key may not have access to "${model}", or your region is unsupported. ${message}`.trim();
    case 404:
      return `Model "${model}" was not found (404). Pick a different model in the extension options. ${message}`.trim();
    case 429:
      if (code === 'insufficient_quota') {
        return 'OpenAI quota exceeded (429): your account has no remaining credits/quota. Add billing or credits at platform.openai.com (Billing), or point the API base URL at a proxy with quota. This is an account/billing issue, not an extension bug.';
      }
      return 'OpenAI rate limit hit (429). Wait a few seconds and try again.';
    case 500:
    case 502:
    case 503:
      return `OpenAI is temporarily unavailable (${res.status}). Try again shortly.`;
    default:
      return `OpenAI request failed (${res.status} ${res.statusText}). ${code ? `[${code}] ` : ''}${message}`.trim();
  }
}
