import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";

import { getProducts, type Product } from "../../../services/productService";
import ModelPicker from "../../../components/tryon/ModelPicker";
import GarmentPicker from "../../../components/tryon/GarmentPicker";
import TryOnCanvas from "../../../components/tryon/TryOnCanvas";
import {
  slotOf,
  type Angle,
  type GarmentSlot,
  type TryOnSubject,
} from "../../../components/tryon/types";
import { useRequireAuth } from "../../../hooks/useRequireAuth";

// ช่องที่ชนกัน: เลือกเดรส/ชุดเซ็ต จะเอาเสื้อ+กางเกงออก และกลับกัน
const CONFLICTS: Record<GarmentSlot, GarmentSlot[]> = {
  top: ["top", "full"],
  bottom: ["bottom", "full"],
  full: ["top", "bottom", "full"],
  accessory: [],
};

export default function TryOnPage() {
  const location = useLocation();
  // preset จากหน้าอื่น: productId = ชิ้นเดียว (Shop / My Outfit), productIds = ทั้งลุค (AI Stylist)
  const presetState = location.state as { productId?: string; productIds?: string[] } | null;
  const presetIds = presetState?.productIds?.length
    ? presetState.productIds
    : presetState?.productId
      ? [presetState.productId]
      : [];
  const requireAuth = useRequireAuth();

  const [subject, setSubject] = useState<TryOnSubject | null>(null);
  const [angle, setAngle] = useState<Angle>("front");

  const [products, setProducts] = useState<Product[] | null>(null);
  const [productsError, setProductsError] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(presetIds);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getProducts()
      .then(setProducts)
      .catch((err) => {
        console.error("Load products failed:", err);
        setProductsError("โหลดสินค้าไม่สำเร็จ");
        setProducts([]);
      });
  }, []);

  const productById = useMemo(
    () => new Map((products ?? []).map((p) => [p.id, p])),
    [products],
  );

  const garments = useMemo(
    () => selectedIds.map((id) => productById.get(id)).filter((p): p is Product => !!p),
    [selectedIds, productById],
  );

  const canGenerate = !!subject && garments.length > 0;

  const toggleGarment = (product: Product) => {
    setNotice("");
    setSelectedIds((prev) => {
      if (prev.includes(product.id)) return prev.filter((id) => id !== product.id);

      const blocked = CONFLICTS[slotOf(product.category)];
      const kept = prev.filter((id) => {
        const other = productById.get(id);
        return !other || !blocked.includes(slotOf(other.category));
      });
      return [...kept, product.id];
    });
  };

  const removeGarment = (productId: string) =>
    setSelectedIds((prev) => prev.filter((id) => id !== productId));

  const handleGenerate = () => {
    if (!canGenerate || !requireAuth()) return;
    // TODO: ต่อ Flux generation endpoint (ส่ง subject + angle + selectedIds)
    setNotice("ฟีเจอร์สร้างภาพด้วย AI กำลังจะมาเร็ว ๆ นี้");
  };

  const hint = !subject
    ? "เลือกโมเดลหรือใช้รูปของคุณเพื่อเริ่ม"
    : garments.length === 0
      ? "เลือกสินค้าอย่างน้อย 1 ชิ้นเพื่อเริ่ม"
      : `พร้อมสร้างภาพ ${garments.length} ชิ้น`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <header className="text-left">
        <h1 className="text-3xl font-bold text-secondary md:text-4xl">Try-On Studio</h1>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[400px_1fr]">
        {/* แถบซ้าย — scroll ในตัวเองบนจอใหญ่ */}
        <aside className="rounded-[28px] border border-[#E0D5C7] bg-white p-6 lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto">
          <ModelPicker
            subject={subject}
            angle={angle}
            onSubjectChange={setSubject}
            onAngleChange={setAngle}
          />
          <hr className="my-6 border-[#E7E0D5]" />
          <GarmentPicker
            products={products}
            error={productsError}
            selectedIds={selectedIds}
            onToggle={toggleGarment}
          />
        </aside>

        <main className="lg:sticky lg:top-6 lg:self-start">
          <TryOnCanvas subject={subject} angle={angle} garments={garments} onRemove={removeGarment} />

          <button
            type="button"
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="mt-5 w-full rounded-full bg-[#3B2C25] py-4 text-lg font-semibold text-white transition hover:bg-[#2A1F1A] disabled:cursor-not-allowed disabled:bg-[#B0AAA6]"
          >
            สร้างภาพสวมใส่ (AI)
          </button>
          <p className="mt-3 text-center text-sm text-[#8A7F72]">{notice || hint}</p>
        </main>
      </div>
    </div>
  );
}
