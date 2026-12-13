import type { ConsentType } from "./userconsentservice";

// ตัวกลางเปิด popup ขอความยินยอมจากที่ไหนก็ได้ (รวมถึง api interceptor) แล้วรอคำตอบ
// ConsentModal ลงทะเบียนตัวเองเป็น host ตอน mount

type ConsentHost = (type: ConsentType) => Promise<boolean>;

let host: ConsentHost | null = null;
let queue: Promise<unknown> = Promise.resolve();
const pending = new Map<ConsentType, Promise<boolean>>();

export const registerConsentHost = (next: ConsentHost) => {
  host = next;
  return () => {
    if (host === next) host = null;
  };
};

/** เปิด popup ขอความยินยอม — true = ยินยอมและบันทึกแล้ว (ขอ type เดียวกันซ้อนกัน = ใช้ popup เดียว) */
export const requestConsent = (type: ConsentType): Promise<boolean> => {
  const current = pending.get(type);
  if (current) return current;

  const answer = queue
    .then(() => (host ? host(type) : false))
    .finally(() => pending.delete(type));
  pending.set(type, answer);
  queue = answer.catch(() => undefined);
  return answer;
};
