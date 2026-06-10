// JSON Schema for OpenAI Structured Outputs. Must be strict: every property is
// listed in `required` and every object sets `additionalProperties: false`.

const stringArray = { type: 'array', items: { type: 'string' } } as const;

function obj<T extends Record<string, unknown>>(properties: T) {
  return {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties),
    properties,
  } as const;
}

export const ARCHITECTURE_SCHEMA = obj({
  overview: obj({
    title: { type: 'string' },
    purpose: { type: 'string' },
    domain: { type: 'string' },
    actors: stringArray,
    systemContext: { type: 'string' },
  }),
  architecture: obj({
    components: {
      type: 'array',
      items: obj({
        name: { type: 'string' },
        responsibility: { type: 'string' },
        endpoints: stringArray,
        dependencies: stringArray,
      }),
    },
    dataEntities: {
      type: 'array',
      items: obj({
        name: { type: 'string' },
        description: { type: 'string' },
        keyFields: stringArray,
        relationships: stringArray,
      }),
    },
    integrations: {
      type: 'array',
      items: obj({ name: { type: 'string' }, description: { type: 'string' } }),
    },
    security: {
      type: 'array',
      items: obj({ scheme: { type: 'string' }, description: { type: 'string' } }),
    },
    crossCuttingConcerns: stringArray,
    diagrams: {
      type: 'array',
      items: obj({
        title: { type: 'string' },
        type: { type: 'string' },
        mermaid: { type: 'string' },
      }),
    },
  }),
  features: {
    type: 'array',
    items: obj({
      name: { type: 'string' },
      description: { type: 'string' },
      relatedEndpoints: stringArray,
      userStories: stringArray,
      businessRules: stringArray,
      acceptanceCriteria: stringArray,
      dependencies: stringArray,
      edgeCases: stringArray,
    }),
  },
});

export const SYSTEM_PROMPT = `You are a senior software architect and product analyst.
Given an OpenAPI/Swagger specification, infer and document a detailed system architecture and a set of feature specifications.

Rules:
- Ground every statement in the provided specification. Do not invent endpoints, fields, or schemas that are not implied by the spec.
- Where the spec is ambiguous, make reasonable, clearly-grounded inferences based on REST conventions and the resource model.
- Group related endpoints into cohesive components and features (typically aligned with tags or resource nouns).
- Derive data entities from the schemas/definitions and their relationships from $ref usage.
- Identify authentication/authorization from the security schemes.
- Produce Mermaid diagrams that are SYNTACTICALLY VALID (e.g. "flowchart LR", "erDiagram", "sequenceDiagram"). Do not include backticks or markdown fences inside the mermaid field; provide only the diagram source.
- Be specific and actionable. Acceptance criteria should be testable.`;

export function buildUserPrompt(specText: string, truncated: boolean): string {
  const note = truncated
    ? '\n\nNOTE: The specification was truncated to fit the context window. Work with what is provided and note any gaps in systemContext.'
    : '';
  return `Analyze the following API specification (compacted; schema bodies are summarized one level deep, and "$ref" values are reduced to schema names).

Produce:
1) overview — purpose, business domain, primary actors/personas, and a system-context summary.
2) architecture — components (with their endpoints and dependencies), data entities (with key fields and relationships), external integrations, security schemes, cross-cutting concerns, and at least two Mermaid diagrams (e.g. a component/flow diagram and an entity-relationship diagram).
3) features — a comprehensive list. For each feature provide a description, related endpoints, user stories, business rules, testable acceptance criteria, dependencies, and edge cases.

SPECIFICATION:
${specText}${note}`;
}
