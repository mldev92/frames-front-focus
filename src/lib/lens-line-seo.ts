/**
 * Что поисковик читает со страницы линейки очковых линз: description и разметка Product.
 *
 * Цена здесь — за одну линзу, и это сказано словами: в поиске Яндекса страница стоит
 * рядом с предложениями из фидов «(за 1 линзу)», и цена пары без подписи выглядела вдвое
 * дороже (проверка объявлений 21.12.2026). На самой странице цена остаётся «за пару».
 *
 * Отдельный модуль: lens-line-pages.ts импортирует сборка манифеста, и его правка
 * требует полной сборки каталога. Прежние lensLineMetaDescription и lensLineSchemaScripts
 * в том файле страницей больше не используются.
 */
import { lensDesignLine, lensIndexLabel, lensLineCanonicalUrl } from "./lens-line-pages.ts";

export interface LensLineSeoInput {
  id: string;
  title: string;
  designs: readonly string[];
  indexes: readonly number[];
  variantLabels: readonly string[];
  availability: "warehouse" | "order";
  offerCount?: number;
  /** Цена одной линзы, как в базе подборщика. */
  fromPriceRub: number | null;
}

const rub = (value: number) => new Intl.NumberFormat("ru-RU").format(value);

/** Название товара в разметке: цена в ней — за одну линзу, как в фидах Яндекса. */
export function lensLineSchemaName(line: { title: string }): string {
  return `${line.title} (за 1 линзу)`;
}

export function lensLineSeoDescription(line: LensLineSeoInput, brand: string): string {
  const design = lensDesignLine(line.designs).toLowerCase();
  const parts = [
    `${line.title}${brand ? ` (${brand})` : ""}: ${design ? `${design} ` : ""}линзы для очков`,
    line.indexes.length ? `индекс ${lensIndexLabel(line.indexes)}` : "",
  ].filter(Boolean);
  const price =
    line.fromPriceRub !== null && line.fromPriceRub > 0
      ? ` Цена от ${rub(line.fromPriceRub)} ₽ за 1 линзу (от ${rub(line.fromPriceRub * 2)} ₽ за пару).`
      : "";
  const types = line.variantLabels.length ? ` ${line.variantLabels.join(", ")}.` : "";
  return `${parts.join(", ")}.${types}${price} Подбор под рецепт и заказ в салонах ОПТИКА 100%.`;
}

/** Product + AggregateOffer (цены вариантов разные; «от» — нижняя граница) и хлебные крошки. */
export function lensLineSeoScripts(line: LensLineSeoInput, brand: string, options: { brandImage?: string } = {}) {
  const url = lensLineCanonicalUrl(line);
  const json = (value: unknown) => ({
    type: "application/ld+json",
    children: JSON.stringify(value).replace(/</g, "\\u003c"),
  });
  const breadcrumbs = json({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: "https://optika100.com/" },
      { "@type": "ListItem", position: 2, name: "Линзы для очков", item: "https://optika100.com/catalog_s/linzy_dlya_ochkov/" },
      { "@type": "ListItem", position: 3, name: line.title, item: url },
    ],
  });
  if (line.fromPriceRub === null || !(line.fromPriceRub > 0)) return [breadcrumbs];
  const product = json({
    "@context": "https://schema.org",
    "@type": "Product",
    name: lensLineSchemaName(line),
    url,
    image: options.brandImage ? [new URL(options.brandImage, url).href] : undefined,
    description: lensLineSeoDescription(line, brand),
    sku: line.id,
    brand: brand ? { "@type": "Brand", name: brand } : undefined,
    category: "Линзы для очков",
    offers: {
      "@type": "AggregateOffer",
      url,
      priceCurrency: "RUB",
      lowPrice: line.fromPriceRub,
      offerCount: line.offerCount || undefined,
      availability: `https://schema.org/${line.availability === "warehouse" ? "InStock" : "MadeToOrder"}`,
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "ОПТИКА 100%" },
    },
  });
  return [product, breadcrumbs];
}
