import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Info, LoaderCircle, Search } from "lucide-react";
import {
  fetchLensLines,
  fetchLensSearch,
  type LensLineCard,
  type LensRecommendCard,
  type LensSearchResponse,
} from "@/lib/api/lens-recommend";
import {
  availabilityBadge,
  brandDisplayLabel,
  LensDetailDialog,
  offerProductName,
  offerSpecs,
} from "@/components/LensWizard/LensWizard";
import { formatPrice, useCart } from "@/lib/store/cart";
import { useStorefrontContact } from "@/lib/storefront-content";
import { AppointmentModal } from "@/components/AppointmentModal";
import { PriceSavings } from "@/components/PriceSavings";
import { useCityStore } from "@/lib/store/city";
import { cachedLensLines, rememberLensLines } from "@/lib/lens-lines-cache";
import { isStellestPlano, lensOfferPagePath, parseLensVariantPath, STELLEST_PLANO_PATH } from "@/lib/lens-variant-pages";
import { stellestProductPath } from "@/lib/stellest-offer-pages";
import { cn } from "@/lib/utils";

/**
 * «Поиск по названию» on the lens catalogue page (owner ask, 2026-10-01): the
 * manual cards below cover a fraction of the assortment, so this searches the
 * selector's FULL base through lens_search.php and renders the same offer
 * rows the wizard's «Посмотреть все варианты» list shows. Independent of the
 * catalog listing's own filters on purpose — those filter the hand-made
 * cards, this looks up the base.
 */

const PAGE = 20;
const MIN_QUERY = 2;

