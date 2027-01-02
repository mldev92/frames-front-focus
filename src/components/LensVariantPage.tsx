import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { AppointmentModal } from "@/components/AppointmentModal";
import { CatalogBreadcrumbs } from "@/components/CatalogNavigation";
import { LensConditions, LensLineGuarantee } from "@/components/LensLineInfo";
import { LensAvailabilityBadge, LensLineBrandMark } from "@/components/LensLineParts";
import { PriceSavings } from "@/components/PriceSavings";
import { StellestTintCondition } from "@/components/StellestTintNotice";
import { brandDisplayLabel } from "@/components/LensWizard/LensWizard";
import { catalogHref } from "@/data/categories";
import {
  fetchLensLine,
  fetchLensLines,
  fetchLensSearch,
  type LensLineCard,
  type LensRecommendCard,
} from "@/lib/api/lens-recommend";
import { LENS_DESIGN_RU, lensLinePath } from "@/lib/lens-line-pages";
import { lensLineTerms } from "@/lib/lens-line-terms";
import {
  findLensVariant,
  isStellestPlano,
  lensVariantTitle,
  STELLEST_PLANO,
  type LensVariantSource,
} from "@/lib/lens-variant-pages";
import { cachedLensLines, rememberLensLines } from "@/lib/lens-lines-cache";
import { formatPrice, useCart } from "@/lib/store/cart";
import { useCityStore, type CityCode } from "@/lib/store/city";
import { useStorefrontContact } from "@/lib/storefront-content";
import { cn } from "@/lib/utils";

const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 py-2.5 text-center text-[13px] transition-colors hover:border-ink";

const STELLEST_LISTING = "/stellest-katalog-s-linzami/";

/** Что показывает страница: вариант из списка линеек или Plano, которого в списке нет. */
interface Shown {
  title: string;
  supplier: string;
  lineTitle: string;
  index: number | null;
  coating: string;
  treatment: string;
  design: string;
  inStock: boolean;
}

function stellestPhoto(lineTitle: string, coating: string): string | undefined {
  if (!/stellest/i.test(lineTitle)) return undefined;
  if (/tint/i.test(lineTitle)) return "/stellest/stellest-crizal-sun-xprotect.webp";
  if (lineTitle.includes("2.0")) return "/stellest/stellest-2-girl.webp";
  return /prevencia/i.test(coating) ? "/stellest/stellest-crizal-prevencia.webp" : "/stellest/stellest-crizal-rock.webp";
}

/**
 * Карточка варианта линейки очковых линз (дизайнер, правка 10, 28.12.2026): на неё ведёт
 * строка «Вариантов линейки», поиска по базе и карточка каталога Stellest.
 *
 * Готовый HTML несёт данные Санкт-Петербурга из списка линеек (их обновляет ночная задача);
 * в браузере цена, скидка и наличие перечитываются для города посетителя. `line === null` —
 * Stellest Plano: его нет в списке линеек, цену страница читает из поиска по базе.
 */
