interface FavoriteButtonProps {
  active: boolean;
  onToggle: () => void;
  label?: string;
}

/**
 * ปุ่มหัวใจมุมขวาบนของการ์ด (ใช้ร่วมกัน: การ์ดสินค้า ProductCard + การ์ดลุค AI Stylist)
 * ต้องวางใน element ที่เป็น relative — กดแล้วไม่ทะลุไปถึง onClick ของการ์ด
 */
export default function FavoriteButton({
  active,
  onToggle,
  label = "เพิ่มหรือลบรายการโปรด",
}: FavoriteButtonProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        // กันการเด้งไปหน้ารายละเอียดตอนกดหัวใจบนการ์ด
        e.stopPropagation();
        onToggle();
      }}
      aria-label={label}
      aria-pressed={active}
      className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-lg shadow-sm backdrop-blur-sm transition hover:scale-110 ${
        active ? "text-[#C2645A]" : "text-[#49352D]"
      }`}
    >
      {active ? "♥" : "♡"}
    </button>
  );
}
