// Shared types used across the background worker, side panel, and options page.

export interface Overview {
  title: string;
  purpose: string;
  domain: string;
  actors: string[];
  systemContext: string;
}

export interface Component {
  name: string;
  responsibility: string;
  endpoints: string[];
  dependencies: string[];
}

export interface DataEntity {
  name: string;
  description: string;
  keyFields: string[];
  relationships: string[];
}

export interface Integration {
  name: string;
  description: string;
}

export interface SecurityScheme {
  scheme: string;
  description: string;
}

export interface Diagram {
  title: string;
  type: string;
  mermaid: string;
}

export interface Architecture {
  components: Component[];
  dataEntities: DataEntity[];
  integrations: Integration[];
  security: SecurityScheme[];
  crossCuttingConcerns: string[];
  diagrams: Diagram[];
}

export interface Feature {
  name: string;
  description: string;
  relatedEndpoints: string[];
  userStories: string[];
  businessRules: string[];
  acceptanceCriteria: string[];
  dependencies: string[];
  edgeCases: string[];
}

export interface ArchitectureDoc {
  overview: Overview;
  architecture: Architecture;
  features: Feature[];
}

export interface Settings {
  apiKey: string;
  model: string;
  baseUrl: string;
  /** Stored as the raw input string; an empty string means "omit from request". */
  temperature: string;
  /** Stored as the raw input string; an empty string means "omit from request". */
  maxOutputTokens: string;
  /** Strip server URLs and example values from the spec before sending. */
  redact: boolean;
  /** Character budget for the compacted spec sent to the model. */
  maxSpecChars: number;
}

/** A discovered location where a spec might live. */
export interface SpecCandidate {
  url: string;
  reason: string;
}

/** Result of compacting a parsed spec for the model. */
export interface CompactResult {
  text: string;
  truncated: boolean;
  stats: {
    version: string;
    title: string;
    pathCount: number;
    operationCount: number;
    schemaCount: number;
    charCount: number;
  };
}
