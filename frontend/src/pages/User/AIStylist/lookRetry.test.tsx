import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import { AxiosError, AxiosHeaders } from "axios";

import userReducer from "../../../store/userSlice";
import bodyReducer from "../../../store/bodySlice";
import bodyTypeReducer from "../../../store/bodyTypeSlice";
import uiReducer from "../../../store/uiSlice";
import tryonReducer from "../../../store/tryonSlice";
import stylistLikesReducer from "../../../store/stylistLikesSlice";
import { apiRetryAfter } from "../../../services/api";
import { testUser } from "../../../test/utils";
import AIStylist from "./index";

const stylistApi = vi.hoisted(() => ({
  fetchShops: vi.fn(),
  fetchStylistProducts: vi.fn(),
  getStylistLooks: vi.fn(),
  listLikedLooks: vi.fn(),
  likeStylistLook: vi.fn(),
  unlikeStylistLook: vi.fn(),
  isLikedLooksFull: (err: unknown) =>
    (err as { response?: { status?: number; data?: { code?: string } } })?.response?.data?.code === "LIKED_LOOKS_FULL",
}));
vi.mock("../../../services/stylistService", () => stylistApi);
vi.mock("../../../services/bodyService", () => ({
  getBody: () => Promise.resolve({ height: 165, weight: 50, chest: 34, waist: 26, hips: 37 }),
}));
vi.mock("../../../services/bodyTypeService", () => ({
  getBodyType: () =>
    Promise.resolve({ id: "bt", user_id: testUser.id, body_type: "pear", description: null, analyzed_at: "2026-12-14" }),
  analyzeBodyType: vi.fn(),
}));

/** 429 จาก backend — ขอลุคใหม่บ่อยเกินโควตา AI */
const tooMany = (retryAfter: number) =>
  new AxiosError("Too Many Requests", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 429,
    statusText: "Too Many Requests",
    data: { message: "ขอลุคใหม่บ่อยเกินไป", retry_after: retryAfter },
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

const lookResult = {
  occasion: "ทำงาน",
  body_type: "pear",
  notice: null,
  looks: [
    {
      name: "ลุคทำงาน",
      reason: "เข้ากับหุ่น",
      source: "ai",
      items: [{ id: "d1", name: "เดรส", category: "dress", price: 990, image_url: null, brand_name: "S", brand_slug: "s" }],
    },
  ],
};

const renderPage = () => {
  const store = configureStore({
    reducer: {
      user: userReducer,
      body: bodyReducer,
      bodyType: bodyTypeReducer,
      ui: uiReducer,
      tryon: tryonReducer,
      stylistLikes: stylistLikesReducer,
    },
  });
  store.dispatch({ type: "user/login", payload: testUser });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <AIStylist />
      </MemoryRouter>
    </Provider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  stylistApi.fetchShops.mockResolvedValue([]);
  stylistApi.listLikedLooks.mockResolvedValue([]);
});

describe("ขอลุคบ่อยเกินโควตา AI → นับถอยหลังแล้วโหลดให้เอง", () => {
  it("apiRetryAfter อ่านเวลาที่ต้องรอจาก 429 เท่านั้น", () => {
    expect(apiRetryAfter(tooMany(12))).toBe(12);
    expect(apiRetryAfter(new Error("boom"))).toBeNull();
  });

  it("429 → ขึ้นข้อความนับถอยหลัง → ครบเวลาแล้วขอลุคใหม่อัตโนมัติ", async () => {
    stylistApi.getStylistLooks.mockRejectedValueOnce(tooMany(1)).mockResolvedValue(lookResult);
    renderPage();

    expect(await screen.findByText(/จะโหลดลุคให้อัตโนมัติในอีก 1 วินาที/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "สุ่มลุคใหม่" })).toBeDisabled();

    await waitFor(() => expect(screen.getByText("ลุคทำงาน")).toBeInTheDocument(), { timeout: 3000 });
    expect(stylistApi.getStylistLooks).toHaveBeenCalledTimes(2);
    expect(stylistApi.getStylistLooks.mock.calls[1][1]).toMatchObject({ refresh: false });
    expect(screen.queryByText(/จะโหลดลุคให้อัตโนมัติ/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "สุ่มลุคใหม่" })).toBeEnabled();
  });
});

/** 409 จาก backend — ถูกใจครบ 100 ลุคแล้ว */
const likedFull = () =>
  new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 409,
    statusText: "Conflict",
    data: { message: "ถูกใจได้สูงสุด 100 ลุค โดยที่ลุคเก่าจะถูกลบอัตโนมัติ", code: "LIKED_LOOKS_FULL" },
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

describe("ถูกใจครบ 100 ลุค → ถามยืนยันก่อนลบลุคเก่าสุด", () => {
  const savedRow = {
    look: { id: "s-new", name: "ลุคทำงาน", occasion: "ทำงาน", reason: "", items: [{ product_id: "d1", color_id: null }], created_at: "2026-12-14" },
    removedIds: ["s-oldest"],
  };

  it("ยืนยัน → ส่ง replaceOldest แล้วหัวใจติด", async () => {
    stylistApi.getStylistLooks.mockResolvedValue(lookResult);
    stylistApi.likeStylistLook.mockRejectedValueOnce(likedFull()).mockResolvedValueOnce(savedRow);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "ถูกใจลุคนี้" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("ถูกใจได้สูงสุด 100 ลุค โดยที่ลุคเก่าจะถูกลบอัตโนมัติ");

    fireEvent.click(screen.getByRole("button", { name: "ยืนยัน ลบลุคเก่าสุด" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(stylistApi.likeStylistLook).toHaveBeenLastCalledWith(expect.objectContaining({ items: [{ product_id: "d1", color_id: null }] }), {
      replaceOldest: true,
    });
    expect(await screen.findByRole("button", { name: "เลิกถูกใจลุคนี้" })).toBeInTheDocument();
  });

  it("ไม่ยืนยัน → ไม่เพิ่มลุค (ต้องไปลบเอง)", async () => {
    stylistApi.getStylistLooks.mockResolvedValue(lookResult);
    stylistApi.likeStylistLook.mockRejectedValueOnce(likedFull());
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "ถูกใจลุคนี้" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "ยกเลิก" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(stylistApi.likeStylistLook).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "ถูกใจลุคนี้" })).toBeInTheDocument();
  });
});
