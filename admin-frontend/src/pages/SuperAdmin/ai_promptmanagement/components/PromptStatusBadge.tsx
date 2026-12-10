import type { AIPrompt } from "../../../../types/prompt";

type PromptStatusBadgeProps = {
  status: AIPrompt["status"];
  publishedVersion: number | null;
  hasUnpublishedChanges: boolean;
};

export default function PromptStatusBadge({
  status,
  publishedVersion,
  hasUnpublishedChanges,
}: PromptStatusBadgeProps) {
  const published = status === "PUBLISHED";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
          published
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : "bg-stone-100 text-stone-600 ring-stone-200"
        }`}
      >
        {published
          ? `เผยแพร่${publishedVersion ? ` v${publishedVersion}` : ""}`
          : "ฉบับร่าง"}
      </span>

      {hasUnpublishedChanges && (
        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
          มีการแก้ไขใหม่
        </span>
      )}
    </div>
  );
}
