import { stellestProductLine } from "./stellest-offer-pages.ts";

/**
 * Скидка на тонированные Stellest условная (владелец, 02.01.2027): Stellest Tint — 90% вместе
 * с прозрачными Stellest (Plano тоже прозрачные), Stellest 2.0 Tint — 50% вместе с прозрачными
 * Stellest 2.0. Сайт только предупреждает: цену не пересчитывает и заявку не задерживает.
 * То же условие в письме салону проверяет api/store/_stellest_tint_note.php.
 */
const STELLEST_LINES = /Stellest( 2\.0)? Airwear( Tint)?/g;

type Generation = "Stellest" | "Stellest 2.0";

/** Какие Stellest названы в тексте: поколение и тонировка. */
function stellestIn(text: string): { generation: Generation; tint: boolean }[] {
  return [...text.matchAll(STELLEST_LINES)].map(([, second, tint]) => ({
    generation: second ? "Stellest 2.0" : "Stellest",
    tint: Boolean(tint),
  }));
}

function tintGeneration(line: string): Generation | undefined {
  return stellestIn(line).find(({ tint }) => tint)?.generation;
}

/** Условие рядом с ценой тонированных Stellest; у остальных линз и без скидки — undefined. */
export function stellestTintCondition(line: string, discountPercent: number | null | undefined): string | undefined {
  const generation = tintGeneration(line);
  if (!generation || !discountPercent) return undefined;
  return `Скидка ${Math.round(discountPercent)}% при покупке прозрачных линз ${generation}`;
}

interface CartContent {
  lines: { slug: string; canonicalPath?: string }[];
  lensSelections: { name: string }[];
  frameLensBundles: { draft: { selection: { chosenOffer?: string } } }[];
}

/**
 * Предупреждение у тонированных Stellest, когда прозрачных того же поколения в корзине нет.
 * Прозрачные ищем везде: среди линз, комплектов с оправой и товаров каталога (карточки СПб).
 */
export function stellestTintWarning(
  line: string,
  discountPercent: number | null | undefined,
  cart: CartContent,
): string | undefined {
  const generation = tintGeneration(line);
  if (!generation || discountPercent === null || discountPercent === 0) return undefined;
  const names = [
    ...cart.lensSelections.map(({ name }) => name),
    ...cart.frameLensBundles.map(({ draft }) => draft.selection.chosenOffer ?? ""),
    ...cart.lines.map((item) => stellestProductLine(item) ?? ""),
  ];
  if (names.some((name) => stellestIn(name).some((lens) => lens.generation === generation && !lens.tint))) {
    return undefined;
  }
  const discount = discountPercent ? `Скидка ${Math.round(discountPercent)}%` : "Скидка";
  return `${discount} на тонированные ${generation} действует при покупке прозрачных линз ${generation}. `
    + "В корзине их нет — стоимость уточнит специалист.";
}