export function LensVariantPage({
  initialLine,
  variantSlug,
  initialCity,
}: {
  initialLine: LensLineCard | null;
  variantSlug: string;
  initialCity: CityCode;
}) {
  const storeCity = useCityStore((state) => state.city);
  const cityHydrated = useCityStore((state) => state.hydrated);
  const city: CityCode = cityHydrated ? storeCity : initialCity;
  const [line, setLine] = useState(initialLine);
  // Город, для которого данные линейки на экране: до перечитывания — город готовой страницы.
  const [lineCity, setLineCity] = useState<CityCode | null>(initialLine ? initialCity : null);
  const [freshCity, setFreshCity] = useState<CityCode | null>(null);
  const [offer, setOffer] = useState<LensRecommendCard | null>(null);
  const [offerCity, setOfferCity] = useState<CityCode | null>(null);
  const [failed, setFailed] = useState(false);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const addLens = useCart((state) => state.addLens);
  const phoneHref = useStorefrontContact(city).phone.href;
  const lineId = initialLine?.id;

  // Цена, скидка и наличие — свежие и для города посетителя (у Новокузнецка свои цены).
  useEffect(() => {
    if (!cityHydrated || !lineId || city === freshCity) return;
    const ctl = new AbortController();
    const cached = cachedLensLines(city);
    (cached ? Promise.resolve(cached) : fetchLensLines(ctl.signal, city))
      .then((lines) => {
        if (ctl.signal.aborted) return;
        rememberLensLines(city, lines);
        const next = lines.find(({ id }) => id === lineId);
        if (next) {
          setLine(next);
          setLineCity(city);
        }
        setFreshCity(city);
      })
      .catch(() => undefined);
    return () => ctl.abort();
  }, [cityHydrated, city, freshCity, lineId]);

  const variant: LensVariantSource | undefined = line ? findLensVariant(line, variantSlug) : undefined;
  const variantOfferId = lineCity === city && freshCity === city ? variant?.offerId : undefined;

  // Полная запись варианта: её кладёт в корзину кнопка, из неё же тексты владельца о покрытии.
  useEffect(() => {
    if (!cityHydrated) return;
    if (lineId && !variantOfferId) return;
    const ctl = new AbortController();
    setFailed(false);
    const request = lineId
      ? fetchLensLine(lineId, ctl.signal, city).then((full) => full.offers?.find(({ id }) => id === variantOfferId))
      : fetchLensSearch("Stellest", { city, limit: 100 }, ctl.signal).then(({ matches }) => matches.find(isStellestPlano));
    request
      .then((found) => {
        if (ctl.signal.aborted) return;
        setOffer(found ?? null);
        setOfferCity(city);
        if (!found) setFailed(true);
      })
      .catch((error: unknown) => {
        if (!ctl.signal.aborted && (error as Error).name !== "AbortError") setFailed(true);
      });
    return () => ctl.abort();
  }, [cityHydrated, city, lineId, variantOfferId]);

  const cityOffer = offerCity === city ? offer : null;

  if (initialLine && line && !variant) {
    // Готовая страница пережила вариант: ночное обновление принесло линейку без него.
    const linePath = lensLinePath(line);
    return (
      <div className="storefront-container py-10">
        <CatalogBreadcrumbs
          city={city}
          items={[
            { label: "Линзы для очков", href: catalogHref("linzy-dlya-ochkov", city) },
            { label: line.title, href: linePath },
            { label: "Вариант" },
          ]}
        />
        <h1 className="mt-6 font-serif text-3xl leading-tight lg:text-4xl">{line.title}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed">
          Этот вариант линзы сейчас не заказывается. Посмотрите остальные варианты линейки — возможно, изменились
          индекс или покрытие.
        </p>
        <a
          href={`${linePath}#varianty`}
          className={`${actionClass} mt-6 border-foreground font-semibold hover:bg-foreground hover:text-background`}
        >
          Все варианты линейки
        </a>
      </div>
    );
  }

  const shown: Shown =
    line && variant
      ? {
          title: lensVariantTitle(line, variant),
          supplier: line.supplier,
          lineTitle: line.title,
          index: variant.index,
          coating: variant.coating,
          treatment: variant.treatment.replace(/\s+/g, " ").trim(),
          design: variant.design ?? line.designs[0] ?? "",
          inStock: variant.filterData?.availability?.includes("warehouse") ?? false,
        }
      : {
          title: STELLEST_PLANO.title,
          supplier: "essilor",
          lineTitle: STELLEST_PLANO.line,
          index: STELLEST_PLANO.index,
          coating: STELLEST_PLANO.coating,
          treatment: STELLEST_PLANO.treatment,
          design: "myopia_control",
          inStock: false,
        };

  // Цена города посетителя. Пока она не перечитана для другого города, чужую цену не показываем.
  const priced =
    line && variant
      ? lineCity === city
        ? {
            priceRub: variant.priceRub,
            priceBeforeDiscountRub: variant.priceBeforeDiscountRub ?? null,
            discountPercent: variant.discountPercent ?? null,
          }
        : null
      : cityOffer
        ? {
            priceRub: cityOffer.priceRub,
            priceBeforeDiscountRub: cityOffer.priceBeforeDiscountRub,
            discountPercent: cityOffer.discountPercent,
          }
        : null;

  const brand = brandDisplayLabel(shown.supplier);
  const designLabel = LENS_DESIGN_RU[shown.design];
  const plano = !line;
  const parentPath = line ? lensLinePath(line) : STELLEST_LISTING;
  const parentLabel = line ? line.title : "Линзы Essilor Stellest";
  const photo = stellestPhoto(shown.lineTitle, shown.coating);
  const terms = lensLineTerms(
    {
      title: shown.lineTitle,
      designs: [shown.design],
      availability: shown.inStock ? "warehouse" : "order",
      filterData: { availability: [shown.inStock ? "warehouse" : "order"] },
    },
    city,
  );
  const lead =
    cityOffer?.lineDescription?.trim() ||
    (plano
      ? "Очковые линзы Stellest без диоптрий (Sph 0,0 / Cyl 0,0) для контроля миопии."
      : `${designLabel ? `${designLabel} линзы` : "Линзы"} для очков${shown.index !== null ? `, индекс ${shown.index}` : ""}. Покрытие ${shown.coating}.`);
  const notes = [
    { name: shown.coating, text: cityOffer?.customerText?.trim() ?? "" },
    { name: shown.treatment, text: cityOffer?.treatmentText?.trim() ?? "" },
    { name: "За что доплата", text: cityOffer?.lineAdvantage?.trim() ?? "" },
  ].filter(({ text }) => text);

  const specs: [string, React.ReactNode][] = [
    ["Бренд", brand],
    [
      "Линейка",
      <a key="line" href={parentPath} className="text-brand underline underline-offset-4">
        {plano ? STELLEST_PLANO.line : shown.lineTitle.split(/\s+-\s+/)[0]}
      </a>,
    ],
    ...(shown.index !== null ? ([["Индекс", String(shown.index)]] as [string, React.ReactNode][]) : []),
    ["Покрытие", shown.coating],
    ["Тип линзы", plano ? "Прозрачные, без диоптрий" : shown.treatment],
    ...(designLabel ? ([["Дизайн", designLabel]] as [string, React.ReactNode][]) : []),
    [
      "Срок",
      shown.inStock
        ? city === "nvk"
          ? "Со склада: от 1 до 5 рабочих дней"
          : "Со склада: в день заказа или до 5 рабочих дней"
        : "Под заказ: до 21 рабочего дня",
    ],
  ];

  return (
    <div className="storefront-container py-10">
      <CatalogBreadcrumbs
        city={city}
        items={[
          { label: "Линзы для очков", href: catalogHref("linzy-dlya-ochkov", city) },
          { label: parentLabel, href: parentPath },
          { label: shown.title },
        ]}
      />

      <section className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <div className="flex min-h-36 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-6 lg:sticky lg:top-24 lg:min-h-96 lg:self-start lg:p-10">
          {photo ? (
            <img src={photo} alt={shown.title} loading="eager" decoding="async" className="max-h-80 w-auto max-w-full object-contain" />
          ) : (
            <LensLineBrandMark
              card={{ title: shown.lineTitle, supplier: shown.supplier }}
              loading="eager"
              className="max-h-20 w-auto max-w-[60%] object-center lg:max-h-40 lg:max-w-[70%]"
            />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{brand}</span>
            <LensAvailabilityBadge availability={shown.inStock ? "warehouse" : "order"} />
          </div>
          <h1 className="mt-3 break-words font-serif text-3xl leading-tight lg:text-4xl">{shown.title}</h1>
          {designLabel && (
            <div className="mt-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">{designLabel}</div>
          )}
          <p className="mt-4 min-h-[2lh] text-base leading-relaxed">{lead}</p>

          <dl className="mt-5 border-t border-border pt-1 text-sm">
            {specs.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-border/55 py-2.5 last:border-b-0">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 min-h-[5.5rem]" data-lens-variant-price>
            {priced === null ? (
              failed ? (
                <div className="text-base text-muted-foreground">Цену уточните в салоне</div>
              ) : (
                <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Загружаем цену" />
              )
            ) : priced.priceRub === null ? (
              <div className="text-base text-muted-foreground">цена по запросу</div>
            ) : (
              <>
                {priced.priceBeforeDiscountRub !== null && (
                  <div className="text-sm text-muted-foreground line-through">
                    {formatPrice(priced.priceBeforeDiscountRub * 2)}
                  </div>
                )}
                <div className="whitespace-nowrap">
                  <span
                    className={cn(
                      "font-serif text-[32px] leading-tight",
                      priced.priceBeforeDiscountRub !== null && "text-brand",
                    )}
                  >
                    {formatPrice(priced.priceRub * 2)}
                  </span>{" "}
                  <span className="text-sm text-muted-foreground">за пару</span>
                </div>
                <div className="mt-0.5 whitespace-nowrap text-base">
                  {formatPrice(priced.priceRub)} <span className="text-sm text-muted-foreground">за линзу</span>
                </div>
                <PriceSavings
                  oldPrice={priced.priceBeforeDiscountRub}
                  price={priced.priceRub}
                  discountPercent={priced.discountPercent}
                  quantity={2}
                  className="mt-1 text-sm"
                />
                <StellestTintCondition line={shown.lineTitle} discountPercent={priced.discountPercent} />
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!cityOffer}
              onClick={() => cityOffer && addLens(cityOffer)}
              className="col-span-2 inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              В корзину
            </button>
            <a href={phoneHref} className={actionClass}>
              Позвонить
            </a>
            <button type="button" onClick={() => setAppointmentOpen(true)} className={actionClass}>
              Записаться к врачу
            </button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            В корзину добавляется пара линз.{" "}
            <a href={line ? `${parentPath}#varianty` : parentPath} className="font-medium text-brand hover:underline">
              {line ? "Все варианты линейки →" : "Все линзы Stellest →"}
            </a>
          </p>

          <LensConditions terms={terms} />
        </div>
      </section>

      {notes.length > 0 && (
        <section className="mt-14" aria-labelledby="lens-variant-details">
          <h2 id="lens-variant-details" className="font-serif text-2xl lg:text-3xl">
            Подробнее о линзе
          </h2>
          <dl className="mt-3 grid gap-x-10 md:grid-cols-2">
            {notes.map(({ name, text }) => (
              <div key={name} className="border-b border-border py-3 text-sm leading-relaxed">
                <dt className="font-medium">{name}</dt>
                <dd className="mt-0.5 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <LensLineGuarantee line={{ title: shown.lineTitle }} />

      <div className="mt-10 text-sm text-muted-foreground">
        Точную цену под ваш рецепт посчитает{" "}
        <Link to="/podbor-linz" className="font-medium text-brand hover:underline">
          подборщик линз →
        </Link>
      </div>

      <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} />
    </div>
  );
}
