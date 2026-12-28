import { lensLinePath } from "./lens-line-pages.ts";
import { isStellestPlano, lensVariantBaseSlug, STELLEST_PLANO_PATH } from "./lens-variant-pages.ts";

/**
 * Страница карточки на «Линзы Essilor Stellest» (дизайнер 14.12.2026, п. 8): «Подробнее» и клик
 * по карточке открывают отдельную страницу вместо всплывающего окна.
 *
 * Санкт-Петербург и «Вся Россия» — карточка товара этой линзы. Новокузнецк — страница варианта
 * линейки (правка 10, 28.12.2026): карточки товаров лежат в каталоге СПб с его ценами, а страница
 * варианта одна на оба города и показывает цены города. У Plano карточки товара нет нигде —
 * в обоих городах открывается его страница варианта.
 * Модуль без зависимостей от витрины: его читают и тесты (Node).
 */
const PRODUCT_SECTION = "/catalog_s/linzy_dlya_ochkov/detskie/";

const PRODUCT_SLUGS: Record<string, string> = {
  "AS Stellest Airwear|Crizal Rock": "as_stellest_crizal_rock",
  "AS Stellest Airwear|Crizal Prevencia": "as_stellest_crizal_prevencia",
  "AS Stellest 2.0 Airwear|Crizal Rock": "as_stellest_2_0_crizal_rock",
  "AS Stellest 2.0 Airwear|Crizal Prevencia": "as_stellest_2_0_crizal_prevencia",
  "AS Stellest Airwear Tint|Crizal Sun Xprotect": "as_stellest_crizal_sun_xprotect_",
  "AS Stellest 2.0 Airwear Tint|Crizal Sun Xprotect": "as_stellest_2_0_crizal_sun_xprotect",
};

/** Линейки, у которых есть страница /catalog_s/linzy_dlya_ochkov/lineyka/<slug>/. */
const LINES_WITH_PAGE = new Set([
  "AS Stellest Airwear",
  "AS Stellest 2.0 Airwear",
  "AS Stellest Airwear Tint",
  "AS Stellest 2.0 Airwear Tint",
]);

/** Карточка товара линзы в каталоге СПб; у Plano своей карточки нет. */
export function stellestProductPath(offer: { line: string; coating: string }): string | undefined {
  const slug = PRODUCT_SLUGS[`${offer.line}|${offer.coating}`];
  return slug && `${PRODUCT_SECTION}${slug}/`;
}

const LINE_BY_SLUG = new Map(
  Object.entries(PRODUCT_SLUGS).map(([offer, slug]) => [slug, offer.split("|")[0]]),
);

/**
 * Линейка карточки товара, на которую ведут карточки страницы Stellest; у остальных товаров — undefined.
 * По ней карточка показывает условия заказа, гарантию производителя и запись на приём.
 */
export function stellestProductLine(product: { slug: string; canonicalPath?: string }): string | undefined {
  return product.canonicalPath === `${PRODUCT_SECTION}${product.slug}/`
    ? LINE_BY_SLUG.get(product.slug)
    : undefined;
}

/** Куда ведёт «Подробнее» и клик по карточке; undefined — страницы нет, остаётся окно с описанием. */
export function stellestOfferPagePath(
  offer: { line: string; coating: string; index?: number | null; treatment?: string },
  city: "spb" | "nvk",
): string | undefined {
  if (isStellestPlano(offer)) return STELLEST_PLANO_PATH;
  if (city === "spb") return stellestProductPath(offer);
  if (!LINES_WITH_PAGE.has(offer.line)) return undefined;
  const line = lensLinePath({ title: offer.line });
  // Без индекса и обработки адрес варианта не построить: остаётся страница линейки.
  if (offer.index == null || !offer.treatment) return line;
  return `${line}${lensVariantBaseSlug({ index: offer.index, coating: offer.coating, treatment: offer.treatment })}/`;
}
