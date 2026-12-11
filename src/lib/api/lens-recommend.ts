import { getStoreApiUrl } from "@/lib/api/bitrix";
import { apiFetch } from "@/lib/api/security";
import { useCityStore } from "@/lib/store/city";
import type { LensLineFilterData, LensLineFilterVariant } from "@/lib/lens-lines-filter";
import type { LensLineImageSource } from "@/lib/lens-line-images";

/**
 * GET /api/store/lens_recommend.php — the three result cards for the wizard's
 * «Результаты» step, priced with the owner's markup scheme on the backend.
 */

export interface LensRecommendQuery {
  /**
   * The prescription — **all four or none**. The endpoint refuses a half-filled
   * one rather than quietly quoting against a filter the customer cannot see.
   *
   * Omitting it is the wizard's «рецепта нет» branch: the answers still price,
   * but nothing can be checked against a manufacturable range, so every result
   * comes back with `rxFit: "unknown"` and `managerCheckRequired`.
   */
  odSph?: string;
  odCyl?: string;
  osSph?: string;
  osCyl?: string;
  /**
   * The «Толщина» pick, e.g. "1.67". Optional with a prescription (the index is
   * computed from it), **required without one** — it is then the only thing
   * left to filter on.
   */
  index?: string;
  /** The «Линзы» step. */
  lensType?: "clear" | "photochromic" | "sun";
  /** Treatment keyword filter; accepts "|"-alternation (e.g. "Pola|Xperio"). */
  tint?: string;
  /**
   * «Категория затемнения» — the owner's split of every photochrome into
   * ordinary and for-driving. Replaced `tint` for the photochromic step: a
   * keyword could only match the brands that had a tile, so HOYA Sensity was
   * unreachable. Sent only for `lensType: "photochromic"`.
   */
  tintCategory?: "regular_photochromic" | "driving_photochromic";
  /**
   * The «Солнцезащитные» sub-variant. Unlike `tint`, the server classifies it
   * across treatment+line+coating, so all four brands compete (the tinted /
   * mirrored HOYA-only bug). Sent only for `lensType: "sun"`.
   */
  sunVariant?: "tinted" | "mirrored" | "polarized";
  /**
   * Совместимость со старыми клиентами. Новый подборщик отправляет
   * `design: "accommodative"`: поддержка аккомодации стала отдельным
   * взаимоисключающим дизайном.
   */
  accommodative?: boolean;
  /** Supplier slug: essilor / zeiss / hoya / synchrony. Omit for all. */
  brand?: string;
  /**
   * The «Дизайн» step. The endpoint drops only designs that plainly contradict
   * this — the price lists carry no design column, so a quarter of the
   * catalogue is unclassifiable and must not be filtered away.
   */
  design?:
    | "spherical"
    | "aspheric"
    | "progressive"
    | "office"
    | "accommodative"
    | "bifocal";
  /**
   * The «Покрытие» step. Since the 2026-09 rework a PREFERENCE, not a filter:
   * the engine ranks offers by distance to this class and never drops one for
   * having a different (or unclassified) coating — the owner's own ruling.
   */
  coatingTier?: "basic" | "comfort" | "premium";
  /**
   * «Минеральные линзы» on the «Толщина» step. A material, not an index —
   * ZEISS prices its glass from 1.5 to 1.9 against the same index field as
   * its plastic — so it REPLACES `index`, and the endpoint accepts it as the
   * sole narrowing filter in the «рецепта нет» branch.
   */
  material?: "mineral";
  /**
   * The «Назначение» step (ТЗ section 3's allowed-design-category table).
   * Same negative-filter shape as `design`, and stacked with it.
   */
  purpose?:
    | "distance"
    | "near"
    | "multifocal"
    | "driving"
    | "computer"
    | "image"
    | "sun-protection"
    | "myopia-control";
  /**
   * Ask for one page of the whole match list — what «Посмотреть все варианты»
   * opens — alongside the three cards. Off by default: the endpoint's response
   * is unchanged without it.
   */
  list?: boolean;
  offset?: number;
  /** Server caps this at 100. */
  limit?: number;
  sort?: LensListSort;
}

export type LensListSort = "price_asc" | "price_desc";

