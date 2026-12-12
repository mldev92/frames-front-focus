import { getStoreApiUrl } from "@/lib/api/bitrix";
import { apiFetch } from "@/lib/api/security";
import type { LensRecommendCard } from "@/lib/api/lens-recommend";

/**
 * Предложение с ключом — тем же предложением независимо от цены и города.
 * По ключу lens_offers.php находит его заново, когда id уже изменился вместе с ценой.
 * Отдельный файл: lens-recommend.ts читают загрузчики страниц, любая его правка
 * требует полной сборки каталога, а этот эндпоинт нужен только корзине.
 */
export type LensOffer = LensRecommendCard & { key?: string };

/**
 * GET /api/store/lens_offers.php — действующие предложения по ключам, не больше
 * 50 за запрос. Одному ключу могут отвечать несколько (полосы диоптрий с разной
 * ценой); снятые и переименованные позиции в ответ не попадают.
 */
export async function fetchLensOffersByKey(
  keys: string[],
  city: "spb" | "nvk",
  signal?: AbortSignal,
): Promise<LensOffer[]> {
  const params = new URLSearchParams({ city, keys: keys.join(",") });
  const res = await apiFetch(getStoreApiUrl(`lens_offers.php?${params.toString()}`), {
    signal,
  });
  if (!res.ok) throw new Error(`lens_offers ${res.status}`);
  return ((await res.json()) as { offers: LensOffer[] }).offers;
}
