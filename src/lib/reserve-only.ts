import type { Prescription } from "@/lib/store/cart";
import type { Product } from "@/data/types";
import { lensPurchaseFields } from "./contact-lens-purchase.ts";

/**
 * Товары, которые нельзя продавать через интернет: производитель MiSight (CooperVision)
 * запрещает это по договору. Вместо корзины — «Забронировать линзы», как на старом сайте
 * (форма RESERVE_LENSES). Касается всех упаковок MiSight в обоих городах. Карточка оплаты
 * «MS 1 day (90шт.)», которую салон присылает по акции, сюда не попадает.
 */
export function isReserveOnlyProduct(product: { slug: string; name: string }): boolean {
  return /mi[\s_-]*sight/i.test(`${product.slug} ${product.name}`);
}

export const RESERVE_LABEL = "Забронировать линзы";

const FIELD_LABELS: Record<string, string> = {
  sphere: "сфера",
  cylinder: "цилиндр",
  axis: "ось",
  addition: "аддидация",
  bc: "радиус",
  diameter: "диаметр",
};

/** Параметры для заявки в салон: «сфера −2.00, радиус 8.7» или «OD: …; OS: …». */
export function reservePrescriptionText(
  product: Product,
  prescription: Prescription,
  eyeMode: "same" | "different",
): string {
  const eye = (side: "right" | "left") =>
    lensPurchaseFields(product)
      .map(({ prescriptionKey }) => {
        const value = prescription[side][prescriptionKey];
        return value ? `${FIELD_LABELS[prescriptionKey]} ${value}` : "";
      })
      .filter(Boolean)
      .join(", ");
  const right = eye("right");
  if (eyeMode === "same") return right ? `Параметры (оба глаза): ${right}` : "";
  const left = eye("left");
  return right || left ? `Параметры: OD ${right || "—"}; OS ${left || "—"}` : "";
}
