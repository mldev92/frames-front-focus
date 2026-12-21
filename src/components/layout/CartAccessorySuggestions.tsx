import { useEffect, useState } from "react";
import type { Product } from "@/data/types";
import { getAssociatedAccessories } from "@/lib/api/bitrix";
import { accessorySuggestionsTitle } from "@/lib/accessory-suggestions";
import { canBuySimpleProduct } from "@/lib/catalog-purchase";
import { formatPrice, useCart } from "@/lib/store/cart";

export function CartAccessorySuggestions() {
  const { accessorySource, lines, add, dismissAccessories } = useCart();
  const [result, setResult] = useState<{ source: NonNullable<typeof accessorySource>; products: Product[] }>();
  const source = lines.some((line) => line.lineId === accessorySource?.lineId)
    ? accessorySource
    : null;

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    void getAssociatedAccessories({ city: source.city, slug: source.slug, section: source.section }, controller.signal)
      .then((products) => {
        if (!controller.signal.aborted) setResult({ source, products });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [source]);

  if (!source || result?.source !== source) return null;
  const products = result.products.filter((product) =>
    product.category === "aksessuary" && canBuySimpleProduct(product)
    && !lines.some((line) => line.productId === product.id && line.catalogNamespace === (source.city === "nvk" ? "catalog_n" : "catalog_s")),
  );
  if (products.length === 0) return null;

  return (
    <section aria-labelledby="cart-accessories-title" className="bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="cart-accessories-title" className="font-serif text-lg">{accessorySuggestionsTitle(source.category)}</h3>
        <button type="button" onClick={dismissAccessories} className="min-h-11 px-2 text-sm text-brand underline">
          Пропустить
        </button>
      </div>
      <ul className="mt-2 space-y-3">
        {products.map((product) => (
          <li key={product.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{product.name}</p>
              <p className="text-sm text-muted-foreground">{formatPrice(product.price)}</p>
            </div>
            <button
              type="button"
              aria-label={`Добавить аксессуар «${product.name}»`}
              onClick={() => add(product, { city: source.city, color: product.colors?.[0]?.name, ensureInCart: true, keepAccessories: true })}
              className="min-h-11 rounded-full border border-brand px-3 text-sm font-medium text-brand hover:bg-brand hover:text-brand-foreground"
            >
              Добавить
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
