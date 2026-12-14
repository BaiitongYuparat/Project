// ---------- AI Prompt Management ----------

export type AIPromptFeatureKey =
  | "BODY_IMAGE_QUALITY"
  | "PRODUCT_IMAGE_QUALITY"
  | "BODY_TYPE_ANALYSIS"
  | "MIX_AND_MATCH"
  | "IMAGE_SEARCH"
  | "IMAGE_SEARCH_RERANK";

export type AIPromptStatus = "DRAFT" | "PUBLISHED";

export type AIPromptVariableType = "text" | "image";

export type AIPromptVariable = {
  name: string;
  label: string;
  description?: string;
  required: boolean;
  example?: string;
  type: AIPromptVariableType;
};

export type AIPromptResponseFormat = "JSON" | "TEXT";

/** snapshot ที่เก็บใน version — ใช้ preview/restore */
export type AIPromptSnapshot = {
  system_prompt: string;
  user_prompt_template: string;
  variables: AIPromptVariable[];
  model: string;
  temperature: number;
  max_output_tokens: number;
  response_format: AIPromptResponseFormat;
  response_schema: unknown | null;
};

export type AIPrompt = AIPromptSnapshot & {
  id: string;
  key: AIPromptFeatureKey;
  name: string;
  description: string | null;
  status: AIPromptStatus;
  published_version: number | null;
  has_unpublished_changes: boolean;
  updated_by: { id: string; name: string | null } | null;
  created_at: string;
  updated_at: string;
};

export type AIPromptVersion = {
  id: string;
  version: number;
  snapshot: AIPromptSnapshot;
  change_note: string | null;
  created_by: { id: string; name: string | null } | null;
  created_at: string;
};

export type AIPromptDraftPayload = {
  system_prompt: string;
  user_prompt_template: string;
  variables: AIPromptVariable[];
  model: string;
  temperature: number;
  max_output_tokens: number;
  response_format: AIPromptResponseFormat;
  response_schema: unknown | null;
};

export type PublishPromptResult = {
  prompt: AIPrompt;
  version: AIPromptVersion;
};

export type AIPromptTestResult = {
  raw: string;
  parsed: unknown | null;
  usage: {
    input_tokens: number | null;
    output_tokens: number | null;
    total_tokens: number | null;
  };
  latency_ms: number;
  missing_variables: string[];
};

export type AIPromptTestPayload = {
  draft: Partial<AIPromptDraftPayload>;
  values: Record<string, string>;
  files: Record<string, File>;
};
