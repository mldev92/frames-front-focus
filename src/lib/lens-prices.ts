// Цена линзы в сохранённой корзине могла устареть. Строку с key (не зависит от
// цены) проверяет lens_offers.php. Без key ищем предложение по названию и берём
// только строку с тем же id: id считается и по цене, поэтому после её изменения
// такая строка остаётся неподтверждённой, а не подбирается по похожей позиции.
import type { LensRecommendCard } from "@/lib/api/lens-recommend";
import type { LensCartSelection } from "@/lib/store/cart";
import type { CityCode } from "@/lib/store/city";

export interface LensPriceCheck {
  city: CityCode;
  found: boolean;
}

export interface LensPriceResult {
  id: string;
  offer: LensRecommendCard | null;
}

export type LensPriceStatus = "checking" | "confirmed" | "unconfirmed";

type LensSearchPage = (query: string, offset: number) => Promise<{
  matches: LensRecommendCard[];
  total: number;
}>;

// Столько ключей принимает lens_offers.php за один запрос.
const MAX_KEYS = 50;
// Предохранитель от бесконечного листания: по 100 строк на странице это 1000 предложений.
const MAX_PAGES = 10;

// Id действующего предложения строки меняется с ценой, а id самой строки — нет.
function matchOffer(item: LensCartSelection, offers: LensRecommendCard[]) {
  return offers.find((offer) => offer.id === (item.offerId ?? item.id))
    ?? offers.find((offer) => offer.id === item.id);
}

async function findOffer(item: LensCartSelection, search: LensSearchPage) {
  // Сервер отклоняет запрос длиннее 120 символов.
  const query = item.name.slice(0, 120);
  let offset = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { matches, total } = await search(query, offset);
    const offer = matchOffer(item, matches);
    if (offer) return offer;
    offset += matches.length;
    if (!matches.length || offset >= total) break;
  }
  return null;
}

// Ключа нет в ответной карте, только если запрос не прошёл.
async function offersByKey(
  items: LensCartSelection[],
  byKey: (keys: string[]) => Promise<LensRecommendCard[]>,
) {
  const keys = [...new Set(items.flatMap((item) => item.key ? [item.key] : []))];
  const found = new Map<string, LensRecommendCard[]>();
  for (let start = 0; start < keys.length; start += MAX_KEYS) {
    const batch = keys.slice(start, start + MAX_KEYS);
    try {
      const offers = await byKey(batch);
      for (const key of batch) found.set(key, offers.filter((offer) => offer.key === key));
    } catch { /* эти строки проверит поиск по названию */ }
  }
  return found;
}

// Под одним ключом бывают разные цены (полосы диоптрий): какая из них у
// покупателя, неизвестно, поэтому без совпадения по id цену не выбираем.
function pickByKey(item: LensCartSelection, offers: LensRecommendCard[]) {
  return matchOffer(item, offers)
    ?? (new Set(offers.map((offer) => offer.priceRub)).size === 1 ? offers[0] : null);
}

export async function findLensOffers(
  items: LensCartSelection[],
  search: LensSearchPage,
  byKey: (keys: string[]) => Promise<LensRecommendCard[]>,
): Promise<LensPriceResult[]> {
  const keyed = await offersByKey(items, byKey);
  const results: LensPriceResult[] = [];
  // Последовательно: длинная сохранённая корзина не создаёт всплеск запросов.
  for (const item of items) {
    const offers = item.key ? keyed.get(item.key) : undefined;
    results.push({
      id: item.id,
      offer: offers ? pickByKey(item, offers) : await findOffer(item, search).catch(() => null),
    });
  }
  return results;
}

export function lensPriceStatus(check: LensPriceCheck | undefined, city: CityCode): LensPriceStatus {
  if (check?.city !== city) return "checking";
  return check.found ? "confirmed" : "unconfirmed";
}

export function withPriceStatus(
  items: LensCartSelection[],
  checks: Record<string, LensPriceCheck>,
  city: CityCode,
): LensCartSelection[] {
  return items.map((item) => ({ ...item, priceStatus: lensPriceStatus(checks[item.id], city) }));
}
