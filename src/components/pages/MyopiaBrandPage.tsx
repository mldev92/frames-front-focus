import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowRight, ExternalLink, Phone } from "lucide-react";
import { AppointmentModal } from "@/components/AppointmentModal";
import { LensDetailDialog } from "@/components/LensWizard/LensWizard";
import { MyopiaLensDiagram } from "@/components/MyopiaLensDiagram";
import { PriceSavings } from "@/components/PriceSavings";
import { PromoBadge } from "@/components/PromoBadge";
import {
  biometryPath,
  Breadcrumbs,
  childExamPath,
  ClinicContact,
  contentWidth,
  fittingSteps,
  PediatricBooking,
} from "@/components/pages/MyopiaLensPage";
import { myopiaBrandContent } from "@/components/pages/myopia-brand-content";
import { Button } from "@/components/ui/button";
import { productCardHref } from "@/data/categories";
import { PRIMARY_SALON } from "@/data/contact";
import { hasProductPromo } from "@/data/promotions";
import type { Product } from "@/data/types";
import { getCatalogPage } from "@/lib/api/bitrix";
import { fetchLensSearch, type LensRecommendCard } from "@/lib/api/lens-recommend";
import {
  contactMyopiaModels,
  contactNotice,
  MYOPIA_CONTACT_SECTION,
  MYOPIA_PATH,
  myopiaDetailsPath,
  spectacleMyopiaModels,
  spectacleNotice,
  type ContactMyopiaModel,
  type MyopiaModel,
  type SpectacleMyopiaModel,
} from "@/lib/myopia-lenses";
import {
  contactModelProducts,
  groupMyopiaOffers,
  lowestPrice,
  OFFER_OPTION_LABELS,
  offerOption,
  pickOffer,
  STOCK_SUPPLY,
  treatmentLabel,
  type LensOfferGroup,
} from "@/lib/myopia-offers";
import { CONSULTATION_LABEL, isReserveOnlyProduct } from "@/lib/reserve-only";
import { formatPrice, useCart } from "@/lib/store/cart";
import { CITY_LABELS, useCityStore, type CityCode } from "@/lib/store/city";
import { useStorefrontContact } from "@/lib/storefront-content";
import { cn } from "@/lib/utils";

const cardClass =
  "flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-border bg-card shadow-sm transition-shadow duration-300 hover:shadow-lg";
const titleClass = "font-serif text-[clamp(1.75rem,3.6vw,2.75rem)] font-semibold leading-[1.1]";
const cardButton = "min-h-11 rounded-full px-5";
const textButton =
  "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:text-brand hover:underline";

function useSpectacleGroups(model: MyopiaModel, city: CityCode) {
  return useQuery({
    queryKey: ["myopia-brand-lenses", model.slug, city],
    enabled: model.kind === "spectacle",
    queryFn: async ({ signal }) => {
      const { matches } = await fetchLensSearch(model.name, { city, limit: 100 }, signal);
      return groupMyopiaOffers(model, matches);
    },
  });
}

function useContactProducts(model: MyopiaModel, city: CityCode) {
  return useQuery({
    queryKey: ["myopia-brand-contacts", city],
    enabled: model.kind === "contact",
    queryFn: ({ signal }) =>
      getCatalogPage(MYOPIA_CONTACT_SECTION, { city, limit: 24 }, signal).then(
        ({ products }) => products,
      ),
    select: (products) =>
      model.kind === "contact" ? contactModelProducts(model, products) : products,
  });
}

