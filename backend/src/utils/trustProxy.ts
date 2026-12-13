import type { Express } from "express";

// อ่าน TRUST_PROXY_HOPS = จำนวน proxy ที่อยู่หน้า backend (เช่น 1 = ALB หรือ Nginx ตัวเดียว)
// ไม่กำหนด = 0 (รับ request ตรง — local dev) และไม่เคยตั้งเป็น true แบบไม่จำกัด
// เพราะ client ปลอม X-Forwarded-For เพื่อหลบการนับ IP ได้
export const parseTrustProxyHops = (raw: string | undefined): number | null => {
  if (raw === undefined || raw.trim() === "") return 0;
  const value = raw.trim();
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
};

export const configureTrustProxy = (app: Express): void => {
  const hops = parseTrustProxyHops(process.env.TRUST_PROXY_HOPS);
  if (hops === null) {
    console.warn(
      `TRUST_PROXY_HOPS="${process.env.TRUST_PROXY_HOPS}" ไม่ถูกต้อง (ต้องเป็นจำนวนเต็ม >= 0) — ไม่ตั้งค่า trust proxy`
    );
    return;
  }
  app.set("trust proxy", hops);
};
