import {
  useId,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
} from "react";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
  /** แสดงตัวนับตัวอักษรเมื่อกำหนด maxLength */
  showCount?: boolean;
  /** ข้อความเสริมใต้ label (เช่น "รองรับ {{variable}}") */
  labelHint?: ReactNode;
  ref?: Ref<HTMLTextAreaElement>;
};

export default function Textarea({
  label,
  error,
  hint,
  showCount = false,
  labelHint,
  id,
  className = "",
  value,
  maxLength,
  ref,
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const textareaId = id ?? autoId;
  const messageId = `${textareaId}-msg`;

  const length = typeof value === "string" ? value.length : 0;

  return (
    <div>
      {label && (
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <label
            htmlFor={textareaId}
            className="block text-left text-sm font-medium text-stone-700"
          >
            {label}
            {labelHint && (
              <span className="ml-2 font-normal text-stone-400">
                {labelHint}
              </span>
            )}
          </label>
          {showCount && maxLength !== undefined && (
            <span className="shrink-0 text-xs text-stone-400">
              {length.toLocaleString("th-TH")} /{" "}
              {maxLength.toLocaleString("th-TH")}
            </span>
          )}
        </div>
      )}

      <textarea
        id={textareaId}
        ref={ref}
        value={value}
        maxLength={maxLength}
        aria-invalid={!!error}
        aria-describedby={error || hint ? messageId : undefined}
        className={`w-full resize-y rounded-xl border bg-white px-3 py-2.5 text-sm text-stone-900 outline-none transition-colors placeholder:text-stone-400 focus:ring-2 ${
          error
            ? "border-red-300 focus:border-red-400 focus:ring-red-100"
            : "border-stone-200 focus:border-admin-400 focus:ring-stone-300"
        } disabled:cursor-not-allowed disabled:bg-stone-100 ${className}`}
        {...rest}
      />

      {(error || hint) && (
        <p
          id={messageId}
          className={`mt-1 text-sm ${error ? "text-red-600" : "text-gray-500"}`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