export interface LensRecommendCard {
  /**
   * Identifies the OFFER, not the catalogue row: the supplier sheets price the
   * same product in several prescription bands, and the id ignores the band.
   * The three cards carry the same ids as the list rows, so a row can tell it
   * is one of them.
   */
  id: string;
  /**
   * То же предложение независимо от цены и города — по нему lens_offers.php
   * находит его заново. Нет у бэкенда без этого эндпоинта.
   */
  key?: string;
  supplier: string;
  line: string;
  index: number | null;
  coating: string;
  treatment: string;
  /**
   * progressive | office | bifocal | single | myopia_control | unknown, read
   * out of the product name (myopia_control by supplier group instead — see
   * o_lens_design_of()). 'unknown' for the ~24 % of the catalogue that is a
   * bare material name — show nothing there rather than guessing.
   */
  design: "progressive" | "office" | "bifocal" | "single" | "myopia_control" | "unknown";
  /**
   * spherical | aspheric | freeform | unknown. 'freeform' is an individually
   * computed single-vision design — ZEISS ClearView, HOYA iDentity, Essilor
   * f-360 — which is neither of the two words the «Дизайн» step offers, so the
   * server never puts one on a card for a customer who picked a surface.
   */
  surface: "spherical" | "aspheric" | "freeform" | "unknown";
  /**
   * Which catalogue the offer comes from: 'sklad' (stock) or 'rx'
   * (prescription), null for MyoCare, which is neither. Distinct from
   * `availability`, which is where the stock physically sits — half the stock
   * rows say 'order' because the supplier left the warehouse cell blank, and
   * captioning those «рецептурная» was wrong on 105 of 208 rows.
   */
  channel: "sklad" | "rx" | null;
  availability: string;
  /** basic | comfort | premium | unknown — the coating's purchase class. */
  coatingTier: string;
  retailPriceRub: number | null;
  /**
   * The figure before the owner's site discount (НАЦЕНКИ 2026-10-02) — struck
   * through next to the discounted price. null when no discount applies.
   */
  priceBeforeDiscountRub: number | null;
  discountPercent: number | null;
  priceRub: number | null;
  priceIsWholesale: boolean;
  rxFit: "yes" | "no" | "unknown";
  needsManagerCheck: boolean;
  /**
   * What this card gives over the cheaper card below it, as tags the wizard
   * renders into Russian. Empty on the base card. A card above the base cannot
   * exist without at least one — that is what stopped «Премиум» from meaning
   * "the most expensive row that survived the filters".
   */
  advantagesOver: LensAdvantage[];
  /**
   * The owner's own copy from «Правила подборщика», shown verbatim — empty
   * string until she fills the row (see o_lens_coating_text_of /
   * o_lens_line_description_of). `customerText` describes the coating
   * («Что писать клиенту»), `lineDescription` the lens line («Описание для
   * клиента»). Render nothing when empty; never a placeholder.
   */
  customerText: string;
  lineDescription: string;
  /**
   * The owner's per-line «За что доплата» and per-treatment «Что писать
   * клиенту» from «Правила подборщика» — verbatim, '' until she fills the row.
   * Shown in the detail dialog; the card keeps its comparative advantage tags.
   */
  lineAdvantage: string;
  treatmentText: string;
}

/** @see o_lens_advantages_over() in _lens_recommend.php */
export type LensAdvantage =
  | "coating_tier"
  | "chosen_tier"
  | "feature_blue"
  | "feature_driving"
  | "surface"
  // Контроль миопии: карточки — разные технологии (MiYOSMART/Stellest/
  // MyoCare), другая линейка — именуемая разница («Выдача карточек 4», сл. 18).
  | "myopia_line"
  | "stock";

export interface LensRecommendResponse {
  /** null when the query carried no prescription — nothing was computed. */
  prescription: {
    odSphericalEquivalent: number;
    osSphericalEquivalent: number;
    governingAbsSphericalEquivalent: number;
    index: string;
  } | null;
  appliedIndex: string | null;
  indexIsOverride: boolean;
  matchCount: number;
  rejectedCount: number;
  unpricedCount: number;
  cards: {
    best_price?: LensRecommendCard;
    optimal?: LensRecommendCard;
    premium?: LensRecommendCard;
  };
  pricesIncludeWholesale: boolean;
  managerCheckRequired: boolean;
  catalogueSize: number;
  disclaimer: string;
  /**
   * Present only when the query asked for `list`. `listTotal` is smaller than
   * `matchCount`: the latter counts catalogue positions, this counts what a
   * customer can actually tell apart.
   */
  matches?: LensRecommendCard[];
  listTotal?: number;
  listOffset?: number;
  listLimit?: number;
  listSort?: LensListSort;
}

