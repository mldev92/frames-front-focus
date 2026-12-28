/**
 * Что поисковик читает со страницы варианта линейки очковых линз.
 *
 * Варианты одной линейки отличаются индексом, покрытием и ценой, а описание, условия и
 * гарантия у них общие. Чтобы поиск не считал их дублями и не размывал страницу линейки,
 * которая уже стоит в выдаче и в рекламе, canonical варианта — страница линейки; у Plano,
 * у которого линейки нет, — каталог Stellest. В карту сайта варианты не входят,
 * разметки Product у них нет (цена в ней относилась бы к другому адресу), остаются хлебные крошки.
 * Страница при этом открыта для обхода: по ссылке из рекламы и с сайта она работает как обычная.
 */
import { lensLineCanonicalUrl, lensLinePath } from "./lens-line-pages.ts";
import {
  findLensVariant,
  lensVariantCanonicalPath,
  lensVariantTitle,
  STELLEST_PLANO,
  STELLEST_PLANO_PATH,
} from "./lens-variant-pages.ts";

const ORIGIN = "https://optika100.com";
const rub = (value: number) => new Intl.NumberFormat("ru-RU").format(value);

interface SeoLine {
  title: string;
  filterVariants?: readonly {
    offerId: string;
    index: number | null;
    treatment: string;
    coating: string;
    priceRub: number | null;
    filterData?: { availability?: readonly string[] };
  }[];
}

export function lensVariantSeo(line: SeoLine | null, variantSlug: string, brand: string) {
  const json = (value: unknown) => ({
    type: "application/ld+json",
    children: JSON.stringify(value).replace(/</g, "\\u003c"),
  });
  const crumbs = (items: [string, string][]) =>
    json({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items.map(([name, item], at) => ({ "@type": "ListItem", position: at + 1, name, item })),
    });
  const listing: [string, string][] = [
    ["Главная", `${ORIGIN}/`],
    ["Линзы для очков", `${ORIGIN}/catalog_s/linzy_dlya_ochkov/`],
  ];

  if (!line) {
    const name = STELLEST_PLANO.title;
    const canonical = ORIGIN + lensVariantCanonicalPath(STELLEST_PLANO_PATH);
    return {
      name,
      title: `${name} — линзы для очков · ОПТИКА 100%`,
      description: `${name}: линзы Stellest без диоптрий для контроля миопии, индекс ${STELLEST_PLANO.index}. Цена, условия заказа и запись к врачу в салонах ОПТИКА 100%.`,
      canonical,
      noindex: false,
      scripts: [crumbs([...listing, ["Линзы Essilor Stellest", canonical], [name, ORIGIN + STELLEST_PLANO_PATH]])],
    };
  }

  const linePath = lensLinePath(line);
  const variant = findLensVariant(line, variantSlug);
  if (!variant) {
    // Готовая страница пережила вариант: в поиске ей делать нечего.
    return {
      name: line.title,
      title: `${line.title} — линзы для очков · ОПТИКА 100%`,
      description: `${line.title}: этот вариант линзы сейчас не заказывается. Остальные варианты линейки — на её странице.`,
      canonical: lensLineCanonicalUrl(line),
      noindex: true,
      scripts: [crumbs([...listing, [line.title, ORIGIN + linePath]])],
    };
  }
  const path = `${linePath}${variantSlug}/`;
  const name = lensVariantTitle(line, variant);
  const titled = brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name;
  const price =
    variant.priceRub !== null && variant.priceRub > 0
      ? ` Цена ${rub(variant.priceRub * 2)} ₽ за пару (${rub(variant.priceRub)} ₽ за 1 линзу).`
      : "";
  return {
    name,
    title: `${titled} — цена, условия заказа · ОПТИКА 100%`,
    description: `${titled}: линзы для очков, индекс ${variant.index ?? "—"}, покрытие ${variant.coating}.${price} Условия заказа, срок изготовления и запись к врачу в салонах ОПТИКА 100%.`,
    canonical: ORIGIN + lensVariantCanonicalPath(path),
    noindex: false,
    scripts: [crumbs([...listing, [line.title, ORIGIN + linePath], [name, ORIGIN + path]])],
  };
}
