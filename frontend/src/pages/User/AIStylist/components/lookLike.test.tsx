import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import LookCard from "./LookCard";
import LikedStylistLooks from "../../../../components/myoutfit/LikedStylistLooks";
import stylistLikesReducer, {
  clearStylistLikes,
  likeLook,
  likedLookKey,
  unlikeLook,
  type LikedStylistLook,
} from "../../../../store/stylistLikesSlice";
import tryonReducer from "../../../../store/tryonSlice";
import type { StylistLook } from "../../../../types/stylist";
import type { Product } from "../../../../services/productService";

const look: StylistLook = {
  name: "ลุคทำงานสุภาพ",
  reason: "เสื้อเข้ารูปกับกางเกงขากว้าง",
  source: "ai",
  items: [
    { id: "t1", name: "เสื้อเชิ้ต", category: "top", price: 590, image_url: "https://img.test/t1.png", brand_name: "A", brand_slug: null },
    { id: "b1", name: "กางเกงขากว้าง", category: "bottom", price: 890, image_url: "https://img.test/b1.png", brand_name: "A", brand_slug: null },
  ],
};

const liked = (id: string, productIds = ["t1", "b1"]): LikedStylistLook => ({
  id,
  name: "ลุคทำงานสุภาพ",
  occasion: "ทำงาน",
  reason: "",
  productIds,
  created_at: "2026-12-14T00:00:00.000Z",
});

describe("LookCard — ปุ่มถูกใจ (ปุ่มหัวใจตัวเดียวกับการ์ดสินค้า)", () => {
  it("กดหัวใจ → เรียก onToggleLike และไม่เปิดรายละเอียดลุค", () => {
    const onOpen = vi.fn();
    const onToggleLike = vi.fn();
    render(<LookCard look={look} onOpen={onOpen} onTryOn={vi.fn()} liked={false} onToggleLike={onToggleLike} />);

    const heart = screen.getByRole("button", { name: "ถูกใจลุคนี้" });
    expect(heart).toHaveTextContent("♡");
    fireEvent.click(heart);

    expect(onToggleLike).toHaveBeenCalledWith(look);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("ถูกใจแล้ว → หัวใจเต็ม", () => {
    render(<LookCard look={look} onOpen={vi.fn()} onTryOn={vi.fn()} liked onToggleLike={vi.fn()} />);
    const heart = screen.getByRole("button", { name: "เลิกถูกใจลุคนี้" });
    expect(heart).toHaveTextContent("♥");
    expect(heart).toHaveAttribute("aria-pressed", "true");
  });
});

describe("stylistLikesSlice — เก็บแยกจากลุคของ Visual Try-On", () => {
  it("like / unlike / ชุดเดิม (ลำดับต่างกัน) ไม่ซ้ำ / ล้างตอนลบบัญชี", () => {
    let state = stylistLikesReducer(undefined, likeLook({ userId: "u1", look: liked("a") }));
    state = stylistLikesReducer(state, likeLook({ userId: "u1", look: liked("b", ["b1", "t1"]) }));
    expect(state.looksByUser.u1.map((l) => l.id)).toEqual(["b"]);
    expect(likedLookKey(["b1", "t1"])).toBe(likedLookKey(["t1", "b1"]));

    state = stylistLikesReducer(state, unlikeLook({ userId: "u1", lookId: "b" }));
    expect(state.looksByUser.u1).toEqual([]);

    state = stylistLikesReducer(state, likeLook({ userId: "u2", look: liked("c") }));
    state = stylistLikesReducer(state, clearStylistLikes("u2"));
    expect(state.looksByUser.u2).toBeUndefined();
  });

  it("กดถูกใจลุค AI Stylist ไม่ไปเพิ่มในลุคของหน้า Visual Try-On", () => {
    const tryon = tryonReducer(undefined, likeLook({ userId: "u1", look: liked("a") }));
    expect(tryon.looksByUser).toEqual({});
  });
});

describe("LikedStylistLooks (My Outfit → ลุค AI Stylist)", () => {
  const products = [
    { id: "t1", name: "เสื้อเชิ้ต", category: "top", price: 590, shop_name: "A", images: [{ image_url: "https://img.test/t1.png" }] },
    { id: "b1", name: "กางเกงขากว้าง", category: "bottom", price: 890, shop_name: "A", images: [{ image_url: "https://img.test/b1.png" }] },
  ] as unknown as Product[];

  it("แสดงการ์ดลุค + โอกาส, กดหัวใจ = เลิกถูกใจ, กดลองใส่ = ส่งทุกชิ้น", () => {
    const onUnlike = vi.fn();
    const onTryOn = vi.fn();
    const item = liked("a");
    render(
      <MemoryRouter>
        <LikedStylistLooks looks={[item]} products={products} onUnlike={onUnlike} onTryOn={onTryOn} />
      </MemoryRouter>,
    );

    expect(screen.getByText("ลุคทำงานสุภาพ")).toBeInTheDocument();
    expect(screen.getByText("ลุคทำงาน")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "เลิกถูกใจลุคนี้" }));
    expect(onUnlike).toHaveBeenCalledWith(item);

    fireEvent.click(screen.getByRole("button", { name: "ลองใส่" }));
    expect(onTryOn).toHaveBeenCalledWith(["t1", "b1"]);
  });

  it("ยังไม่มีลุคที่ถูกใจ → ข้อความแนะนำ", () => {
    render(<LikedStylistLooks looks={[]} products={products} onUnlike={vi.fn()} onTryOn={vi.fn()} />);
    expect(screen.getByText(/กดหัวใจบนลุคในหน้า AI Stylist/)).toBeInTheDocument();
  });
});