export function LensSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);
  const [result, setResult] = useState<LensSearchResponse | null>(null);
  const [rows, setRows] = useState<LensRecommendCard[]>([]);
  const [detailOffer, setDetailOffer] = useState<LensRecommendCard | null>(null);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const q = query.trim();
  const city = useCityStore((state) => state.city);
  const phoneHref = useStorefrontContact(city).phone.href;

  useEffect(() => {
    abortRef.current?.abort();
    setError(false);
    if (q.length < MIN_QUERY) {
      setResult(null);
      setRows([]);
      setLoading(false);
      return;
    }
    const ctl = new AbortController();
    abortRef.current = ctl;
    setLoading(true);
    const t = setTimeout(() => {
      fetchLensSearch(q, { limit: PAGE }, ctl.signal)
        .then((res) => {
          setResult(res);
          setRows(res.matches);
          setLoading(false);
        })
        .catch((e: unknown) => {
          if ((e as Error).name === "AbortError") return;
          setError(true);
          setLoading(false);
        });
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, city]);

  const loadMore = () => {
    if (!result) return;
    setMore(true);
    fetchLensSearch(q, { limit: PAGE, offset: rows.length })
      .then((res) => {
        setRows((prev) => [...prev, ...res.matches]);
        setMore(false);
      })
      .catch(() => setMore(false));
  };

  const open = q.length >= MIN_QUERY;

  // Страницы вариантов (дизайнер, правка 10): какая строка поиска ведёт на свою страницу,
  // видно по списку линеек города — в нём те же id вариантов, что и в ответе поиска.
  const [lines, setLines] = useState<{ city: string; cards: LensLineCard[] } | null>(null);
  const hasRows = rows.length > 0;
  useEffect(() => {
    if (!hasRows || lines?.city === city) return;
    const ctl = new AbortController();
    const cached = cachedLensLines(city);
    (cached ? Promise.resolve(cached) : fetchLensLines(ctl.signal, city))
      .then((cards) => {
        if (ctl.signal.aborted) return;
        rememberLensLines(city, cards);
        setLines({ city, cards });
      })
      .catch(() => undefined);
    return () => ctl.abort();
  }, [hasRows, city, lines?.city]);
  const pagePath = (offer: LensRecommendCard) => {
    if (isStellestPlano(offer)) return STELLEST_PLANO_PATH;
    const line = lines?.city === city ? lines.cards.find((card) => card.title === offer.line) : undefined;
    return line && lensOfferPagePath(line, offer, city, stellestProductPath);
  };

  return (
    <div className="mt-8">
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex min-w-0 flex-col rounded-2xl bg-surface p-5 lg:p-6">
          <h2 className="font-serif text-xl">Поиск по базе линз</h2>
          <p className="mt-1 flex-1 text-sm text-muted-foreground">
            Введите название с упаковки или из рецепта, например «Stellest» или «Crizal Sapphire».
          </p>
          <div className="relative mt-4">
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Название линзы…"
              aria-label="Поиск линз по названию"
              className="w-full rounded-full border border-border bg-background py-3 pl-11 pr-10 text-sm focus:border-brand focus:outline-none"
            />
            {loading && (
              <LoaderCircle aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
          </div>
        </section>
        <section className="flex min-w-0 flex-col items-start rounded-2xl bg-surface p-5 lg:p-6">
          <h2 className="font-serif text-xl">Не помните название?</h2>
          <p className="mt-1 flex-1 text-sm text-muted-foreground">
            Укажите назначение очков и параметры линз, чтобы найти подходящие варианты.
          </p>
          <Link
            to="/podbor-linz"
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 sm:px-5"
          >
            Подобрать линзы по параметрам <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
          </Link>
        </section>
      </div>

      {open && error && (
        <p className="mt-4 text-sm text-muted-foreground">
          Не удалось выполнить поиск — проверьте соединение и попробуйте ещё раз.
        </p>
      )}

      {open && !error && result && rows.length === 0 && !loading && (
        <p className="mt-4 text-sm text-muted-foreground">
          Ничего не нашлось. Попробуйте короче — одно слово названия или бренд.
        </p>
      )}

      {open && rows.length > 0 && (
        <>
          <ul className="@container mt-4 divide-y divide-border rounded-xl border border-border bg-background">
            {rows.map((offer) => (
              <LensSearchRow key={offer.id} offer={offer} phoneHref={phoneHref} pagePath={pagePath(offer)} onShowDetail={setDetailOffer} onBook={() => setAppointmentOpen(true)} />
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-4">
            <span className="text-xs text-muted-foreground">
              Показано {rows.length} из {result?.total ?? rows.length}
            </span>
            {result && rows.length < result.total && (
              <button
                type="button"
                onClick={loadMore}
                disabled={more}
                className="rounded-full border border-border px-5 py-2 text-sm font-medium transition-colors hover:border-foreground/40 disabled:opacity-50"
              >
                {more ? "Загружаем…" : "Показать ещё"}
              </button>
            )}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Цены — за пару линз. Окончательная проверка параметров выполняется специалистом.
          </p>
        </>
      )}

      <LensDetailDialog
        offer={detailOffer}
        onOpenChange={(open) => !open && setDetailOffer(null)}
      />
      <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} />
    </div>
  );
}

export function LensSearchRow({
  offer,
  phoneHref,
  onShowDetail,
  onBook,
  rowOpensDetail = false,
  pagePath,
}: {
  offer: LensRecommendCard;
  phoneHref: string;
  /** Открыть карточку-справку о линзе («в поиске нет информации», её 02.10). */
  onShowDetail?: (offer: LensRecommendCard) => void;
  onBook?: () => void;
  /** Клик по всей строке открывает ту же справку (дизайнер, правка 10: страница линейки). */
  rowOpensDetail?: boolean;
  /**
   * Страница этого варианта (дизайнер, правка 10, 28.12.2026): клик по строке и по названию
   * открывает её вместо справки. Кнопки строки и «i» работают как раньше.
   */
  pagePath?: string;
}) {
  const navigate = useNavigate();
  const openPage = pagePath
    ? () => {
        const variant = parseLensVariantPath(pagePath);
        // Страница варианта открывается внутри сайта с ценами города; карточка товара — готовая страница.
        if (variant)
          void navigate({
            to: "/catalog_s/linzy_dlya_ochkov/lineyka/$line/$variant",
            params: { line: variant.line, variant: variant.variant },
          });
        else window.location.assign(pagePath);
      }
    : undefined;
  const addLens = useCart((state) => state.addLens);
  const badge = availabilityBadge(offer.availability, offer.channel);
  const specs = offerSpecs(offer.coating, offer.treatment);
  const product = offerProductName(offer.supplier, offer.line);
  const openFromRow =
    openPage || (rowOpensDetail && onShowDetail)
      ? (event: MouseEvent<HTMLLIElement>) => {
          // Кнопки и телефон в строке работают как раньше; выделение текста страницу не открывает.
          if ((event.target as HTMLElement).closest("button, a")) return;
          if (window.getSelection()?.toString()) return;
          if (openPage) openPage();
          else onShowDetail?.(offer);
        }
      : undefined;
  return (
    <li
      onClick={openFromRow}
      className={cn(
        "flex flex-col gap-3 p-4 @2xl:flex-row @2xl:items-start @2xl:justify-between @2xl:gap-6 @2xl:p-5",
        openFromRow && "cursor-pointer transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-surface",
      )}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {brandDisplayLabel(offer.supplier)}
          {offer.index !== null && <> · индекс {offer.index}</>}
        </div>
        <div className="mt-1 flex items-center gap-1.5 font-serif text-lg leading-snug @2xl:text-xl">
          {pagePath ? (
            <a
              href={pagePath}
              data-lens-variant-link
              className="hover:underline"
              onClick={(event) => {
                // Новая вкладка и средняя кнопка остаются обычной ссылкой.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                openPage?.();
              }}
            >
              {product}
            </a>
          ) : (
            product
          )}
          {onShowDetail && (
            <button
              type="button"
              aria-label={`Подробнее: ${product}`}
              onClick={() => onShowDetail(offer)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
            >
              <Info className="h-4 w-4" />
            </button>
          )}
        </div>
        {specs && <div className="mt-1 text-sm text-muted-foreground">{specs}</div>}
        <div
          className={cn(
            "mt-1 text-sm",
            badge.good ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {badge.label}
        </div>
      </div>
      <div className="shrink-0 @2xl:text-right">
        {offer.priceRub !== null ? (
          <>
            {/* Её 02.10: старую цену перечёркивать, скидочную — ярче. */}
            {offer.priceBeforeDiscountRub !== null && (
              <div className="text-sm text-muted-foreground line-through">
                {formatPrice(offer.priceBeforeDiscountRub * 2)}
              </div>
            )}
            {/* Дизайнер, правка 8: цена за пару и цена за линзу — на отдельных строках, крупнее. */}
            <div className="whitespace-nowrap">
              <span
                className={cn(
                  "font-serif text-2xl",
                  offer.priceBeforeDiscountRub !== null && "text-brand",
                )}
              >
                {formatPrice(offer.priceRub * 2)}
              </span>{" "}
              <span className="text-sm text-muted-foreground">за пару</span>
            </div>
            <div className="mt-0.5 whitespace-nowrap text-base">
              {formatPrice(offer.priceRub)}{" "}
              <span className="text-sm text-muted-foreground">за линзу</span>
            </div>
            <PriceSavings
              oldPrice={offer.priceBeforeDiscountRub}
              price={offer.priceRub}
              discountPercent={offer.discountPercent}
              quantity={2}
              className="mt-1 text-sm"
            />
          </>
        ) : (
          <div className="text-base text-muted-foreground">цена по запросу</div>
        )}
      </div>
      <div className="flex flex-wrap gap-2 @2xl:w-[190px] @2xl:shrink-0 @2xl:flex-col @2xl:items-start">
        <button type="button" onClick={() => addLens(offer)} className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-white">В корзину</button>
        <a href={phoneHref} className="rounded-full border border-border px-4 py-2 text-sm">Позвонить</a>
        {onBook && <button type="button" onClick={onBook} className="rounded-full border border-border px-4 py-2 text-sm">Записаться к врачу</button>}
      </div>
    </li>
  );
}
