import { requestKey } from "@/lib/request-key";
/**
 * Bitrix storefront API client.
 *
 * Talks to the read-path JSON endpoints added to the Bitrix site under
 * `/api/store/` (see public_html/api/store/). Returns the same `Product`
 * shape the app already uses, so route loaders swap mock → live with no
 * component changes.
 *
 * Base URL comes from `VITE_BITRIX_API` (staging now, Beget later). When it
 * is unset, or a request fails, we fall back to the static `src/data` fixtures
 * so local dev and SSR never hard-crash on a missing backend.
 */
import type { Product, Category } from "@/data/types";
import {
  getByCategory as mockByCategory,
  getProduct as mockGetProduct,
  products as mockProducts,
} from "@/data/products";
import { categoryToSegment, segmentToCategory } from "@/data/categories";
import { apiFetch, securePost } from "@/lib/api/security";
import { canonicalSearchQuery } from "@/lib/search-query";
import { storefrontUploadUrl } from "@/lib/storefront-media";

const BASE = (import.meta.env.VITE_BITRIX_API as string | undefined)?.replace(/\/$/, "") ?? "";
const ALLOW_FIXTURES = import.meta.env.DEV && import.meta.env.VITE_ALLOW_FIXTURES === "true";

const url = (path: string) => `${BASE}/api/store/${path}`;
const productGalleryCache = new Map<string, Promise<string[]>>();
// Здесь храним только полные ответы product.php. Каталожные методы намеренно
// возвращают облегчённые карточки без lensOptions, описаний и других данных ПДП.
// Если принять такую карточку за полный товар, контактные линзы нельзя настроить
// и добавить в корзину.
const PRODUCT_CACHE_TTL_MS = 60_000;
const productDetailCache = new Map<string, { product: Product; expiresAt: number }>();

export function invalidateProductPrices(): void {
  productDetailCache.clear();
}

function productCacheKey(city: "spb" | "nvk", slug: string): string {
  return `${city}:${slug}`;
}

function getCachedProduct(city: "spb" | "nvk", slug: string): Product | undefined {
  // SSR должен получать актуальную цену для каждого запроса, а не сохранять
  // товар в памяти процесса между посетителями и релизами бэкенда.
  if (import.meta.env.SSR) return undefined;
  const key = productCacheKey(city, slug);
  const cached = productDetailCache.get(key);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    productDetailCache.delete(key);
    return undefined;
  }
  return cached.product;
}

async function hydrateProductGalleries(
  products: Product[],
  city: "spb" | "nvk" = "spb",
): Promise<Product[]> {
  if (!BASE || products.length === 0) return products;
  const missing = products.filter((product) => product.images.length < 2);
  if (missing.length === 0) return products;

  try {
    const chunks: Product[][] = [];
    for (let index = 0; index < missing.length; index += 40) {
      chunks.push(missing.slice(index, index + 40));
    }
    const responses = await Promise.all(chunks.map((chunk) => {
      const params = new URLSearchParams({
        slugs: chunk.map((product) => product.slug).join(","),
        city,
      });
      return fetchJson<{ galleries: Record<string, string[]> }>(
        `galleries.php?${params.toString()}`,
      );
    }));
    const galleries = Object.assign({}, ...responses.map((data) => data.galleries));
    return products.map((product) => {
      const gallery = galleries[product.slug]?.map((image: string) => storefrontUploadUrl(image, BASE));
      if (!gallery?.length) return product;
      productGalleryCache.set(productCacheKey(city, product.slug), Promise.resolve(gallery));
      return { ...product, images: gallery };
    });
  } catch (error) {
    console.error("[bitrix] gallery batch unavailable:", error);
    return products;
  }
}

