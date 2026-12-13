import type { ConsentType } from "../services/userconsentService";

export type ConsentState = Record<ConsentType, boolean>;

export const NO_CONSENT: ConsentState = { body_data: false, photo_analysis: false };

// desc ต้องบอกผู้รับข้อมูลให้ครบ — เปลี่ยน/เพิ่มผู้ให้บริการ AI เมื่อไร ต้องแก้ทั้งเว็บและแอป
export const CONSENT_ITEMS: { type: ConsentType; title: string; desc: string; withdrawEffect: string }[] = [
  {
    type: "photo_analysis",
    title: "ใช้รูปภาพเพื่อสวมใส่เสมือนจริง (Virtual Try-On)",
    desc: "ยินยอมให้ส่งรูปถ่ายของฉันให้ผู้ให้บริการ AI ภายนอก ได้แก่ Google Gemini เพื่อตรวจคุณภาพรูป และ Black Forest Labs หรือ fal.ai เพื่อสร้างภาพสวมใส่",
    withdrawEffect: "จะอัปโหลดรูปร่างกายและลองชุดด้วยรูปของตัวเองไม่ได้ แต่ยังลองชุดบนโมเดลได้ตามปกติ",
  },
  {
    type: "body_data",
    title: "ใช้ข้อมูลสรีระเพื่อวิเคราะห์รูปร่างด้วย AI",
    desc: "ยินยอมให้ส่งส่วนสูง น้ำหนัก รอบตัว เพศ และผลวิเคราะห์รูปร่างของฉันให้ Google Gemini ซึ่งเป็นผู้ให้บริการ AI ภายนอก เพื่อวิเคราะห์รูปร่างและแนะนำชุดที่เหมาะ",
    withdrawEffect: "จะแก้ไขสัดส่วน วิเคราะห์รูปร่าง และให้ AI จัดลุคไม่ได้ จนกว่าจะยินยอมอีกครั้ง",
  },
];
