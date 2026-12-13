-- ลุคที่ถูกใจจาก AI Stylist: เก็บสินค้าเป็น items แบบเดียวกับ try_on_logs.items
-- [{ "product_id": "...", "color_id": null }] (ย้ายข้อมูลจาก product_ids เดิม แล้วลบคอลัมน์เก่า)
ALTER TABLE "stylist_liked_looks" ADD COLUMN "items" JSONB NOT NULL DEFAULT '[]';

UPDATE "stylist_liked_looks" AS l
SET "items" = COALESCE(
  (
    SELECT jsonb_agg(jsonb_build_object('product_id', p.product_id, 'color_id', NULL) ORDER BY p.ord)
    FROM unnest(l."product_ids") WITH ORDINALITY AS p(product_id, ord)
  ),
  '[]'::jsonb
);

ALTER TABLE "stylist_liked_looks" ALTER COLUMN "items" DROP DEFAULT;
ALTER TABLE "stylist_liked_looks" DROP COLUMN "product_ids";
