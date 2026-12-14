import type { LookItem } from "./tryonSlice";

/**
 * ลุคที่เคยเก็บไว้ในเบราว์เซอร์ (ก่อนย้ายเข้า DB) — ย้ายมาพักไว้ที่คีย์เดียว แล้วอัปโหลดเข้าบัญชีตอน login ครั้งถัดไป
 * - ลุค Try-On: vto:tryon:v1 → looksByUser (มี resultId = id งาน try-on)
 * - ลุค AI Stylist: vto:stylist-likes:v1 → looksByUser (+ ลุค source "stylist" ที่เคยปนอยู่ในลุค Try-On ระหว่างทดสอบ)
 */
export const TRYON_STORAGE_KEY = "vto:tryon:v1";
const STYLIST_LIKES_STORAGE_KEY = "vto:stylist-likes:v1";
const LEGACY_KEY = "vto:legacy-looks:v1";

export interface LegacyTryOnLook {
  name: string;
  resultId: string;
}

export interface LegacyStylistLook {
  name: string;
  occasion: string;
  reason: string;
  productIds: string[];
}

interface LegacyStore {
  tryon: Record<string, LegacyTryOnLook[]>;
  stylist: Record<string, LegacyStylistLook[]>;
}

type RawLook = {
  name?: unknown;
  resultId?: unknown;
  source?: unknown;
  occasion?: unknown;
  reason?: unknown;
  items?: LookItem[];
  productIds?: unknown;
};

const readJson = (key: string): Record<string, unknown> | null => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "null");
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const readLegacy = (): LegacyStore => {
  const raw = readJson(LEGACY_KEY) as Partial<LegacyStore> | null;
  return { tryon: raw?.tryon ?? {}, stylist: raw?.stylist ?? {} };
};

const writeLegacy = (store: LegacyStore) => {
  const empty = Object.keys(store.tryon).length === 0 && Object.keys(store.stylist).length === 0;
  if (empty) localStorage.removeItem(LEGACY_KEY);
  else localStorage.setItem(LEGACY_KEY, JSON.stringify(store));
};

const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

/** ย้ายลุคเดิมในเบราว์เซอร์มาพักไว้ (เรียกครั้งเดียวตอนสร้าง store) — คีย์เดิมจะไม่มีลุคเหลือ */
export const stashLegacyLooks = () => {
  try {
    const legacy = readLegacy();
    const tryon = readJson(TRYON_STORAGE_KEY);
    const tryonLooks = (tryon?.looksByUser ?? {}) as Record<string, RawLook[]>;
    const likes = readJson(STYLIST_LIKES_STORAGE_KEY);
    const likedLooks = (likes?.looksByUser ?? {}) as Record<string, RawLook[]>;

    for (const [userId, looks] of Object.entries(tryonLooks)) {
      if (!Array.isArray(looks)) continue;
      for (const look of looks) {
        if (look.source === "stylist") {
          (legacy.stylist[userId] ??= []).push({
            name: text(look.name, "ลุค"),
            occasion: text(look.occasion, "ทำงาน"),
            reason: text(look.reason),
            productIds: (look.items ?? []).map((i) => i.product_id),
          });
        } else if (typeof look.resultId === "string") {
          (legacy.tryon[userId] ??= []).push({ name: text(look.name, "ลุค"), resultId: look.resultId });
        }
      }
    }
    for (const [userId, looks] of Object.entries(likedLooks)) {
      if (!Array.isArray(looks)) continue;
      for (const look of looks) {
        if (!Array.isArray(look.productIds)) continue;
        (legacy.stylist[userId] ??= []).push({
          name: text(look.name, "ลุค"),
          occasion: text(look.occasion, "ทำงาน"),
          reason: text(look.reason),
          productIds: look.productIds.filter((id): id is string => typeof id === "string"),
        });
      }
    }

    writeLegacy(legacy);
    if (tryon && "looksByUser" in tryon) {
      localStorage.setItem(TRYON_STORAGE_KEY, JSON.stringify({ ...tryon, looksByUser: {} }));
    }
    localStorage.removeItem(STYLIST_LIKES_STORAGE_KEY);
  } catch {
    // localStorage ใช้ไม่ได้ → ข้าม
  }
};

/** ลุคเดิมของผู้ใช้คนนี้ที่ยังไม่ได้อัปโหลด */
export const takeLegacyLooks = (userId: string) => {
  const legacy = readLegacy();
  return { tryon: legacy.tryon[userId] ?? [], stylist: legacy.stylist[userId] ?? [] };
};

/** อัปโหลดเสร็จแล้ว → ลบลุคเดิมของผู้ใช้คนนี้ */
export const clearLegacyLooks = (userId: string) => {
  try {
    const legacy = readLegacy();
    delete legacy.tryon[userId];
    delete legacy.stylist[userId];
    writeLegacy(legacy);
  } catch {
    // ข้าม
  }
};

/**
 * เก็บเฉพาะลุคที่อัปโหลดยังไม่สำเร็จไว้ลองใหม่รอบหน้า (รายการว่าง = ลบของผู้ใช้คนนั้น)
 * ใช้แทน clearLegacyLooks เมื่ออัปโหลดล้มเหลวบางรายการ — กันลุคหายถาวรตอน backend ใหม่ยังไม่ขึ้น
 */
export const keepLegacyLooks = (
  userId: string,
  remain: { tryon: LegacyTryOnLook[]; stylist: LegacyStylistLook[] },
) => {
  try {
    const legacy = readLegacy();
    if (remain.tryon.length > 0) legacy.tryon[userId] = remain.tryon;
    else delete legacy.tryon[userId];

    if (remain.stylist.length > 0) legacy.stylist[userId] = remain.stylist;
    else delete legacy.stylist[userId];

    writeLegacy(legacy);
  } catch {
    // ข้าม
  }
};
