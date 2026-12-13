import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { ReactNode } from "react";

import userReducer, { login } from "../store/userSlice";
import tryonReducer, { addLook, type SavedLook } from "../store/tryonSlice";
import stylistLikesReducer from "../store/stylistLikesSlice";
import { stashLegacyLooks, takeLegacyLooks } from "../store/legacyLooks";
import { toSavedLook, useSavedLookActions, useSavedLooksSync } from "./useSavedLooks";
import { testUser } from "../test/utils";

const tryonApi = vi.hoisted(() => ({
  listSavedTryOnLooks: vi.fn(),
  saveTryOnLook: vi.fn(),
  unsaveTryOnLook: vi.fn(),
}));
const stylistApi = vi.hoisted(() => ({
  listLikedLooks: vi.fn(),
  likeStylistLook: vi.fn(),
  unlikeStylistLook: vi.fn(),
}));
vi.mock("../services/tryonService", () => tryonApi);
vi.mock("../services/stylistService", () => stylistApi);

const makeStore = () =>
  configureStore({ reducer: { user: userReducer, tryon: tryonReducer, stylistLikes: stylistLikesReducer } });

const wrapper = (store: ReturnType<typeof makeStore>) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <Provider store={store}>{children}</Provider>;
  };

const tryOnLook: SavedLook = {
  id: "log-1",
  name: "ลุคไปทำงาน",
  created_at: "2026-12-14T00:00:00.000Z",
  mode: "model",
  subjectKey: "model:m1",
  subjectName: "พิม",
  angle: "front",
  items: [{ product_id: "t1", color_id: null }],
  resultId: "log-1",
};

beforeEach(() => {
  localStorage.clear();
  tryonApi.listSavedTryOnLooks.mockResolvedValue([]);
  stylistApi.listLikedLooks.mockResolvedValue([]);
  tryonApi.saveTryOnLook.mockResolvedValue(undefined);
  stylistApi.likeStylistLook.mockResolvedValue({ look: {}, removedIds: [] });
});

