// ผลลัพธ์ AI Mix & Match — ต้องตรงกับ StylistLooksResult ใน backend/src/services/mixAndMatchService.ts
export type StylistLookItem = {
  id: string;
  name: string;
  category: string;
  price: number | null;
  image_url: string | null;
  brand_name: string;
  brand_slug: string | null;
};

export type StylistLook = {
  name: string;
  reason: string;
  items: StylistLookItem[];
  /** ai = AI จับคู่, rule = กฎสำรองตอน AI ใช้ไม่ได้ */
  source: "ai" | "rule";
};

export type StylistLooksResult = {
  occasion: string;
  body_type: string;
  looks: StylistLook[];
  notice: string | null;
};
