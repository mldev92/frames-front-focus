import { CartPrescription } from "@/components/CartPrescription";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart, formatPrice } from "@/lib/store/cart";
import { cartTotals } from "@/lib/cart-totals";
import { lensCartDraft } from "@/lib/lens-cart";
import { LensRequestForm } from "@/components/LensWizard/LensRequestForm";
import { useState } from "react";
import { PriceSavings } from "@/components/PriceSavings";
import { FrameLensBundleSummary } from "@/components/FrameLensBundleSummary";

export const Route = createFileRoute("/basket")({
  head: () => ({
    meta: [
      { title: "Корзина · ОПТИКА 100%" },
      { name: "description", content: "Ваши товары перед оформлением заказа." },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { lines, lensSelections, frameLensBundles, setQty, remove, removeLens, clear, consumeLens, removeFrameLensBundle } = useCart();
  const [lensSubmitted, setLensSubmitted] = useState(false);
  const [activeBundleId, setActiveBundleId] = useState<string>();
  const [submittedBundleRequest, setSubmittedBundleRequest] = useState<string>();
  const { subtotal, count } = cartTotals(lines, lensSelections);

  if (count + frameLensBundles.length === 0 && !lensSubmitted && !submittedBundleRequest) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="font-serif text-4xl">Корзина пуста</h1>
        <p className="mt-3 text-muted-foreground">
          Загляните в каталог — у нас много новинок.
        </p>
        <Link
          to="/catalog_s/$category" params={{ category: "opravy" }}
          className="mt-8 inline-block bg-ink text-primary-foreground px-6 py-3 rounded-sm hover:opacity-90"
        >
          В каталог
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 lg:px-8 py-10">
      <h1 className="font-serif text-4xl mb-8">Корзина · {count + frameLensBundles.length}</h1>
      {lines.length > 0 && <div className="grid lg:grid-cols-[1fr_360px] gap-12">
        <div className="divide-y divide-border border-y border-border">
          {lines.map((l) => (
            <div key={l.lineId} className="flex gap-3 py-6 sm:gap-5">
              <img
                src={l.image}
                alt={l.name}
                referrerPolicy="no-referrer"
                className="h-20 w-20 shrink-0 object-cover bg-surface rounded-sm sm:h-28 sm:w-28"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted-foreground">{l.brand}</div>
                <a href={l.canonicalPath} className="font-medium hover:text-brand">
                  {l.name}
                </a>
                {l.parameters.color && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Цвет: {l.parameters.color}
                  </div>
                )}
                {l.parameters.purpose && (
                  <div className="text-xs text-muted-foreground mt-1">
                    Назначение: {l.parameters.purpose}
                  </div>
                )}
                <CartPrescription line={l} />
                <div className="mt-3 flex items-center border border-border rounded-sm w-fit">
                  <button
                    onClick={() => setQty(l.lineId, l.qty - 1)}
                    className="p-2"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="px-3 text-sm">{l.qty}</span>
                  <button
                    onClick={() => setQty(l.lineId, l.qty + 1)}
                    className="p-2"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="flex flex-col items-end justify-between">
                <button
                  onClick={() => remove(l.lineId)}
                  className="text-muted-foreground hover:text-brand"
                  aria-label="Удалить"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <div className="font-medium">{formatPrice(l.price * l.qty)}</div>
              </div>
            </div>
          ))}
          <button
            onClick={clear}
            className="text-sm text-muted-foreground hover:text-brand py-4"
          >
            Очистить корзину
          </button>
        </div>

        <aside className="bg-surface p-6 rounded-sm h-fit sticky top-24">
          <h2 className="font-serif text-xl mb-5">Итого</h2>
          <div className="space-y-2 text-sm pb-4 border-b border-border">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Товары · {lines.reduce((sum, line) => sum + line.qty, 0)}</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Доставка</span>
              <span className="text-muted-foreground">Рассчитывается при оформлении</span>
            </div>
          </div>
          <div className="flex justify-between items-baseline pt-4 mb-6">
            <span>Товары без доставки</span>
            <span className="font-serif text-2xl">{formatPrice(subtotal)}</span>
          </div>
          <Link
            to="/checkout"
            className="block text-center bg-ink text-primary-foreground py-3 rounded-sm hover:opacity-90"
          >
            Перейти к оформлению
          </Link>
        </aside>
      </div>}
      {(frameLensBundles.length > 0 || submittedBundleRequest) && (
        <section id="frame-lens-bundles" className="mt-10 scroll-mt-24 border-t border-border pt-8">
          <h2 className="font-serif text-2xl">Комплекты с подобранными линзами</h2>
          {submittedBundleRequest && (
            <p role="status" className="mt-3 text-sm">Заявка на комплект сохранена. Номер: {submittedBundleRequest}</p>
          )}
          {frameLensBundles.map((bundle) => (
            <div key={bundle.id} className="mt-4 rounded-xl border border-border p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <FrameLensBundleSummary bundle={bundle} />
                <button type="button" onClick={() => removeFrameLensBundle(bundle.id)} aria-label="Удалить комплект" className="p-2 text-muted-foreground hover:text-brand">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {activeBundleId === bundle.id ? (
                <LensRequestForm
                  id="frame-lens-request"
                  draft={bundle.draft}
                  onSent={(requestId) => {
                    setSubmittedBundleRequest(requestId);
                    removeFrameLensBundle(bundle.id);
                    setActiveBundleId(undefined);
                  }}
                />
              ) : (
                <button type="button" onClick={() => setActiveBundleId(bundle.id)} className="mt-3 min-h-11 rounded-full border border-brand px-4 text-sm font-medium text-brand">
                  Оформить заявку на комплект
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {(lensSelections.length > 0 || lensSubmitted) && (
        <section className="mt-10 border-t border-border pt-8">
          <h2 className="font-serif text-2xl">Очковые линзы · {lensSelections.length}</h2>
          <p className="mt-2 text-sm text-muted-foreground">Подбор линз — отдельная заявка специалисту. Товары выше оформляются отдельным заказом. Специалист проверит рецепт, совместимость и окончательную стоимость линз.</p>
          <div className="mt-5 divide-y divide-border border-y border-border">
            {lensSelections.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 py-4">
                <div><div className="text-sm font-medium">{item.brand} {item.name}</div>
                  <div className="text-xs text-muted-foreground">{item.index && `Индекс ${item.index} · `}{[item.coating, item.treatment].filter(Boolean).join(" · ")} · {item.qty} пара</div>
                  <div className="mt-1 text-sm">{item.pricePerLens === null ? "Цена по запросу" : `Ориентир: ${formatPrice(item.pricePerLens * 2 * item.qty)}`}</div>
                  <PriceSavings oldPrice={item.priceBeforeDiscountPerLens ?? null} price={item.pricePerLens} discountPercent={item.discountPercent ?? null} quantity={2 * item.qty} className="mt-1" />
                </div>
                <button type="button" onClick={() => removeLens(item.id)} aria-label="Удалить линзы" className="text-muted-foreground hover:text-brand"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          <LensRequestForm draft={lensCartDraft(lensSelections)} onSent={() => { setLensSubmitted(true); consumeLens(lensSelections); }} />
        </section>
      )}
    </div>
  );
}
