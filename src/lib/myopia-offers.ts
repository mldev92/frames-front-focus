import type { LensRecommendCard } from "@/lib/api/lens-recommend";
import type { ContactMyopiaModel, SpectacleMyopiaModel } from "@/lib/myopia-lenses";

/**
 * Карточки товаров на страницах брендов для контроля миопии. В базе у одной модели до 26 вариантов
 * (индекс × покрытие × исполнение), поэтому карточка — это модель с покрытием, а у Myopilux Plus —
 * материал линзы; остальное выбирают кнопками внутри карточки.
 */
export type LensOffer = Pick<
  LensRecommendCard,
  "id" | "line" | "index" | "coating" | "treatment" | "availability" | "priceRub"
>;

export type OfferOptionKey = "index" | "coating" | "treatment" | "supply";

export const OFFER_OPTION_LABELS: Record<OfferOptionKey, string> = {
  index: "Индекс",
  coating: "Покрытие",
  treatment: "Исполнение",
  supply: "Изготовление",
};

export const STOCK_SUPPLY = "Складская";
const RX_SUPPLY = "Рецептурная";
const optionKeys = Object.keys(OFFER_OPTION_LABELS) as OfferOptionKey[];

export interface LensOfferGroup<T extends LensOffer = LensOffer> {
  id: string;
  title: string;
  /** Модель без индекса и покрытия: «ZEISS MyoCare S», «MiYOSMART iQ». */
  model: string;
  offers: T[];
  /** Только параметры, в которых есть выбор. */
  options: { key: OfferOptionKey; values: string[] }[];
}

const price = (offer: LensOffer) => offer.priceRub ?? Infinity;

function modelName(line: string): string {
  const miyosmart = line.match(/MiYOSMART(?: iQTF| iQ)?/u);
  return miyosmart ? miyosmart[0] : line.replace(/\s+1\.\d+$/u, "");
}

export function offerOption(offer: LensOffer, key: OfferOptionKey): string {
  switch (key) {
    case "index":
      return offer.index === null ? "" : String(offer.index);
    case "coating":
      // «Full Control (недоступно для поляризационных линз Sunbird)» — то же покрытие.
      return offer.coating.replace(/\s*\(.*\)\s*$/u, "");
    case "treatment":
      return offer.treatment;
    case "supply":
      return offer.availability === "warehouse" || /склад/iu.test(offer.line)
        ? STOCK_SUPPLY
        : RX_SUPPLY;
  }
}

/** Название Chameleon ничего не говорит покупателю: в базе это «фотохромные Chameleon». */
export function treatmentLabel(treatment: string): string {
  return treatment === "Chameleon" ? "Фотохромные Chameleon" : treatment;
}

export function groupMyopiaOffers<T extends LensOffer>(
  model: Pick<SpectacleMyopiaModel, "slug" | "brand" | "name">,
  offers: readonly T[],
): LensOfferGroup<T>[] {
  const byMaterial = model.slug === "myopilux-plus";
  const groups = new Map<string, LensOfferGroup<T>>();
  const matching = offers
    .filter(({ line }) => line.toLowerCase().includes(model.name.toLowerCase()))
    .sort((a, b) => price(a) - price(b));

  for (const offer of matching) {
    const name = modelName(offer.line);
    const coating = offerOption(offer, "coating");
    const id = byMaterial ? name : `${name}|${coating}`;
    const group = groups.get(id);
    if (group) {
      group.offers.push(offer);
      continue;
    }
    const branded = name.toLowerCase().includes(model.brand.toLowerCase())
      ? name
      : `${model.brand} ${name}`;
    groups.set(id, {
      id,
      model: name,
      title: byMaterial || coating === name ? branded : `${branded} ${coating}`,
      offers: [offer],
      options: [],
    });
  }

  const models = [...new Set([...groups.values()].map((group) => group.model))];
  return [...groups.values()]
    .map((group) => ({
      ...group,
      options: optionKeys
        .map((key) => ({
          key,
          values: [...new Set(group.offers.map((offer) => offerOption(offer, key)))]
            .filter(Boolean)
            .sort((a, b) => (key === "index" ? Number(a) - Number(b) : 0)),
        }))
        .filter(({ values }) => values.length > 1),
    }))
    .sort(
      (a, b) =>
        models.indexOf(a.model) - models.indexOf(b.model) || price(a.offers[0]) - price(b.offers[0]),
    );
}

/**
 * Не каждое сочетание есть в продаже: берём вариант с нажатым значением, который меньше всего
 * отличается от текущего, а при равенстве — самый дешёвый (offers отсортированы по цене).
 */
export function pickOffer<T extends LensOffer>(
  offers: readonly T[],
  current: T,
  key: OfferOptionKey,
  value: string,
): T {
  let best = current;
  let bestScore = -1;
  for (const offer of offers) {
    if (offerOption(offer, key) !== value) continue;
    const score = optionKeys.filter(
      (other) => other !== key && offerOption(offer, other) === offerOption(current, other),
    ).length;
    if (score > bestScore) {
      best = offer;
      bestScore = score;
    }
  }
  return best;
}

/** Все упаковки модели: «misight_1_day_30sht_», «misight_1_day_90sht_8359»… */
export function contactModelProducts<T extends { slug: string; price: number }>(
  model: Pick<ContactMyopiaModel, "catalogSlug">,
  products: readonly T[],
): T[] {
  const prefix = model.catalogSlug.replace(/\d+sht.*$/u, "");
  return products
    .filter(({ slug }) => slug.startsWith(prefix))
    .sort((a, b) => a.price - b.price);
}

export function lowestPrice(prices: readonly (number | null)[]): number | undefined {
  const valid = prices.filter((value): value is number => value !== null && value > 0);
  return valid.length ? Math.min(...valid) : undefined;
}
