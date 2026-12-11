// Цена линзы в сохранённой корзине могла устареть. Запроса «предложение по id» у
// API нет, поэтому ищем его по названию и берём только строку с тем же id. Id
// считается и по цене, так что после её изменения предложение не находится:
// такая цена остаётся неподтверждённой, а не подбирается по похожей позиции.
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

// Предохранитель от бесконечного листания: по 100 строк на странице это 1000 предложений.
const MAX_PAGES = 10;

async function findOffer(item: LensCartSelection, search: LensSearchPage) {
  // Сервер отклоняет запрос длиннее 120 символов.
  const query = item.name.slice(0, 120);
  let offset = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { matches, total } = await search(query, offset);
    const offer = matches.find((match) => match.id === item.id);
    if (offer) return offer;
    offset += matches.length;
    if (!matches.length || offset >= total) break;
  }
  return null;
}

export async function findLensOffers(
  items: LensCartSelection[],
  search: LensSearchPage,
): Promise<LensPriceResult[]> {
  const results: LensPriceResult[] = [];
  // Последовательно: длинная сохранённая корзина не создаёт всплеск запросов.
  for (const item of items) {
    results.push({ id: item.id, offer: await findOffer(item, search).catch(() => null) });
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
