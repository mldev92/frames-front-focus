import type { Product, ProductColor } from "@/data/types";

export function getProductArticle(product: Product): string | undefined {
  const value = product.specs?.find(({ label }) => label.trim().toLocaleLowerCase("ru") === "артикул")?.value;
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
}

export function getOfferStock(choices: ProductColor[], selected?: ProductColor): boolean | undefined {
  if (selected) return selected.stock ?? undefined;

  const stocks = choices.filter((offer) => offer.offerId !== undefined).map((offer) => offer.stock);
  if (stocks.includes(true)) return true;
  if (stocks.length > 0 && stocks.every((stock) => stock === false)) return false;
}

export function getProductDisplayBrand(product: Product): string {
  const explicitBrand = product.brand.trim();
  if (explicitBrand) return explicitBrand;

  const latinTokens = product.name.match(/\b[A-Z][A-Z0-9.-]{2,}\b/g);
  return latinTokens?.find((token) => !/^(FSV|UC|UV)$/i.test(token)) ?? "";
}
