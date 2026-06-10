import { parse as parseYaml } from 'yaml';
import type { CompactResult } from './types';

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'options', 'head', 'trace'] as const;

export interface ParsedSpec {
  raw: Record<string, unknown>;
  version: string; // e.g. "OpenAPI 3.0.1" or "Swagger 2.0"
  isV2: boolean;
  title: string;
}

/** Parse a JSON or YAML spec string into an object, throwing a friendly error on failure. */
export function parseSpec(text: string): ParsedSpec {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('The spec is empty.');

  let obj: unknown;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    try {
      obj = parseYaml(trimmed);
    } catch (e) {
      throw new Error(`Could not parse spec as JSON or YAML: ${(e as Error).message}`);
    }
  }

  if (!obj || typeof obj !== 'object') {
    throw new Error('The spec did not parse into an object.');
  }
  const raw = obj as Record<string, unknown>;

  const openapi = typeof raw.openapi === 'string' ? raw.openapi : undefined;
  const swagger = typeof raw.swagger === 'string' ? raw.swagger : undefined;
  if (!openapi && !swagger) {
    throw new Error('Not an OpenAPI/Swagger document (missing "openapi" or "swagger" field).');
  }

  const info = (raw.info ?? {}) as Record<string, unknown>;
  const title = typeof info.title === 'string' ? info.title : 'Untitled API';
  const isV2 = Boolean(swagger);
  const version = isV2 ? `Swagger ${swagger}` : `OpenAPI ${openapi}`;

  return { raw, version, isV2, title };
}

function refName(ref: string): string {
  const parts = ref.split('/');
  return parts[parts.length - 1] || ref;
}

/** A shallow, human-readable summary of a JSON schema node (one level deep). */
function summarizeSchema(schema: unknown): unknown {
  if (!schema || typeof schema !== 'object') return undefined;
  const s = schema as Record<string, unknown>;

  if (typeof s.$ref === 'string') return { $ref: refName(s.$ref) };

  const out: Record<string, unknown> = {};
  if (typeof s.type === 'string') out.type = s.type;
  if (s.format) out.format = s.format;
  if (s.enum) out.enum = s.enum;

  if (s.type === 'array' && s.items) {
    out.items = summarizeSchema(s.items);
  }

  const props = s.properties as Record<string, unknown> | undefined;
  if (props) {
    out.type = out.type ?? 'object';
    const fields: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(props)) {
      const v = value as Record<string, unknown>;
      if (typeof v.$ref === 'string') fields[name] = refName(v.$ref);
      else if (v.type === 'array' && v.items) {
        const items = v.items as Record<string, unknown>;
        const inner = typeof items.$ref === 'string' ? refName(items.$ref) : (items.type ?? 'object');
        fields[name] = `${inner}[]`;
      } else fields[name] = v.type ?? 'object';
    }
    out.properties = fields;
    if (Array.isArray(s.required)) out.required = s.required;
  }

  // Compose-style schemas: keep the referenced names only.
  for (const key of ['allOf', 'oneOf', 'anyOf'] as const) {
    if (Array.isArray(s[key])) {
      out[key] = (s[key] as unknown[]).map((sub) => summarizeSchema(sub));
    }
  }
  return Object.keys(out).length ? out : { type: 'object' };
}

interface CompactOptions {
  maxChars: number;
  redact: boolean;
}

interface CompactOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  parameters?: Array<{ name: string; in: string; required?: boolean; type?: unknown }>;
  requestBody?: unknown;
  responses?: Record<string, unknown>;
}

