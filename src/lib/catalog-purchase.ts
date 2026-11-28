import type { Product } from "@/data/types";
import { hasProductPrice } from "@/lib/product-price";

export function isDirectPurchaseCandidate(product: Product): boolean {
  return product.inStock !== false
    && Number.isInteger(product.id) && (product.id ?? 0) > 0
    && product.simplePurchase !== false
    && hasProductPrice(product.price)
    && (product.colors?.length ?? 0) <= 1
    && (product.category === "aksessuary" || product.category === "solntsezashchitnye");
}

export function canBuySimpleProduct(product: Product): boolean {
  return product.simplePurchase === true && isDirectPurchaseCandidate(product);
}
