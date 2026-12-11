/** สวิตช์ toggle — เลือกสีได้ตามโทนหน้า (default: น้ำเงิน) */
export default function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  color = "blue",
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  /** สีเมื่อเปิด — blue: น้ำเงิน / sage: น้ำตาลเข้มโทนแบรนด์ */
  color?: "blue" | "sage";
}) {
  const onTrack =
    color === "sage"
      ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] ring-[#2A201B]/40"
      : "bg-gradient-to-b from-blue-500 to-blue-600 ring-blue-700/30";

  return (
    <label
      className={`inline-flex select-none items-center gap-2.5 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
    >
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ring-1 ring-inset transition-colors duration-300 ease-out peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-stone-400 ${
          checked ? onTrack : "bg-stone-200 ring-stone-300/60"
        }`}
      >
        <span
          className={`absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
      {label && <span className="text-sm text-stone-700">{label}</span>}
    </label>
  );
}
