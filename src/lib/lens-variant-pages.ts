/**
 * Страницы вариантов линеек очковых линз (дизайнер, правка 10, 28.12.2026): строка
 * в «Вариантах линейки» ведёт на карточку варианта с постоянным адресом, а не в окно.
 *
 * Адрес: /catalog_s/linzy_dlya_ochkov/lineyka/<линейка>/<вариант>/. Вариант — запись базы
 * подборщика, его id включает цену и меняется вместе с ней (у Stellest он ещё и разный
 * в двух городах). Поэтому адрес строится из того, что видит покупатель: индекс, покрытие,
 * обработка. Он одинаков для Санкт-Петербурга и Новокузнецка и не зависит от цены.
 *
 * Модуль без зависимостей от витрины: его читают сборка выпуска и тесты (Node).
 */
import { LENS_LINE_SECTION_PATH, lensLinePath, lensLineSlug } from "./lens-line-pages.ts";

export interface LensVariantSource {
  offerId: string;
  index: number | null;
  treatment: string;
  coating: string;
  design?: string;
  priceRub: number | null;
  priceBeforeDiscountRub?: number | null;
  discountPercent?: number | null;
  filterData?: { availability?: readonly string[] };
}

export interface LensVariantLine {
  title: string;
  filterVariants?: readonly LensVariantSource[];
}

/** Линейки, у вариантов которых есть свои страницы: Varilux и Stellest (задача перед рекламой). */
export function lensLineHasVariantPages(line: { title: string }): boolean {
  return /varilux|stellest/i.test(line.title);
}

/**
 * Plano нет в списке линеек (lens_lines.php): его отдаёт только поиск по базе. Страница
 * собирается без цены в HTML, цену и скидку города она читает в браузере.
 */
export const STELLEST_PLANO = {
  line: "AS Stellest Airwear Plano",
  coating: "Crizal Prevencia",
  treatment: "Прозрачные",
  index: 1.59,
  title: "ESSILOR AS Stellest Airwear Plano Crizal Prevencia",
} as const;

/** В базе «Prevenсia» записана с кириллической «с» внутри латинского слова. */
const latinLookalikes = (value: string) => value.replace(/(?<=[a-z])с(?=[a-z])/g, "c");

/** «1.6 · Crizal Rock · Transitions Gen S» → «1-6-crizal-rock-transitions-gen-s». */
export function lensVariantBaseSlug(variant: Pick<LensVariantSource, "index" | "coating" | "treatment">): string {
  const text = [variant.index ?? "", variant.coating, variant.treatment].join(" ").toLowerCase();
  return lensLineSlug(latinLookalikes(text));
}

const inStock = (variant: LensVariantSource) => variant.filterData?.availability?.includes("warehouse") ?? false;

/**
 * Адреса вариантов линейки: offerId → slug. Одинаковые индекс, покрытие и обработка бывают
 * у складской и рецептурной линзы (Varilux Start): складская получает «-so-sklada».
 * Варианты, которые и после этого не различить, страницы не получают — у них остаётся окно.
 */
export function lensVariantSlugs(line: LensVariantLine): Map<string, string> {
  const variants = line.filterVariants ?? [];
  const count = (slugs: string[]) => {
    const seen = new Map<string, number>();
    for (const slug of slugs) seen.set(slug, (seen.get(slug) ?? 0) + 1);
    return seen;
  };
  const base = variants.map(lensVariantBaseSlug);
  const baseCount = count(base);
  const slugs = variants.map((variant, at) =>
    baseCount.get(base[at])! > 1 && inStock(variant) ? `${base[at]}-so-sklada` : base[at],
  );
  const finalCount = count(slugs);
  const result = new Map<string, string>();
  variants.forEach((variant, at) => {
    if (slugs[at] && finalCount.get(slugs[at]) === 1) result.set(variant.offerId, slugs[at]);
  });
  return result;
}

