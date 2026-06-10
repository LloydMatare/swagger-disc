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
    const detail = await res.text().catch(() => '');
    throw new Error(`OpenAI request failed (${res.status} ${res.statusText}). ${detail}`.trim());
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