function normalizeProduct(product: Product): Product {
  return {
    ...product,
    images: Array.isArray(product.images)
      ? product.images.filter((image) => typeof image === "string" && image.trim())
        .map((image) => storefrontUploadUrl(image, BASE))
      : [],
    colors: Array.isArray(product.colors)
      ? product.colors.filter((color) => color && typeof color.name === "string" && color.name.trim())
        .map((color) => ({
          ...color,
          // Иконки справочника Bitrix не подходят для фотографии товара.
          image: typeof color.image === "string" && !color.image.includes("/upload/uf/")
            ? storefrontUploadUrl(color.image, BASE)
            : undefined,
        }))
      : undefined,
  };
}

function fixtureProducts(products: Product[]): Product[] {
  return products.map((product, index) => ({
    ...product,
    id: product.id ?? -(index + 1),
    canonicalPath:
      product.canonicalPath ??
      `/catalog_s/${categoryToSegment[product.category]}/${product.slug}/`,
  }));
}

// Только при статической сборке: объединяем одинаковые публичные GET, без данных сессии.
const prerenderResponses = new Map<string, Promise<unknown>>();
async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const cacheable = import.meta.env.SSR && import.meta.env.VITE_PRERENDER_BUILD === "true"
    && /^(?:homepage|products|galleries|menu_counts|catalog_sections)\.php(?:\?|$)/.test(path);
  const read = async (): Promise<T> => {
    const res = await apiFetch(url(path), { signal });
    if (!res.ok) throw new Error(`Bitrix API ${res.status} for ${path}`);
    return (await res.json()) as T;
  };
  if (!cacheable) return read();
  let pending = prerenderResponses.get(path);
  if (!pending) {
    pending = read().catch((error: unknown) => { prerenderResponses.delete(path); throw error; });
    prerenderResponses.set(path, pending);
  }
  return pending as Promise<T>;
}

export function getStoreApiUrl(path: string): string {
  return url(path);
}

interface ProductsResponse {
  products: Product[];
  total: number;
  page: number;
  pages: number;
}

export interface HomepageLensPromo {
  title: string;
  description: string;
  image: string | null;
  href: string;
  /** Последний день акции, YYYY-MM-DD (включительно). */
  endsAt: string | null;
  /** Кнопка акции из админки (например, «Участвовать в акции» → страница производителя). */
  ctaLabel?: string | null;
  ctaHref?: string | null;
  ctaNote?: string | null;
}

/** Ответ другого города (например, старый бэкенд без `city`) не показываем. */
function productsMatchCity(products: Product[], city: "spb" | "nvk"): boolean {
  const prefix = city === "nvk" ? "/catalog_n/" : "/catalog_s/";
  return products.every((product) =>
    !product.canonicalPath || (typeof product.canonicalPath === "string" && product.canonicalPath.startsWith(prefix)),
  );
}

interface HomepageResponse {
  popularModels: Product[];
  contactLensProducts: Product[];
  lensPromo: HomepageLensPromo | null;
}

interface HomepageData extends HomepageResponse {
  popularModelsUnavailable?: boolean;
}

function homepageProducts(products: unknown, category: Category, city: "spb" | "nvk"): Product[] {
  if (!Array.isArray(products)) return [];
  const unique = new Map<string, Product>();
  for (const product of products as Array<Product | null>) {
    if (!product || typeof product.slug !== "string" || !product.slug.trim()
      || typeof product.name !== "string" || !product.name.trim() || product.category !== category
      || !productsMatchCity([product], city) || unique.has(product.slug)) continue;
    unique.set(product.slug, normalizeProduct(product));
  }
  return [...unique.values()];
}

export interface ProductQuery {
  page?: number;
  limit?: number;
  sort?: "default" | "price_asc" | "price_desc" | "name";
  color?: string;
  size?: string;
  shape?: string;
  gender?: string;
  brand?: string;
  priceMin?: number;
  priceMax?: number;
  city?: "spb" | "nvk";
}

/** Map a URL segment (e.g. "opravy") to the v2 Category union for fallbacks. */
const toCategory = (segment: string): Category | undefined => segmentToCategory[segment];

