/**
 * Отдельные страницы линеек очковых линз (просьба дизайнера 16.12.2026): карточка
 * в каталоге ведёт на постоянный адрес линейки, который можно дать в рекламе,
 * сохранить или отправить.
 *
 * Адрес: /catalog_s/linzy_dlya_ochkov/lineyka/<slug>/. Сегмент «lineyka» не
 * занят ни одним разделом Битрикса (коды разделов и товаров — с подчёркиваниями),
 * поэтому адреса линеек не пересекаются ни с подразделами (progressivnye,
 * detskie…), ни с карточками товаров, ни с /catalog_s/$category/$slug.
 * slug — транслитерация названия линейки из базы подборщика.
 *
 * Модуль без зависимостей: его импортирует и сборка манифеста (Node).
 */

export const LENS_LINE_SECTION_PATH = "/catalog_s/linzy_dlya_ochkov/lineyka/";

const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i",
  й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y",
  ь: "", э: "e", ю: "yu", я: "ya",
};

/** «Рецептурные линзы MiYOSMART: бесцветные» → «retsepturnye-linzy-miyosmart-bestsvetnye». */
export function lensLineSlug(title: string): string {
  return [...title.toLowerCase()]
    .map((char) => CYRILLIC[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function lensLinePath(line: { title: string }): string {
  return `${LENS_LINE_SECTION_PATH}${lensLineSlug(line.title)}/`;
}

export function lensLineCanonicalUrl(line: { title: string }): string {
  return `https://optika100.com${lensLinePath(line)}`;
}

/** Линейка по адресу (только точное совпадение: у страницы один адрес). */
export function findLensLineBySlug<T extends { title: string }>(lines: readonly T[], slug: string): T | undefined {
  return lines.find((line) => lensLineSlug(line.title) === slug);
}

/** Совпадающие адреса у разных линеек: сборка манифеста останавливается на таких. */
export function lensLineSlugCollisions(lines: readonly { id: string; title: string }[]): string[] {
  const owners = new Map<string, string[]>();
  for (const line of lines) {
    const slug = lensLineSlug(line.title);
    owners.set(slug, [...(owners.get(slug) ?? []), line.id]);
  }
  return [...owners].filter(([slug, ids]) => !slug || ids.length > 1).map(([slug, ids]) => `${slug || "(пусто)"}: ${ids.join(", ")}`);
}

export const LENS_DESIGN_RU: Record<string, string> = {
  single: "Однофокальные",
  progressive: "Прогрессивные",
  office: "Офисные",
  bifocal: "Бифокальные",
  myopia_control: "Контроль миопии",
};
const DESIGN_ORDER = ["single", "progressive", "office", "bifocal", "myopia_control"];

export function lensDesignLine(designs: readonly string[]): string {
  return designs
    .slice()
    .sort((a, b) => DESIGN_ORDER.indexOf(a) - DESIGN_ORDER.indexOf(b))
    .map((design) => LENS_DESIGN_RU[design])
    .filter(Boolean)
    .join(" / ");
}

export function lensIndexLabel(indexes: readonly number[]): string {
  if (indexes.length === 0) return "—";
  if (indexes.length === 1) return String(indexes[0]);
  return `${Math.min(...indexes)}–${Math.max(...indexes)}`;
}

/** Варианты линейки, которые показывает каталог (filterVariants — отобранные для этой линейки). */
export function visibleLensLineOffers<T extends { id: string }>(
  line: { filterVariants?: readonly { offerId: string }[] },
  offers: readonly T[],
): T[] {
  if (!line.filterVariants?.length) return [...offers];
  const ids = new Set(line.filterVariants.map((variant) => variant.offerId));
  return offers.filter((offer) => ids.has(offer.id));
}

/** Самый дешёвый вариант — его кладёт в корзину кнопка «В корзину» на карточке и на странице. */
export function cheapestLensOffer<T extends { priceRub: number | null }>(offers: readonly T[]): T | undefined {
  return offers.slice().sort((a, b) => (a.priceRub ?? Infinity) - (b.priceRub ?? Infinity))[0];
}

interface LensLineSeoInput {
  id: string;
  title: string;
  designs: readonly string[];
  indexes: readonly number[];
  variantLabels: readonly string[];
  availability: "warehouse" | "order";
  offerCount?: number;
  fromPriceRub: number | null;
}

const rub = (value: number) => new Intl.NumberFormat("ru-RU").format(value);

export function lensLineMetaTitle(line: Pick<LensLineSeoInput, "title">, brand: string): string {
  const prefix = brand && !line.title.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ` : "";
  return `${prefix}${line.title} — линзы для очков, цены · ОПТИКА 100%`;
}

export function lensLineMetaDescription(line: LensLineSeoInput, brand: string): string {
  const design = lensDesignLine(line.designs).toLowerCase();
  const parts = [
    `${line.title}${brand ? ` (${brand})` : ""}: ${design ? `${design} ` : ""}линзы для очков`,
    line.indexes.length ? `индекс ${lensIndexLabel(line.indexes)}` : "",
  ].filter(Boolean);
  const price = line.fromPriceRub !== null ? ` Цена от ${rub(line.fromPriceRub * 2)} ₽ за пару.` : "";
  const types = line.variantLabels.length ? ` ${line.variantLabels.join(", ")}.` : "";
  return `${parts.join(", ")}.${types}${price} Подбор под рецепт и заказ в салонах ОПТИКА 100%.`;
}

/** Product + AggregateOffer (цены вариантов разные; «от» — нижняя граница) и хлебные крошки. */
export function lensLineSchemaScripts(
  line: LensLineSeoInput,
  brand: string,
  options: { brandImage?: string; validUntil?: string } = {},
) {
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
    name: line.title,
    url,
    image: options.brandImage ? [new URL(options.brandImage, url).href] : undefined,
    description: lensLineMetaDescription(line, brand),
    sku: line.id,
    brand: brand ? { "@type": "Brand", name: brand } : undefined,
    category: "Линзы для очков",
    offers: {
      "@type": "AggregateOffer",
      url,
      priceCurrency: "RUB",
      lowPrice: line.fromPriceRub * 2,
      offerCount: line.offerCount || undefined,
      priceValidUntil: options.validUntil,
      availability: `https://schema.org/${line.availability === "warehouse" ? "InStock" : "MadeToOrder"}`,
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "ОПТИКА 100%" },
    },
  });
  return [product, breadcrumbs];
}