export function lensVariantPath(line: LensVariantLine, offerId: string): string | undefined {
  if (!lensLineHasVariantPages(line)) return undefined;
  const slug = lensVariantSlugs(line).get(offerId);
  return slug && `${lensLinePath(line)}${slug}/`;
}

/** Все адреса вариантов линейки — по ним сборка добавляет недостающие страницы. */
export function lensVariantPaths(line: LensVariantLine): string[] {
  if (!lensLineHasVariantPages(line)) return [];
  return [...lensVariantSlugs(line).values()].map((slug) => `${lensLinePath(line)}${slug}/`).sort();
}

export function findLensVariant<T extends LensVariantSource>(
  line: { title: string; filterVariants?: readonly T[] },
  slug: string,
): T | undefined {
  if (!lensLineHasVariantPages(line)) return undefined;
  const slugs = lensVariantSlugs(line);
  return line.filterVariants?.find((variant) => slugs.get(variant.offerId) === slug);
}

/**
 * Куда ведёт клик по строке варианта: карточка товара (у Stellest в Санкт-Петербурге она уже
 * есть, второй страницы той же линзе не нужно) или страница варианта. undefined — страницы нет.
 */
export function lensOfferPagePath(
  line: LensVariantLine,
  offer: { id: string; coating: string },
  city: "spb" | "nvk",
  productPath?: (offer: { line: string; coating: string }) => string | undefined,
): string | undefined {
  const product = city === "spb" ? productPath?.({ line: line.title, coating: offer.coating }) : undefined;
  return product ?? lensVariantPath(line, offer.id);
}

export const STELLEST_PLANO_LINE_SLUG = lensLineSlug(STELLEST_PLANO.line);
export const STELLEST_PLANO_VARIANT_SLUG = lensVariantBaseSlug(STELLEST_PLANO);
export const STELLEST_PLANO_PATH = `${LENS_LINE_SECTION_PATH}${STELLEST_PLANO_LINE_SLUG}/${STELLEST_PLANO_VARIANT_SLUG}/`;

export function isStellestPlano(offer: { line: string; coating: string }): boolean {
  return offer.line === STELLEST_PLANO.line && offer.coating === STELLEST_PLANO.coating;
}

const variantPathPattern =
  /^\/catalog_s\/linzy_dlya_ochkov\/lineyka\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/;

/** «/…/lineyka/<линейка>/<вариант>/» → адрес страницы линейки и оба slug. */
export function parseLensVariantPath(path: string): { linePath: string; line: string; variant: string } | undefined {
  const match = variantPathPattern.exec(path);
  return match ? { linePath: `${LENS_LINE_SECTION_PATH}${match[1]}/`, line: match[1], variant: match[2] } : undefined;
}

/** Название варианта: линейка, индекс, покрытие и обработка (кроме обычных прозрачных). */
export function lensVariantTitle(
  line: { title: string },
  variant: Pick<LensVariantSource, "index" | "coating" | "treatment">,
): string {
  const treatment = variant.treatment.replace(/\s+/g, " ").trim();
  return [
    // «VARILUX COMFORT MAX F-360 - Учитываются индивидуальные параметры… -» → без пояснения.
    line.title.split(/\s+-\s+/)[0].trim(),
    variant.index !== null ? String(variant.index) : "",
    variant.coating.trim(),
    /^прозрачные$/i.test(treatment) ? "" : treatment,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Что читает поисковик. Страницы вариантов одной линейки отличаются индексом, покрытием и
 * ценой, поэтому canonical у них — страница линейки (у Plano, у которого линейки нет, —
 * каталог Stellest), а в карту сайта они не входят. Правило зависит только от адреса:
 * canonical готовой страницы не меняется, даже когда вариант исчез из базы.
 */
export function lensVariantCanonicalPath(path: string): string {
  if (path === STELLEST_PLANO_PATH) return "/stellest-katalog-s-linzami/";
  return parseLensVariantPath(path)?.linePath ?? path;
}
