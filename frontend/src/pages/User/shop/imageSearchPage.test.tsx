// หน้า home: ค้นหาด้วยรูป → แสดงเฉพาะสินค้าในร้านที่ใกล้เคียงรูป เรียงตามความเหมือน
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";

import { renderWithProviders, testUser } from "../../../test/utils";
import ShopPage from "./ShopPage";

const api = vi.hoisted(() => ({
  getProducts: vi.fn(),
  getShops: vi.fn(),
  searchByImage: vi.fn(),
}));
vi.mock("../../../services/productService", () => ({ getProducts: api.getProducts }));
vi.mock("../../../services/shopService", () => ({ getShops: api.getShops }));
vi.mock("../../../services/stylistService", () => ({ searchByImage: api.searchByImage }));
vi.mock("../../../context/useFavorites", () => ({
  useFavorites: () => ({ favorites: [], toggleFavorite: vi.fn() }),
}));
vi.mock("../../../components/shop/HeroBannerCarousel", () => ({ default: () => null }));
// การ์ดสินค้า: แสดงชื่อตามลำดับที่ได้รับ
vi.mock("../../../components/shop/ProductGrid", () => ({
  default: ({ products }: { products: { id: string; name: string }[] }) => (
    <ol data-testid="grid">
      {products.map((product) => (
        <li key={product.id}>{product.name}</li>
      ))}
    </ol>
  ),
}));
// กล่องอัปโหลด: ปุ่มเดียวที่ส่งรูปเข้ามาเหมือนผู้ใช้เลือกไฟล์
vi.mock("../../../components/shop/ImageSearchModal", () => ({
  default: ({ open, onSelect }: { open: boolean; onSelect: (files: File[]) => void }) =>
    open ? (
      <button type="button" onClick={() => onSelect([new File(["x"], "dress.jpg", { type: "image/jpeg" })])}>
        ส่งรูป
      </button>
    ) : null,
}));

const product = (id: string, name: string) => ({
  id, name, brand_id: "b1", shop_name: "ร้าน", category: "dress", gender: "FEMALE", price: 100, images: [], colors: [],
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getShops.mockResolvedValue([{ id: "b1", brand_name: "ร้าน" }]);
  api.getProducts.mockResolvedValue([product("p1", "เดรสขาว"), product("p2", "เดรสดำ"), product("p3", "เสื้อแดง")]);
});

const runSearch = async () => {
  fireEvent.click((await screen.findAllByRole("button", { name: "ค้นหาด้วยรูป" }))[0]);
  fireEvent.click(screen.getByRole("button", { name: "ส่งรูป" }));
};

describe("หน้า home — ค้นหาด้วยรูป", () => {
  it("ยังไม่ login → ไม่เปิดกล่อง และไม่เรียกค้นหา", async () => {
    const { store } = renderWithProviders(<ShopPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: "ค้นหาด้วยรูป" }))[0]);
    expect(screen.queryByRole("button", { name: "ส่งรูป" })).toBeNull();
    expect(store.getState().ui).toMatchObject({ isLoginOpen: true });
    expect(api.searchByImage).not.toHaveBeenCalled();
  });

  it("พบสินค้า → แสดงเฉพาะสินค้าที่ได้ ตามลำดับความเหมือน แล้วล้างกลับเป็นรายการปกติ", async () => {
    api.searchByImage.mockResolvedValue({
      product_ids: ["p2", "p1"],
      attributes: { category: "dress", colors: ["#000000"], keywords: ["ซาติน"] },
      reason: null,
    });
    renderWithProviders(<ShopPage />, { user: testUser });
    await runSearch();

    await waitFor(() => expect(screen.getByTestId("grid").textContent).toBe("เดรสดำเดรสขาว"));
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "พบสินค้า 2 รายการ")).toBeTruthy();
    expect(screen.getByText(/ผลค้นหาจากรูป/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "ล้าง" }));
    expect(screen.getByTestId("grid").textContent).toBe("เดรสขาวเดรสดำเสื้อแดง");
  });

  it("รูปไม่มีเสื้อผ้า → 'ไม่พบสินค้าดังกล่าว' + แนะนำให้เปลี่ยนรูป", async () => {
    api.searchByImage.mockResolvedValue({ product_ids: [], attributes: null, reason: "NOT_CLOTHING" });
    renderWithProviders(<ShopPage />, { user: testUser });
    await runSearch();

    expect(await screen.findByText("ไม่พบสินค้าดังกล่าว")).toBeTruthy();
    expect(screen.getByText("รูปนี้ไม่พบเสื้อผ้า ลองใช้รูปที่เห็นชุดชัดๆ")).toBeTruthy();
    expect(screen.getByTestId("grid").textContent).toBe("");
  });

  it("ร้านไม่มีของคล้าย → 'ไม่พบสินค้าดังกล่าว' + ยังไม่มีสินค้าที่คล้าย", async () => {
    api.searchByImage.mockResolvedValue({
      product_ids: [],
      attributes: { category: "dress", colors: [], keywords: [] },
      reason: "NO_MATCH",
    });
    renderWithProviders(<ShopPage />, { user: testUser });
    await runSearch();

    expect(await screen.findByText("ไม่พบสินค้าดังกล่าว")).toBeTruthy();
    expect(screen.getByText("ยังไม่มีสินค้าในร้านที่คล้ายรูปนี้")).toBeTruthy();
  });
});
