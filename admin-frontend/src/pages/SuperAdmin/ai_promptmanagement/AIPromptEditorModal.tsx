import { useCallback, useEffect, useRef, useState } from "react";
import { IonIcon } from "@ionic/react";
import { checkmarkCircleOutline, closeOutline } from "ionicons/icons";
import Button from "../../../components/Button";
import ConfirmModal from "../../../components/ConfirmModal";
import Textarea from "../../../components/Textarea";
import { useBodyScrollLock } from "../../../hooks/useBodyScrollLock";
import {
  activateAIPromptVersion,
  getAIPromptVersions,
  publishAIPrompt,
  restoreAIPromptVersion,
  saveAIPromptDraft,
} from "../../../services/SuperAdmin/promptService";
import type {
  AIPrompt,
  AIPromptVersion,
  PublishPromptResult,
} from "../../../types/prompt";
import { getApiError } from "./errorMessage";
import PromptPreview from "./components/PromptPreview";
import PromptSettingsPanel from "./components/PromptSettingsPanel";
import PromptStatusBadge from "./components/PromptStatusBadge";
import PromptTestPanel from "./components/PromptTestPanel";
import PromptVariablesPanel from "./components/PromptVariablesPanel";
import PromptVersionHistory from "./components/PromptVersionHistory";
import PublishPromptModal from "./components/PublishPromptModal";
import { TAB_LABEL, TABS, type PromptTab } from "./constants";
import { usePromptDraft } from "./usePromptDraft";

type AIPromptEditorModalProps = {
  prompt: AIPrompt;
  initialTab?: PromptTab;
  onClose: () => void;
  onUpdated: (prompt: AIPrompt) => void;
  onToast: (message: string, tone?: "success" | "error") => void;
};

