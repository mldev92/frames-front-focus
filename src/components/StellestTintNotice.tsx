import { stellestTintCondition, stellestTintWarning } from "@/lib/stellest-tint";
import { useCart } from "@/lib/store/cart";

/** Условие скидки под ценой тонированных Stellest; у остальных линз ничего не выводит. */
export function StellestTintCondition({
  line,
  discountPercent,
}: {
  line: string;
  discountPercent: number | null | undefined;
}) {
  const condition = stellestTintCondition(line, discountPercent);
  return condition ? <p className="mt-2 text-sm font-medium text-brand">{condition}</p> : null;
}

/** Предупреждение в корзине: тонированные Stellest без прозрачных. Заказ не блокирует. */
export function StellestTintWarning({
  line,
  discountPercent,
}: {
  line: string;
  /** undefined — процент неизвестен (комплект с оправой), null — скидки нет. */
  discountPercent?: number | null;
}) {
  const lines = useCart((state) => state.lines);
  const lensSelections = useCart((state) => state.lensSelections);
  const frameLensBundles = useCart((state) => state.frameLensBundles);
  const warning = stellestTintWarning(line, discountPercent, { lines, lensSelections, frameLensBundles });
  return warning ? <p role="note" className="mt-2 max-w-prose text-xs font-medium text-amber-700">{warning}</p> : null;
}
