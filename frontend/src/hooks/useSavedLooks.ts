import { useCallback, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { isAxiosError } from "axios";

import type { RootState } from "../store/store";
import { addLook, removeLook, setLooks, type SavedLook } from "../store/tryonSlice";
import { likeLook, setLikedLooks, unlikeLook, type LikedStylistLook } from "../store/stylistLikesSlice";
import {
  clearLegacyLooks,
  keepLegacyLooks,
  takeLegacyLooks,
  type LegacyStylistLook,
  type LegacyTryOnLook,
} from "../store/legacyLooks";
import {
  listSavedTryOnLooks,
  saveTryOnLook,
  unsaveTryOnLook,
  type SavedTryOnLookDto,
} from "../services/tryonService";
import {
  likeStylistLook,
  listLikedLooks,
  unlikeStylistLook,
  type LikedLookDto,
} from "../services/stylistService";

/** ลุค Try-On จาก DB → รูปแบบเดิมที่หน้า Try-On / SavedLooks ใช้ (id ลุค = id งาน try-on) */
export const toSavedLook = (dto: SavedTryOnLookDto, myName: string): SavedLook => ({
  id: dto.id,
  name: dto.name,
  created_at: dto.saved_at,
  mode: dto.model_id ? "model" : "me",
  subjectKey: dto.model_id ? `model:${dto.model_id}` : "me",
  subjectName: dto.model_id ? (dto.model_name ?? "โมเดล") : myName,
  angle: dto.view ?? "front",
  items: dto.items,
  resultId: dto.id,
});

// ลุค AI Stylist ไม่ได้เลือกสี → color_id = null (รูปแบบเดียวกับ items ของลุค Try-On)
const toLookItems = (productIds: string[]) =>
  productIds.map((product_id) => ({ product_id, color_id: null }));

export const toLikedLook = (dto: LikedLookDto): LikedStylistLook => ({
  id: dto.id,
  name: dto.name,
  occasion: dto.occasion,
  reason: dto.reason,
  productIds: (dto.items ?? []).map((item) => item.product_id),
  created_at: dto.created_at,
});

/**
 * ลุคที่ลองใหม่ก็ไม่ผ่าน — ต้องแยกให้ออกจาก "backend ใหม่ยังไม่ขึ้น"
 * - backend เรา: 4xx + body เป็น JSON { message } ตามที่ controller ส่ง (เช่น 404 ไม่พบภาพ, 400 ชื่อว่าง)
 * - endpoint ยังไม่มี: Express ตอบ 404 เป็น HTML → ต้องเก็บไว้ลองใหม่ ไม่ใช่ลบทิ้ง
 * - 401 (ยังไม่ login) / 408 / 409 (ลุคเต็ม) / 413 / 429 (โดนจำกัดรอบ) / 5xx / เน็ตหลุด → ลองใหม่ได้
 */
const PERMANENT_STATUSES = new Set([400, 403, 404, 410, 422]);

const isPermanentFailure = (reason: unknown): boolean => {
  if (!isAxiosError(reason)) return false;
  const status = reason.response?.status;
  if (typeof status !== "number" || !PERMANENT_STATUSES.has(status)) return false;

  const data = reason.response?.data as { message?: unknown } | undefined;
  return typeof data === "object" && data !== null && typeof data.message === "string";
};

type UploadJob<T> = { look: T; run: () => Promise<unknown> };

/** ลุคที่อัปโหลดไม่สำเร็จและยังมีโอกาสลองใหม่ได้ */
const retryableLooks = <T,>(
  jobs: UploadJob<T>[],
  results: PromiseSettledResult<unknown>[],
): T[] =>
  jobs
    .filter((_, index) => {
      const result = results[index];
      return result.status === "rejected" && !isPermanentFailure(result.reason);
    })
    .map((job) => job.look);

/**
 * โหลดลุคที่บันทึกไว้ทั้งสองแบบจาก DB เมื่อ login (เรียกครั้งเดียวใน AppContent)
 * ครั้งแรกหลังอัปเดต: อัปโหลดลุคเดิมที่ค้างในเบราว์เซอร์เข้าบัญชีก่อน
 */
export function useSavedLooksSync() {
  const dispatch = useDispatch();
  const userId = useSelector((state: RootState) => state.user.user?.id);
  const userName = useSelector((state: RootState) => state.user.user?.name);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const sync = async () => {
      const legacy = takeLegacyLooks(userId);

      // อัปโหลดแยกรายการ เพื่อให้รู้ว่าตัวไหนสำเร็จ — ตัวที่ล้มเหลวต้องไม่ถูกลบหาย
      const tryonJobs: UploadJob<LegacyTryOnLook>[] = legacy.tryon.map((look) => ({
        look,
        run: () => saveTryOnLook(look.resultId, look.name),
      }));
      const stylistJobs: UploadJob<LegacyStylistLook>[] = legacy.stylist
        .filter((look) => look.productIds.length > 0)
        .map((look) => ({
          look,
          run: () =>
            likeStylistLook({
              name: look.name,
              occasion: look.occasion,
              reason: look.reason,
              items: toLookItems(look.productIds),
            }),
        }));

      if (tryonJobs.length > 0 || stylistJobs.length > 0) {
        const [tryonResults, stylistResults] = await Promise.all([
          Promise.allSettled(tryonJobs.map((job) => job.run())),
          Promise.allSettled(stylistJobs.map((job) => job.run())),
        ]);

        const remain = {
          tryon: retryableLooks(tryonJobs, tryonResults),
          stylist: retryableLooks(stylistJobs, stylistResults),
        };

        // ลุคที่ยังลองใหม่ได้ (เช่น backend ใหม่ยังไม่ขึ้น) → เก็บไว้ ยังไม่ลบ — กันข้อมูลผู้ใช้หายถาวร
        if (remain.tryon.length > 0 || remain.stylist.length > 0) {
          keepLegacyLooks(userId, remain);
        } else {
          clearLegacyLooks(userId);
        }
      }

      const [tryonLooks, likedLooks] = await Promise.all([listSavedTryOnLooks(), listLikedLooks()]);
      if (cancelled) return;
      dispatch(setLooks({ userId, looks: tryonLooks.map((dto) => toSavedLook(dto, userName ?? "ฉัน")) }));
      dispatch(setLikedLooks({ userId, looks: likedLooks.map(toLikedLook) }));
    };

    sync().catch((err) => console.error("Load saved looks failed:", err));
    return () => {
      cancelled = true;
    };
  }, [dispatch, userId, userName]);
}

