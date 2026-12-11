import { IonIcon } from "@ionic/react";
import { chevronDownOutline, storefrontOutline } from "ionicons/icons";

import type { Shop } from "../../services/shopService";

interface ShopFilterProps {
  shops: Shop[];
  selectedShop: string;
  onChange: (shopId: string) => void;
}

export default function ShopFilter({
  shops,
  selectedShop,
  onChange,
}: ShopFilterProps) {
  return (
    <div className="relative w-full sm:w-auto">
      <IonIcon
        icon={storefrontOutline}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-secondary/50"
      />

      <select
        value={selectedShop}
        onChange={(e) => onChange(e.target.value)}
        aria-label="เลือกร้านค้า"
        className="h-10 w-full cursor-pointer appearance-none rounded-full border-0 bg-white pl-10 pr-9 text-sm text-secondary outline-none ring-1 ring-inset ring-secondary/10 transition hover:ring-secondary/25 focus:ring-2 focus:ring-secondary/30 sm:w-52"
      >
        <option value="all">ทุกร้านค้า</option>

        {shops.map((shop) => (
          <option key={shop.id} value={shop.id}>
            {shop.brand_name}
          </option>
        ))}
      </select>

      {/* ลูกศรเลือก (เพราะซ่อน arrow เดิมด้วย appearance-none) */}
      <IonIcon
        icon={chevronDownOutline}
        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-secondary/50"
      />
    </div>
  );
}
