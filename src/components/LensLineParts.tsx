import type { LensLineCard } from "@/lib/api/lens-recommend";
import { lensLineBrandMark } from "@/lib/lens-line-brand";
import { PriceSavings } from "@/components/PriceSavings";
import { formatPrice } from "@/lib/store/cart";
import { cn } from "@/lib/utils";

export function LensLineBrandMark({
  card,
  className,
  loading = "lazy",
}: {
  card: Pick<LensLineCard, "title" | "supplier">;
  className?: string;
  loading?: "lazy" | "eager";
}) {
  const mark = lensLineBrandMark(card);
  return (
    <img
      src={mark.src}
      alt={mark.alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      className={cn("object-contain object-left", className)}
    />
  );
}

export function LensAvailabilityBadge({ availability }: { availability: LensLineCard["availability"] }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.1em]",
        availability === "warehouse" ? "bg-emerald-50 text-emerald-700" : "bg-surface text-muted-foreground",
      )}
    >
      {availability === "warehouse" ? "В наличии" : "Под заказ"}
    </span>
  );
}

/** «от … за пару»: цены в базе — за одну линзу, на сайте — за пару. */
export function LensLinePrice({
  card,
  size = "card",
}: {
  card: Pick<LensLineCard, "fromPriceRub" | "fromPriceBeforeDiscountRub" | "fromDiscountPercent">;
  size?: "card" | "page";
}) {
  if (card.fromPriceRub === null) return <div className="text-sm text-muted-foreground">цена по запросу</div>;
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">от</div>
      {card.fromPriceBeforeDiscountRub !== null && (
        <div className={cn("text-muted-foreground line-through", size === "page" ? "text-sm" : "text-xs")}>
          {formatPrice(card.fromPriceBeforeDiscountRub * 2)}
        </div>
      )}
      <div
        className={cn(
          "font-serif leading-tight",
          size === "page" ? "text-[32px]" : "text-[22px]",
          card.fromPriceBeforeDiscountRub !== null && "text-brand",
        )}
      >
        {formatPrice(card.fromPriceRub * 2)}{" "}
        <span className="font-sans text-xs font-normal text-muted-foreground">за пару</span>
      </div>
      <PriceSavings
        oldPrice={card.fromPriceBeforeDiscountRub}
        price={card.fromPriceRub}
        discountPercent={card.fromDiscountPercent}
        quantity={2}
        className="mt-1"
      />
    </div>
  );
}
