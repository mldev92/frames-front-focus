import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { AppointmentModal } from "@/components/AppointmentModal";
import { CatalogBreadcrumbs } from "@/components/CatalogNavigation";
import { LensLineConditions, LensLineDetails, LensLineGuarantee } from "@/components/LensLineInfo";
import { LensAvailabilityBadge, LensLineBrandMark, LensLinePrice } from "@/components/LensLineParts";
import { LensSearchRow } from "@/components/LensSearch";
import { brandDisplayLabel, LensDetailDialog } from "@/components/LensWizard/LensWizard";
import { catalogHref } from "@/data/categories";
import {
  fetchLensLine,
  fetchLensLines,
  type LensLineCard,
  type LensRecommendCard,
} from "@/lib/api/lens-recommend";
import { lensLineDescription } from "@/lib/lens-line-description";
import { cheapestLensOffer, lensDesignLine, lensIndexLabel, visibleLensLineOffers } from "@/lib/lens-line-pages";
import { cachedLensLines, rememberLensLines } from "@/lib/lens-lines-cache";
import { useCart } from "@/lib/store/cart";
import { useCityStore, type CityCode } from "@/lib/store/city";
import { useStorefrontContact } from "@/lib/storefront-content";

const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 py-2.5 text-center text-[13px] transition-colors hover:border-ink";

/**
 * Страница линейки очковых линз (дизайнер 16.12.2026): всё, что раньше было
 * на карточке каталога, — варианты, звонок, заказ звонка, запись к врачу; описание и условия — выше кнопок.
 * Сервер и сборка рисуют данные Санкт-Петербурга; после гидратации цены
 * и варианты берутся для города посетителя.
 */