export default function AIPromptEditorModal({
  prompt,
  initialTab = "edit",
  onClose,
  onUpdated,
  onToast,
}: AIPromptEditorModalProps) {
  // หน้า AI Prompt Management ด้านหลังต้องเลื่อนไม่ได้ขณะเปิด popup
  useBodyScrollLock();

  const [current, setCurrent] = useState<AIPrompt>(prompt);
  const [tab, setTab] = useState<PromptTab>(initialTab);

  const { draft, setField, dirty, validation, markSaved } =
    usePromptDraft(current);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const [versions, setVersions] = useState<AIPromptVersion[]>([]);
  const [versionsLoaded, setVersionsLoaded] = useState(false);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [activateTarget, setActivateTarget] =
    useState<AIPromptVersion | null>(null);

  const [discardOpen, setDiscardOpen] = useState(false);

  const userTemplateRef = useRef<HTMLTextAreaElement | null>(null);

  const applyUpdate = useCallback(
    (updated: AIPrompt) => {
      setCurrent(updated);
      markSaved(updated);
      onUpdated(updated);
    },
    [markSaved, onUpdated]
  );

  const loadVersions = useCallback(async () => {
    try {
      setVersionsLoading(true);
      setVersionsError(null);
      const data = await getAIPromptVersions(current.id);
      setVersions(data);
      setVersionsLoaded(true);
    } catch (err) {
      console.error("[AIPrompt] load versions failed:", err);
      setVersionsError(getApiError(err, "ไม่สามารถโหลดประวัติเวอร์ชันได้"));
    } finally {
      setVersionsLoading(false);
    }
  }, [current.id]);

  useEffect(() => {
    if (tab === "history" && !versionsLoaded && !versionsLoading) {
      loadVersions();
    }
  }, [tab, versionsLoaded, versionsLoading, loadVersions]);

  const requestClose = useCallback(() => {
    if (saving || publishing) return;
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    onClose();
  }, [dirty, onClose, publishing, saving]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (publishOpen || discardOpen) return;
      requestClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [discardOpen, publishOpen, requestClose]);

  const canPublish =
    !dirty &&
    validation.isValid &&
    validation.missingRequiredVariables.length === 0;

  const insertVariable = (name: string) => {
    const token = `{{${name}}}`;
    const element = userTemplateRef.current;

    if (!element) {
      setField(
        "user_prompt_template",
        `${draft.user_prompt_template}${token}`
      );
      return;
    }

    const start = element.selectionStart ?? draft.user_prompt_template.length;
    const end = element.selectionEnd ?? start;
    const next =
      draft.user_prompt_template.slice(0, start) +
      token +
      draft.user_prompt_template.slice(end);

    setField("user_prompt_template", next);

    requestAnimationFrame(() => {
      element.focus();
      const position = start + token.length;
      element.setSelectionRange(position, position);
    });
  };

  const handleSave = async () => {
    setSaveError(null);

    if (!validation.isValid) {
      setTab("edit");
      setSaveError("กรุณาแก้ไขข้อมูลในฟอร์มก่อนบันทึก");
      return;
    }

    if (validation.missingRequiredVariables.length > 0) {
      setTab("edit");
      setSaveError(
        `ตัวแปรบังคับยังไม่ถูกใช้ใน prompt: ${validation.missingRequiredVariables.join(", ")}`
      );
      return;
    }

    try {
      setSaving(true);
      const updated = await saveAIPromptDraft(current.id, draft);
      applyUpdate(updated);
      onToast("บันทึกฉบับร่างเรียบร้อย — ยังไม่กระทบ AI ที่ใช้งานจริง");
    } catch (err) {
      console.error("[AIPrompt] save draft failed:", err);
      setSaveError(getApiError(err, "บันทึกฉบับร่างไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (changeNote: string) => {
    try {
      setPublishing(true);
      setPublishError(null);
      const result: PublishPromptResult = await publishAIPrompt(
        current.id,
        changeNote
      );

      applyUpdate(result.prompt);
      setPublishOpen(false);
      if (versionsLoaded) {
        setVersions((prev) => [result.version, ...prev]);
      }
      onToast(`เผยแพร่ prompt v${result.version.version} เรียบร้อย`);
    } catch (err) {
      console.error("[AIPrompt] publish failed:", err);
      setPublishError(getApiError(err, "เผยแพร่ prompt ไม่สำเร็จ"));
    } finally {
      setPublishing(false);
    }
  };

  const handleRestore = async (version: AIPromptVersion) => {
    const confirmed = window.confirm(
      `ย้อนกลับไปใช้เนื้อหาจาก v${version.version}?\n` +
        "ระบบจะโหลดค่าเก่าลงฉบับร่าง ยังไม่เผยแพร่จนกว่าจะกดเผยแพร่"
    );
    if (!confirmed) return;

    try {
      setRestoringId(version.id);
      const updated = await restoreAIPromptVersion(current.id, version.id);
      applyUpdate(updated);
      setTab("edit");
      onToast(`โหลด v${version.version} เป็นฉบับร่างแล้ว`);
    } catch (err) {
      console.error("[AIPrompt] restore failed:", err);
      onToast(getApiError(err, "ย้อนกลับเวอร์ชันไม่สำเร็จ"), "error");
    } finally {
      setRestoringId(null);
    }
  };

  const handleActivate = async () => {
    if (!activateTarget) return;
    const target = activateTarget;

    try {
      setActivatingId(target.id);
      const updated = await activateAIPromptVersion(current.id, target.id);
      // ไม่แตะฉบับร่าง — อัปเดตแค่สถานะ/เวอร์ชันที่ใช้งาน ไม่ reset ฟอร์มที่กำลังแก้
      setCurrent(updated);
      onUpdated(updated);
      setActivateTarget(null);
      onToast(`เปลี่ยนไปใช้งาน v${target.version} เรียบร้อย`);
    } catch (err) {
      console.error("[AIPrompt] activate failed:", err);
      onToast(getApiError(err, "เปลี่ยนเวอร์ชันที่ใช้งานไม่สำเร็จ"), "error");
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1410]/55 backdrop-blur-sm p-3 sm:p-6"
        onClick={requestClose}
        role="presentation"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-prompt-editor-title"
          className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="ai-prompt-editor-title"
                  className="truncate text-lg font-bold text-sand-900"
                >
                  {current.name}
                </h2>
                <PromptStatusBadge
                  status={current.status}
                  publishedVersion={current.published_version}
                  hasUnpublishedChanges={current.has_unpublished_changes || dirty}
                />
              </div>
              <p className="mt-0.5 truncate text-xs text-sand-500">
                <span className="font-mono">{current.key}</span> · แก้ล่าสุด{" "}
                {new Date(current.updated_at).toLocaleString("th-TH", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
                {current.updated_by?.name
                  ? ` โดย ${current.updated_by.name}`
                  : ""}
              </p>
            </div>

            <button
              type="button"
              onClick={requestClose}
              disabled={saving || publishing}
              aria-label="ปิดหน้าต่าง"
              className="rounded-lg p-1.5 text-2xl text-sand-500 hover:bg-sand-100 disabled:opacity-40"
            >
              <IonIcon icon={closeOutline} />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3 sm:px-6">
            {TABS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none ${
                  tab === key
                    ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.2),inset_0_1px_0_rgba(255,255,255,0.14)]"
                    : "border border-line bg-white text-sand-600 hover:border-admin-400"
                }`}
              >
                {TAB_LABEL[key]}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            {tab === "edit" && (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
                <div className="space-y-4">
                  <Textarea
                    label="System prompt"
                    rows={8}
                    value={draft.system_prompt}
                    onChange={(e) => setField("system_prompt", e.target.value)}
                    placeholder="คำสั่งระดับระบบ (เว้นว่างได้ถ้าไม่ต้องการ)"
                    className="font-mono text-xs"
                    spellCheck={false}
                  />

                  <Textarea
                    ref={userTemplateRef}
                    label="User prompt template"
                    labelHint="{{variable}} จะถูกแทนค่าตอนเรียก AI"
                    rows={14}
                    value={draft.user_prompt_template}
                    onChange={(e) =>
                      setField("user_prompt_template", e.target.value)
                    }
                    error={validation.errors.user_prompt_template}
                    className="font-mono text-xs"
                    spellCheck={false}
                  />

                  <PromptVariablesPanel
                    variables={draft.variables}
                    template={draft.user_prompt_template}
                    onInsert={insertVariable}
                  />

                  {validation.missingRequiredVariables.length > 0 && (
                    <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 ring-1 ring-inset ring-red-200">
                      ตัวแปรบังคับที่ยังไม่ถูกใช้ใน template:{" "}
                      <span className="font-mono">
                        {validation.missingRequiredVariables.join(", ")}
                      </span>
                    </p>
                  )}

                  {validation.undefinedPlaceholders.length > 0 && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-inset ring-amber-200">
                      placeholder ที่ไม่ได้ประกาศใน variables:{" "}
                      <span className="font-mono">
                        {validation.undefinedPlaceholders.join(", ")}
                      </span>{" "}
                      — จะไม่ถูกแทนค่า
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-line bg-white shadow-card p-4">
                    <PromptSettingsPanel
                      draft={draft}
                      onChange={setField}
                    />
                  </div>

                  <div className="rounded-2xl border border-line bg-sand-50 p-4 text-xs text-sand-500">
                    <p>
                      เวอร์ชันที่เผยแพร่:{" "}
                      <span className="font-semibold text-sand-700">
                        {current.published_version
                          ? `v${current.published_version}`
                          : "ยังไม่เคยเผยแพร่"}
                      </span>
                    </p>
                    <p className="mt-1">
                      การแก้ไขจะยังไม่กระทบผู้ใช้จนกว่าจะกดเผยแพร่
                    </p>
                  </div>
                </div>
              </div>
            )}

            {tab === "preview" && <PromptPreview draft={draft} />}

            {tab === "history" && (
              <PromptVersionHistory
                versions={versions}
                loading={versionsLoading}
                error={versionsError}
                publishedVersion={current.published_version}
                restoringId={restoringId}
                activatingId={activatingId}
                onRestore={handleRestore}
                onActivate={setActivateTarget}
                onRetry={loadVersions}
              />
            )}

            {tab === "test" && (
              <PromptTestPanel promptId={current.id} draft={draft} />
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-col gap-2 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="text-xs">
              {saveError ? (
                <p role="alert" className="text-red-600">
                  {saveError}
                </p>
              ) : dirty ? (
                <p className="text-amber-700">
                  มีการแก้ไขที่ยังไม่บันทึก — ต้องบันทึกก่อนเผยแพร่
                </p>
              ) : (
                <p className="text-sand-400">
                  บันทึกฉบับร่างแล้วยังไม่กระทบ AI จริง
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={requestClose}
                disabled={saving || publishing}
              >
                ปิด
              </Button>
              <Button
                variant="cream-outline"
                size="sm"
                onClick={handleSave}
                disabled={saving || publishing || !dirty}
              >
                {saving ? "กำลังบันทึก..." : "บันทึกฉบับร่าง"}
              </Button>
              <Button
                variant="cream"
                size="sm"
                onClick={() => {
                  setPublishError(null);
                  setPublishOpen(true);
                }}
                disabled={!canPublish || saving || publishing}
                title={
                  dirty
                    ? "บันทึกฉบับร่างก่อนเผยแพร่"
                    : !canPublish
                      ? "กรุณาแก้ไขข้อผิดพลาดก่อนเผยแพร่"
                      : undefined
                }
              >
                เผยแพร่
              </Button>
            </div>
          </div>
        </div>
      </div>

      <PublishPromptModal
        open={publishOpen}
        promptName={current.name}
        nextVersion={(current.published_version ?? 0) + 1}
        saving={publishing}
        error={publishError}
        onCancel={() => {
          if (publishing) return;
          setPublishOpen(false);
        }}
        onConfirm={handlePublish}
      />

      <ConfirmModal
        open={activateTarget !== null}
        title="เปลี่ยนเวอร์ชันที่ใช้งาน?"
        message={
          activateTarget
            ? `AI จะใช้ prompt จาก v${activateTarget.version} ทันที (ฉบับร่างที่กำลังแก้ไม่ถูกเปลี่ยน)`
            : ""
        }
        icon={checkmarkCircleOutline}
        iconTone="primary"
        confirmLabel="ใช้งานเวอร์ชันนี้"
        cancelLabel="ยกเลิก"
        loadingLabel="กำลังเปลี่ยน..."
        tone="cream"
        loading={activatingId !== null}
        onConfirm={handleActivate}
        onCancel={() => setActivateTarget(null)}
      />

      <ConfirmModal
        open={discardOpen}
        title="ทิ้งการแก้ไข?"
        message="มีการแก้ไขที่ยังไม่บันทึก — ปิดหน้าต่างแล้วการแก้ไขจะหายไป"
        confirmLabel="ทิ้งการแก้ไข"
        cancelLabel="กลับไปแก้ไข"
        tone="cream"
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
}
