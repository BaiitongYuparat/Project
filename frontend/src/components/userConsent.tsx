import Button from "./Button";
import { CONSENT_ITEMS, type ConsentState } from "./consentItems";

type Props = {
  value: ConsentState;
  onChange: (next: ConsentState) => void;
  disabled?: boolean;
};

export default function ConsentSection({ value, onChange, disabled = false }: Props) {
  const allChecked = CONSENT_ITEMS.every((item) => value[item.type]);

  return (
    <section aria-label="ความยินยอมการใช้ข้อมูล" className="rounded-2xl bg-[#F3E4D9] p-4 text-left sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-[#3B2A22]">ความยินยอมการใช้ข้อมูล</h3>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onChange({ body_data: !allChecked, photo_analysis: !allChecked })}
        >
          {allChecked ? "ยกเลิกทั้งหมด" : "ยินยอมทั้งหมด"}
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        {CONSENT_ITEMS.map((item) => (
          <label key={item.type} className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={value[item.type]}
              disabled={disabled}
              onChange={() => onChange({ ...value, [item.type]: !value[item.type] })}
              className="mt-1 h-5 w-5 shrink-0 accent-[#8B5E3C]"
            />
            <span>
              <span className="block text-sm font-bold text-[#3B2A22]">{item.title}</span>
              <span className="mt-0.5 block text-sm text-[#8A7F78]">{item.desc}</span>
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}