/** List products for a category URL segment (or union value). */
export async function getProducts(categoryOrSegment: string, q: ProductQuery = {}): Promise<Product[]> {
  if (!BASE && ALLOW_FIXTURES) {
    const cat = toCategory(categoryOrSegment) ?? (categoryOrSegment as Category);
    return fixtureProducts(mockByCategory(cat));
  }
  if (!BASE) throw new Error("VITE_BITRIX_API is required");
  try {
    const params = new URLSearchParams({ category: categoryOrSegment });
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") params.set(k, String(v));
    const data = await fetchJson<ProductsResponse>(`products.php?${params.toString()}`);
    return hydrateProductGalleries(
      data.products.map(normalizeProduct),
      q.city ?? "spb",
    );
  } catch (e) {
    console.error("[bitrix] getProducts:", e);
    throw e;
  }
}

/**
 * Homepage payload: featured frames, featured contact lenses, and optional
 * admin-managed promo copy for the lens promo block.
 */
/** «Вся Россия» (region all) использует каталог Санкт-Петербурга, но списки товаров задаются в админке отдельно. */
export async function getHomepageData(
  city: "spb" | "nvk" = "spb",
  region: "spb" | "nvk" | "all" = city,
): Promise<HomepageData> {
  const endpoint = city === "nvk" ? "homepage.php?city=nvk"
    : region === "all" ? "homepage.php?region=all" : "homepage.php";
  let data: Partial<HomepageResponse> | undefined;
  if (BASE) {
    try {
      data = await fetchJson<HomepageResponse>(endpoint);
    } catch (error) {
      console.error("[bitrix] getHomepageData:", error);
    }
  }

  const popularModels = homepageProducts(data?.popularModels, "opravy", city);
  const contactLensProducts = homepageProducts(data?.contactLensProducts, "kontaktnye-linzy", city);
  const validList = (input: unknown, products: Product[]) =>
    Array.isArray(input) && (input.length === 0 || products.length > 0);
  const [frames, lenses] = await Promise.allSettled([
    validList(data?.popularModels, popularModels) ? popularModels : getProducts("opravy", { limit: 8, city }),
    validList(data?.contactLensProducts, contactLensProducts) ? contactLensProducts
      : getProducts(city === "nvk" ? "kontaktnye_linzy" : "kontaktnye_linzy_", { limit: 4, city }),
  ]);
  return {
    popularModels: frames.status === "fulfilled" ? frames.value.slice(0, 8) : [],
    contactLensProducts: lenses.status === "fulfilled" ? lenses.value.slice(0, 4) : [],
    lensPromo: city === "nvk" ? null : data?.lensPromo ?? null,
    popularModelsUnavailable: frames.status === "rejected",
  };
}

/**
 * Contact lenses chosen in the admin page «Главная страница нового сайта» for the
 * Stellest landing. Empty list means nothing is configured (or the API is down),
 * so the page keeps its static cards.
 */
export async function getStellestLensProducts(
  city: "spb" | "nvk" = "spb",
  region: "spb" | "nvk" | "all" = city,
): Promise<Product[]> {
  if (!BASE) return [];
  try {
    const data = await fetchJson<{ stellestLensProducts?: Product[] }>(
      `homepage.php?block=stellest${city === "nvk" ? "&city=nvk" : region === "all" ? "&region=all" : ""}`,
    );
    const products = (data.stellestLensProducts ?? []).map(normalizeProduct);
    return productsMatchCity(products, city) ? products : [];
  } catch (error) {
    console.error("[bitrix] getStellestLensProducts:", error);
    return [];
  }
}

