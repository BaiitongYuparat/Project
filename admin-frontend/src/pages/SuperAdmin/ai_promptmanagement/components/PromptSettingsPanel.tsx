import type { AIPromptDraftPayload } from "../../../../types/prompt";
import { MODEL_OPTIONS } from "../constants";

type PromptSettingsPanelProps = {
  draft: AIPromptDraftPayload;
  onChange: <K extends keyof AIPromptDraftPayload>(
    key: K,
    value: AIPromptDraftPayload[K]
  ) => void;
};

const inputClass =
  "w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-sand-900 outline-none transition-colors placeholder:text-sand-400 focus:border-admin-400 focus:border-admin-300 focus:ring-2 focus:ring-admin-200";

// response_format / response_schema ไม่แสดงให้แก้ในหน้านี้ — ผูกกับโค้ด backend
// ค่าเดิมยังอยู่ใน draft และถูกส่งกลับตอนบันทึกตามปกติ
export default function PromptSettingsPanel({
  draft,
  onChange,
}: PromptSettingsPanelProps) {
  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="prompt-model"
          className="mb-1 block text-sm font-medium text-sand-700"
        >
          Model AI
        </label>
        <select
          id="prompt-model"
          value={draft.model}
          onChange={(e) => onChange("model", e.target.value)}
          className={inputClass}
        >
          {/* โมเดลเดิมที่ไม่อยู่ในรายการ (เช่นตั้งไว้ก่อน) ยังแสดงให้เห็นและเปลี่ยนออกได้ */}
          {!MODEL_OPTIONS.includes(draft.model) && draft.model && (
            <option value={draft.model}>{draft.model}</option>
          )}
          {MODEL_OPTIONS.map((model) => (
            <option key={model} value={model}>
              {model}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-sand-400">
          ถ้าโมเดลที่ใช้อยู่ใช้งานไม่ได้ ให้เลือกโมเดลอื่นแล้วบันทึก/เผยแพร่ใหม่
        </p>
      </div>
    </div>
  );
}
