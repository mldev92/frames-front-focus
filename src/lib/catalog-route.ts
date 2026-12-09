import { z } from "zod";
import {
  getCatalogPage,
  getProduct,
  getRelated,
  isKnownCatalogSection,
  IndexNotReadyError,
  type CatalogPage as CatalogPageData,
  type CatalogQuery,
  type FacetKey,
} from "@/lib/api/bitrix";
import type { CityCode } from "@/lib/store/city";
import type { Product } from "@/data/types";
import type { CatalogStateChange } from "@/components/CatalogListing";
import { frameLanding, frameLandingQuery, frameApiSection } from "@/lib/frame-landing";
import { fetchLensLines, type LensLineCard } from "@/lib/api/lens-recommend";
import { filterLensLines } from "@/lib/lens-lines-filter";
import { PROGRESSIVE_LENS_TYPE, PROGRESSIVE_SECTION } from "@/lib/progressive-lenses";

const numOrStr = z
  .preprocess((value) => (typeof value === "number" ? String(value) : value), z.string())
  .optional();

function normalizeDiscount(value: string | number): string | number {
  if (typeof value === "string" && /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value))) {
    return Number(value);
  }
  return value;
}

export const FACET_PARAMS = [
  "gender",
  "color",
  "shape",
  "size",
  "brand",
  "material",
  "construction",
  "wearMode",
  "wearingMode",
  "lensType",
  "design",
  "technology",
  "purpose",
  "coating",
  "index",
  "thickness",
  "lightTransmission",
  "photochromicColor",
  "astigmatic",
  "prism",
  "pd",
  "sunLens",
  "sphere",
  "cylinder",
  "axis",
  "addition",
  "bc",
  "discount",
  "templeLength",
  "bridgeWidth",
  "rimWidth",
  "availability",
] as const satisfies readonly FacetKey[];

export const EXPANDABLE_FACET_PARAMS = [
  "gender",
  "color",
  "shape",
  "size",
  "brand",
  "material",
  "construction",
  "wearMode",
  "wearingMode",
  "lensType",
  "design",
  "technology",
  "purpose",
  "coating",
  "index",
  "thickness",
  "lightTransmission",
  "photochromicColor",
  "astigmatic",
  "prism",
  "pd",
  "sunLens",
  "sphere",
  "cylinder",
  "axis",
  "addition",
  "bc",
  "discount",
  "templeLength",
  "bridgeWidth",
  "rimWidth",
] as const;

export const catalogSearchSchema = z.object({
  lensQuery: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  sort: z.enum(["price_asc", "price_desc", "name"]).optional(),
  priceMin: z.coerce.number().int().min(0).optional(),
  priceMax: z.coerce.number().int().min(0).optional(),
  // Legacy header links used these names. Normalize them so old URLs still
  // activate the real catalog price filter and slider state.
  priceFrom: z.coerce.number().int().min(0).optional(),
  priceTo: z.coerce.number().int().min(0).optional(),
  expand: z.enum(EXPANDABLE_FACET_PARAMS).optional(),
  gender: z.string().optional(),
  color: z.string().optional(),
  shape: z.string().optional(),
  size: z.string().optional(),
  brand: z.string().optional(),
  material: z.string().optional(),
  construction: z.string().optional(),
  wearMode: z.string().optional(),
  wearingMode: z.string().optional(),
  lensType: z.string().optional(),
  design: z.string().optional(),
  technology: z.string().optional(),
  purpose: z.string().optional(),
  coating: z.string().optional(),
  index: numOrStr,
  thickness: z.string().optional(),
  lightTransmission: z.string().optional(),
  photochromicColor: z.string().optional(),
  astigmatic: z.string().optional(),
  prism: numOrStr,
  pd: numOrStr,
  sunLens: z.string().optional(),
  sphere: numOrStr,
  cylinder: numOrStr,
  axis: numOrStr,
  addition: numOrStr,
  bc: numOrStr,
  discount: z.union([z.string(), z.number()]).transform(normalizeDiscount).optional(),
  templeLength: numOrStr,
  bridgeWidth: numOrStr,
  rimWidth: numOrStr,
  availability: z.string().optional(),
});

type CatalogSearchWithLegacyPrice = z.infer<typeof catalogSearchSchema>;

export type CatalogSearch = Omit<CatalogSearchWithLegacyPrice, "priceFrom" | "priceTo">;

