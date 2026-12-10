import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AIPrompt,
  AIPromptDraftPayload,
  AIPromptVariable,
} from "../../../types/prompt";
import {
  CONDITION_VARIABLE_PATTERN,
  TEMPLATE_VARIABLE_PATTERN,
} from "./constants";

export const toDraft = (prompt: AIPrompt | null): AIPromptDraftPayload => ({
  system_prompt: prompt?.system_prompt ?? "",
  user_prompt_template: prompt?.user_prompt_template ?? "",
  variables: prompt?.variables ?? [],
  model: prompt?.model ?? "gemini-3.5-flash-lite",
  temperature: prompt?.temperature ?? 0,
  max_output_tokens: prompt?.max_output_tokens ?? 2048,
  response_format: prompt?.response_format ?? "JSON",
  response_schema: prompt?.response_schema ?? null,
});

export type DraftFieldErrors = Partial<
  Record<
    "user_prompt_template" | "temperature" | "max_output_tokens" | "response_schema",
    string
  >
>;

export type DraftValidation = {
  errors: DraftFieldErrors;
  /** ตัวแปรที่ประกาศว่าจำเป็น แต่ไม่ปรากฏใน template */
  missingRequiredVariables: string[];
  /** placeholder ใน template ที่ไม่ได้ประกาศใน variables */
  undefinedPlaceholders: string[];
  isValid: boolean;
};

export const extractPlaceholders = (template: string): string[] => {
  const names = new Set<string>();
  for (const match of template.matchAll(TEMPLATE_VARIABLE_PATTERN)) {
    names.add(match[1]);
  }
  // ตัวแปรที่อยู่แค่ใน {{#if name == ...}} ก็นับว่าใช้แล้ว
  for (const match of template.matchAll(CONDITION_VARIABLE_PATTERN)) {
    names.add(match[1]);
  }
  return [...names];
};

export const validateDraft = (
  draft: AIPromptDraftPayload
): DraftValidation => {
  const errors: DraftFieldErrors = {};

  if (!draft.user_prompt_template.trim()) {
    errors.user_prompt_template = "user prompt template ห้ามว่าง";
  }

  if (draft.response_schema !== null && typeof draft.response_schema !== "object") {
    errors.response_schema = "response schema ต้องเป็น JSON object";
  }

  const placeholders = extractPlaceholders(draft.user_prompt_template);
  const placeholderSet = new Set(placeholders);
  const declaredNames = new Set(draft.variables.map((v) => v.name));

  const missingRequiredVariables = draft.variables
    .filter(
      (variable) =>
        variable.required &&
        // ตัวแปรรูปไม่ได้อยู่ใน template — ส่งเป็นไฟล์แนบตอนเรียก AI
        variable.type !== "image" &&
        !placeholderSet.has(variable.name)
    )
    .map((variable) => variable.name);

  const undefinedPlaceholders = placeholders.filter(
    (name) => !declaredNames.has(name)
  );

  return {
    errors,
    missingRequiredVariables,
    undefinedPlaceholders,
    isValid: Object.keys(errors).length === 0,
  };
};

export const usePromptDraft = (prompt: AIPrompt | null) => {
  const [draft, setDraft] = useState<AIPromptDraftPayload>(() => toDraft(prompt));
  const [baseline, setBaseline] = useState<string>(() =>
    JSON.stringify(toDraft(prompt))
  );

  // เปลี่ยน prompt ที่แก้ไข → รีเซ็ตฟอร์ม (modal ถูก mount ใหม่ต่อ prompt อยู่แล้ว)
  useEffect(() => {
    const next = toDraft(prompt);
    setDraft(next);
    setBaseline(JSON.stringify(next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt?.id]);

  const setField = useCallback(
    <K extends keyof AIPromptDraftPayload>(
      key: K,
      value: AIPromptDraftPayload[K]
    ) => {
      setDraft((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const updateVariables = useCallback((variables: AIPromptVariable[]) => {
    setDraft((prev) => ({ ...prev, variables }));
  }, []);

  /** เรียกหลัง save/publish/restore เพื่อ sync ฟอร์มกับข้อมูลล่าสุดจาก server */
  const markSaved = useCallback((next: AIPrompt) => {
    const nextDraft = toDraft(next);
    setDraft(nextDraft);
    setBaseline(JSON.stringify(nextDraft));
  }, []);

  const validation = useMemo(() => validateDraft(draft), [draft]);
  const dirty = JSON.stringify(draft) !== baseline;

  return {
    draft,
    setField,
    updateVariables,
    setDraft,
    dirty,
    validation,
    markSaved,
  };
};
