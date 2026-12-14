// สไตล์ที่ใช้ร่วมกันในหน้า AI Stylist — โทนเดียวกับหน้า Shop / Try-On / My Outfit

/** แผงขาวลอยบนพื้นครีม */
export const panelClass =
  "rounded-[24px] bg-white/85 shadow-[0_1px_2px_rgba(59,44,37,0.05),0_12px_32px_-18px_rgba(59,44,37,0.25)] ring-1 ring-secondary/[0.07] backdrop-blur";

/** การ์ดลุค/สินค้า — หน้าตาเดียวกับ ProductCard */
export const itemCardClass =
  "overflow-hidden rounded-[22px] bg-white p-2 shadow-[0_1px_2px_rgba(59,44,37,0.05),0_10px_28px_-18px_rgba(59,44,37,0.3)] ring-1 ring-secondary/[0.07] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_44px_-22px_rgba(168,133,74,0.5)] hover:ring-[#C9A66B]/40";

/** พื้นหลังรูปในการ์ด */
export const imageBgClass = "bg-gradient-to-br from-[#F6EEE4] to-[#EEDFCF]";

/** สีของตัวเลือกที่ถูกเลือกอยู่ (chip / แท็บ / เลขหน้า) */
export const activeClass =
  "bg-gradient-to-b from-[#4F3D34] to-secondary text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.18),inset_0_1px_0_rgba(255,255,255,0.14)]";

/** สีของตัวเลือกที่ยังไม่ถูกเลือก */
export const idleClass =
  "bg-white text-secondary/70 ring-1 ring-inset ring-secondary/10 hover:text-secondary hover:ring-secondary/25";

export const focusRingClass =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]";

/** กล่องข้อความแจ้งเตือน/สถานะ */
export const noticeClass =
  "rounded-2xl bg-[#FBF7EF] text-sm text-[#7A5C2E] ring-1 ring-inset ring-[#C9A66B]/30";