/**
 * What the customer could still pick at each remaining step, counted against
 * the real catalogue under everything already chosen. The wizard hides values
 * that would answer with nothing, so a dead end is never offered (Ошибки 2.3,
 * п.17; «Выдача карточек 2», случаи 8/12/13/14).
 *
 * Keys are the endpoint's own vocabulary: `index` "1.50"…"1.74", `design`
 * spherical|aspheric|progressive|office|bifocal, `brand` the brand SHOWN
 * (essilor|kodak|mekk|elements|hoya|maxxee|zeiss|synchrony), `coatingTier`
 * basic|comfort|premium, `lensType`, `tintCategory`, and `material` which
 * carries only `mineral`. Each value maps to how many positions it leaves.
 */
export interface LensOptions {
  index: Record<string, number>;
  design: Record<string, number>;
  brand: Record<string, number>;
  coatingTier: Record<string, number>;
  lensType: Record<string, number>;
  tintCategory: Record<string, number>;
  material: Record<string, number>;
}

export async function fetchLensOptions(
  query: LensRecommendQuery,
  signal?: AbortSignal,
): Promise<LensOptions> {
  const params = new URLSearchParams();
  params.set("options", "1");
  if (query.index) params.set("index", query.index);
  if (query.material) params.set("material", query.material);
  if (query.lensType) params.set("lensType", query.lensType);
  if (query.tintCategory) params.set("tintCategory", query.tintCategory);
  if (query.sunVariant) params.set("sunVariant", query.sunVariant);
  if (query.accommodative) params.set("accommodative", "1");
  if (query.brand) params.set("brand", query.brand);
  if (query.design) params.set("design", query.design);
  if (query.coatingTier) params.set("coatingTier", query.coatingTier);
  if (query.purpose) params.set("purpose", query.purpose);

  const res = await apiFetch(getStoreApiUrl(`lens_recommend.php?${params.toString()}`), {
    signal,
  });
  if (!res.ok) throw new Error(`lens_recommend options ${res.status}`);
  const body = (await res.json()) as { options: LensOptions };
  return body.options;
}

export async function fetchLensRecommendation(
  query: LensRecommendQuery,
  signal?: AbortSignal,
): Promise<LensRecommendResponse> {
  const params = new URLSearchParams();
  params.set("city", useCityStore.getState().city);
  // All four or none, matching what the endpoint accepts.
  if (query.odSph && query.odCyl && query.osSph && query.osCyl) {
    params.set("odSph", query.odSph);
    params.set("odCyl", query.odCyl);
    params.set("osSph", query.osSph);
    params.set("osCyl", query.osCyl);
  }
  if (query.index) params.set("index", query.index);
  if (query.material) params.set("material", query.material);
  if (query.lensType) params.set("lensType", query.lensType);
  if (query.tint) params.set("tint", query.tint);
  if (query.tintCategory) params.set("tintCategory", query.tintCategory);
  if (query.sunVariant) params.set("sunVariant", query.sunVariant);
  if (query.accommodative) params.set("accommodative", "1");
  if (query.brand) params.set("brand", query.brand);
  if (query.design) params.set("design", query.design);
  if (query.coatingTier) params.set("coatingTier", query.coatingTier);
  if (query.purpose) params.set("purpose", query.purpose);
  if (query.list) {
    params.set("list", "1");
    if (query.offset) params.set("offset", String(query.offset));
    if (query.limit) params.set("limit", String(query.limit));
    if (query.sort) params.set("sort", query.sort);
  }

  const res = await apiFetch(getStoreApiUrl(`lens_recommend.php?${params.toString()}`), {
    signal,
  });
  if (!res.ok) throw new Error(`lens_recommend ${res.status}`);
  return (await res.json()) as LensRecommendResponse;
}

/**
 * GET /api/store/lens_offers.php — действующие предложения по ключам, не больше
 * 50 за запрос. Одному ключу могут отвечать несколько (полосы диоптрий с разной
 * ценой); снятые и переименованные позиции в ответ не попадают.
 */
export async function fetchLensOffersByKey(
  keys: string[],
  city: "spb" | "nvk",
  signal?: AbortSignal,
): Promise<LensRecommendCard[]> {
  const params = new URLSearchParams({ city, keys: keys.join(",") });
  const res = await apiFetch(getStoreApiUrl(`lens_offers.php?${params.toString()}`), {
    signal,
  });
  if (!res.ok) throw new Error(`lens_offers ${res.status}`);
  return ((await res.json()) as { offers: LensRecommendCard[] }).offers;
}

/**
 * GET /api/store/lens_search.php — name search over the WHOLE catalogue
 * («поиск по названию»), no wizard filters involved. Rows are the same offer
 * shape the wizard's list renders; `priceRub` is per lens, `rxFit` is always
 * "unknown" because no prescription is involved.
 */
