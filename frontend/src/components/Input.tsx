import {
  useId,
  type InputHTMLAttributes,
  type ReactNode
} from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & { //ดึง props ของ input มาใช้
  label: string;
  error?: string;
  hint?: string;
  suffix?: ReactNode;
  /** soft = ช่องครีมขอบทอง (หน้าโปรไฟล์) */
  variant?: "default" | "soft";
  /** วาง label ซ้าย ช่องกรอกขวา */
  inline?: boolean;
};

export default function Input({
  label,
  error,
  hint,
  suffix,
  id,
  className = "",
  variant = "default",
  inline = false,
  ...rest 
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-msg`;

  return (
    <div className={inline ? "grid grid-cols-[1fr_9rem] items-center gap-x-3" : undefined}>
      <div className="text-left">
      <label
        htmlFor={inputId}
        className={`block font-medium text-left ${
          variant === "soft" ? "text-sm text-secondary" : "text-md text-gray-700"
        } ${inline ? "" : "mb-1"}`}
      >
        {label}
      </label>
      {inline && hint && (
        <p id={`${inputId}-hint`} className="mt-0.5 text-xs text-[#8A7F72]">{hint}</p>
      )}
      </div>

      <div className="relative">
        <input
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={error ? messageId : hint ? (inline ? `${inputId}-hint` : messageId) : undefined}
          className={`w-full outline-none focus:ring-2 px-4 ${
            variant === "soft"
              ? "h-12 rounded-2xl border bg-[#FBF7EF] text-base font-semibold placeholder:font-normal placeholder:text-[#B9AEA4] disabled:opacity-60"
              : "rounded-lg border-2 py-2.5 disabled:bg-gray-100"
          }
            ${
              error
                ? "text-red-500 border-red-500 focus:border-red-500 focus:ring-red-100"
                : variant === "soft"
                  ? "text-secondary border-[#C9A66B]/30 focus:border-[#C9A66B] focus:ring-[#C9A66B]/20"
                  : "text-secondary border-primary focus:border-secondary focus:ring-primary"
            }
            ${suffix ? "pr-14" : ""} ${className}`}
          {...rest}
        />
        {suffix && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-gray-500">
            {suffix}
          </span>
        )}
      </div>

      {(error || (hint && !inline)) && (
        <p
          id={messageId}
          className={`mt-1 text-sm ${inline ? "col-span-2 text-right" : "text-left"} ${error ? "text-red-600" : "text-gray-500"}`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}