// หน้า AI Stylist โหมด "เลือกทีละชิ้น" — สินค้าจริงจากร้านค้าที่อนุมัติแล้ว พร้อมบอกว่าเข้ากับโอกาสไหน
// ไม่เรียก AI และไม่แตะระบบ Mix & Match — ใช้แค่ OCCASION_MAP ร่วมกัน (โอกาสเดียวกับชิปในหน้า)
import { prisma } from "../../lib/prisma";
import { OCCASION_MAP } from "./mixAndMatchService";
import { publicProductImageSelect, withProductImageUrls } from "./productService";

export type StylistProduct = Awaited<ReturnType<typeof getStylistProducts>>[number];

/**
 * สินค้าทุกชิ้นที่ลูกค้าเห็นได้ (เงื่อนไขเดียวกับหน้า home) กรองตามเพศของผู้ใช้
 * - occasion_keys: โอกาสในหน้า AI Stylist ที่ร้านติดแท็กไว้ตรง (เช่น ["ทำงาน"])
 * - สินค้าที่ยังไม่ติดแท็กโอกาส → occasion_keys ว่าง (หน้าเว็บนับรวมทุกโอกาส แต่เรียงไว้หลังชิ้นที่แท็กตรง)
 */
export const getStylistProducts = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { gender: true },
  });
  const gender = user?.gender === "MALE" || user?.gender === "FEMALE" ? user.gender : null;

  const products = await prisma.product.findMany({
    where: {
      is_active: true,
      brand: { status: "APPROVED" },
      images: { some: { quality_status: "PASSED" } },
      ...(gender ? { gender: { in: [gender, "UNISEX"] } } : {}),
    },
    select: {
      id: true,
      brand_id: true,
      name: true,
      category: true,
      gender: true,
      price: true,
      description: true,
      fabric: true,
      occasions: true,
      created_at: true,
      images: publicProductImageSelect,
      brand: { select: { brand_name: true, slug: true } },
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
  });

  const withUrls = await withProductImageUrls(products);

  return withUrls.map((product) => ({
    ...product,
    price: product.price == null ? null : Number(product.price),
    shop_name: product.brand.brand_name,
    occasion_keys: Object.entries(OCCASION_MAP)
      .filter(([, values]) => product.occasions.some((o) => values.includes(o)))
      .map(([key]) => key),
  }));
};