export interface LensSearchResponse {
  query: string;
  tokens: string[];
  total: number;
  offset: number;
  limit: number;
  sort: LensListSort;
  matches: LensRecommendCard[];
  catalogueSize: number;
  disclaimer: string;
}

/**
 * GET /api/store/lens_lines.php — the curated lens cards for the «Очковые
 * линзы» page («один источник», владелец 01–02.10.2026): one card per row she
 * ticked in the перечень, prices from the base with the site discount. The
 * listing omits `offers`; fetchLensLine(id) returns one card with them.
 */
export interface LensLineCard {
  id: string;
  title: string;
  supplier: string;
  order: number;
  fromPriceRub: number | null;
  fromPriceBeforeDiscountRub: number | null;
  fromDiscountPercent: number | null;
  indexes: number[];
  treatments: string[];
  variantLabels: string[];
  designs: string[];
  availability: "warehouse" | "order";
  offerCount?: number;
  filterData: LensLineFilterData;
  filterVariants?: LensLineFilterVariant[];
  offers?: LensRecommendCard[];
}

type LensLineResponse = Omit<LensLineCard, "variantLabels" | "fromPriceBeforeDiscountRub" | "fromDiscountPercent"> &
  Partial<Pick<LensLineCard, "variantLabels" | "fromPriceBeforeDiscountRub" | "fromDiscountPercent">>;

function normalizeLensLine(card: LensLineResponse): LensLineCard {
  return {
    ...card,
    variantLabels: card.variantLabels ?? [],
    fromPriceBeforeDiscountRub: card.fromPriceBeforeDiscountRub ?? null,
    fromDiscountPercent: card.fromDiscountPercent ?? null,
    offerCount: card.offerCount ?? card.offers?.length,
  };
}

function productionAssetUrl(value: string, apiOrigin: string): string {
  try {
    const source = new URL(value, apiOrigin);
    if (source.pathname.startsWith("/upload/")) return `${apiOrigin}${source.pathname}${source.search}`;
    return source.toString();
  } catch {
    return value;
  }
}

/** Старые карточки Bitrix остаются источником ранее загруженных фотографий. */
export async function fetchLensLineImageSources(signal?: AbortSignal): Promise<LensLineImageSource[]> {
  const endpoint = getStoreApiUrl("products.php?category=linzy_dlya_ochkov&v2=1&limit=96");
  const res = await apiFetch(endpoint, { signal });
  if (!res.ok) throw new Error(`lens line images ${res.status}`);
  const body = (await res.json()) as { products?: LensLineImageSource[] };
  const apiOrigin = new URL(endpoint).origin;
  return (body.products ?? []).map((product) => ({
    ...product,
    images: (product.images ?? []).map((image) => productionAssetUrl(image, apiOrigin)),
  }));
}

export async function fetchLensLines(
  signal?: AbortSignal,
  city = useCityStore.getState().city,
): Promise<LensLineCard[]> {
  const res = await apiFetch(getStoreApiUrl(`lens_lines.php?city=${city}`), { signal });
  if (!res.ok) throw new Error(`lens_lines ${res.status}`);
  const body = (await res.json()) as { cards: LensLineResponse[] };
  return body.cards.map(normalizeLensLine);
}

export async function fetchLensLine(id: string, signal?: AbortSignal): Promise<LensLineCard> {
  const city = useCityStore.getState().city;
  const res = await apiFetch(getStoreApiUrl(`lens_lines.php?id=${encodeURIComponent(id)}&city=${city}`), {
    signal,
  });
  if (!res.ok) throw new Error(`lens_lines ${res.status}`);
  return normalizeLensLine((await res.json()) as LensLineResponse);
}

export async function fetchLensSearch(
  q: string,
  opts: { offset?: number; limit?: number; sort?: LensListSort; city?: "spb" | "nvk" } = {},
  signal?: AbortSignal,
): Promise<LensSearchResponse> {
  const params = new URLSearchParams({ q });
  params.set("city", opts.city ?? useCityStore.getState().city);
  if (opts.offset) params.set("offset", String(opts.offset));
  if (opts.limit) params.set("limit", String(opts.limit));
  if (opts.sort) params.set("sort", opts.sort);

  const res = await apiFetch(getStoreApiUrl(`lens_search.php?${params.toString()}`), {
    signal,
  });
  if (!res.ok) throw new Error(`lens_search ${res.status}`);
  return (await res.json()) as LensSearchResponse;
}