export function LensLinePage({ initialLine, initialCity }: { initialLine: LensLineCard; initialCity: CityCode }) {
  const storeCity = useCityStore((state) => state.city);
  const cityHydrated = useCityStore((state) => state.hydrated);
  const city: CityCode = cityHydrated ? storeCity : initialCity;
  const [line, setLine] = useState(initialLine);
  // Город, для которого цена «от» уже перечитана в браузере (опубликованный HTML может устареть).
  const [freshCity, setFreshCity] = useState<CityCode | null>(null);
  const [offers, setOffers] = useState<LensRecommendCard[] | null>(null);
  const [offersFailed, setOffersFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [detailOffer, setDetailOffer] = useState<LensRecommendCard | null>(null);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const variantsRef = useRef<HTMLElement>(null);
  const phoneHref = useStorefrontContact(city).phone.href;
  const addLens = useCart((state) => state.addLens);

  // Цена «от» и наличие — свежие и для города посетителя (у Новокузнецка свои цены).
  useEffect(() => {
    if (!cityHydrated || city === freshCity) return;
    const ctl = new AbortController();
    const cached = cachedLensLines(city);
    (cached ? Promise.resolve(cached) : fetchLensLines(ctl.signal, city))
      .then((lines) => {
        if (ctl.signal.aborted) return;
        rememberLensLines(city, lines);
        const next = lines.find(({ id }) => id === line.id);
        if (next) setLine(next);
        setFreshCity(city);
      })
      .catch(() => undefined);
    return () => ctl.abort();
  }, [cityHydrated, city, freshCity, line.id]);

  // Варианты загружаются в браузере, когда известен город посетителя.
  useEffect(() => {
    if (!cityHydrated) return;
    const ctl = new AbortController();
    setOffers(null);
    setOffersFailed(false);
    fetchLensLine(line.id, ctl.signal, city)
      .then((full) => {
        if (!ctl.signal.aborted) setOffers(full.offers ?? []);
      })
      .catch((error: unknown) => {
        if (!ctl.signal.aborted && (error as Error).name !== "AbortError") setOffersFailed(true);
      });
    return () => ctl.abort();
  }, [cityHydrated, city, line.id, reload]);

  const visible = offers ? visibleLensLineOffers(line, offers) : null;
  // До загрузки вариантов (и в опубликованном HTML) — сведения из базы, затем текст владельца.
  const description = lensLineDescription(line, visible);

  const addCheapest = async () => {
    setAdding(true);
    try {
      const list = visible ?? visibleLensLineOffers(line, (await fetchLensLine(line.id, undefined, city)).offers ?? []);
      const first = cheapestLensOffer(list);
      if (first) addLens(first);
      else toast.error("Варианты линз пока недоступны. Позвоните в салон.");
    } catch {
      toast.error("Не удалось загрузить линзы. Попробуйте ещё раз.");
    } finally {
      setAdding(false);
    }
  };

  const brand = brandDisplayLabel(line.supplier);
  const designLine = lensDesignLine(line.designs);

  return (
    <div className="storefront-container py-10">
      <CatalogBreadcrumbs
        city={city}
        items={[{ label: "Линзы для очков", href: catalogHref("linzy-dlya-ochkov", city) }, { label: line.title }]}
      />

      <section className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <div className="flex min-h-36 items-center justify-center rounded-2xl border border-border bg-white p-6 lg:sticky lg:top-24 lg:min-h-96 lg:self-start lg:p-10">
          <LensLineBrandMark card={line} loading="eager" className="max-h-20 w-auto max-w-[60%] object-center lg:max-h-40 lg:max-w-[70%]" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{brand}</span>
            <LensAvailabilityBadge availability={line.availability} />
          </div>
          <h1 className="mt-3 break-words font-serif text-3xl leading-tight lg:text-4xl">{line.title}</h1>
          {designLine && (
            <div className="mt-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">{designLine}</div>
          )}
          <p className="mt-4 min-h-[3lh] text-base leading-relaxed">{description.lead}</p>

          <div className="mt-5 flex items-baseline gap-2.5">
            <span className="font-serif text-5xl leading-none">{lensIndexLabel(line.indexes)}</span>
            <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
              {line.indexes.length > 1 ? "индексы" : "индекс"}
            </span>
          </div>

          <dl className="mt-5 border-t border-border pt-1 text-sm">
            <div className="flex justify-between gap-4 border-b border-border/55 py-2.5">
              <dt className="shrink-0 text-muted-foreground">Типы в линейке</dt>
              <dd className="text-right font-medium">{line.variantLabels.join(", ") || "—"}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-border/55 py-2.5">
              <dt className="text-muted-foreground">Наличие</dt>
              <dd className="text-right font-medium">
                {line.availability === "warehouse" ? "В наличии на складе" : "Под заказ"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Подходящих вариантов</dt>
              <dd className="font-medium">{line.offerCount ?? "—"}</dd>
            </div>
          </dl>

          <div className="mt-5">
            <LensLinePrice card={line} size="page" />
          </div>

          <LensLineConditions line={line} city={city} />

          <div className="mt-6 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={adding}
              onClick={() => void addCheapest()}
              className="col-span-2 min-h-12 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {adding ? "Добавляем…" : "В корзину"}
            </button>
            <button
              type="button"
              onClick={() => variantsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className={`${actionClass} border-foreground font-semibold hover:bg-foreground hover:text-background`}
            >
              Варианты
            </button>
            <a href={phoneHref} className={actionClass}>
              Позвонить
            </a>
            <button
              type="button"
              onClick={() =>
                document.dispatchEvent(
                  new CustomEvent("open-callback", { detail: { subject: `Консультация по линзам ${line.title}` } }),
                )
              }
              className={actionClass}
            >
              Заказать звонок
            </button>
            <button type="button" onClick={() => setAppointmentOpen(true)} className={actionClass}>
              Записаться к врачу
            </button>
          </div>
        </div>
      </section>

      <LensLineDetails description={description} />
      <LensLineGuarantee line={line} />

      <section ref={variantsRef} id="varianty" className="mt-14 scroll-mt-24" aria-labelledby="lens-line-variants">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="lens-line-variants" className="font-serif text-2xl lg:text-3xl">
            Варианты линейки
          </h2>
          {visible && visible.length > 0 && (
            <span className="text-xs text-muted-foreground">Вариантов: {visible.length}</span>
          )}
        </div>
        {!visible && !offersFailed && (
          <div className="flex justify-center rounded-2xl border border-border py-10">
            <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Загружаем варианты" />
          </div>
        )}
        {visible && visible.length > 0 && (
          <ul className="@container divide-y divide-border rounded-2xl border border-border bg-background">
            {visible.map((offer) => (
              <LensSearchRow
                key={offer.id}
                offer={offer}
                phoneHref={phoneHref}
                onShowDetail={setDetailOffer}
                onBook={() => setAppointmentOpen(true)}
              />
            ))}
          </ul>
        )}
        {(offersFailed || (visible && visible.length === 0)) && (
          <div className="rounded-2xl border border-border py-8 text-center text-sm text-muted-foreground">
            <p>Не удалось загрузить варианты.</p>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              className="mt-4 rounded-full border border-border px-5 py-2 hover:border-ink"
            >
              Попробовать снова
            </button>
          </div>
        )}
        <div className="mt-4 text-xs text-muted-foreground">
          Точную цену под ваш рецепт посчитает{" "}
          <Link to="/podbor-linz" className="font-medium text-brand hover:underline">
            подборщик линз →
          </Link>
        </div>
      </section>

      <LensDetailDialog offer={detailOffer} onOpenChange={(open) => !open && setDetailOffer(null)} />
      <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} />
    </div>
  );
}
