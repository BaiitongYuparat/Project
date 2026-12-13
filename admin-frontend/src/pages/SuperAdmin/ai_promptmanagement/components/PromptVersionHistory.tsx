import { useState } from "react";
import Button from "../../../../components/Button";

import type { AIPromptVersion } from "../../../../types/prompt";

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  });

type PromptVersionHistoryProps = {
  versions: AIPromptVersion[];
  loading: boolean;
  error: string | null;
  publishedVersion: number | null;
  restoringId: string | null;
  activatingId: string | null;
  onRestore: (version: AIPromptVersion) => void;
  onActivate: (version: AIPromptVersion) => void;
  onRetry: () => void;
};

export default function PromptVersionHistory({
  versions,
  loading,
  error,
  publishedVersion,
  restoringId,
  activatingId,
  onRestore,
  onActivate,
  onRetry,
}: PromptVersionHistoryProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-sand-400">
        กำลังโหลดประวัติ...
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-12 text-center text-sm text-red-600">
        {error}{" "}
        <Button variant="outline" size="sm" className="ml-2" onClick={onRetry}>
          ลองใหม่
        </Button>
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-sand-400">
        ยังไม่มีประวัติเวอร์ชัน — จะมีหลังจากกดเผยแพร่ครั้งแรก
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-sand-500">
        ทุกครั้งที่กดเผยแพร่ ระบบจะเก็บ snapshot ไว้ — กด “ใช้งาน” เพื่อให้ AI ใช้เวอร์ชันนั้นทันที หรือย้อนกลับเป็นฉบับร่างเพื่อแก้ต่อ
      </p>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-sand-50 text-[11px] font-semibold uppercase tracking-wider text-sand-500">
            <tr>
              <th className="px-4 py-3 font-normal">เวอร์ชัน</th>
              <th className="px-4 py-3 font-normal">เผยแพร่เมื่อ</th>
              <th className="px-4 py-3 font-normal">โดย</th>
              <th className="hidden px-4 py-3 font-normal sm:table-cell">
                หมายเหตุ
              </th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {versions.map((version) => {
              const isCurrent = version.version === publishedVersion;
              const expanded = expandedId === version.id;

              return (
                <FragmentRow
                  key={version.id}
                  version={version}
                  isCurrent={isCurrent}
                  expanded={expanded}
                  restoring={restoringId === version.id}
                  activating={activatingId === version.id}
                  busy={activatingId !== null}
                  onToggle={() =>
                    setExpandedId(expanded ? null : version.id)
                  }
                  onRestore={() => onRestore(version)}
                  onActivate={() => onActivate(version)}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FragmentRow({
  version,
  isCurrent,
  expanded,
  restoring,
  activating,
  busy,
  onToggle,
  onRestore,
  onActivate,
}: {
  version: AIPromptVersion;
  isCurrent: boolean;
  expanded: boolean;
  restoring: boolean;
  activating: boolean;
  busy: boolean;
  onToggle: () => void;
  onRestore: () => void;
  onActivate: () => void;
}) {
  return (
    <>
      <tr className="border-b border-line/70 align-top hover:bg-sand-50/80">
        <td className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-sand-900">
              v{version.version}
            </span>
            {isCurrent && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                ใช้งานอยู่
              </span>
            )}
          </div>
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-sand-600">
          {formatDateTime(version.created_at)}
        </td>
        <td className="px-4 py-3 text-sand-600">
          {version.created_by?.name ?? "-"}
        </td>
        <td className="hidden max-w-xs px-4 py-3 text-sand-600 sm:table-cell">
          {version.change_note || "-"}
        </td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={onToggle}>
              {expanded ? "ซ่อน" : "ดู snapshot"}
            </Button>
            {!isCurrent && (
              <Button
                size="sm"
                variant="cream"
                onClick={onActivate}
                disabled={busy}
              >
                {activating ? "กำลังเปลี่ยน..." : "ใช้งาน"}
              </Button>
            )}
            {!isCurrent && (
              <Button
                size="sm"
                variant="danger-outline"
                onClick={onRestore}
                disabled={restoring}
              >
                {restoring ? "กำลังโหลด..." : "ย้อนกลับเป็นฉบับร่าง"}
              </Button>
            )}
          </div>
        </td>
      </tr>

      {expanded && (
        <tr className="border-b border-line/70 bg-sand-50/60">
          <td colSpan={5} className="px-4 py-3">
            <div className="space-y-2">
              <p className="text-xs text-sand-500">
                Model AI {version.snapshot.model} · format{" "}
                {version.snapshot.response_format}
              </p>
              {version.snapshot.system_prompt?.trim() && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-sand-900 p-3 font-mono text-[11px] text-sand-100">
                  {version.snapshot.system_prompt}
                </pre>
              )}
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-sand-900 p-3 font-mono text-[11px] text-sand-100">
                {version.snapshot.user_prompt_template}
              </pre>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
