import { Link } from "@tanstack/react-router";
import { X, Minus, Plus, Trash2 } from "lucide-react";
import { useCart, formatPrice } from "@/lib/store/cart";
import { cartTotals } from "@/lib/cart-totals";
import { PriceSavings } from "@/components/PriceSavings";
import { CartPrescription } from "@/components/CartPrescription";
import { FrameLensBundleSummary } from "@/components/FrameLensBundleSummary";
import { CartAccessorySuggestions } from "./CartAccessorySuggestions";

export function CartDrawer() {
  const { isOpen, close, lines, lensSelections, frameLensBundles, setQty, remove, removeLens, removeFrameLensBundle } = useCart();
  const { subtotal, count } = cartTotals(lines, lensSelections);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-foreground/40" onClick={close}>
      <aside
        className="absolute right-0 top-0 h-full w-full max-w-md bg-background flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-serif text-xl">Корзина · {count + frameLensBundles.length}</h2>
          <button onClick={close} aria-label="Закрыть">
            <X className="h-5 w-5" />
          </button>
        </header>

        {count + frameLensBundles.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="text-muted-foreground mb-4">Корзина пуста</div>
            <Link
              to="/catalog_s/$category" params={{ category: "opravy" }}
              onClick={close}
              className="bg-ink text-primary-foreground px-5 py-2.5 rounded-sm text-sm hover:opacity-90"
            >
              Перейти в каталог
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto divide-y divide-border">
              {lines.map((l) => (
                <div key={l.lineId} className="flex gap-4 p-5">
                  <img
                    src={l.image}
                    alt={l.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 object-cover rounded-sm bg-surface"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-muted-foreground">{l.brand}</div>
                    <div className="font-medium break-words">{l.name}</div>
                    {l.parameters.color && (
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Цвет: {l.parameters.color}
                      </div>
                    )}
                    {l.parameters.purpose && (
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Назначение: {l.parameters.purpose}
                      </div>
                    )}
                    {l.parameters.lensEyeMode && (
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Глаза: {l.parameters.lensEyeMode === "different" ? "разные параметры" : "одинаковые параметры"}
                      </div>
                    )}
                    <CartPrescription line={l} />
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center border border-border rounded-sm">
                        <button
                          className="p-1.5"
                          onClick={() => setQty(l.lineId, l.qty - 1)}
                          aria-label="Меньше"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2 text-sm w-6 text-center">{l.qty}</span>
                        <button
                          className="p-1.5"
                          onClick={() => setQty(l.lineId, l.qty + 1)}
                          aria-label="Больше"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="text-sm font-medium">
                        {formatPrice(l.price * l.qty)}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => remove(l.lineId)}
                    className="text-muted-foreground hover:text-brand"
                    aria-label="Удалить"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {lensSelections.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 p-5">
                  <div>
                    <div className="text-xs text-muted-foreground">{item.brand} · очковые линзы</div>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-xs text-muted-foreground">{item.index && `Индекс ${item.index} · `}{[item.coating, item.treatment].filter(Boolean).join(" · ")} · {item.qty} пара</div>
                    <div className="mt-1 text-sm">{item.pricePerLens === null ? "Цена по запросу" : `Ориентир: ${formatPrice(item.pricePerLens * 2 * item.qty)}`}</div>
                    <PriceSavings oldPrice={item.priceBeforeDiscountPerLens ?? null} price={item.pricePerLens} discountPercent={item.discountPercent ?? null} quantity={2 * item.qty} className="mt-1" />
                  </div>
                  <button type="button" onClick={() => removeLens(item.id)} aria-label="Удалить линзы" className="text-muted-foreground hover:text-brand"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              {frameLensBundles.map((bundle) => (
                <div key={bundle.id} className="flex items-start justify-between gap-3 p-5">
                  <FrameLensBundleSummary bundle={bundle} />
                  <button type="button" onClick={() => removeFrameLensBundle(bundle.id)} aria-label="Удалить комплект" className="text-muted-foreground hover:text-brand">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <CartAccessorySuggestions />
            </div>
            <footer className="border-t border-border p-5 space-y-3">
              {lines.length > 0 && <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Итого</span>
                <span className="font-medium">{formatPrice(subtotal)}</span>
              </div>}
              {lensSelections.length > 0 && <p className="text-xs text-muted-foreground">Очковые линзы оформляются через заявку: специалист проверит рецепт и подтвердит цену.</p>}
              {lines.length > 0 && <Link
                to="/checkout"
                onClick={close}
                className="block text-center bg-ink text-primary-foreground py-3 rounded-sm hover:opacity-90"
              >
                Оформить заказ
              </Link>}
              <Link
                to="/basket"
                hash={frameLensBundles.length > 0 ? "frame-lens-bundles" : undefined}
                onClick={close}
                className={frameLensBundles.length > 0 && lines.length === 0
                  ? "block rounded-sm bg-ink py-3 text-center text-primary-foreground hover:opacity-90"
                  : "block text-center text-sm text-muted-foreground hover:text-foreground"}
              >
                {frameLensBundles.length > 0 ? "Перейти к заявке на комплект" : lensSelections.length > 0 ? "Оформить подбор линз" : "Перейти в корзину"}
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
