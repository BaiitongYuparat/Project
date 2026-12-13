import type { Product } from "../../services/productService";
import { useNavigate } from "react-router-dom";
import { heartOutline } from "ionicons/icons";

import ProductGrid from "../shop/ProductGrid";
import Button from "../Button";
import EmptyState from "./EmptyState";

interface SavedOutfitsProps {
  products: Product[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onTryOn: (product: Product) => void;
}

export default function SavedOutfits({
  products,
  favorites,
  onToggleFavorite,
  onTryOn,
}: SavedOutfitsProps) {
  const navigate = useNavigate();

  if (products.length === 0) {
    return (
      <EmptyState
        icon={heartOutline}
        title="ยังไม่มีสินค้าที่บันทึกไว้"
        desc="กด ♡ บนสินค้าที่ชอบ แล้วจะมาอยู่ที่นี่"
        action={
          <Button variant="primary" size="md" onClick={() => navigate("/")}>
            เลือกดูสินค้า
          </Button>
        }
      />
    );
  }

  return (
    <ProductGrid
      products={products}
      favorites={favorites}
      onToggleFavorite={onToggleFavorite}
      onTryOn={onTryOn}
    />
  );
}
