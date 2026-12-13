import type { ProductDetailBrand } from "../../../services/productService";

import SectionTitle from "./SectionTitle";

interface ShopCardProps {
  brand: ProductDetailBrand;
}

export default function ShopCard({ brand }: ShopCardProps) {
  const links = [
    { key: "store", label: "เว็บไซต์ร้าน", url: brand.store_url },
    { key: "facebook", label: "Facebook", url: brand.facebook_url },
    { key: "instagram", label: "Instagram", url: brand.instagram_url },
    {
      key: "line",
      label: "LINE",
      url: brand.line_id ? `https://line.me/ti/p/~${brand.line_id}` : null,
    },
  ].filter((link) => Boolean(link.url));

  return (
    <section>
      <SectionTitle>ร้านค้า</SectionTitle>

      <div className="pd-lift rounded-[28px] bg-white p-5 text-left ring-1 ring-secondary/[0.07] pd-card md:p-6">
        <div className="flex items-center gap-4">
          {/* โลโก้ร้าน */}
          {brand.logo_url ? (
            <img
              src={brand.logo_url}
              alt={`โลโก้ร้าน ${brand.brand_name}`}
              className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-[#C9A66B]/30"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FBF7EF] to-[#F0E2CC] font-display text-3xl italic text-[#A8854A] ring-1 ring-inset ring-[#C9A66B]/30">
              {brand.brand_name?.charAt(0)?.toUpperCase() ?? "ร"}
            </div>
          )}

          <div className="min-w-0">
            <p className="truncate text-base font-bold text-[#3E2C25]">
              {brand.brand_name}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#A8854A]">
              <span aria-hidden="true">✓</span>
              ร้านค้าที่ผ่านการยืนยันตัวตน
            </p>
          </div>
        </div>

        {links.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-[#F0E4D8] pt-4">
            {links.map((link) => (
              <a
                key={link.key}
                href={link.url as string}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF7EF] px-4 py-2 text-xs font-medium text-[#7A5C2E] ring-1 ring-inset ring-[#C9A66B]/30 transition-all duration-200 hover:bg-secondary hover:text-[#F7F1E6] hover:ring-secondary"
              >
                <span>{link.label}</span>
                <span className="text-[10px] opacity-70">↗</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}