export function normalizeCatalogSearch(search: CatalogSearchWithLegacyPrice): CatalogSearch {
  const { priceFrom, priceTo, ...normalized } = search;
  return {
    ...normalized,
    priceMin: normalized.priceMin ?? priceFrom,
    priceMax: normalized.priceMax ?? priceTo,
  };
}

/**
 * Ключ загрузчика страницы каталога. Роутер передаёт сюда все параметры адреса, включая
 * рекламные метки и ?packs=. Если оставить их в ключе, идентификатор страницы в браузере
 * расходится с готовой разметкой, собранной для адреса без параметров, и гидратация падает.
 * В ключ входят только параметры каталога, в том же виде, что после validateSearch.
 */
export function catalogLoaderDeps(search: Record<string, unknown>): CatalogSearch {
  if (prerenderedProductPath !== undefined && window.location.pathname === prerenderedProductPath) return {};
  return normalizeCatalogSearch(catalogSearchSchema.parse(search));
}

let prerenderedProductPath: string | undefined;

/**
 * Запоминает адрес товара, пришедшего готовой разметкой; вызывается в браузере до гидратации.
 * Маршрут товара общий с подразделами каталога, поэтому ?color= попадал в ключ загрузчика,
 * хотя загрузчик товара параметры адреса не читает. Если сервер собрал товар с пустым ключом,
 * ключ остаётся пустым, пока открыт этот товар. Сервер разработки собирает страницу для
 * полного адреса: там ключ уже содержит параметры и совпадает без этого.
 */
export function rememberPrerenderedProduct(): void {
  if (typeof window === "undefined") return;
  type Served = { i?: string; l?: { kind?: string } };
  const served = (window as { $_TSR?: { router?: { matches?: Served[] } } }).$_TSR?.router?.matches?.at(-1);
  if (served?.l?.kind === "product" && served.i?.endsWith("{}")) {
    prerenderedProductPath = window.location.pathname;
  }
}

export function searchToFilters(search: CatalogSearch): Partial<Record<FacetKey, string[]>> {
  const filters: Partial<Record<FacetKey, string[]>> = {};
  for (const key of FACET_PARAMS) {
    const rawValue = search[key];
    const value = typeof rawValue === "number" ? String(rawValue) : rawValue;
    if (typeof value !== "string" || value.trim() === "") continue;
    let parts = value
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    // Compatibility for the short-lived header link shipped in release
    // 20260723_183528. "Выбор оси" means toric lenses, not a literal axis
    // value; normalize cached tabs/bookmarks to the canonical design facet.
    if (key === "axis" && parts.some((part) => part.toLowerCase() === "available")) {
      parts = parts.filter((part) => part.toLowerCase() !== "available");
      filters.design = [...new Set([...(filters.design ?? []), "Торические"])];
    }
    if (parts.length) filters[key] = parts;
  }
  return filters;
}

export type LoaderResult =
  | { state: "ok"; data: CatalogPageData; landingData?: CatalogPageData }
  | { state: "lens_lines"; initialCards?: LensLineCard[] }
  | { state: "index_not_ready" }
  | { state: "error"; message: string };

