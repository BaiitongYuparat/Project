import type { AIPromptVariable } from "../../../../types/prompt";
import { extractPlaceholders } from "../usePromptDraft";

type PromptVariablesPanelProps = {
  variables: AIPromptVariable[];
  template: string;
  onInsert: (name: string) => void;
};

export default function PromptVariablesPanel({
  variables,
  template,
  onInsert,
}: PromptVariablesPanelProps) {
  const placeholders = new Set(extractPlaceholders(template));

  if (variables.length === 0) {
    return (
      <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500 ring-1 ring-inset ring-stone-200">
        prompt นี้ยังไม่มีตัวแปร
      </p>
    );
  }

  return (
    <div className="rounded-xl bg-stone-50 p-3 ring-1 ring-inset ring-stone-200">
      <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
        ตัวแปร — คลิกเพื่อแทรกใน template
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {variables.map((variable) => {
          const used = placeholders.has(variable.name);

          return (
            <button
              key={variable.name}
              type="button"
              onClick={() => onInsert(variable.name)}
              title={variable.description ?? variable.label}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${
                used
                  ? "bg-white text-stone-700 ring-stone-200 hover:bg-stone-100"
                  : variable.required
                    ? "bg-red-50 text-red-700 ring-red-200 hover:bg-red-100"
                    : "bg-amber-50 text-amber-700 ring-amber-200 hover:bg-amber-100"
              }`}
            >
              <span className="font-mono">{`{{${variable.name}}}`}</span>
              {variable.type === "image" && (
                <span className="rounded bg-stone-200 px-1 text-[10px] text-stone-600">
                  รูป
                </span>
              )}
              {variable.required && <span aria-label="required">*</span>}
              {!used && variable.type !== "image" && (
                <span className="text-[10px] opacity-70">ยังไม่ถูกใช้</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
