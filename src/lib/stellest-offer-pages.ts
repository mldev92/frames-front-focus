import { lensLinePath } from "./lens-line-pages.ts";

/**
 * Страница карточки на «Линзы Essilor Stellest» (дизайнер 14.12.2026, п. 8): «Подробнее» и клик
 * по карточке открывают отдельную страницу вместо всплывающего окна.
 *
 * Санкт-Петербург и «Вся Россия» — карточка товара этой линзы. Новокузнецк — страница линейки:
 * карточки товаров лежат в каталоге СПб, а страница линейки одна на оба города и показывает цены города.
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

/** Куда ведёт «Подробнее»; undefined — страницы нет (Plano), остаётся окно с описанием. */
export function stellestOfferPagePath(
  offer: { line: string; coating: string },
  city: "spb" | "nvk",
): string | undefined {
  if (city === "spb") return stellestProductPath(offer);
  return LINES_WITH_PAGE.has(offer.line) ? lensLinePath({ title: offer.line }) : undefined;
}