/** Build a compact, model-friendly representation of the spec within a character budget. */
export function compactSpec(parsed: ParsedSpec, options: CompactOptions): CompactResult {
  const { raw, isV2, version, title } = parsed;
  const info = (raw.info ?? {}) as Record<string, unknown>;

  // Servers (normalize v2 host/basePath/schemes to a URL list).
  let servers: string[] = [];
  if (isV2) {
    const host = typeof raw.host === 'string' ? raw.host : '';
    const basePath = typeof raw.basePath === 'string' ? raw.basePath : '';
    const schemes = Array.isArray(raw.schemes) ? (raw.schemes as string[]) : ['https'];
    if (host) servers = schemes.map((sch) => `${sch}://${host}${basePath}`);
  } else if (Array.isArray(raw.servers)) {
    servers = (raw.servers as Array<Record<string, unknown>>)
      .map((s) => (typeof s.url === 'string' ? s.url : ''))
      .filter(Boolean);
  }

  const paths = (raw.paths ?? {}) as Record<string, unknown>;
  const compactPaths: Record<string, Record<string, CompactOperation>> = {};
  let operationCount = 0;

  for (const [path, pathItemRaw] of Object.entries(paths)) {
    const pathItem = pathItemRaw as Record<string, unknown>;
    const ops: Record<string, CompactOperation> = {};
    for (const method of HTTP_METHODS) {
      const opRaw = pathItem[method] as Record<string, unknown> | undefined;
      if (!opRaw) continue;
      operationCount++;

      const params = [
        ...((pathItem.parameters as unknown[]) ?? []),
        ...((opRaw.parameters as unknown[]) ?? []),
      ] as Array<Record<string, unknown>>;

      const op: CompactOperation = {};
      if (typeof opRaw.operationId === 'string') op.operationId = opRaw.operationId;
      if (typeof opRaw.summary === 'string') op.summary = opRaw.summary;
      if (typeof opRaw.description === 'string') {
        op.description = (opRaw.description as string).slice(0, 300);
      }
      if (Array.isArray(opRaw.tags)) op.tags = opRaw.tags as string[];

      const bodyParams = params.filter((p) => p.in === 'body');
      const nonBody = params.filter((p) => p.in !== 'body');
      if (nonBody.length) {
        op.parameters = nonBody.map((p) => ({
          name: String(p.name ?? ''),
          in: String(p.in ?? ''),
          required: Boolean(p.required),
          type: isV2 ? p.type ?? summarizeSchema(p.schema) : summarizeSchema(p.schema),
        }));
      }

      // Request body (v3) or body parameter (v2).
      if (isV2 && bodyParams.length) {
        op.requestBody = summarizeSchema(bodyParams[0].schema);
      } else if (!isV2 && opRaw.requestBody) {
        const rb = opRaw.requestBody as Record<string, unknown>;
        const content = (rb.content ?? {}) as Record<string, Record<string, unknown>>;
        const first = Object.values(content)[0];
        if (first?.schema) op.requestBody = summarizeSchema(first.schema);
      }

      // Responses.
      const responsesRaw = (opRaw.responses ?? {}) as Record<string, Record<string, unknown>>;
      const responses: Record<string, unknown> = {};
      for (const [code, respRaw] of Object.entries(responsesRaw)) {
        const entry: Record<string, unknown> = {};
        if (typeof respRaw.description === 'string') entry.description = respRaw.description;
        if (isV2 && respRaw.schema) entry.schema = summarizeSchema(respRaw.schema);
        else if (!isV2 && respRaw.content) {
          const content = respRaw.content as Record<string, Record<string, unknown>>;
          const first = Object.values(content)[0];
          if (first?.schema) entry.schema = summarizeSchema(first.schema);
        }
        responses[code] = entry;
      }
      if (Object.keys(responses).length) op.responses = responses;

      ops[method] = op;
    }
    if (Object.keys(ops).length) compactPaths[path] = ops;
  }

  // Schemas / definitions.
  const schemasRaw = (isV2
    ? (raw.definitions ?? {})
    : ((raw.components as Record<string, unknown>)?.schemas ?? {})) as Record<string, unknown>;
  const schemas: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(schemasRaw)) {
    schemas[name] = summarizeSchema(schema);
  }

  // Security schemes.
  const securityRaw = (isV2
    ? (raw.securityDefinitions ?? {})
    : ((raw.components as Record<string, unknown>)?.securitySchemes ?? {})) as Record<
    string,
    Record<string, unknown>
  >;
  const security: Record<string, unknown> = {};
  for (const [name, def] of Object.entries(securityRaw)) {
    security[name] = { type: def.type, scheme: def.scheme, in: def.in, name: def.name };
  }

  const compact: Record<string, unknown> = {
    spec: version,
    info: {
      title,
      version: info.version,
      description:
        typeof info.description === 'string' ? (info.description as string).slice(0, 800) : undefined,
    },
    tags: raw.tags,
    paths: compactPaths,
    schemas,
    security,
  };
  if (!options.redact && servers.length) compact.servers = servers;

  let text = JSON.stringify(compact, null, 2);
  let truncated = false;
  if (text.length > options.maxChars) {
    truncated = true;
    text = text.slice(0, options.maxChars);
  }

  return {
    text,
    truncated,
    stats: {
      version,
      title,
      pathCount: Object.keys(compactPaths).length,
      operationCount,
      schemaCount: Object.keys(schemas).length,
      charCount: text.length,
    },
  };
}
