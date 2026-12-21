/** Что спросить у сервера и что показать в блоке «Дополните заказ». Подбор делает сервер. */
type City = "spb" | "nvk";
interface CartLineRef { productId: number; category: string; catalogNamespace: "catalog_s" | "catalog_n" }
interface CartRef { lines: CartLineRef[]; lensSelections: unknown[]; frameLensBundles: unknown[] }

export interface CartRecommendationQuery { categories: string[]; ids: number[] }

const EYEWEAR = ["opravy", "solntsezashchitnye"];
const KNOWN = [...EYEWEAR, "kontaktnye-linzy", "linzy-dlya-ochkov", "aksessuary"];

function cityLines<T extends CartLineRef>(lines: T[], city: City): T[] {
  return lines.filter((line) => line.catalogNamespace === (city === "nvk" ? "catalog_n" : "catalog_s"));
}

/** Состав корзины города; количество на ответ не влияет. null — спрашивать нечего. */
export function cartRecommendationQuery(cart: CartRef, city: City): CartRecommendationQuery | null {
  const lines = cityLines(cart.lines, city);
  const categories = new Set(lines.map((line) => line.category).filter((category) => KNOWN.includes(category)));
  if (cart.lensSelections.length > 0) categories.add("linzy-dlya-ochkov");
  if (cart.frameLensBundles.length > 0) categories.add("opravy");
  if (categories.size === 0) return null;
  return {
    categories: [...categories].sort(),
    ids: [...new Set(lines.map((line) => line.productId))].sort((a, b) => a - b),
  };
}

export function visibleRecommendations<T extends { id?: number | string }>(
  items: T[], lines: CartLineRef[], city: City, limit = 8,
): T[] {
  const taken = new Set(cityLines(lines, city).map((line) => line.productId));
  return items.filter((item) => !taken.has(Number(item.id))).slice(0, limit);
}

export function wantsContactLenses(categories: string[]): boolean {
  return !categories.includes("kontaktnye-linzy") && categories.some((category) => EYEWEAR.includes(category));
}