function BrandHero({ model, price }: { model: MyopiaModel; price?: number }) {
  const { hero, facts } = myopiaBrandContent[model.slug];
  const contact = model.kind === "contact";
  return (
    <header className="border-b border-border bg-cream">
      <div className={`${contentWidth} grid lg:grid-cols-[0.9fr_1.1fr] lg:gap-10`}>
        <div className="py-9 md:py-14 lg:py-20">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-semibold">
            <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
            {contact ? "Контактные линзы" : "Линзы для очков"}
          </p>
          <h1 className="mt-5 font-serif text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.04]">
            {/* Марка SEED уже стоит в названии модели. */}
            {!model.name.toLowerCase().startsWith(model.brand.toLowerCase()) && `${model.brand} `}
            {model.name}
          </h1>
          <p className="mt-4 text-sm font-semibold text-brand">Оптический дизайн — {model.design}</p>
          <p className="mt-3 max-w-lg text-lg leading-relaxed">{model.description}</p>
          {contact && <p className="mt-3 max-w-lg text-sm leading-relaxed">{model.note}</p>}
          <p className="mt-5 min-h-8 font-serif text-2xl font-semibold tabular-nums">
            {price !== undefined &&
              (contact
                ? `от ${formatPrice(price)} за упаковку`
                : `от ${formatPrice(price * 2)} за пару`)}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              asChild
              size="lg"
              className="min-h-11 rounded-full bg-brand px-6 text-brand-foreground hover:bg-brand/90"
            >
              <a href="#myopia-offers">
                Смотреть линзы и цены <ArrowDown aria-hidden="true" />
              </a>
            </Button>
            <PediatricBooking service={contact ? "contacts" : "glasses"} />
          </div>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5 border-t border-border pt-6">
            {facts.map(([value, label]) => (
              <div key={value} className="flex max-w-[13rem] flex-col-reverse justify-end">
                <dt className="mt-1.5 text-sm leading-snug">{label}</dt>
                <dd className="font-serif text-3xl font-semibold leading-none text-brand">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative mb-8 h-72 overflow-hidden rounded-[20px] sm:h-96 lg:my-8 lg:h-auto lg:min-h-[30rem]">
          <img
            src={hero.src}
            width={hero.width}
            height={hero.height}
            alt={hero.alt}
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover"
            style={{ objectPosition: hero.position }}
          />
        </div>
      </div>
    </header>
  );
}

function BrandDesign({ model }: { model: MyopiaModel }) {
  const { legend } = myopiaBrandContent[model.slug];
  const contact = model.kind === "contact";
  return (
    <section aria-labelledby="myopia-model-fitting" className={`${contentWidth} py-12 md:py-20`}>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
        <div className="self-center">
          <h2 id="myopia-model-fitting" className={titleClass}>
            {model.fitting.heading}
          </h2>
          <p className="mt-5 text-lg leading-relaxed">{model.fitting.text}</p>
          {model.fitting.source && (
            <a
              className="mt-5 inline-flex items-start gap-2 font-semibold text-brand underline-offset-4 hover:underline"
              href={model.fitting.source.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {model.fitting.source.label}
              <ExternalLink className="mt-1 size-4 shrink-0" aria-hidden="true" />
            </a>
          )}
          <p className="mt-6 border-l-2 border-brand pl-5 text-sm leading-relaxed">
            {contact ? contactNotice : spectacleNotice}
          </p>
        </div>
        <figure className="grid items-center gap-6 rounded-[24px] bg-ink p-6 text-background sm:grid-cols-[1.2fr_1fr] sm:p-10">
          <MyopiaLensDiagram
            slug={model.slug}
            label={`Схема линзы ${model.name}`}
            className="mx-auto w-full max-w-72"
          />
          <figcaption>
            <p className="font-serif text-2xl">Схема линзы</p>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed">
              {legend.map((text, index) => (
                <li key={text} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className={cn("mt-1 size-3.5 shrink-0 rounded-full", index ? "bg-brand" : "bg-card")}
                  />
                  {text}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs">Условная схема: размеры зон не в масштабе.</p>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function OfferOptions({
  group,
  offer,
  onChange,
}: {
  group: LensOfferGroup<LensRecommendCard>;
  offer: LensRecommendCard;
  onChange: (offer: LensRecommendCard) => void;
}) {
  return group.options.map(({ key, values }) => (
    <fieldset key={key} className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold">{OFFER_OPTION_LABELS[key]}</legend>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => {
          const selected = offerOption(offer, key) === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(pickOffer(group.offers, offer, key, value))}
              className={cn(
                "min-h-11 rounded-full border px-3.5 text-sm transition-colors sm:min-h-9",
                selected
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background hover:border-foreground",
              )}
            >
              {key === "treatment" ? treatmentLabel(value) : value}
            </button>
          );
        })}
      </div>
    </fieldset>
  ));
}

function SpectacleCard({
  group,
  photo,
  audience,
  onDetails,
  onBook,
  phoneHref,
}: {
  group: LensOfferGroup<LensRecommendCard>;
  photo?: string;
  audience?: string;
  onDetails: (offer: LensRecommendCard) => void;
  onBook: () => void;
  phoneHref: string;
}) {
  const [offer, setOffer] = useState(group.offers[0]);
  const addLens = useCart((state) => state.addLens);
  const choosesSupply = group.options.some(({ key }) => key === "supply");
  const stock = offerOption(offer, "supply") === STOCK_SUPPLY;

  return (
    <article className={cardClass} data-offer-id={offer.id}>
      <div className="relative aspect-[16/10] overflow-hidden bg-cream">
        <img src={photo} alt="" loading="lazy" className="size-full object-cover object-[50%_30%]" />
        {audience && (
          <p className="absolute bottom-3 left-3 rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold shadow-sm">
            {audience}
          </p>
        )}
      </div>
      <div className="flex grow flex-col gap-4 p-5 sm:p-6">
        <div>
          <p className="font-mono text-xs tracking-wide text-brand">
            {[`Индекс ${offerOption(offer, "index")}`, treatmentLabel(offer.treatment)].join(" · ")}
          </p>
          <h3 className="mt-2 font-serif text-[1.375rem] font-medium leading-snug">{group.title}</h3>
        </div>
        <p className="text-sm leading-relaxed">{offer.customerText || offer.lineDescription}</p>
        {offer.treatmentText && <p className="text-sm leading-relaxed">{offer.treatmentText}</p>}
        <OfferOptions group={group} offer={offer} onChange={setOffer} />
        {choosesSupply && (
          <p className="text-xs leading-relaxed">
            {stock
              ? "Готовая линза со стандартными параметрами."
              : "Линзу изготовят по рецепту ребёнка."}
          </p>
        )}
        <div className="mt-auto border-t border-border pt-4">
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="font-serif text-2xl font-semibold tabular-nums">
              {offer.priceRub !== null ? formatPrice(offer.priceRub) : "Цена по запросу"}
            </span>
            {offer.priceRub !== null && <span className="text-sm">за шт.</span>}
            {offer.priceBeforeDiscountRub !== null && (
              <s className="text-sm tabular-nums">{formatPrice(offer.priceBeforeDiscountRub)}</s>
            )}
          </p>
          <PriceSavings
            oldPrice={offer.priceBeforeDiscountRub}
            price={offer.priceRub}
            discountPercent={offer.discountPercent}
            className="mt-1"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              className={`${cardButton} bg-brand text-brand-foreground hover:bg-brand/90`}
              onClick={() => addLens(offer)}
              aria-label={`В корзину: ${group.title}`}
            >
              В корзину
            </Button>
            <Button
              variant="outline"
              className={cardButton}
              onClick={() => onDetails(offer)}
              aria-label={`Подробнее о ${group.title}`}
            >
              Подробнее
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5">
            <button type="button" className={textButton} onClick={onBook}>
              Записаться на приём
            </button>
            <a href={phoneHref} className={textButton}>
              Позвонить в салон
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}

function ContactCard({
  product,
  model,
  city,
  wide,
  onBook,
  phoneHref,
}: {
  product: Product;
  model: ContactMyopiaModel;
  city: CityCode;
  wide: boolean;
  onBook: () => void;
  phoneHref: string;
}) {
  const href = productCardHref(product, city);
  const reserveOnly = isReserveOnlyProduct(product);
  return (
    <article className={cn(cardClass, wide && "md:grid md:grid-cols-2")}>
      <a
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className={cn("relative block aspect-[16/10] bg-white", wide && "md:aspect-auto md:min-h-80")}
      >
        <img
          src={product.images[0] ?? "/no-product-image.svg"}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-contain p-6 sm:p-10"
        />
      </a>
      <div
        className={cn(
          "flex grow flex-col gap-3 border-t border-border p-5 sm:p-6",
          wide && "md:justify-center md:border-l md:border-t-0 md:p-10",
        )}
      >
        <p className="flex flex-wrap items-center gap-2 font-mono text-xs tracking-wide text-brand">
          {model.brand}
          {hasProductPromo(product, city) && <PromoBadge />}
        </p>
        <h3 className="font-serif text-[1.375rem] font-medium leading-snug">
          <a href={href} className="hover:text-brand">
            {product.name.trim()}
          </a>
        </h3>
        <p className="text-sm leading-relaxed">
          {[
            product.wearMode && `Замена: ${product.wearMode}`,
            product.inStock === true && "В наличии",
            product.inStock === false && "Нет в наличии",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className={cn("border-t border-border pt-4", !wide && "mt-auto")}>
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="font-serif text-2xl font-semibold tabular-nums">
              {product.price > 0 ? formatPrice(product.price) : "Цена по запросу"}
            </span>
            {product.price > 0 && <span className="text-sm">за упаковку</span>}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              asChild
              className={`${cardButton} bg-brand text-brand-foreground hover:bg-brand/90`}
            >
              {reserveOnly ? (
                <a href={phoneHref}>
                  <Phone aria-hidden="true" /> {CONSULTATION_LABEL}
                </a>
              ) : (
                <a href={`${href}#product-purchase`}>Выбрать параметры</a>
              )}
            </Button>
            <Button asChild variant="outline" className={cardButton}>
              <a href={href} aria-label={`Подробнее о ${product.name.trim()}`}>
                Подробнее
              </a>
            </Button>
          </div>
          <button type="button" className={`${textButton} mt-2`} onClick={onBook}>
            Записаться на приём
          </button>
        </div>
      </div>
    </article>
  );
}

function OffersMessage({ children }: { children: string }) {
  return (
    <p className="rounded-[20px] border border-border bg-card p-8 text-center leading-relaxed">
      {children}
    </p>
  );
}

function BrandOffers({
  model,
  city,
  groups,
  products,
  isError,
}: {
  model: MyopiaModel;
  city: CityCode;
  groups?: LensOfferGroup<LensRecommendCard>[];
  products?: Product[];
  isError: boolean;
}) {
  const [details, setDetails] = useState<LensRecommendCard | null>(null);
  const [booking, setBooking] = useState(false);
  const contact = useStorefrontContact(city);
  const { cardPhotos = [], audience } = myopiaBrandContent[model.slug];
  const items = model.kind === "contact" ? products : groups;
  const shared = { onBook: () => setBooking(true), phoneHref: contact.phone.href };

  return (
    <section
      id="myopia-offers"
      aria-labelledby="myopia-offers-title"
      className="scroll-mt-24 border-y border-border bg-cream"
    >
      <div className={`${contentWidth} py-12 md:py-20`}>
        <h2 id="myopia-offers-title" className={titleClass}>
          Линзы {model.name} и цены
        </h2>
        <p className="mt-4 max-w-4xl text-lg leading-relaxed">
          {CITY_LABELS[city]} ·{" "}
          {model.kind === "contact"
            ? "цены за упаковку. Параметры линз подтвердит специалист."
            : "цены за одну линзу. Параметры рецепта подтвердит специалист."}
        </p>
        <div className="mt-8 md:mt-10" aria-busy={!items && !isError}>
          {!items && isError && (
            <OffersMessage>Каталог временно недоступен. Уточните варианты в салоне.</OffersMessage>
          )}
          {!items && !isError && <OffersMessage>Загружаем линзы и цены…</OffersMessage>}
          {items?.length === 0 && (
            <OffersMessage>
              {`Сейчас линз ${model.name} нет в каталоге. Уточните сроки поставки в салоне.`}
            </OffersMessage>
          )}
          {model.kind === "spectacle" && groups && groups.length > 0 && (
            <div className={cn("grid gap-5 md:grid-cols-2 lg:gap-6", groups.length > 4 && "xl:grid-cols-3")}>
              {groups.map((group, index) => (
                <SpectacleCard
                  key={`${city}-${group.id}`}
                  group={group}
                  photo={cardPhotos[index % cardPhotos.length]}
                  audience={audience?.[group.model]}
                  onDetails={setDetails}
                  {...shared}
                />
              ))}
            </div>
          )}
          {model.kind === "contact" && products && products.length > 0 && (
            <div
              className={cn(
                "grid gap-5 lg:gap-6",
                products.length > 1 && "md:grid-cols-2",
                products.length > 2 && "xl:grid-cols-3",
              )}
            >
              {products.map((product) => (
                <ContactCard
                  key={product.id ?? product.slug}
                  product={product}
                  model={model}
                  city={city}
                  wide={products.length === 1}
                  {...shared}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <LensDetailDialog offer={details} onOpenChange={(open) => !open && setDetails(null)} />
      <AppointmentModal
        key={city}
        open={booking}
        onOpenChange={setBooking}
        defaultService={model.kind === "contact" ? "contacts" : "glasses"}
        initialSelection={
          city === "spb"
            ? {
                salonId: PRIMARY_SALON.id,
                ageType: "child",
                service: model.kind === "contact" ? "contacts" : "glasses",
              }
            : undefined
        }
      />
    </section>
  );
}

function BrandFitting() {
  const linkClass = "font-semibold underline underline-offset-4 hover:text-brand";
  return (
    <section aria-labelledby="myopia-steps" className={`${contentWidth} py-12 md:py-20`}>
      <h2 id="myopia-steps" className={titleClass}>
        Как проходит подбор
      </h2>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {fittingSteps.map(([title, description], index) => (
          <li key={title} className="rounded-[20px] border border-border bg-card p-5 sm:p-6">
            <span className="grid size-10 place-items-center rounded-full bg-brand font-semibold text-brand-foreground">
              {index + 1}
            </span>
            <h3 className="mt-4 font-serif text-xl">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed">{description}</p>
          </li>
        ))}
      </ol>
      <div className="mt-5 grid gap-6 rounded-[20px] border border-border bg-cream p-6 md:grid-cols-[1.5fr_1fr] md:p-10">
        <div>
          <h3 className="font-serif text-2xl">Подбор и наблюдение на Кирочной</h3>
          <p className="mt-3 max-w-xl leading-relaxed">
            Начните с{" "}
            <a href={childExamPath} className={linkClass}>
              приёма детского врача
            </a>
            . При необходимости врач назначит{" "}
            <a href={biometryPath} className={linkClass}>
              биометрию Lenstar LS 900
            </a>{" "}
            и подскажет, когда прийти на повторный осмотр.
          </p>
        </div>
        <ClinicContact />
      </div>
    </section>
  );
}

function OtherBrands({ model }: { model: MyopiaModel }) {
  const alternatives = [...spectacleMyopiaModels, ...contactMyopiaModels].filter(
    (other) => other.slug !== model.slug,
  );
  return (
    <section aria-labelledby="myopia-related" className="border-t border-border">
      <div className={`${contentWidth} py-12 md:py-20`}>
        <h2 id="myopia-related" className={titleClass}>
          Другие линзы для контроля миопии
        </h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {alternatives.map((other) => (
            <li key={other.slug}>
              <a
                href={myopiaDetailsPath(other)}
                className="group flex h-full items-center gap-4 rounded-[20px] border border-border bg-card p-4 transition-shadow hover:shadow-md sm:p-5"
              >
                <MyopiaLensDiagram slug={other.slug} className="size-20 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm">
                    {other.brand} · {other.kind === "contact" ? "контактные линзы" : "для очков"}
                  </span>
                  <span className="mt-1 block font-serif text-xl leading-snug group-hover:text-brand">
                    {other.name}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <a href={MYOPIA_PATH} className={`${textButton} mt-6 text-brand`}>
          К сравнению очковых и контактных линз{" "}
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

export function MyopiaLensDetail({ model }: { model: SpectacleMyopiaModel | ContactMyopiaModel }) {
  const city = useCityStore((state) => state.city);
  const spectacles = useSpectacleGroups(model, city);
  const contacts = useContactProducts(model, city);
  const price = lowestPrice(
    model.kind === "contact"
      ? (contacts.data ?? []).map((product) => product.price)
      : (spectacles.data ?? []).flatMap((group) => group.offers.map((offer) => offer.priceRub)),
  );

  return (
    <article>
      <Breadcrumbs model={model} />
      <BrandHero model={model} price={price} />
      <BrandDesign model={model} />
      <BrandOffers
        model={model}
        city={city}
        groups={spectacles.data}
        products={contacts.data}
        isError={spectacles.isError || contacts.isError}
      />
      <BrandFitting />
      <OtherBrands model={model} />
    </article>
  );
}
