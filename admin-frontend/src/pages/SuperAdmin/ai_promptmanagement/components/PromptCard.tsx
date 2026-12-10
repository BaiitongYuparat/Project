import Button from "../../../../components/Button";
import type { AIPrompt } from "../../../../types/prompt";
import { FEATURE_LABEL } from "../constants";
import PromptStatusBadge from "./PromptStatusBadge";

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  });

type PromptCardProps = {
  prompt: AIPrompt;
  onEdit: () => void;
  /** ลบฉบับร่าง — แสดงปุ่มเฉพาะตอนมีการแก้ไขที่ยังไม่เผยแพร่ */
  onDiscardDraft: () => void;
  discarding?: boolean;
};

export default function PromptCard({
  prompt,
  onEdit,
  onDiscardDraft,
  discarding = false,
}: PromptCardProps) {
  const requiredCount = prompt.variables.filter((v) => v.required).length;

  return (
    <div className="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-stone-900">{prompt.name}</p>
          <p className="mt-0.5 truncate text-xs text-stone-500">
            {FEATURE_LABEL[prompt.key] ?? prompt.key} ·{" "}
            <span className="font-mono text-[11px]">{prompt.key}</span>
          </p>
        </div>
        <PromptStatusBadge
          status={prompt.status}
          publishedVersion={prompt.published_version}
          hasUnpublishedChanges={prompt.has_unpublished_changes}
        />
      </div>

      <p className="mt-2 line-clamp-2 min-h-10 text-sm text-stone-600">
        {prompt.description || "ไม่มีคำอธิบาย"}
      </p>

      <div className="mt-3 grid gap-1 text-xs text-stone-500">
        <p>
          ตัวแปร {prompt.variables.length} ตัว
          {requiredCount > 0 ? ` (บังคับ ${requiredCount})` : ""} · โมเดล{" "}
          <span className="text-stone-700">{prompt.model}</span>
        </p>
        <p>
          แก้ล่าสุด {formatDateTime(prompt.updated_at)}
          {prompt.updated_by?.name ? ` โดย ${prompt.updated_by.name}` : ""}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-end gap-3 border-t border-stone-100 pt-3">
        {/* ปุ่มลบแบบเดียวกับปุ่มลบสินค้า (ProductTable) — ลบฉบับร่างแทนการลบ prompt */}
        {prompt.has_unpublished_changes && (
          <button
            type="button"
            onClick={onDiscardDraft}
            disabled={discarding}
            className="text-sm font-medium text-red-500 hover:underline disabled:cursor-not-allowed disabled:text-red-300 disabled:no-underline"
          >
            {discarding ? "กำลังลบ..." : "ลบฉบับร่าง"}
          </button>
        )}
        <Button size="sm" variant="cream-outline" onClick={onEdit}>
          แก้ไข prompt
        </Button>
      </div>
    </div>
  );
}
