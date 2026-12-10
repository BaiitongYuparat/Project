import { useState, type ReactNode } from "react";
import type { AIPromptDraftPayload } from "../../../../types/prompt";
import {
  getTestSelectOptions,
  getViewLabelTh,
  resolvePromptConditionals,
  TEMPLATE_VARIABLE_PATTERN,
} from "../constants";

type PromptPreviewProps = {
  draft: AIPromptDraftPayload;
};

const selectClass =
  "w-full rounded-xl border border-admin-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-admin-400 focus:ring-2 focus:ring-admin-200";

// ค่าตั้งต้นของพรีวิว = example ของแต่ละตัวแปร (dropdown ต้องเป็นค่าที่อยู่ในตัวเลือก)
const initialValues = (draft: AIPromptDraftPayload) => {
  const values: Record<string, string> = {};

  for (const variable of draft.variables) {
    const example = variable.example?.trim();
    const options = getTestSelectOptions(variable.name, variable.example);

    if (options) {
      values[variable.name] =
        options.find((option) => option.value === example)?.value ??
        options[0].value;
    } else if (example) {
      values[variable.name] = example;
    } else if (variable.type === "image") {
      values[variable.name] = `[รูป: ${variable.label}]`;
    }
  }

  return values;
};

// หัวข้อใน prompt เช่น "HOW TO DETERMINE THE VIEW", "DECISION RULES FOR ...", "OUTPUT"
const isHeadingLine = (line: string) => {
  const text = line.trim();
  if (!text || text.startsWith("-")) return false;
  return /^[A-Z][A-Z ()&/]{2,}$/.test(text) || /^([A-Z]{2,}\s+){2,}/.test(text);
};

/** แบ่งบรรทัดเป็นข้อความธรรมดา + ชิปค่าตัวแปร (ไฮไลต์ค่าที่ถูกแทน) */
const renderLine = (line: string, values: Record<string, string>) => {
  const parts: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(TEMPLATE_VARIABLE_PATTERN)) {
    const index = match.index ?? 0;
    const name = match[1];
    if (index > lastIndex) parts.push(line.slice(lastIndex, index));

    const value = values[name];
    parts.push(
      value ? (
        <span
          key={`${name}-${index}`}
          title={`{{${name}}}`}
          className="rounded bg-admin-100 px-1 font-medium text-admin-800 ring-1 ring-inset ring-admin-200"
        >
          {value}
        </span>
      ) : (
        <span
          key={`${name}-${index}`}
          title="ยังไม่มีค่าตัวอย่าง"
          className="rounded bg-amber-50 px-1 font-mono text-amber-700 ring-1 ring-inset ring-amber-200"
        >
          {`{{${name}}}`}
        </span>
      )
    );
    lastIndex = index + match[0].length;
  }

  if (lastIndex < line.length) parts.push(line.slice(lastIndex));
  return parts;
};

function PromptText({
  text,
  values,
}: {
  text: string;
  values: Record<string, string>;
}) {
  return (
    <div className="max-h-[50vh] overflow-auto rounded-xl bg-admin-50 p-4 text-sm leading-relaxed text-stone-800 ring-1 ring-inset ring-admin-200">
      {text.split("\n").map((line, index) =>
        isHeadingLine(line) ? (
          <p
            key={index}
            className="mt-3 whitespace-pre-wrap font-semibold tracking-wide text-admin-800 first:mt-0"
          >
            {line}
          </p>
        ) : (
          <p key={index} className="min-h-[1lh] whitespace-pre-wrap break-words">
            {renderLine(line, values)}
          </p>
        )
      )}
    </div>
  );
}

export default function PromptPreview({ draft }: PromptPreviewProps) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    initialValues(draft)
  );

  // พรีวิวให้เลือกแค่ประเภทสินค้า (product_type) — ตัวเลือกชุดเดียวกับแท็บทดสอบ
  // ตัวแปรอื่น (มุมรูป / เพศ) ใช้ค่าตัวอย่างตายตัว
  const selectVariables = draft.variables.filter(
    (variable) =>
      variable.name === "product_type" &&
      getTestSelectOptions(variable.name, variable.example)
  );

  const setValue = (name: string, value: string) =>
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "view" && draft.variables.some((v) => v.name === "view_label")) {
        next.view_label = getViewLabelTh(value);
      }
      return next;
    });

  const resolve = (template: string) =>
    resolvePromptConditionals(template, new Map(Object.entries(values)));

  const unresolved = draft.variables
    .filter(
      (variable) =>
        variable.required &&
        variable.type !== "image" &&
        !values[variable.name]
    )
    .map((variable) => variable.name);

  return (
    <div className="space-y-4 text-left">
      <p className="rounded-xl bg-admin-50 px-3 py-2 text-xs text-admin-800 ring-1 ring-inset ring-admin-200">
        นี่คือ <span className="font-semibold">prompt ที่ระบบจะส่งให้ AI</span>{" "}
        (ยังไม่ใช่ผลลัพธ์) โดยแทนตัวแปรด้วยค่าตัวอย่าง — ดูผลจริงได้ที่แท็บ
        “ทดสอบกับ AI”
      </p>

      {selectVariables.length > 0 && (
        <div className="rounded-xl border border-admin-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-admin-700">
            ค่าตัวอย่างในพรีวิว
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {selectVariables.map((variable) => (
              <div key={variable.name}>
                <label
                  htmlFor={`preview-var-${variable.name}`}
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  {variable.label}
                </label>
                <select
                  id={`preview-var-${variable.name}`}
                  value={values[variable.name] ?? ""}
                  onChange={(e) => setValue(variable.name, e.target.value)}
                  className={selectClass}
                >
                  {getTestSelectOptions(variable.name, variable.example)!.map(
                    (option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    )
                  )}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {unresolved.length > 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-inset ring-amber-200">
          ตัวแปรที่ยังไม่มีค่าตัวอย่าง:{" "}
          <span className="font-mono">{unresolved.join(", ")}</span> — แสดงเป็น{" "}
          <span className="font-mono">{"{{name}}"}</span> สีเหลืองในพรีวิว
        </p>
      )}

      {draft.system_prompt.trim() && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-admin-700">
            System prompt
          </p>
          <PromptText text={resolve(draft.system_prompt)} values={values} />
        </div>
      )}

      <div>
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-admin-700">
            Prompt ที่จะส่งให้ AI
          </p>
          <p className="text-xs text-stone-400">
            <span className="rounded bg-admin-100 px-1 text-admin-800 ring-1 ring-inset ring-admin-200">
              ค่าตัวอย่าง
            </span>{" "}
            = ค่าที่ถูกแทนในตัวแปร
          </p>
        </div>
        <PromptText
          text={resolve(draft.user_prompt_template)}
          values={values}
        />
      </div>
    </div>
  );
}
