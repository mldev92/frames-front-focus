import { productOfferLabel } from "@/data/promotions";
import type { CityCode } from "@/lib/store/city";
import { cn } from "@/lib/utils";

/** Плашка «Акция» / «Выгодное предложение» (аудит № 56). Один вид во всех местах; без предложения не выводится. */
export function PromoBadge({ product, city, className }: {
  product: { slug: string; name: string };
  city: CityCode;
  className?: string;
}) {
  const label = productOfferLabel(product, city);
  if (!label) return null;
  return (
    <span className={cn("inline-block w-fit rounded-md bg-brand px-3 py-1.5 text-sm font-semibold leading-tight text-brand-foreground", className)}>
      {label}
    </span>
  );
}
