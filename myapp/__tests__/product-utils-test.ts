import {
  categoryLabel,
  normalizeCategory,
  genderLabel,
  productPrice,
  formatPrice,
  slotOf,
  SLOT_CONFLICTS,
  viewLabel,
  pieceLabel,
} from "../utils/product";

describe("utils/product", () => {
  it("categoryLabel / normalizeCategory", () => {
    expect(categoryLabel("dress")).toBe("เดรส");
    expect(categoryLabel("hat")).toBe("hat");
    expect(categoryLabel(null)).toBe("");
    expect(normalizeCategory(" Accessory ")).toBe("accessories");
  });

  it("genderLabel", () => {
    expect(genderLabel("MALE")).toBe("ผู้ชาย");
    expect(genderLabel("FEMALE")).toBe("ผู้หญิง");
    expect(genderLabel(undefined)).toBe("หญิง/ชาย");
  });

  it("ราคา: string จาก Decimal ใช้ได้, ไม่มีราคา = ราคาไม่ระบุ", () => {
    expect(productPrice({ price: "1290.50" })).toBe(1290.5);
    expect(productPrice({ price: null })).toBe(0);
    expect(formatPrice(1290)).toBe("฿1,290");
    expect(formatPrice("abc")).toBe("ราคาไม่ระบุ");
  });

  it.each([
    ["top", "top"],
    ["skirt", "bottom"],
    ["bottom", "bottom"],
    ["set", "full"],
    ["dress", "full"],
    ["accessories", "accessory"],
    [null, "accessory"],
  ])("slotOf(%s) = %s", (category, slot) => {
    expect(slotOf(category)).toBe(slot);
  });

  it("เลือกเดรสต้องเอาเสื้อ+กางเกงออก, เครื่องประดับไม่ชนอะไร", () => {
    expect(SLOT_CONFLICTS.full).toEqual(expect.arrayContaining(["top", "bottom"]));
    expect(SLOT_CONFLICTS.top).toContain("full");
    expect(SLOT_CONFLICTS.accessory).toEqual([]);
  });

  it("viewLabel / pieceLabel", () => {
    expect(viewLabel("LEFT")).toBe("ด้านซ้าย");
    expect(viewLabel("X")).toBeNull();
    expect(pieceLabel("BOTTOM")).toBe("ท่อนล่าง");
  });
});
