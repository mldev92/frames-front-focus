import type { CatalogPage, CatalogQuery } from "./api/bitrix";
import { matchesSearchBrand } from "./search-query.ts";
import { frameBrandForName, frameBrandForPath, frameBrandPath } from "../data/frame-brand-landings.ts";
import { frameCategoryForPath } from "../data/frame-category-landings.ts";

export const WOMENS_FRAMES_PATH = "opravy/zhenskie";

export function frameLanding(path: string, city: "spb" | "nvk" = "spb") {
  const normalized = path.replace(/^\/+|\/+$/g, "");
  // В каталоге Новокузнецка посадочные есть только у брендов.
  if (city === "nvk") return frameBrandForPath(normalized, city) ? "brand" : undefined;
  if (normalized === WOMENS_FRAMES_PATH) return "women";
  if (frameBrandForPath(normalized)) return "brand";
  if (frameCategoryForPath(normalized)) return "category";
  return undefined;
}

export function frameLandingQuery(path: string, query: CatalogQuery): CatalogQuery {
  const brand = frameBrandForPath(path);
  return brand ? { ...query, filters: { ...query.filters, brand: [brand.brand] } } : query;
}

export function frameBrandHref(brand: string, sectionPath = WOMENS_FRAMES_PATH) {
  const landing = frameBrandForName(brand);
  return landing
    ? frameBrandPath(landing.slug)
    : `/catalog_s/${sectionPath}/?brand=${encodeURIComponent(brand)}`;
}

/** Страница бренда открыта для поиска явно; отборы на ней (?gender=…) — нет. */
export function frameBrandRobots(path: string, city: "spb" | "nvk", search: object) {
  if (frameLanding(path, city) !== "brand") return [];
  // Разобранные параметры содержат все известные отборы; незаданные равны undefined.
  const filtered = Object.values(search).some((value) => value !== undefined);
  return [{ name: "robots", content: filtered ? "noindex, follow" : "index, follow" }];
}

export function frameLandingTitle(path: string, city: "spb" | "nvk" = "spb") {
  const brand = frameBrandForPath(path, city);
  return brand
    ? `Оправы ${brand.name} в ${city === "nvk" ? "Новокузнецке" : "Санкт-Петербурге"}`
    : (frameCategoryForPath(path)?.title ?? "Женские оправы для очков");
}

export function frameApiSection(path: string) {
  return frameBrandForPath(path) ? "opravy" : (frameCategoryForPath(path)?.section ?? "zhenskie");
}

export function matchesFrameBrand(brand: string, query: string) {
  return matchesSearchBrand(brand, query);
}

export function frameFacetEntries(data: CatalogPage, facet: "brand" | "shape" | "material") {
  return Object.entries(data.facets[facet] ?? {})
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"));
}

export function framePriceRange(data: CatalogPage) {
  const { min, max } = data.priceBounds;
  const format = (price: number) => `${price.toLocaleString("ru-RU")} ₽`;
  if (!data.total || !Number.isFinite(min) || min <= 0 || !Number.isFinite(max) || max < min)
    return undefined;
  return min === max ? format(min) : `от ${format(min)} до ${format(max)}`;
}