/** บันทึก/ลบลุค — เขียน DB ก่อนหรือพร้อมกับอัปเดตหน้าจอ; ล้มเหลวแล้วย้อนกลับ (throw ให้ผู้เรียกแจ้งข้อความ) */
export function useSavedLookActions() {
  const dispatch = useDispatch();

  /** ปุ่ม "บันทึกเป็นลุค/ชุด" หน้า Try-On */
  const saveTryOn = useCallback(
    async (userId: string, look: SavedLook) => {
      await saveTryOnLook(look.resultId, look.name);
      dispatch(addLook({ userId, look: { ...look, id: look.resultId } }));
    },
    [dispatch],
  );

  /** ปุ่ม × ลบลุค Try-On (ภาพยังอยู่ในประวัติการลอง) */
  const removeTryOn = useCallback(
    async (userId: string, look: SavedLook) => {
      dispatch(removeLook({ userId, lookId: look.id }));
      try {
        await unsaveTryOnLook(look.resultId);
      } catch (err) {
        dispatch(addLook({ userId, look }));
        throw err;
      }
    },
    [dispatch],
  );

  /** หัวใจลุค AI Stylist — ครบ 100 ลุคจะ throw (เช็คด้วย isLikedLooksFull) จนกว่าจะส่ง replaceOldest: true */
  const likeStylist = useCallback(
    async (
      userId: string,
      look: Omit<LikedStylistLook, "id" | "created_at">,
      options: { replaceOldest?: boolean } = {},
    ) => {
      const { look: saved, removedIds } = await likeStylistLook(
        {
          name: look.name,
          occasion: look.occasion,
          reason: look.reason,
          items: toLookItems(look.productIds),
        },
        options,
      );
      dispatch(likeLook({ userId, look: toLikedLook(saved), removedIds }));
    },
    [dispatch],
  );

  const unlikeStylist = useCallback(
    async (userId: string, look: LikedStylistLook) => {
      dispatch(unlikeLook({ userId, lookId: look.id }));
      try {
        await unlikeStylistLook(look.id);
      } catch (err) {
        dispatch(likeLook({ userId, look }));
        throw err;
      }
    },
    [dispatch],
  );

  return { saveTryOn, removeTryOn, likeStylist, unlikeStylist };
}