export async function loadCatalogPage(
  section: string,
  search: CatalogSearch,
  city: CityCode,
  signal?: AbortSignal,
): Promise<LoaderResult> {
  // Корневая страница очковых линз берёт весь список из lens_lines.php.
  // Не загружаем параллельно старые Bitrix-карточки, которые не рисуются.
  if (section.replace(/^\/+|\/+$/g, "") === "linzy_dlya_ochkov") {
    return { state: "lens_lines" };
  }
  const query: CatalogQuery = {
    page: search.page ?? 1,
    limit: 24,
    sort: search.sort ?? "default",
    priceMin: search.priceMin,
    priceMax: search.priceMax,
    city,
    filters: searchToFilters(search),
  };
  const strictPrerender = import.meta.env.SSR && import.meta.env.VITE_PRERENDER_BUILD === "true";
  try {
    const landing = city === "spb" ? frameLanding(section) : undefined;
    const apiSection = landing ? frameApiSection(section) : section;
    const appliedQuery = landing ? frameLandingQuery(section, query) : query;
    const data = await getCatalogPage(apiSection, appliedQuery, signal);
    if (!landing) return { state: "ok", data };
    // Счётчики посадочной относятся ко всему разделу, а не к выбранным фильтрам.
    const hasFilters =
      Object.values(query.filters ?? {}).some((values) => values?.length) ||
      query.priceMin !== undefined ||
      query.priceMax !== undefined;
    if (!hasFilters) return { state: "ok", data, landingData: data };
    try {
      const landingData = await getCatalogPage(apiSection, frameLandingQuery(section, { limit: 1, city }), signal);
      return { state: "ok", data, landingData };
    } catch (error) {
      if (strictPrerender || signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
      return { state: "ok", data };
    }
  } catch (error) {
    if (strictPrerender) throw error;
    if (error instanceof IndexNotReadyError) return { state: "index_not_ready" };
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { state: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

export type ResolvedCatalogRoute =
  | {
      kind: "catalog";
      sectionPath: string;
      section: string;
      legacyFilterPath?: string;
      result: LoaderResult;
    }
  | {
      kind: "product";
      sectionPath: string;
      data: { product: Product; related: Product[] };
    };

export async function resolveCatalogRoute(
  splat: string,
  search: CatalogSearch,
  city: CityCode,
  signal?: AbortSignal,
): Promise<ResolvedCatalogRoute | null> {
  const segments = splat.split("/").filter(Boolean);
  const filterIndex = segments.indexOf("filter");
  const sectionSegments = filterIndex >= 0 ? segments.slice(0, filterIndex) : segments;
  const legacyFilterPath = filterIndex >= 0 ? segments.slice(filterIndex + 1).join("/") : undefined;
  if (sectionSegments.length === 0) return null;

  const sectionPath = sectionSegments.join("/");
  if (city === "spb" && sectionPath === PROGRESSIVE_SECTION) {
    const result: LoaderResult = { state: "lens_lines" };
    if (import.meta.env.SSR) {
      try {
        result.initialCards = filterLensLines(await fetchLensLines(signal, city), {
          lensType: [PROGRESSIVE_LENS_TYPE],
        });
      } catch (error) {
        if (import.meta.env.VITE_PRERENDER_BUILD === "true" || signal?.aborted) throw error;
        console.error("[catalog-route] progressive lens lines failed:", error);
      }
    }
    return {
      kind: "catalog",
      sectionPath,
      section: sectionSegments.at(-1)!,
      legacyFilterPath,
      result,
    };
  }
  if (city === "spb" && !legacyFilterPath && frameLanding(sectionPath)) {
    return {
      kind: "catalog",
      sectionPath,
      section: sectionSegments.at(-1)!,
      result: await loadCatalogPage(sectionPath, search, city, signal),
    };
  }

  if (!legacyFilterPath && sectionSegments.length >= 2) {
    const slug = sectionSegments.at(-1) ?? "";
    const parentSegments = sectionSegments.slice(0, -1);
    const section = parentSegments.at(-1) ?? "";
    try {
      const product = await getProduct(slug, city, section);
      if (product) {
        const related = await getRelated(section, slug, 4, city);
        return {
          kind: "product",
          sectionPath: parentSegments.join("/"),
          data: { product, related },
        };
      }
    } catch (error) {
      if (import.meta.env.SSR && import.meta.env.VITE_PRERENDER_BUILD === "true") throw error;
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      console.error("[catalog-route] product resolution failed:", error);
    }
  }

  const section = sectionSegments.at(-1) ?? "";
  const result = await loadCatalogPage(section, search, city, signal);
  if (
    result.state === "ok" &&
    result.data.total === 0 &&
    !(await isKnownCatalogSection(sectionPath, city))
  )
    return null;
  return {
    kind: "catalog",
    sectionPath,
    section,
    legacyFilterPath,
    result,
  };
}

export function applyCatalogState(current: CatalogSearch, next: CatalogStateChange): CatalogSearch {
  const output: Record<string, unknown> = { ...current };
  if (next.filters !== undefined) {
    for (const key of FACET_PARAMS) delete output[key];
    for (const [key, values] of Object.entries(next.filters)) {
      if (!values?.length) continue;
      const value = values.join(",");
      output[key] = key === "discount" ? normalizeDiscount(value) : value;
    }
  }
  if (next.sort !== undefined) {
    if (next.sort === "default") delete output.sort;
    else output.sort = next.sort;
  }
  if ("priceMin" in next) {
    if (next.priceMin === undefined) delete output.priceMin;
    else output.priceMin = next.priceMin;
  }
  if ("priceMax" in next) {
    if (next.priceMax === undefined) delete output.priceMax;
    else output.priceMax = next.priceMax;
  }
  const page = next.page ?? 1;
  if (page <= 1) delete output.page;
  else output.page = page;
  return output as CatalogSearch;
}
