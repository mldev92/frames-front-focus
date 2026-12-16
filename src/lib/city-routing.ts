import { regionalCatalogHref, catalogHref, categoryForCatalogPath } from "@/data/categories";
import { LENS_LINE_SECTION_PATH } from "@/lib/lens-line-pages";
import { diagnosticsHref } from "@/data/services";
import type { CityCode } from "@/lib/store/city";

const DIAGNOSTICS_PATHS = new Set([
  "/kabinet-diagnostiki-spb",
  "/kabinet-diagnostiki-spb/",
  "/kabinet-diagnostiki-nk",
  "/kabinet-diagnostiki-nk/",
]);

const NVK_ROUTE_FALLBACKS = new Map<string, string>([
  ["/optika-spb", "/contacts/"],
  ["/optika-spb/", "/contacts/"],
  ["/tsvetnye-linzy-s-dioptriyami", "/catalog_n/kontaktnye_linzy/tsvetnye/"],
  ["/tsvetnye-linzy-s-dioptriyami/", "/catalog_n/kontaktnye_linzy/tsvetnye/"],
  ["/biometriya-glaza", "/kabinet-diagnostiki-nk/"],
  ["/biometriya-glaza/", "/kabinet-diagnostiki-nk/"],
]);

export function regionalSiteHref(href: string, city: CityCode) {
  if (DIAGNOSTICS_PATHS.has(href)) return diagnosticsHref(city);
  if (city === "nvk") {
    const fallback = NVK_ROUTE_FALLBACKS.get(href);
    if (fallback) return fallback;
  }
  return regionalCatalogHref(href, city);
}

export function regionalLocationHref(
  location: Pick<Location, "pathname" | "search" | "hash">,
  city: CityCode,
) {
  // Ассортимент и коды товаров городов различаются: переключение города
  // возвращает в соответствующую категорию, не выдумывает адрес другого товара.
  // Страница линейки линз одна на оба города: цены меняются на месте, адрес остаётся.
  if (location.pathname.startsWith(LENS_LINE_SECTION_PATH)) {
    return `${location.pathname}${location.search}${location.hash}`;
  }
  if (/^\/catalog_[sn]\//.test(location.pathname)) {
    const currentCity = location.pathname.startsWith("/catalog_n/") ? "nvk" : "spb";
    if (currentCity === city) return `${location.pathname}${location.search}${location.hash}`;
    const category = categoryForCatalogPath(location.pathname);
    if (category) {
      const target = catalogHref(category, city);
      if (category === "opravy" && location.pathname.replace(/\/?$/, "/") === catalogHref(category, currentCity)) {
        // Процент скидки применим к каталогу оправ обоих городов.
        const discount = new URLSearchParams(location.search).get("discount");
        if (discount) return `${target}?${new URLSearchParams({ discount })}`;
      }
      return target;
    }
  }
  const pathname = regionalSiteHref(location.pathname, city);
  return `${pathname}${location.search}${location.hash}`;
}
