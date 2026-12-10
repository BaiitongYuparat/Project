import { ai, isGeminiEnabled } from "../../lib/gemini";
import {
  AIPromptError,
  getPromptRowForTest,
  parseDraftInput,
  type AIPromptDraftInput,
} from "./aiPromptService";
import { findMissingVariables, renderPromptTemplate } from "./aiPromptRuntime";
import type { AIPromptVariable } from "./aiPromptDefaults";

type UploadedImage = { buffer: Buffer; mimetype: string };

export type PromptTestResult = {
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

export type TestPayload = Partial<AIPromptDraftInput> & {
  values?: Record<string, string>;
};

const mergeDraft = (
  row: {
    system_prompt: string;
    user_prompt_template: string;
    variables: unknown;
    model: string;
    temperature: unknown;
    max_output_tokens: number;
    response_format: string;
    response_schema: unknown;
  },
  payload: TestPayload | null
): AIPromptDraftInput => {
  const merged = {
    system_prompt: payload?.system_prompt ?? row.system_prompt,
    user_prompt_template:
      payload?.user_prompt_template ?? row.user_prompt_template,
    variables: payload?.variables ?? row.variables,
    model: payload?.model ?? row.model,
    temperature: payload?.temperature ?? Number(row.temperature),
    max_output_tokens: payload?.max_output_tokens ?? row.max_output_tokens,
    response_format: payload?.response_format ?? row.response_format,
    response_schema:
      payload?.response_schema === undefined
        ? row.response_schema
        : payload.response_schema,
  };

  return parseDraftInput(merged as Record<string, unknown>);
};

/**
 * ทดสอบ prompt กับ Gemini จริง — ใช้ค่าที่ส่งมาจาก client (ฉบับร่าง) ได้
 * ไม่บันทึกผลลง DB และไม่แตะ prompt ที่เผยแพร่อยู่
 */
export const runPromptTest = async (params: {
  promptId: string;
  payload: TestPayload | null;
  files: Map<string, UploadedImage>;
}): Promise<PromptTestResult> => {
  if (!isGeminiEnabled) {
    throw new AIPromptError("ระบบ AI ปิดให้บริการชั่วคราว (ยังไม่ได้ตั้งค่า GEMINI_API_KEY)", 503);
  }

  const row = await getPromptRowForTest(params.promptId);
  const draft = mergeDraft(
    {
      system_prompt: row.system_prompt,
      user_prompt_template: row.user_prompt_template,
      variables: row.variables,
      model: row.model,
      temperature: row.temperature,
      max_output_tokens: row.max_output_tokens,
      response_format: row.response_format,
      response_schema: row.response_schema,
    },
    params.payload
  );

  const values = params.payload?.values ?? {};
  const variables: AIPromptVariable[] = draft.variables;

  // ตัวแปรรูปใช้ไฟล์ที่อัปโหลด ไม่ต้องมีค่า text
  const missing = findMissingVariables(draft.user_prompt_template, values).filter(
    (name) => {
      const definition = variables.find((variable) => variable.name === name);
      if (definition?.type === "image") {
        return !params.files.has(name);
      }
      return definition?.required !== false;
    }
  );

  // ใช้ตัวเดียวกับ runtime — รองรับ {{#if ...}} เหมือนตอนใช้งานจริง
  const renderedTemplate = renderPromptTemplate(draft.user_prompt_template, values);

  const promptText = draft.system_prompt.trim()
    ? `${draft.system_prompt.trim()}\n\n${renderedTemplate}`
    : renderedTemplate;

  const contents: Array<
    { inlineData: { mimeType: string; data: string } } | { text: string }
  > = [];

  for (const variable of variables) {
    if (variable.type !== "image") continue;
    const file = params.files.get(variable.name);
    if (!file) continue;
    contents.push({
      inlineData: {
        mimeType: file.mimetype,
        data: file.buffer.toString("base64"),
      },
    });
  }

  contents.push({ text: promptText });

  const startedAt = Date.now();

  const config: Record<string, unknown> = {
    temperature: draft.temperature,
    maxOutputTokens: draft.max_output_tokens,
  };

  if (draft.response_format === "JSON") {
    config.responseMimeType = "application/json";
    if (draft.response_schema) {
      config.responseSchema = draft.response_schema;
    }
  }

  const response = await ai.models.generateContent({
    model: draft.model,
    contents: contents as never,
    config: config as never,
  });

  const latencyMs = Date.now() - startedAt;
  const raw = response.text ?? "";

  let parsed: unknown | null = null;
  if (draft.response_format === "JSON") {
    try {
      parsed = JSON.parse(raw || "{}");
    } catch {
      parsed = null;
    }
  }

  return {
    raw,
    parsed,
    usage: {
      input_tokens: response.usageMetadata?.promptTokenCount ?? null,
      output_tokens: response.usageMetadata?.candidatesTokenCount ?? null,
      total_tokens: response.usageMetadata?.totalTokenCount ?? null,
    },
    latency_ms: latencyMs,
    missing_variables: missing,
  };
};