describe("ลุคเดิมในเบราว์เซอร์ → พักไว้แล้วอัปโหลดตอน login", () => {
  it("stashLegacyLooks แยกลุค Try-On / AI Stylist และล้างลุคออกจากคีย์เดิม (คง session)", () => {
    localStorage.setItem(
      "vto:tryon:v1",
      JSON.stringify({
        session: { mode: "model" },
        looksByUser: {
          u1: [
            { name: "ลุค A", resultId: "log-1" },
            { name: "ลุค AI", source: "stylist", occasion: "เดท", reason: "", items: [{ product_id: "p1" }] },
          ],
        },
      }),
    );
    localStorage.setItem(
      "vto:stylist-likes:v1",
      JSON.stringify({ looksByUser: { u1: [{ name: "ลุค B", occasion: "ทำงาน", reason: "x", productIds: ["t1", "b1"] }] } }),
    );

    stashLegacyLooks();

    expect(takeLegacyLooks("u1")).toEqual({
      tryon: [{ name: "ลุค A", resultId: "log-1" }],
      stylist: [
        { name: "ลุค AI", occasion: "เดท", reason: "", productIds: ["p1"] },
        { name: "ลุค B", occasion: "ทำงาน", reason: "x", productIds: ["t1", "b1"] },
      ],
    });
    expect(JSON.parse(localStorage.getItem("vto:tryon:v1")!)).toEqual({ session: { mode: "model" }, looksByUser: {} });
    expect(localStorage.getItem("vto:stylist-likes:v1")).toBeNull();
  });

  it("login → อัปโหลดลุคเดิมเข้า DB ครั้งเดียว แล้วโหลดลุคจาก DB เข้า store", async () => {
    localStorage.setItem("vto:tryon:v1", JSON.stringify({ looksByUser: { [testUser.id]: [{ name: "ลุค A", resultId: "log-1" }] } }));
    stashLegacyLooks();
    tryonApi.listSavedTryOnLooks.mockResolvedValue([
      { id: "log-1", name: "ลุค A", saved_at: "2026-12-14T00:00:00Z", view: "front", items: [], model_id: null, model_name: null },
    ]);
    stylistApi.listLikedLooks.mockResolvedValue([
      { id: "s1", name: "ลุค B", occasion: "ทำงาน", reason: "", items: [{ product_id: "t1", color_id: null }], created_at: "2026-12-14T00:00:00Z" },
    ]);

    const store = makeStore();
    store.dispatch(login(testUser));
    renderHook(() => useSavedLooksSync(), { wrapper: wrapper(store) });

    await waitFor(() => expect(store.getState().stylistLikes.looksByUser[testUser.id]).toHaveLength(1));
    expect(tryonApi.saveTryOnLook).toHaveBeenCalledWith("log-1", "ลุค A");
    expect(takeLegacyLooks(testUser.id)).toEqual({ tryon: [], stylist: [] });
    expect(store.getState().tryon.looksByUser[testUser.id][0]).toMatchObject({
      id: "log-1",
      mode: "me",
      subjectKey: "me",
      resultId: "log-1",
    });
  });

  it("อัปโหลดไม่สำเร็จเพราะเน็ต/backend ยังไม่ขึ้น → เก็บลุคเดิมไว้ลองใหม่ ไม่ลบหาย", async () => {
    localStorage.setItem(
      "vto:tryon:v1",
      JSON.stringify({ looksByUser: { [testUser.id]: [{ name: "ลุค A", resultId: "log-1" }] } }),
    );
    stashLegacyLooks();
    tryonApi.saveTryOnLook.mockRejectedValue(new Error("network"));

    const store = makeStore();
    store.dispatch(login(testUser));
    renderHook(() => useSavedLooksSync(), { wrapper: wrapper(store) });

    // sync จบเมื่อเริ่มโหลดลุคจาก DB (หลังอัปโหลด)
    await waitFor(() => expect(tryonApi.listSavedTryOnLooks).toHaveBeenCalled());
    expect(takeLegacyLooks(testUser.id).tryon).toEqual([{ name: "ลุค A", resultId: "log-1" }]);
  });

  it("backend ตอบ 404 JSON (ลุคตายแล้ว) → ไม่เก็บค้างไว้ลองซ้ำ", async () => {
    localStorage.setItem(
      "vto:tryon:v1",
      JSON.stringify({ looksByUser: { [testUser.id]: [{ name: "ลุค A", resultId: "log-gone" }] } }),
    );
    stashLegacyLooks();
    tryonApi.saveTryOnLook.mockRejectedValue({
      isAxiosError: true,
      response: { status: 404, data: { message: "ไม่พบภาพลองสวมนี้" } },
    });

    const store = makeStore();
    store.dispatch(login(testUser));
    renderHook(() => useSavedLooksSync(), { wrapper: wrapper(store) });

    await waitFor(() => expect(takeLegacyLooks(testUser.id).tryon).toEqual([]));
  });

  it("404 แบบไม่มี route (frontend ขึ้นก่อน backend) → เก็บลุคไว้ ไม่ลบทิ้ง", async () => {
    localStorage.setItem(
      "vto:tryon:v1",
      JSON.stringify({ looksByUser: { [testUser.id]: [{ name: "ลุค A", resultId: "log-1" }] } }),
    );
    stashLegacyLooks();
    // Express default 404 = HTML ไม่ใช่ JSON ของ API
    tryonApi.saveTryOnLook.mockRejectedValue({
      isAxiosError: true,
      response: { status: 404, data: "<!DOCTYPE html><html><body>Cannot PUT /tryon/log-1/look</body></html>" },
    });

    const store = makeStore();
    store.dispatch(login(testUser));
    renderHook(() => useSavedLooksSync(), { wrapper: wrapper(store) });

    await waitFor(() => expect(tryonApi.listSavedTryOnLooks).toHaveBeenCalled());
    expect(takeLegacyLooks(testUser.id).tryon).toEqual([{ name: "ลุค A", resultId: "log-1" }]);
  });
});

describe("useSavedLookActions", () => {
  it("บันทึกลุค Try-On → เรียก API ก่อน แล้วค่อยขึ้นในรายการ (id ลุค = id งาน try-on)", async () => {
    const store = makeStore();
    const { result } = renderHook(() => useSavedLookActions(), { wrapper: wrapper(store) });

    await act(() => result.current.saveTryOn("u1", { ...tryOnLook, id: "temp" }));

    expect(tryonApi.saveTryOnLook).toHaveBeenCalledWith("log-1", "ลุคไปทำงาน");
    expect(store.getState().tryon.looksByUser.u1.map((l) => l.id)).toEqual(["log-1"]);
  });

  it("ลบลุคไม่สำเร็จ → ลุคกลับมาในรายการ และ throw ให้แจ้งข้อความ", async () => {
    const store = makeStore();
    store.dispatch(addLook({ userId: "u1", look: tryOnLook }));
    tryonApi.unsaveTryOnLook.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useSavedLookActions(), { wrapper: wrapper(store) });

    await expect(act(() => result.current.removeTryOn("u1", tryOnLook))).rejects.toThrow("network");
    expect(store.getState().tryon.looksByUser.u1.map((l) => l.id)).toEqual(["log-1"]);
  });

  it("toSavedLook: ลุคที่ใช้โมเดล → subjectKey model:<id>", () => {
    expect(
      toSavedLook(
        { id: "log-9", name: "ลุค", saved_at: "2026-12-14", view: "back", items: [], model_id: "m1", model_name: "พิม" },
        "ฉัน",
      ),
    ).toMatchObject({ mode: "model", subjectKey: "model:m1", subjectName: "พิม", angle: "back" });
  });
});
