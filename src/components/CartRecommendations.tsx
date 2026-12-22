import { useEffect, useState } from "react";
import { Package, Plus } from "lucide-react";
import { PromoBadge } from "@/components/PromoBadge";
import { productCardHref } from "@/data/categories";
import type { Product } from "@/data/types";
import { getProducts } from "@/lib/api/bitrix";
import { getCartRecommendations } from "@/lib/api/cart-recommendations";
import { cartRecommendationQuery, visibleRecommendations, wantsContactLenses } from "@/lib/cart-recommendations";
import { canBuySimpleProduct } from "@/lib/catalog-purchase";
import { hasProductPrice } from "@/lib/product-price";
import { formatPrice, useCart } from "@/lib/store/cart";
import { useCityStore, type CityCode } from "@/lib/store/city";

interface Result { city: CityCode; items: Product[]; lenses: Product[] }

function Photo({ product, className }: { product: Product; className: string }) {
  return product.images[0] ? (
    <img src={product.images[0]} alt="" loading="lazy" referrerPolicy="no-referrer" className={`${className} bg-white object-contain`} />
  ) : (
    <span className={`${className} flex items-center justify-center bg-white text-muted-foreground`}>
      <Package aria-hidden="true" className="h-6 w-6" />
    </span>
  );
}

/** Блок «Дополните заказ»: строится по составу корзины, поэтому не пропадает после закрытия и перезагрузки. */
export function CartRecommendations({ variant }: { variant: "drawer" | "page" }) {
  const { lines, lensSelections, frameLensBundles, add } = useCart();
  const city = useCityStore((state) => state.city);
  const query = cartRecommendationQuery({ lines, lensSelections, frameLensBundles }, city);
  // Строка, а не объект: изменение количества не должно повторять запрос.
  const key = query ? JSON.stringify({ city, ...query }) : null;
  const [result, setResult] = useState<Result>();

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const asked = JSON.parse(key) as { city: CityCode; categories: string[]; ids: number[] };
    void Promise.all([
      getCartRecommendations(asked.city, asked, controller.signal).catch(() => []),
      wantsContactLenses(asked.categories)
        ? getProducts("kontaktnye-linzy", { city: asked.city, limit: 3 }).catch(() => [])
        : [],
    ]).then(([items, lenses]) => {
      if (!controller.signal.aborted) setResult({ city: asked.city, items, lenses });
    });
    return () => controller.abort();
  }, [key]);

  // Пока идёт новый запрос, показываем прежний ответ: блок не мигает после «Добавить».
  if (!query || !result || result.city !== city) return null;
  const items = visibleRecommendations(
    result.items.filter((item) => item.category === "aksessuary" && canBuySimpleProduct(item)), lines, city,
  );
  const lenses = wantsContactLenses(query.categories)
    ? visibleRecommendations(result.lenses.filter((item) => hasProductPrice(item.price)), lines, city, 3)
    : [];
  if (items.length === 0 && lenses.length === 0) return null;

  const drawer = variant === "drawer";
  const titleId = `cart-recommendations-${variant}`;
  return (
    <section aria-labelledby={titleId} className={drawer ? "bg-surface py-5" : "mt-10 rounded-2xl bg-surface py-6 sm:py-8"}>
      <h2 id={titleId} className={`font-serif ${drawer ? "px-5 text-xl" : "px-4 text-2xl sm:px-6"}`}>Дополните заказ</h2>

      {items.length > 0 && (
        <ul className={drawer
          ? "mt-3 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:thin]"
          : "mt-4 grid grid-cols-2 gap-3 px-4 sm:grid-cols-3 sm:px-6 lg:grid-cols-4"}
        >
          {items.map((product) => (
            <li key={product.id} className={`flex flex-col rounded-xl border border-border bg-background p-3 ${drawer ? "w-36 shrink-0 snap-start" : "min-w-0"}`}>
              <a href={productCardHref(product, city)} className="block hover:text-brand">
                <Photo product={product} className={`w-full rounded-lg ${drawer ? "aspect-square" : "aspect-[4/3]"}`} />
                <span className="mt-2 line-clamp-2 min-h-10 break-words text-sm leading-5">{product.name}</span>
              </a>
              <span className="mt-1 text-sm font-semibold">{formatPrice(product.price)}</span>
              <button
                type="button"
                aria-label={`Добавить «${product.name}»`}
                onClick={() => add(product, { city, color: product.colors?.[0]?.name, ensureInCart: true, openDrawer: drawer })}
                className="mt-2 flex min-h-11 items-center justify-center gap-1 rounded-full border border-brand text-sm font-medium text-brand hover:bg-brand hover:text-brand-foreground"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Добавить
              </button>
            </li>
          ))}
        </ul>
      )}

      {lenses.length > 0 && (
        <div className={drawer ? "mt-4 px-5" : "mt-6 px-4 sm:px-6"}>
          <h3 className="font-serif text-lg">Контактные линзы</h3>
          <ul className={drawer ? "mt-2 space-y-2" : "mt-3 grid gap-3 md:grid-cols-3"}>
            {lenses.map((product) => (
              <li key={product.id} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
                <Photo product={product} className="h-16 w-16 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-words text-sm leading-5">{product.name}</p>
                  <PromoBadge product={product} city={city} className="mt-1 block" />
                  <p className="mt-1 text-sm font-semibold">{formatPrice(product.price)}</p>
                </div>
                <a
                  href={productCardHref(product, city)}
                  aria-label={`Выбрать параметры: ${product.name}`}
                  className="flex min-h-11 shrink-0 items-center rounded-full border border-border px-4 text-sm font-medium hover:border-brand hover:text-brand"
                >
                  Выбрать
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