/** Full paginated response (real total/pages from the endpoint). */
export async function getProductsPage(categoryOrSegment: string, q: ProductQuery = {}): Promise<ProductsResponse> {
  if (!BASE && ALLOW_FIXTURES) {
    const cat = toCategory(categoryOrSegment) ?? (categoryOrSegment as Category);
    const products = fixtureProducts(mockByCategory(cat));
    return { products, total: products.length, page: 1, pages: 1 };
  }
  if (!BASE) throw new Error("VITE_BITRIX_API is required");
  const params = new URLSearchParams({ category: categoryOrSegment });
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") params.set(k, String(v));
  const data = await fetchJson<ProductsResponse>(`products.php?${params.toString()}`);
  return {
    ...data,
    products: data.products.map(normalizeProduct),
  };
}

// getAllProducts (fetch-every-page fan-out) was REMOVED in A2: with honest
// totals (opravy=9477) it would issue ~99 requests per catalog visit. The
// catalog now makes exactly one getCatalogPage request per state.

/** Single product by slug (element CODE). Returns null when not found. */
export async function getProduct(
  slug: string,
  city: "spb" | "nvk" = "spb",
  section = "",
): Promise<Product | null> {
  if (!BASE && ALLOW_FIXTURES) {
    const product = mockGetProduct(slug);
    return product ? fixtureProducts([product])[0] : null;
  }
  if (!BASE) throw new Error("VITE_BITRIX_API is required");
  const cached = getCachedProduct(city, slug);
  if (cached) return cached;

  try {
    const res = await apiFetch(url(`product.php?slug=${encodeURIComponent(slug)}&city=${city}&section=${encodeURIComponent(section)}`));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Bitrix API ${res.status}`);
    const data = (await res.json()) as Product | { error: string };
    if ("error" in data) return null;
    const product = normalizeProduct(data);
    if (!import.meta.env.SSR) {
      productDetailCache.set(productCacheKey(city, slug), {
        product,
        expiresAt: Date.now() + PRODUCT_CACHE_TTL_MS,
      });
    }
    return product;
  } catch (e) {
    console.error("[bitrix] getProduct:", e);
    throw e;
  }
}

/**
 * Fetch the full product gallery on demand for card hover previews.
 * List responses intentionally stay lightweight, so cards request this only
 * after the user hovers or focuses them. The promise cache prevents duplicate
 * requests when the same product appears in multiple carousels/sections.
 */
export function getProductGallery(
  slug: string,
  city: "spb" | "nvk" = "spb",
  section = "",
): Promise<string[]> {
  const cacheKey = productCacheKey(city, slug);
  const cached = productGalleryCache.get(cacheKey);
  if (cached) return cached;

  const request = city === "nvk"
    ? fetchJson<{ galleries: Record<string, string[]> }>(
        `galleries.php?slugs=${encodeURIComponent(slug)}&city=nvk`,
      ).then((data) => (data.galleries[slug] ?? []).map((image) => storefrontUploadUrl(image, BASE))).catch(() => [])
    : getProduct(slug, city, section)
        .then((product) => product?.images ?? [])
        .catch(() => []);
  productGalleryCache.set(cacheKey, request);
  return request;
}

/** Related products: same category, excluding the current slug. */
export async function getRelated(
  categoryOrSegment: string,
  excludeSlug: string,
  limit = 4,
  city: "spb" | "nvk" = "spb",
): Promise<Product[]> {
  const list = await getProducts(categoryOrSegment, { limit: limit + 4, city });
  return list.filter((p) => p.slug !== excludeSlug).slice(0, limit);
}

export async function getAssociatedAccessories(
  source: { slug: string; city: "spb" | "nvk"; section: string },
  signal: AbortSignal,
): Promise<Product[]> {
  if (!BASE) return [];
  const params = new URLSearchParams({ ...source, accessories: "1" });
  const data = await fetchJson<{ accessories?: Product[] }>(`product.php?${params}`, signal);
  const products = (data.accessories ?? []).map(normalizeProduct);
  return productsMatchCity(products, source.city) ? products : [];
}

// ---------------------------------------------------------------------------
// v2 server-driven catalog (A2) — one paged, faceted request per catalog view.
// Backed by the full-catalog index on prod (?v2=1&facets=1): honest totals
// (opravy=9477, not the 500-capped fallback), drill-down facet counts computed
// server-side (own-facet excluded, AND across facets, OR within), priceBounds
// over the filtered set. See A2_CATALOG_CONTRACT.md.
// ---------------------------------------------------------------------------

export interface CatalogQuery {
  page?: number;
  limit?: number;
  sort?: "default" | "price_asc" | "price_desc" | "name";
  priceMin?: number;
  priceMax?: number;
  city?: "spb" | "nvk";
  /** Multi-select facet selections; values are OR'd within a facet, AND'd across. */
  filters?: Partial<Record<FacetKey, string[]>>;
}

export type FacetKey =
  | "gender" | "shape" | "material" | "construction" | "size" | "brand" | "color"
  | "wearMode" | "wearingMode" | "lensType" | "design"
  | "technology" | "purpose" | "coating" | "index" | "thickness"
  | "lightTransmission" | "photochromicColor" | "astigmatic" | "prism" | "pd" | "sunLens"
  | "sphere" | "cylinder" | "axis" | "addition" | "bc"
  | "discount" | "templeLength" | "bridgeWidth" | "rimWidth"
  | "availability";

export interface CatalogPage {
  products: Product[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  priceBounds: { min: number; max: number };
  /** facet -> value -> count; empty facets are omitted by the server. */
  facets: Partial<Record<FacetKey, Record<string, number>>>;
  source: "index" | "fallback";
}

export type CatalogFacetSummary = Pick<CatalogPage, "total" | "facets">;

/** Thrown when the server has no valid catalog index (HTTP 503 index_not_ready). */
export class IndexNotReadyError extends Error {
  constructor() { super("catalog index not ready"); this.name = "IndexNotReadyError"; }
}

export async function getCatalogSectionPaths(city: "spb" | "nvk", signal?: AbortSignal): Promise<Set<string>> {
  const data = await fetchJson<{ city: string; sections: Array<{ path: string }> }>(
    `catalog_sections.php?city=${city}`, signal,
  );
  if (data.city !== city || !data.sections?.length) throw new Error(`Invalid catalog sections for ${city}`);
  return new Set(data.sections.map(({ path }) => path));
}

// Нулевой остаток не отличает существующий раздел от неизвестного URL.
export async function isKnownCatalogSection(sectionPath: string, city: "spb" | "nvk"): Promise<boolean> {
  const paths = await getCatalogSectionPaths(city);
  const section = sectionPath.replace(/^\/+|\/+$/g, "");
  const prefix = city === "nvk" ? "catalog_n" : "catalog_s";
  return paths.has(`/${prefix}/${section}/`)
    || (!section.includes("/") && [...paths].some((path) => path.endsWith(`/${section}/`)));
}

/**
 * One server-driven catalog page: products slice + totals + facet counts in a
 * single request. No mock fallback — the catalog page owns its error states.
 */
export async function getCatalogPage(
  categoryOrSegment: string,
  q: CatalogQuery = {},
  signal?: AbortSignal,
): Promise<CatalogPage> {
  const params = new URLSearchParams({ category: categoryOrSegment });
  params.set("v2", "1");
  params.set("facets", "1");
  if (q.page) params.set("page", String(q.page));
  if (q.limit) params.set("limit", String(q.limit));
  if (q.sort && q.sort !== "default") params.set("sort", q.sort);
  if (q.priceMin !== undefined) params.set("priceMin", String(q.priceMin));
  if (q.priceMax !== undefined) params.set("priceMax", String(q.priceMax));
  if (q.city && q.city !== "spb") params.set("city", q.city);
  for (const [k, vals] of Object.entries(q.filters ?? {})) {
    if (vals && vals.length) params.set(k, vals.join(","));
  }
  const res = await apiFetch(url(`products.php?${params.toString()}`), { signal });
  if (res.status === 503) throw new IndexNotReadyError();
  if (!res.ok) throw new Error(`Bitrix API ${res.status} for catalog page`);
  const data = (await res.json()) as Partial<CatalogPage> & Pick<CatalogPage, "products" | "total" | "page" | "pages" | "source">;
  // Список показывает основные фото сразу. Дополнительные фото карточка
  // запрашивает при наведении, а страница товара получает полный товар отдельно.
  // Ожидание галерей здесь задерживало каждую смену фильтра и сортировки.
  const products = data.products.map(normalizeProduct);
  const prices = products.map((product) => product.price).filter((price) => Number.isFinite(price));
  return {
    ...data,
    products,
    pageSize: data.pageSize ?? q.limit ?? products.length,
    priceBounds: data.priceBounds ?? {
      min: prices.length ? Math.min(...prices) : 0,
      max: prices.length ? Math.max(...prices) : 0,
    },
    facets: data.facets ?? {},
  };
}

/** Lightweight header-menu facet lookup; intentionally skips product hydration. */
export async function getCatalogFacetSummary(
  categoryOrSegment: string,
  city: "spb" | "nvk" = "spb",
  signal?: AbortSignal,
): Promise<CatalogFacetSummary> {
  if (!BASE) throw new Error("VITE_BITRIX_API is required");
  const params = new URLSearchParams({
    category: categoryOrSegment,
    v2: "1",
    facets: "1",
    limit: "1",
    city,
  });
  const res = await apiFetch(url(`products.php?${params.toString()}`), { signal });
  if (res.status === 503) throw new IndexNotReadyError();
  if (!res.ok) throw new Error(`Bitrix API ${res.status} for catalog facet summary`);
  const data = (await res.json()) as Partial<CatalogPage>;
  return {
    total: data.total ?? 0,
    facets: data.facets ?? {},
  };
}

/** Live counts for the header dropdown — one fetch per category. */
export interface MenuCounts {
  category: string;
  total: number;
  gender:       Record<string, number>;
  shape:        Record<string, number>;
  construction: Record<string, number>;
  material:     Record<string, number>;
  // Contact lenses + eyeglass lenses (filled for kontaktnye_linzy_ /
  // linzy_dlya_ochkov, empty/absent for frames).
  wearMode?:    Record<string, number>;
  lensType?:    Record<string, number>;
  lensMaterial?: Record<string, number>;
  design?:      Record<string, number>;
  brand:        { name: string; count: number }[];
}

export async function getMenuCounts(
  category: string,
  city: "spb" | "nvk" = "spb",
): Promise<MenuCounts | null> {
  if (!BASE) return null;
  try {
    const params = new URLSearchParams({ category });
    if (city !== "spb") params.set("city", city);
    return await fetchJson<MenuCounts>(`menu_counts.php?${params.toString()}`);
  } catch (e) {
    console.error("[bitrix] getMenuCounts:", e);
    return null;
  }
}

function menuCountsToFacets(menu: MenuCounts): Partial<Record<FacetKey, Record<string, number>>> {
  const brand: Record<string, number> = {};
  for (const item of menu.brand) brand[item.name] = item.count;

  return {
    gender: menu.gender,
    shape: menu.shape,
    construction: menu.construction,
    material: menu.material,
    wearMode: menu.wearMode,
    lensType: menu.lensType,
    design: menu.design,
    brand,
  };
}

export interface CallbackData {
  city?: string;
  requestedTime?: string;
  name: string;
  phone: string;
  comment?: string;
}

export interface AppointmentData {
  name: string;
  lastName?: string;
  patronymic?: string;
  phone: string;
  dob?: string;
  salon: string;
  service: string;
  comment?: string;
  clinicUid?: string;
  specialty?: string;
  specialtyUid?: string;
  serviceUid?: string;
  serviceDuration?: number;
  doctorName?: string;
  refUid?: string;
  orderDate?: string;
  timeBegin?: string;
  timeEnd?: string;
}

export interface AppointmentConfirmationSendRequest {
  phone: string;
}

export interface AppointmentConfirmationSendResponse {
  status: "ok";
  confirmationRequired: boolean;
  mode?: "phone" | "email" | "none";
  timeExpires?: number;
  message?: string;
}

export interface AppointmentConfirmationVerifyRequest {
  code: string;
}

export interface AppointmentConfirmationVerifyResponse {
  status: "ok";
  confirmationRequired: boolean;
  verified: boolean;
}

export interface AppointmentSlot {
  id: string;
  clinicUid: string;
  clinicName: string;
  specialty: string;
  specialtyUid: string;
  serviceCode: "glasses" | "contacts";
  serviceUid: string;
  serviceName: string;
  serviceDuration: number;
  servicePrice: number | null;
  doctorName: string;
  refUid: string;
  orderDate: string;
  timeBegin: string;
  timeEnd: string;
}

export interface AppointmentSlotsRequest {
  clinicUid: string;
  ageType: "adult" | "child";
  serviceCode: "glasses" | "contacts";
  date?: string;
  compact?: boolean;
}

export interface AppointmentSlotsResponse {
  status: "ok";
  availableDates: string[];
  selectedDate: string;
  slots: AppointmentSlot[];
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  return securePost<T>(path, body);
}

export async function submitCallback(data: CallbackData): Promise<void> {
  await postJson("callback.php", { ...data, requestKey: await requestKey("callback", data) });
}

export async function submitAppointment(data: AppointmentData): Promise<void> {
  await postJson("appointment.php", data);
}

export async function sendAppointmentConfirmationCode(
  data: AppointmentConfirmationSendRequest,
): Promise<AppointmentConfirmationSendResponse> {
  return postJson<AppointmentConfirmationSendResponse>("appointment_confirm_send.php", data);
}

export async function verifyAppointmentConfirmationCode(
  data: AppointmentConfirmationVerifyRequest,
): Promise<AppointmentConfirmationVerifyResponse> {
  return postJson<AppointmentConfirmationVerifyResponse>("appointment_confirm_verify.php", data);
}

export async function getAppointmentSlots(
  input: AppointmentSlotsRequest,
): Promise<AppointmentSlotsResponse> {
  return postJson<AppointmentSlotsResponse>("appointment_slots.php", input);
}

/** Name/article substring search. */
export async function searchProducts(query: string, limit = 24, options: { city?: "spb" | "nvk"; signal?: AbortSignal } = {}): Promise<Product[]> {
  const q = canonicalSearchQuery(query);
  if (q.length < 2) return [];
  if (!BASE && ALLOW_FIXTURES) {
    const t = q.toLowerCase();
    return fixtureProducts(mockProducts
      .filter((p) => p.name.toLowerCase().includes(t) || p.brand.toLowerCase().includes(t))
      .slice(0, limit));
  }
  if (!BASE) throw new Error("VITE_BITRIX_API is required");
  try {
    const data = await fetchJson<{ products: Product[]; total: number }>(
      `search.php?${new URLSearchParams({ q, limit: String(limit), city: options.city ?? "spb" })}`,
      options.signal,
    );
    return data.products.map(normalizeProduct);
  } catch (e) {
    if (!options.signal?.aborted) console.error("[bitrix] searchProducts:", e);
    throw e;
  }
}

export interface CreateOrderInput {
  checkoutVersion?: 2;
  quoteId?: string;
  acceptPendingDelivery?: boolean;
  customer: { fullName: string; phone: string; email: string };
  lines: import("@/lib/store/cart").CartLine[];
  city: string;
  /** Код местоположения Bitrix из поиска города; для быстрых городов-кнопок не нужен. */
  locationCode?: string;
  deliveryCode: string;
  paymentCode: "cash_on_pickup" | "yookassa_card" | "t_installment";
  delivery: string;
  payment: string;
  address?: string;
  pickupPoint?: { id: string; address: string; name?: string };
  comment?: string;
  /** Промокод (купон правила корзины Bitrix); передаём только применённый код. */
  coupon?: string;
}

/** Итог промокода: сервер считает корзину с кодом и без, скидка — их разница. */
export interface CouponResult {
  code: string;
  applied: boolean;
  discount: number;
  message: string;
}

export function checkCoupon(
  input: Pick<CreateOrderInput, "lines" | "coupon">,
): Promise<CouponResult & { ok: true; itemsTotal: number }> {
  return securePost("order_coupon.php", input);
}

export interface CreateOrderResult {
  ok: true;
  orderId: number;
  accountNumber: string;
  total: number | null;
  deliveryStatus: "priced" | "pending_confirmation";
  itemsTotal: number;
}

export async function createOrder(
  input: CreateOrderInput,
  idempotencyKey: string,
): Promise<CreateOrderResult> {
  return securePost<CreateOrderResult>("order_create.php", input, {
    "X-Idempotency-Key": idempotencyKey,
  });
}

export interface DeliveryQuoteOption {
  code: CreateOrderInput["deliveryCode"];
  label: string;
  description: string;
  price: number | null;
  priceFormatted: string;
  period?: string | null;
  logo?: string | null;
  /** Ставка НДС, % — уже входит в цену. */
  vatRate?: number;
  /** Сумма НДС, ₽: считается сервером от нерокруглённой цены. */
  vatAmount?: number;
  /** Служба доставки Bitrix. */
  serviceId?: number | null;
  requiresAddress: boolean;
  requiresPickupPoint: boolean;
  errors: string[];
}

export interface DeliveryQuoteResult {
  ok: true;
  city: string;
  itemsTotal: number;
  options: DeliveryQuoteOption[];
}

export async function getOrderDeliveryOptions(
  input: Pick<CreateOrderInput, "city" | "locationCode" | "lines"> & { deliveryCode?: CreateOrderInput["deliveryCode"] },
): Promise<DeliveryQuoteResult> {
  return securePost<DeliveryQuoteResult>("order_delivery.php", input);
}

export interface LocationSuggestion {
  code: string;
  name: string;
  /** «Город, Область, Округ, Россия» — как в подсказках старого оформления. */
  label: string;
}

export async function searchLocations(q: string, signal?: AbortSignal): Promise<LocationSuggestion[]> {
  const result = await securePost<{ ok: true; items: LocationSuggestion[] }>(
    "location_search.php",
    { q },
    {},
    signal,
  );
  return result.items;
}

export interface PickupPointOption {
  id: string;
  name: string;
  address: string;
  workTime: string;
  phone: string;
  note: string;
  lat: number | null;
  lon: number | null;
  cashless: boolean;
  cash: boolean;
  cod: boolean;
  dressingRoom: boolean;
}

export interface PickupPointsResult {
  ok: true;
  city: string;
  points: PickupPointOption[];
}

export async function getOrderPickupPoints(
  input: Pick<CreateOrderInput, "city">,
): Promise<PickupPointsResult> {
  return securePost<PickupPointsResult>("order_pickup_points.php", input);
}

export interface OrderQuote {
  ok: true;
  quoteId: string;
  expiresAt: number;
  lines: { lineId: string; productId: number; qty: number; price: number }[];
  itemsTotal: number;
  deliveryPrice: number | null;
  deliveryStatus: "priced" | "pending_confirmation";
  total: number | null;
  /** Есть, только если в заказе был промокод; itemsTotal уже со скидкой. */
  coupon?: CouponResult | null;
}
export function quoteOrder(input: CreateOrderInput): Promise<OrderQuote> {
  return securePost<OrderQuote>("order_quote.php", input);
}
