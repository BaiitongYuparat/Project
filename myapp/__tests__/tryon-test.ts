import tryOnReducer, {
  addLook,
  consumePending,
  removeLook,
  startWithLook,
  startWithProducts,
  type SavedLook,
} from "../store/tryOnSlice";
import uiReducer, { closeAiReport, markTryOnReported, openAiReport } from "../store/uiSlice";
import { logout } from "../store/userSlice";
import { colorOf, hasView, signatureOf, slotOf } from "../utils/tryon";
import type { Product } from "../service/productService";

const look = (id: string): SavedLook => ({
  id,
  name: id,
  created_at: "2026-01-01",
  mode: "model",
  subjectKey: "model:m1",
  subjectName: "พิม",
  angle: "front",
  items: [{ product_id: "p1", color_id: null }],
  resultId: "r1",
});

describe("tryOnSlice — ลุคและ preset", () => {
  it("ลุคจาก AI Stylist → เลือกทุกชิ้นไว้", () => {
    const state = tryOnReducer(undefined, startWithProducts(["a", "b"]));
    expect(state.garmentIds).toEqual(["a", "b"]);
    expect(tryOnReducer(state, consumePending()).pendingProductId).toBeNull();
  });

  it("บันทึก/ลบลุคต่อบัญชี และ logout ไม่ลบลุคที่บันทึก", () => {
    let state = tryOnReducer(undefined, addLook({ userId: "u1", look: look("l1") }));
    state = tryOnReducer(state, addLook({ userId: "u1", look: look("l2") }));
    expect(state.looksByUser.u1.map((l) => l.id)).toEqual(["l2", "l1"]);
    state = tryOnReducer(state, startWithLook("l1"));
    state = tryOnReducer(state, logout());
    expect(state.looksByUser.u1).toHaveLength(2);
    expect(state.pendingLookId).toBeNull();
    expect(tryOnReducer(state, removeLook({ userId: "u1", lookId: "l2" })).looksByUser.u1).toHaveLength(1);
  });
});

describe("uiSlice — รายงานภาพ AI", () => {
  it("เปิดจากผลลัพธ์ผูก try-on id / ปิดแล้วล้าง", () => {
    const state = uiReducer(undefined, openAiReport("t1"));
    expect(state).toMatchObject({ isAiReportOpen: true, aiReportTryOnId: "t1" });
    expect(uiReducer(state, closeAiReport())).toMatchObject({ isAiReportOpen: false, aiReportTryOnId: null });
  });

  it("จดภาพที่รายงานแล้วไม่ซ้ำ", () => {
    let state = uiReducer(undefined, markTryOnReported("t1"));
    state = uiReducer(state, markTryOnReported("t1"));
    expect(state.reportedTryOnIds).toEqual(["t1"]);
  });
});

describe("utils/tryon", () => {
  const product = {
    id: "p1",
    category: "top",
    images: [{ id: "i1", sort_order: 0, image_url: "x", view: "FRONT" }],
    colors: [
      { id: "c1", name: "ดำ", images: [] },
      { id: "c2", name: "ขาว", images: [{ id: "i2", sort_order: 0, image_url: "y", view: "BACK" }] },
    ],
  } as unknown as Product;

  it("หมวดที่ไม่รองรับ → null", () => {
    expect(slotOf("dress")).toBe("full");
    expect(slotOf("shoes")).toBeNull();
  });

  it("สีที่เลือก หรือสีแรก", () => {
    expect(colorOf(product, {})).toBe("c1");
    expect(colorOf(product, { p1: "c2" })).toBe("c2");
    expect(colorOf(product, { p1: "zzz" })).toBe("c1");
  });

  it("ดูรูปทั้งรูปรวมและรูปต่อสี", () => {
    expect(hasView(product, "front")).toBe(true);
    expect(hasView(product, "back")).toBe(true);
    expect(hasView(product, "left")).toBe(false);
  });

  it("signature รวมผู้ลอง มุม และสี", () => {
    expect(signatureOf("me", "front", [{ product_id: "p1", color_id: null }])).toBe("me|front|p1:");
  });
});
