import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "../../../components/Button";
import ConfirmModal from "../../../components/ConfirmModal";
import Toast from "../../../components/Toast";
import {
  discardAIPromptDraft,
  getAIPrompts,
} from "../../../services/SuperAdmin/promptService";
import { getApiError } from "./errorMessage";
import type { AIPrompt } from "../../../types/prompt";
import AIPromptEditorModal from "./AIPromptEditorModal";
import PromptCard from "./components/PromptCard";
import {
  STATUS_FILTER_LABEL,
  type PromptTab,
  type StatusFilter,
} from "./constants";

const formatNumber = (n: number) => n.toLocaleString("th-TH");

function StatCard({
  title,
  value,
  caption,
}: {
  title: string;
  value: string;
  caption: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-white p-5 border border-line shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-card-hover">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-admin-300 to-transparent" />
      <p className="text-sm text-sand-500">{title}</p>
      <p className="mt-1 truncate text-[28px] font-bold leading-9 tracking-tight tabular-nums text-sand-900">{value}</p>
      <p className="mt-1.5 text-xs text-sand-400">{caption}</p>
    </div>
  );
}

const FILTERS: StatusFilter[] = ["ALL", "PUBLISHED", "DRAFT"];

export default function AI_PromptManagement() {
  const [prompts, setPrompts] = useState<AIPrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("ALL");

  const [selected, setSelected] = useState<{
    promptId: string;
    tab: PromptTab;
  } | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  const fetchPrompts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setPrompts(await getAIPrompts());
    } catch (err) {
      console.error("Failed to fetch AI prompts:", err);
      setError("ไม่สามารถโหลดรายการ prompt ได้");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrompts();
  }, [fetchPrompts]);

  const stats = useMemo(
    () => ({
      total: prompts.length,
      published: prompts.filter((p) => p.status === "PUBLISHED").length,
      // ฉบับร่าง = มีการแก้ไขจาก prompt ที่มีอยู่แล้วแต่ยังไม่เผยแพร่เท่านั้น
      needsWork: prompts.filter((p) => p.has_unpublished_changes).length,
      features: new Set(prompts.map((p) => p.key)).size,
    }),
    [prompts]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();

    return prompts.filter((prompt) => {
      const matchQuery =
        !q ||
        prompt.name.toLowerCase().includes(q) ||
        prompt.key.toLowerCase().includes(q) ||
        (prompt.description ?? "").toLowerCase().includes(q);

      const matchFilter =
        filter === "ALL"
          ? true
          : filter === "PUBLISHED"
            ? prompt.status === "PUBLISHED"
            : prompt.has_unpublished_changes;

      return matchQuery && matchFilter;
    });
  }, [prompts, query, filter]);

  const selectedPrompt = useMemo(
    () =>
      selected
        ? prompts.find((prompt) => prompt.id === selected.promptId) ?? null
        : null,
    [prompts, selected]
  );

  const handleUpdated = (updated: AIPrompt) => {
    setPrompts((prev) =>
      prev.map((prompt) => (prompt.id === updated.id ? updated : prompt))
    );
  };

  const closeToast = useCallback(() => setToast(null), []);

  // ลบฉบับร่าง: ยืนยันผ่าน ConfirmModal (แบบเดียวกับลบสินค้า) → ทิ้งการแก้ไขที่ยังไม่เผยแพร่
  const [discardTarget, setDiscardTarget] = useState<AIPrompt | null>(null);
  const [discardingId, setDiscardingId] = useState<string | null>(null);

  const handleConfirmDiscard = async () => {
    if (!discardTarget) return;
    try {
      setDiscardingId(discardTarget.id);
      handleUpdated(await discardAIPromptDraft(discardTarget.id));
      setToast({
        message:
          discardTarget.published_version !== null
            ? `ลบฉบับร่างแล้ว — กลับไปเท่ากับ v${discardTarget.published_version} ที่ใช้งานอยู่`
            : "ลบฉบับร่างแล้ว — กลับไปเป็นค่าเริ่มต้นของระบบ",
        tone: "success",
      });
    } catch (err) {
      setToast({ message: getApiError(err, "ลบฉบับร่างไม่สำเร็จ"), tone: "error" });
    } finally {
      setDiscardingId(null);
      setDiscardTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 pb-2 text-left sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-admin-600">AI Configuration</p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight text-sand-900">
            AI Prompt Management
          </h1>
          <p className="mt-1 text-sm text-sand-500">
            แก้ prompt ที่ AI ใช้งานจริง — บันทึกเป็นฉบับร่างก่อน
            แล้วเผยแพร่เมื่อพร้อม (ย้อนกลับเวอร์ชันได้)
          </p>
        </div>
        <Button
          size="sm"
          variant="cream-outline"
          onClick={fetchPrompts}
          disabled={loading}
        >
          รีเฟรช
        </Button>
      </header>

      {/* สรุป */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Prompt ทั้งหมด"
          value={loading ? "-" : formatNumber(stats.total)}
          caption="ทุกฟีเจอร์ AI ในระบบ"
        />
        <StatCard
          title="เผยแพร่แล้ว"
          value={loading ? "-" : formatNumber(stats.published)}
          caption="AI ใช้งานเวอร์ชันล่าสุด"
        />
        <StatCard
          title="ต้องตรวจสอบ"
          value={loading ? "-" : formatNumber(stats.needsWork)}
          caption="ฉบับร่างที่ยังไม่เผยแพร่"
        />
        <StatCard
          title="ฟีเจอร์ที่ครอบคลุม"
          value={loading ? "-" : formatNumber(stats.features)}
          caption="จำนวน AI feature ที่มี prompt"
        />
      </div>

      {/* ตัวกรอง + ค้นหา */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors focus:outline-none ${
                filter === key
                  ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.2),inset_0_1px_0_rgba(255,255,255,0.14)]"
                  : "border border-line bg-white text-sand-600 hover:border-admin-400"
              }`}
            >
              {STATUS_FILTER_LABEL[key]}
            </button>
          ))}
        </div>

        <div className="relative sm:ml-auto sm:w-80">
          <svg
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-sand-500"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="6" />
            <path d="M14 14l3.5 3.5" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อ prompt หรือ key"
            className="w-full rounded-xl border border-line bg-white py-2.5 pl-12 pr-4 text-sm text-sand-900 placeholder:text-sand-400 focus:outline-none focus:border-admin-300 focus:ring-2 focus:ring-admin-200"
          />
        </div>
      </div>

      {/* รายการ */}
      {loading && (
        <div className="rounded-2xl border border-line bg-white shadow-card py-16 text-center text-sand-400">
          กำลังโหลด...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-line bg-white shadow-card py-16 text-center text-red-600">
          {error}{" "}
          <Button variant="outline" size="sm" className="ml-2" onClick={fetchPrompts}>
            ลองใหม่
          </Button>
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <div className="rounded-2xl border border-line bg-white shadow-card py-16 text-center text-sand-400">
          {prompts.length === 0
            ? "ยังไม่มี prompt ในระบบ — รัน seed เพื่อสร้างค่าเริ่มต้น"
            : "ไม่พบ prompt ที่ตรงกับเงื่อนไข"}
        </div>
      )}

      {!loading && !error && visible.length > 0 && (
        <>
          <p className="text-sm text-sand-500">
            {formatNumber(visible.length)} รายการ
          </p>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((prompt) => (
              <PromptCard
                key={prompt.id}
                prompt={prompt}
                onEdit={() =>
                  setSelected({ promptId: prompt.id, tab: "edit" })
                }
                onDiscardDraft={() => setDiscardTarget(prompt)}
                discarding={discardingId === prompt.id}
              />
            ))}
          </div>
        </>
      )}

      {selected && selectedPrompt && (
        <AIPromptEditorModal
          key={selected.promptId}
          prompt={selectedPrompt}
          initialTab={selected.tab}
          onClose={() => setSelected(null)}
          onUpdated={handleUpdated}
          onToast={(message, tone = "success") => setToast({ message, tone })}
        />
      )}

      <ConfirmModal
        open={discardTarget !== null}
        title="ลบฉบับร่าง?"
        message={
          discardTarget ? (
            <>
              การแก้ไขที่ยังไม่เผยแพร่ของ{" "}
              <span className="font-medium">{discardTarget.name}</span> จะหายไป
              {discardTarget.published_version !== null
                ? ` และกลับไปเท่ากับ v${discardTarget.published_version} ที่ AI ใช้งานอยู่`
                : " และกลับไปเป็นค่าเริ่มต้นของระบบ"}{" "}
              (AI ที่ใช้งานจริงไม่ได้รับผลกระทบ)
            </>
          ) : (
            ""
          )
        }
        confirmLabel="ลบฉบับร่าง"
        cancelLabel="ยกเลิก"
        loadingLabel="กำลังลบ..."
        tone="cream"
        loading={discardingId !== null}
        onConfirm={handleConfirmDiscard}
        onCancel={() => setDiscardTarget(null)}
      />

      <Toast
        message={toast?.message ?? null}
        tone={toast?.tone}
        onClose={closeToast}
      />
    </div>
  );
}
