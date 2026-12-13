import type { ConsentType } from "../services/userconsentService";

export type ConsentState = Record<ConsentType, boolean>;

export const NO_CONSENT: ConsentState = { body_data: false, photo_analysis: false };

export const CONSENT_ITEMS: { type: ConsentType; title: string; desc: string; withdrawEffect: string }[] = [
  {
    type: "photo_analysis",
    title: "ใช้รูปภาพเพื่อสวมใส่เสมือนจริง (Virtual Try-On)",
    desc: "ยินยอมให้นำรูปถ่ายของฉันไปให้ AI ประมวลผลเพื่อสร้างภาพสวมใส่เท่านั้น",
    withdrawEffect: "จะอัปโหลดรูปร่างกายและลองชุดด้วยรูปของตัวเองไม่ได้ แต่ยังลองชุดบนโมเดลได้ตามปกติ",
  },
  {
    type: "body_data",
    title: "ใช้ข้อมูลสรีระเพื่อวิเคราะห์รูปร่างด้วย AI",
    desc: "ยินยอมให้ใช้ส่วนสูง น้ำหนัก และรอบตัว ให้ AI คำนวณทรงร่างกายและแนะนำชุดที่เหมาะ",
    withdrawEffect: "จะแก้ไขสัดส่วน วิเคราะห์รูปร่าง และให้ AI จัดลุคไม่ได้ จนกว่าจะยินยอมอีกครั้ง",
  },
];
