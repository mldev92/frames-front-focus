import type { CartLine, LensCartSelection } from "./store/cart";
import type { LensPriceResult } from "./lens-prices";

export type CartPriceUpdate = Pick<CartLine, "lineId" | "productId" | "offerId" | "catalogNamespace" | "price">;

// Ответ меняет только цену: удалённые позиции, количество и рецепт не восстанавливаются.
export function applyCartPrices(lines: CartLine[], updates: CartPriceUpdate[]): CartLine[] {
  let changed = false;
  const next = lines.map((line) => {
    const update = updates.find((item) => item.lineId === line.lineId
      && item.productId === line.productId && item.catalogNamespace === line.catalogNamespace
      && (item.offerId ?? null) === (line.offerId ?? null));
    if (!update || !Number.isFinite(update.price) || update.price <= 0
      || (line.price === update.price && line.authoritativeBasePrice === update.price)) return line;
    changed = true;
    return { ...line, price: update.price, authoritativeBasePrice: update.price };
  });
  return changed ? next : lines;
}

// Строки, где изменилась только отметка о проверке, сохраняют прежний объект.
export function applyLensOffers(items: LensCartSelection[], results: LensPriceResult[]): LensCartSelection[] {
  let changed = false;
  const next = items.map((item) => {
    const offer = results.find((result) => result.id === item.id)?.offer;
    if (!offer) return item;
    const key = offer.key ?? item.key;
    const sameOffer = offer.id === (item.offerId ?? item.id);
    if (sameOffer && key === item.key && item.pricePerLens === offer.priceRub
      && item.priceBeforeDiscountPerLens === offer.priceBeforeDiscountRub
      && item.discountPercent === offer.discountPercent) return item;
    changed = true;
    return {
      ...item,
      ...(key ? { key } : {}),
      ...(sameOffer ? {} : { offerId: offer.id }),
      pricePerLens: offer.priceRub,
      priceBeforeDiscountPerLens: offer.priceBeforeDiscountRub,
      discountPercent: offer.discountPercent,
    };
  });
  return changed ? next : items;
}
