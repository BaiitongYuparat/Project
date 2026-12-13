import { prisma } from "../../../lib/prisma";

// งานลองชุดรันในหน่วยความจำของ backend — ถ้า restart กลางงาน log จะค้าง PENDING ตลอด
// (กินทั้งช่องงานพร้อมกันและโควตาของผู้ใช้) จึงปิดงานที่เก่าเกินกว่าจะยังรันอยู่เป็น FAILED
//
// ตัดสินจากอายุงาน ไม่ล้าง PENDING ทั้งหมดตอนเริ่มระบบ เพราะเครื่อง dev กับเซิร์ฟเวอร์ใช้ DB เดียวกัน
// provider ช้าสุดรวมทุกตัว ≈ 3.5 นาที (ดู providers.ts) → 10 นาทีจึงแปลว่าไม่มีใครทำงานนี้แล้ว
export const STALE_AFTER_MS = 10 * 60_000;
const SWEEP_INTERVAL_MS = 60_000;

export const failStaleTryOns = async (): Promise<number> => {
  try {
    const { count } = await prisma.tryOnLog.updateMany({
      where: { status: "PENDING", created_at: { lt: new Date(Date.now() - STALE_AFTER_MS) } },
      data: { status: "FAILED", error_code: "INTERRUPTED" },
    });
    if (count > 0) console.warn(`[tryon] ปิดงานค้าง ${count} งาน`);
    return count;
  } catch (err) {
    console.error("[tryon] failStaleTryOns error:", err);
    return 0;
  }
};

/** เรียกครั้งเดียวตอนเริ่มระบบ */
export const startStaleTryOnSweeper = () => {
  void failStaleTryOns();
  setInterval(() => void failStaleTryOns(), SWEEP_INTERVAL_MS).unref();
};
