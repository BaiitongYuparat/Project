import { useEffect, useState } from "react";
import { IonIcon } from "@ionic/react";
import { flaskOutline } from "ionicons/icons";
import Button from "../../../../components/Button";
import { testAIPrompt } from "../../../../services/SuperAdmin/promptService";
import type {
  AIPromptDraftPayload,
  AIPromptTestResult,
} from "../../../../types/prompt";
import { getApiError } from "../errorMessage";
import { getTestSelectOptions, getViewLabelTh } from "../constants";

type PromptTestPanelProps = {
  promptId: string;
  draft: AIPromptDraftPayload;
};

const inputClass =
  "w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition-colors placeholder:text-stone-400 focus:border-admin-400 focus:ring-2 focus:ring-stone-300";

export default function PromptTestPanel({
  promptId,
  draft,
}: PromptTestPanelProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AIPromptTestResult | null>(null);

  // เตรียมค่าตัวอย่างจาก prompt เมื่อเปลี่ยน prompt
  useEffect(() => {
    const defaults: Record<string, string> = {};
    for (const variable of draft.variables) {
      const options = getTestSelectOptions(variable.name, variable.example);
      if (options) {
        // dropdown ต้องมีค่าที่อยู่ในตัวเลือกเสมอ
        defaults[variable.name] =
          options.find((option) => option.value === variable.example)?.value ??
          options[0].value;
      } else if (variable.example) {
        defaults[variable.name] = variable.example;
      }
    }
    setValues(defaults);
    setFiles({});
    setResult(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptId]);

  const handleRun = async () => {
    try {
      setRunning(true);
      setError(null);
      setResult(null);

      const response = await testAIPrompt(promptId, {
        draft,
        values,
        files,
      });

      setResult(response);
    } catch (err) {
      console.error("[AIPrompt] test failed:", err);
      setError(
        getApiError(
          err,
          "ทดสอบไม่สำเร็จ — ตรวจสอบค่า GEMINI_API_KEY หรือลองใหม่อีกครั้ง"
        )
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-inset ring-amber-200">
        การทดสอบจะเรียก AI จริงและใช้เครดิตของคุณ — จำกัด 5 ครั้ง/นาที
        และไม่บันทึกผลลงฐานข้อมูล
      </div>

      {draft.variables.length === 0 ? (
        <p className="text-sm text-stone-500">
          prompt นี้ไม่มีตัวแปร — กดปุ่มด้านล่างเพื่อทดสอบได้เลย
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {draft.variables.map((variable) => (
            <div key={variable.name}>
              <label
                htmlFor={`test-var-${variable.name}`}
                className="mb-1 block text-left text-sm font-medium text-stone-700"
              >
                {variable.label}{" "}
                <span className="font-mono text-xs text-stone-400">
                  {`{{${variable.name}}}`}
                </span>
                {variable.required && (
                  <span className="ml-1 text-red-500">*</span>
                )}
              </label>

              {variable.type === "image" ? (
                <input
                  id={`test-var-${variable.name}`}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    setFiles((prev) => {
                      const next = { ...prev };
                      if (file) next[variable.name] = file;
                      else delete next[variable.name];
                      return next;
                    });
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600 file:mr-3 file:rounded-lg file:border-0 file:bg-stone-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-stone-700 hover:file:bg-stone-200"
                />
              ) : getTestSelectOptions(variable.name, variable.example) ? (
                <select
                  id={`test-var-${variable.name}`}
                  value={values[variable.name] ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    setValues((prev) => {
                      const next = { ...prev, [variable.name]: value };
                      // เลือก view แล้วเติมชื่อไทย (view_label) ให้ตรงกันอัตโนมัติ
                      if (
                        variable.name === "view" &&
                        draft.variables.some((v) => v.name === "view_label")
                      ) {
                        next.view_label = getViewLabelTh(value);
                      }
                      return next;
                    });
                  }}
                  className={inputClass}
                >
                  {getTestSelectOptions(variable.name, variable.example)!.map(
                    (option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    )
                  )}
                </select>
              ) : (
                <input
                  id={`test-var-${variable.name}`}
                  value={values[variable.name] ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [variable.name]: e.target.value,
                    }))
                  }
                  placeholder={variable.example ?? variable.label}
                  className={inputClass}
                />
              )}

              {variable.description && (
                <p className="mt-1 text-xs text-stone-400">
                  {variable.description}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-stone-100 pt-3">
        <p className="text-xs text-stone-400">
          ใช้ draft ปัจจุบันในฟอร์ม (ยังไม่ต้องบันทึก)
        </p>
        <Button
          size="md"
          variant="cream"
          onClick={handleRun}
          disabled={running}
        >
          <span className="inline-flex items-center gap-2">
            <IonIcon icon={flaskOutline} />
            {running ? "กำลังทดสอบ..." : "รันทดสอบ"}
          </span>
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-inset ring-red-200"
        >
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
            <span>
              ใช้เวลา{" "}
              <span className="font-semibold text-stone-700">
                {result.latency_ms.toLocaleString("th-TH")} ms
              </span>
            </span>
            <span>
              tokens เข้า {result.usage.input_tokens ?? "-"} · ออก{" "}
              {result.usage.output_tokens ?? "-"} · รวม{" "}
              {result.usage.total_tokens ?? "-"}
            </span>
          </div>

          {result.missing_variables.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-inset ring-amber-200">
              ตัวแปรที่ยังไม่ได้ค่า:{" "}
              <span className="font-mono">
                {result.missing_variables.join(", ")}
              </span>
            </p>
          )}

          {result.parsed !== null && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-stone-400">
                ผลลัพธ์ (JSON ที่ parse แล้ว)
              </p>
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 font-mono text-xs text-stone-800 ring-1 ring-inset ring-stone-200">
                {JSON.stringify(result.parsed, null, 2)}
              </pre>
            </div>
          )}

          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-stone-400">
              คำตอบดิบจาก AI
            </p>
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-stone-900 p-3 font-mono text-xs text-stone-100">
              {result.raw || "(ว่าง)"}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
