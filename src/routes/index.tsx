import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  HeartHandshake,
  Microscope,
} from "lucide-react";
import { SalonsSection } from "@/components/SalonsSection";
import { AdminEditAction, AdminEditableArea } from "@/components/AdminEditableArea";
import { ProductCard } from "@/components/ProductCard";
import { CityCatalogNav } from "@/components/NovokuznetskCatalogNav";
import { AppointmentModal } from "@/components/AppointmentModal";
import { VirtualTryOnModal } from "@/components/VirtualTryOnModal";
import { VIRTUAL_TRY_ON_ENABLED } from "@/lib/runtime";
import { Reveal } from "@/components/Reveal";
import { HomepageHeroPhotos } from "@/components/HomepageHeroPhotos";
import homepageImageryCss from "@/content/homepage-imagery.css?raw";
import { catalogHomeHref, catalogHref, regionalCatalogHref } from "@/data/categories";
import { articles } from "@/data/articles";
import { serviceHref } from "@/data/services";
import { Users, Award } from "lucide-react";
import { EYEWEAR_PROMO, HEADPHONES_PROMO, isLegacyEyewearOffer, isMisightOffer } from "@/data/promotions";
import { TBankWidget } from "@/components/TBankWidget";
import type { Product } from "@/data/types";
import { PROGRESSIVE_CATALOG } from "@/lib/progressive-lenses";
import { siteContentEditor, useStorefrontContent } from "@/lib/storefront-content";
import { DEFAULT_REGION, useCityStore, type RegionCode } from "@/lib/store/city";
import { useAdminEditMode } from "@/lib/admin-edit-mode";
import { getHomepageData, type HomepageLensPromo } from "@/lib/api/bitrix";

const HomeLensWizard = lazy(() =>
  import("@/components/LensWizard/LensWizard").then(({ LensWizard }) => ({ default: LensWizard })),
);

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ОПТИКА 100% — оправы, очки и контактные линзы" },
      {
        name: "description",
        content:
          "Интернет-магазин и салоны ОПТИКА 100%: оправы, солнцезащитные очки, контактные линзы Acuvue, CooperVision, Bausch+Lomb. Подбор и диагностика.",
      },
      {
        property: "og:title",
        content: "ОПТИКА 100% — оправы, очки и контактные линзы",
      },
      {
        property: "og:description",
        content:
          "Большой выбор оправ и линз, услуги клиники зрения, профессиональный подбор и доставка.",
      },
      { property: "og:image", content: "/main_banner_3.webp" },
    ],
  }),
  loader: async () => {
    return getHomepageData("spb", DEFAULT_REGION);
  },
  component: MainV2Page,
});

const TRUST_REASONS = [
  {
    Icon: GraduationCap,
    title: "Специалисты по зрению",
    text: "В салонах работают офтальмологи, оптики и мастера по ремонту.",
    href: "/o-nas/",
    linkLabel: "О компании",
  },
  {
    Icon: Microscope,
    title: "Диагностика зрения",
    text: "Проверяем зрение, чтобы подобрать подходящие очки или контактные линзы.",
    href: null,
    linkLabel: "О диагностике",
  },
  {
    Icon: HeartHandshake,
    title: "Уход за очками",
    text: "В салонах можно обратиться за подгонкой оправы, чисткой и ремонтом очков.",
    href: "/remont-ochkov/",
    linkLabel: "Услуги и цены",
  },
];

const HOME_SERVICES = [
  { slug: "priem-vracha", title: "Запись к врачу", image: "/stellest/steps-hero.webp", position: "56% 42%" },
  { slug: "diagnostika", title: "Диагностика зрения", image: "/podbor-linzy.webp", position: "66% 45%" },
  { slug: "podbor-ochkov", title: "Подбор очков", image: "/podbor-oprava.webp", position: "51% 41%" },
  { slug: "remont", title: "Ремонт очков", image: "/remont_hero.webp", position: "50% 52%" },
] as const;

const SERVICE_CARD_STYLE =
  "group min-w-0 cursor-pointer overflow-hidden rounded-[18px] border border-border text-left hover:border-brand/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-safe:transition-colors motion-safe:duration-[280ms] motion-safe:ease-editorial";
const SERVICE_IMAGE_STYLE =
  "absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-[280ms] motion-safe:ease-editorial motion-safe:group-hover:scale-[1.04]";
const SERVICE_ARROW_STYLE =
  "size-4 shrink-0 text-brand motion-safe:transition-transform motion-safe:duration-[280ms] motion-safe:ease-editorial motion-safe:group-hover:translate-x-0.5";

// Без настроенной акции блок — просто подборка линз: никаких выдуманных скидок,
// на карточке только цены каталога (старая цена — если она есть в каталоге).
const DEFAULT_LENS_PROMO = {
  title: "Популярные контактные линзы",
  description: "",
  href: catalogHref("kontaktnye-linzy"),
  endsAt: null as string | null,
};

/** Дата из админки — последний день акции (YYYY-MM-DD), по времени салонов (Москва). */
function promoEndDate(endsAt: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(endsAt) ? `${endsAt}T23:59:59+03:00` : endsAt);
}

function isPromoExpired(endsAt: string | null): boolean {
  if (!endsAt) return false;
  const end = promoEndDate(endsAt).getTime();
  return !Number.isFinite(end) || Date.now() > end;
}

function formatPromoEyebrow(endsAt: string | null): string {
  if (!endsAt) return "Акция";
  const date = promoEndDate(endsAt);
  if (Number.isNaN(date.getTime())) return "Акция";
  return `Акция · до ${new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Moscow",
  }).format(date)}`;
}

// Asymmetric category grid cells. Layout (desktop):
//   ┌────────────┬───────────────────────┐
//   │            │  Солнцезащитные       │  (wide top-right)
//   │  Женские   ├───────────┬───────────┤
//   │  оправы    │  Мужские  │  Детские  │
//   │            │  оправы   │  очки     │
//   └────────────┴───────────┴───────────┘
// `titlePos: "top" | "bottom"` controls text placement inside the tile.
const frameGenderHref = (gender: "Женские" | "Мужские" | "Детские") =>
  `${catalogHref("opravy")}?${new URLSearchParams({
    gender,
    expand: "gender",
  }).toString()}`;

const CAT_CELLS = [
  {
    slug: "opravy-zhenskie",
    title: "Женские оправы",
    subtitle: "Более 1500 моделей",
    image: "/new_categories_1.webp",
    position: "50% 38%",
    href: frameGenderHref("Женские"),
  },
  {
    slug: "solntsezashchitnye",
    title: "Солнцезащитные очки",
    subtitle: "Новые коллекции 2026",
    image: "/new_categories_2.webp",
    position: "right 25%",
    href: catalogHref("solntsezashchitnye"),
  },
  {
    slug: "opravy-muzhskie",
    title: "Мужские оправы",
    subtitle: "Более 1200 моделей",
    image: "/new_categories_4.webp",
    position: "50% 43%",
    href: frameGenderHref("Мужские"),
  },
  {
    slug: "detskie-ochki",
    title: "Детские оправы",
    subtitle: "Для заботы о будущем",
    image: "/new_categories_3.webp",
    position: "64% 37%",
    href: frameGenderHref("Детские"),
  },
];

function homepageEditor(block: "popular" | "lens" | "promo", region: RegionCode) {
  return `/bitrix/admin/o100_homepage.php?lang=ru&city=${region}#${block}`;
}

function MainV2Page() {
  const initialHomepageData = Route.useLoaderData();
  const recent = articles.slice(0, 2);
  const [aptOpen, setAptOpen] = useState(false);
  const [vtoOpen, setVtoOpen] = useState(false);
  const city = useCityStore((state) => state.city);
  const region = useCityStore((state) => state.region);
  const content = useStorefrontContent();
  const { hero, myopia_banner: myopiaBanner } = content;
  const editing = useAdminEditMode();

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("order") === "1") {
      setAptOpen(true);
    }
  }, []);

  const homepage = useQuery({
    queryKey: ["homepage", city, region],
    queryFn: () => getHomepageData(city, region),
    initialData: region === DEFAULT_REGION ? initialHomepageData : undefined,
  });
  const { popularModels = [], contactLensProducts = [], lensPromo = null } = homepage.data ?? {};
  const popularLoading = homepage.isPending;
  const popularError = homepage.isError || homepage.data?.popularModelsUnavailable;

  return (
    <div className="home-page">
      <style>{homepageImageryCss}</style>
      <section className="o100-hero-grid" aria-labelledby="home-hero-title">
        <HomepageHeroPhotos first={hero.image_first} second={hero.image_second} />
        <AdminEditableArea
          className="o100-hero-copy min-w-0"
          href={siteContentEditor("hero")}
          label="Редактировать главный баннер"
          action="Редактировать баннер"
        >
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-foreground">
            {hero.eyebrow}
          </p>
          <h1 id="home-hero-title" className="o100-hero-title mb-3 font-serif font-bold tracking-tight text-foreground">
            {hero.headline}
            <br />
            {hero.subline} <span className="text-[#a83232] dark:text-[#ffa9a9]">{hero.accent}</span>
          </h1>
          <p className="mb-4 max-w-[460px] text-base leading-snug text-foreground lg:mb-6 lg:text-lg">
            {hero.description}
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setAptOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#a83232] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#8d2727] cursor-pointer"
            >
              {hero.button}
            </button>
            <a
              href={catalogHomeHref(city)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-foreground px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Смотреть каталог <ArrowRight aria-hidden className="size-4 shrink-0" />
            </a>
            {VIRTUAL_TRY_ON_ENABLED && <a
              href={catalogHref("opravy", city)}
              className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold border border-foreground text-foreground bg-transparent hover:bg-foreground hover:text-background transition-colors"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M2.402 2.652a.25.25 0 0 0-.25.25v2a.75.75 0 1 1-1.5 0v-2c0-.966.784-1.75 1.75-1.75h2a.75.75 0 1 1 0 1.5h-2Zm11.146.25a.25.25 0 0 0-.25-.25h-2a.75.75 0 0 1 0-1.5h2c.967 0 1.75.784 1.75 1.75v2a.75.75 0 0 1-1.5 0v-2ZM2.402 14.048a.25.25 0 0 1-.25-.25v-2a.75.75 0 1 0-1.5 0v2c0 .966.784 1.75 1.75 1.75h2a.75.75 0 0 0 0-1.5h-2Zm10.896 0a.25.25 0 0 0 .25-.25v-2a.75.75 0 0 1 1.5 0v2a1.75 1.75 0 0 1-1.75 1.75h-2a.75.75 0 0 1 0-1.5h2ZM8 7.25a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 1.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-3.75 4.5a3.75 3.75 0 1 1 7.5 0h-1.5a2.25 2.25 0 1 0-4.5 0h-1.5Z"
                  fill="currentColor"
                />
              </svg>
              Примерить онлайн
            </a>}
          </div>

          <div className="o100-hero-stats">
            <div className="flex min-w-0 items-start gap-1.5 sm:gap-2.5">
              <span className="flex size-6 shrink-0 sm:size-8 items-center justify-center rounded-full bg-brand/10 text-brand">
                <Users size={16} strokeWidth={1.75} />
              </span>
              <div className="flex min-w-0 flex-col">
                <strong className="font-serif text-base sm:text-lg leading-[1.1] text-foreground">
                  90 тыс+
                </strong>
                <span className="mt-0.5 text-xs leading-tight text-foreground">
                  довольных клиентов
                </span>
              </div>
            </div>

            {city !== "nvk" && (
              <TBankWidget className="mt-0 self-start gap-1 px-1.5 py-1.5 [&>img]:size-5 [&>svg]:hidden [&>span]:text-xs [&>span]:leading-tight sm:gap-2 sm:px-2 sm:[&>img]:size-8" />
            )}

            <div className="flex min-w-0 items-start gap-1.5 sm:gap-2.5">
              <span className="flex size-6 shrink-0 sm:size-8 items-center justify-center rounded-full bg-brand/10 text-brand">
                <Award size={16} strokeWidth={1.75} />
              </span>
              <div className="flex min-w-0 flex-col">
                <strong className="font-serif text-base sm:text-lg leading-[1.1] text-foreground">
                  20+ лет
                </strong>
                <span className="mt-0.5 text-xs leading-tight text-foreground">
                  заботы о вашем зрении
                </span>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-1.5 sm:gap-2.5">
              <span className="flex size-6 shrink-0 sm:size-8 items-center justify-center rounded-full bg-brand/10 text-brand">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                  <path d="M15 18H9" />
                  <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H15" />
                  <circle cx="17" cy="18" r="2" />
                  <circle cx="7" cy="18" r="2" />
                </svg>
              </span>
              <div className="flex min-w-0 flex-col">
                <strong className="font-serif text-base sm:text-lg leading-[1.1] text-foreground">
                  Доставка
                </strong>
                <span className="mt-0.5 text-xs leading-tight text-foreground">
                  по всей России
                </span>
              </div>
            </div>
          </div>
        </AdminEditableArea>
      </section>

      <section id="services" aria-labelledby="home-services-title" className="storefront-container scroll-mt-24 py-8 lg:py-12">
        <h2 id="home-services-title" className="mb-4 font-serif text-2xl lg:text-3xl">Услуги</h2>
        <div className="grid gap-4 lg:min-h-[clamp(288px,24vw,324px)] lg:grid-cols-[minmax(0,39fr)_minmax(0,61fr)] lg:gap-[18px]">
          <div className="flex min-w-0 flex-col">
            <AdminEditAction className="mb-2" href={siteContentEditor("myopia_banner")}
              label="Редактировать карточку контроля миопии" action="Редактировать" />
            <a href={myopiaBanner.link} className={`${SERVICE_CARD_STYLE} flex flex-1 flex-col bg-cream`}>
              <div className="relative aspect-[5/3] overflow-hidden sm:aspect-auto sm:min-h-[clamp(192px,30vw,256px)] lg:min-h-0 lg:flex-1">
                <img src={myopiaBanner.image} alt="" loading="lazy"
                  className={`${SERVICE_IMAGE_STYLE} object-[66%_36%] sm:object-[66%_24%] lg:object-[66%_36%]`} />
              </div>
              <span className="flex min-h-[74px] items-center justify-between gap-3 px-4 py-3 sm:min-h-[82px] sm:px-5">
                <span className="font-serif text-xl leading-tight sm:text-2xl">{myopiaBanner.headline} {myopiaBanner.subline}</span>
                <ArrowRight aria-hidden="true" className={SERVICE_ARROW_STYLE} />
              </span>
            </a>
          </div>
          <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:gap-[18px]">
            {HOME_SERVICES.map(({ slug, title, image, position }) => {
              const cardClass = `${SERVICE_CARD_STYLE} grid min-h-[104px] grid-cols-[minmax(0,43fr)_minmax(0,57fr)] bg-card text-sm font-medium sm:min-h-[112px] sm:text-base`;
              const content = (
                <>
                  <span className="relative overflow-hidden">
                    <img src={image} alt="" loading="lazy" className={SERVICE_IMAGE_STYLE}
                      style={{ objectPosition: position }} />
                  </span>
                  <span className="relative flex min-w-0 items-center py-4 pl-4 pr-9 leading-snug">
                    <span>{title}</span>
                    <ArrowRight aria-hidden="true" className={`${SERVICE_ARROW_STYLE} absolute bottom-3 right-3`} />
                  </span>
                </>
              );
              return slug === "priem-vracha" ? (
                <button key={slug} type="button" className={cardClass} onClick={() => setAptOpen(true)}>
                  {content}
                </button>
              ) : (
                <a key={slug} href={serviceHref(slug, city)} className={cardClass}>
                  {content}
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <section id="promotions" aria-labelledby="home-promotions-title" className="storefront-container scroll-mt-24 pb-8 lg:pb-12">
        <MainV2PromoBlock />
      </section>

      {region === "spb" && (
        <section id="lens-selection" aria-labelledby="home-lens-selection-title" className="storefront-container pb-8 lg:pb-12">
          <h2 id="home-lens-selection-title" className="mb-4 font-serif text-2xl">Подбор очковых линз</h2>
          <Suspense fallback={<p role="status">Загружаем подбор линз…</p>}>
            <HomeLensWizard open inline city={city} onClose={() => {}} />
          </Suspense>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. CATEGORIES — Подберите свои идеальные очки (1:1 with screenshot)
         ───────────────────────────────────────────────────────────── */}
      <section id="home-categories" aria-labelledby="home-categories-title" className="bg-cream py-8 lg:py-20">
        <div className="storefront-container">
          <Reveal className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 lg:mb-10">
            <div>
              <div
                className="text-[11px] uppercase tracking-[0.22em] mb-3"
                style={{ color: "var(--brand)" }}
              >
                Категории
              </div>
              <h2
                id="home-categories-title"
                className="font-serif text-foreground"
                style={{
                  fontSize: "clamp(28px, 3.6vw, 44px)",
                  lineHeight: 1.1,
                  letterSpacing: "-0.01em",
                }}
              >
                Подберите свои идеальные очки
              </h2>
            </div>
            <nav aria-label="Каталоги товаров" className="flex flex-wrap gap-x-4 text-sm font-medium text-brand">
              <a href={catalogHomeHref(city)} className="inline-flex min-h-11 items-center hover:underline">
                Весь каталог
              </a>
              <a href={catalogHref("kontaktnye-linzy", city)} className="inline-flex min-h-11 items-center hover:underline">
                Контактные линзы
              </a>
              {city === "spb" && (
                <a href={PROGRESSIVE_CATALOG} className="inline-flex min-h-11 items-center hover:underline">
                  Прогрессивные линзы
                </a>
              )}
            </nav>
          </Reveal>

          {/* Grid layout per screenshot: tall left + wide top-right + 2 bottom-right tiles */}
          <style>{`
            .o100-cat-grid{
              display:grid;
              gap:12px;
              grid-template-columns:repeat(2,minmax(0,1fr));
            }
            @media (min-width:1024px){
              .o100-cat-grid{
                gap:16px;
                grid-template-columns:1.15fr 0.95fr 0.95fr;
                grid-template-rows:repeat(2, 1fr);
                grid-template-areas:
                  "women  sun     sun"
                  "women  men     kids";
                grid-auto-rows:initial;
                min-height:660px;
              }
              .o100-cat-area-women{grid-area:women}
              .o100-cat-area-sun{grid-area:sun}
              .o100-cat-area-men{grid-area:men}
              .o100-cat-area-kids{grid-area:kids}
            }
          `}</style>
          <div className="o100-cat-grid">
            <Reveal className="o100-cat-area-women">
              <CategoryTile cell={CAT_CELLS[0]} />
            </Reveal>
            <Reveal delay={80} className="o100-cat-area-sun">
              <CategoryTile cell={CAT_CELLS[1]} />
            </Reveal>
            <Reveal delay={160} className="o100-cat-area-men">
              <CategoryTile cell={CAT_CELLS[2]} />
            </Reveal>
            <Reveal delay={240} className="o100-cat-area-kids">
              <CategoryTile cell={CAT_CELLS[3]} />
            </Reveal>
          </div>

          <CityCatalogNav className="mt-6" />
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          3. POPULAR MODELS — Хиты продаж (cream bg, header w/ nav arrows)
         ───────────────────────────────────────────────────────────── */}
      <section style={{ background: "var(--cream)", padding: "clamp(56px, 7vw, 96px) 0" }}>
        <style>{`
          .o100-nav-btn{transition:background-color 0.2s,color 0.2s,border-color 0.2s}
          .o100-nav-btn:hover{background:var(--brand)!important;color:#fff!important;border-color:var(--brand)!important}
          .o100-podrobnee:hover{color:var(--foreground)!important}
          .group:hover .o100-podrobnee{color:var(--foreground)!important}
        `}</style>
        <div className="storefront-container">
          <AdminEditableArea href={homepageEditor("popular", region)} label="Редактировать подборку популярных моделей" action="Редактировать подборку">
            <MainV2HitsCarousel products={popularModels} status={popularLoading ? "loading" : popularError ? "error" : "empty"} />
          </AdminEditableArea>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          6a. CONTACT LENS CAROUSEL — real products from catalog data
         ───────────────────────────────────────────────────────────── */}
      {(contactLensProducts.length > 0 || editing) && (
        <section
          id="lens-promo"
          style={{ background: "var(--cream)", padding: "clamp(56px, 7vw, 96px) 0" }}
        >
          <div className="storefront-container">
            <MainV2ContactLensCarousel products={contactLensProducts} promo={lensPromo} region={region} />
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. Почему нам доверяют
         ───────────────────────────────────────────────────────────── */}
      <section aria-label="Почему нам доверяют" style={{ background: "var(--cream)", padding: "clamp(56px, 7vw, 96px) 0" }}>
        <div className="storefront-container">
          <div className="grid gap-10 lg:gap-14" style={{ gridTemplateColumns: "1fr" }}>
            <style>{`
              .o100-trust-grid{display:grid;gap:40px;grid-template-columns:1fr}
              @media (min-width:1024px){
                .o100-trust-grid{grid-template-columns:1fr 1.6fr;gap:72px;align-items:start}
              }
              .o100-trust-items{display:grid;gap:28px;grid-template-columns:1fr}
              @media (min-width:480px){.o100-trust-items{grid-template-columns:repeat(2,minmax(0,1fr))}}
              @media (min-width:768px){
                .o100-trust-items{grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
              }
              .o100-trust-cell .o100-trust-icon{
                transition: background-color 200ms ease, transform 200ms ease;
              }
              .o100-trust-cell:hover .o100-trust-icon{
                background: color-mix(in oklab, var(--brand) 18%, transparent);
                transform: translateY(-1px);
              }
            `}</style>
            <div className="o100-trust-grid">
              {/* Left — heading */}
              <Reveal>
                <div
                  className="text-[11px] uppercase tracking-[0.22em] mb-4"
                  style={{ color: "var(--brand)" }}
                >
                  Почему нам доверяют
                </div>
                <h2
                  className="font-serif text-foreground"
                  style={{
                    fontSize: "clamp(28px, 3.4vw, 42px)",
                    lineHeight: 1.05,
                    letterSpacing: "-0.015em",
                    marginBottom: 18,
                  }}
                >
                  Профессионализм.
                  <br />
                  Качество. <em style={{ fontStyle: "italic", fontWeight: 400 }}>Забота.</em>
                </h2>
                <p
                  className="text-muted-foreground"
                  style={{
                    fontSize: 15,
                    lineHeight: 1.55,
                    maxWidth: 380,
                  }}
                >
                  Работаем с&nbsp;2006&nbsp;года.
                </p>
              </Reveal>

              <div className="o100-trust-items">
                {TRUST_REASONS.map(({ Icon, title, text, href, linkLabel }) => (
                  <div key={title} className="o100-trust-cell flex flex-col">
                    <span
                      aria-hidden="true"
                      className="o100-trust-icon flex items-center justify-center rounded-full mb-5"
                      style={{
                        width: 52,
                        height: 52,
                        background: "color-mix(in oklab, var(--brand) 10%, transparent)",
                        color: "var(--brand)",
                      }}
                    >
                      <Icon size={22} strokeWidth={1.5} />
                    </span>
                    <h3
                      className="font-serif text-foreground"
                      style={{
                        fontSize: 17,
                        marginBottom: 8,
                        lineHeight: 1.2,
                        letterSpacing: "-0.005em",
                        fontWeight: 500,
                      }}
                    >
                      {title}
                    </h3>
                    <p
                      className="text-muted-foreground"
                      style={{ fontSize: 13, lineHeight: 1.5 }}
                    >
                      {text}
                    </p>
                    <a
                      href={href ?? serviceHref("diagnostika", city)}
                      className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4"
                    >
                      {linkLabel}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div id="salons" className="scroll-mt-24">
        <SalonsSection />
      </div>

      {/* ─────────────────────────────────────────────────────────────
          8. JOURNAL — Полезные статьи
         ───────────────────────────────────────────────────────────── */}
      <section
        className="storefront-container py-16 lg:py-20"
        style={{ background: "var(--background)" }}
      >
        <Reveal className="flex items-end justify-between mb-8 gap-4">
          <div>
            <div
              className="text-[11px] uppercase tracking-[0.2em] mb-2"
              style={{ color: "var(--brand)" }}
            >
              Блог
            </div>
            <h2 className="font-serif text-3xl lg:text-4xl">Полезные статьи</h2>
          </div>
          <Link
            to="/blog"
            className="hidden sm:inline-flex items-center gap-1 text-sm hover:text-brand"
          >
            Все статьи <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
        <div className="grid md:grid-cols-2 gap-8">
          {recent.map((a, i) => (
            <Reveal key={a.slug} delay={i * 100}>
              <Link
                to="/blog/$category/$slug"
                params={{ category: a.categorySlug, slug: a.slug }}
                className="group block md:flex md:items-stretch md:gap-6 rounded-2xl overflow-hidden bg-cream"
              >
                <div className="md:w-2/5 shrink-0 aspect-[4/3] md:aspect-auto overflow-hidden">
                  <img
                    src={a.cover}
                    alt={a.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="flex-1 p-5 md:p-6 flex flex-col">
                  <h3 className="font-serif text-xl group-hover:text-brand transition-colors">
                    {a.title}
                  </h3>
                  <span className="text-xs text-muted-foreground mt-2">{a.category}</span>
                  <p className="text-sm text-muted-foreground mt-3 flex-1">{a.excerpt}</p>
                  <span
                    className="inline-flex items-center gap-1 mt-4 text-sm font-medium"
                    style={{ color: "var(--brand)" }}
                  >
                    Читать статью <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <AppointmentModal open={aptOpen} onOpenChange={setAptOpen} />
      {VIRTUAL_TRY_ON_ENABLED && <VirtualTryOnModal
        open={vtoOpen}
        onClose={() => setVtoOpen(false)}
        vtoSku="rayban_aviator_or_vertFlash"
      />}
    </div>
  );
}

/**
 * Carousel wrapper for main-v2 Popular Models. Header row places nav arrows
 * inline with the "Смотреть все" link, per the design screenshot.
 */
function MainV2HitsCarousel({ products, status }: {
  products: Product[];
  status: "loading" | "empty" | "error";
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const city = useCityStore((state) => state.city);
  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };
  const navBtn = "o100-nav-btn flex items-center justify-center rounded-full bg-background";
  const navBtnStyle = {
    width: 40,
    height: 40,
    border: "1px solid var(--border)",
    color: "var(--foreground)",
  } as const;

  return (
    <section aria-label="Популярные модели">
      <Reveal className="flex items-end justify-between gap-4 mb-8 lg:mb-10">
        <div>
          <div
            className="text-[11px] uppercase tracking-[0.22em] mb-3"
            style={{ color: "var(--brand)" }}
          >
            Хиты продаж
          </div>
          <h2
            className="font-serif text-foreground"
            style={{
              fontSize: "clamp(28px, 3.4vw, 42px)",
              lineHeight: 1.1,
              letterSpacing: "-0.01em",
            }}
          >
            Популярные модели
          </h2>
        </div>
        <div className="flex items-center gap-4">
          <a
            href={catalogHref("opravy", city)}
            className="inline-flex items-center gap-1.5 text-sm font-medium"
            style={{ color: "var(--brand)" }}
          >
            Смотреть все <ArrowRight className="h-4 w-4" />
          </a>
          {products.length > 1 && <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              aria-label="Назад"
              className={navBtn}
              style={navBtnStyle}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              aria-label="Вперёд"
              className={navBtn}
              style={navBtnStyle}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>}
        </div>
      </Reveal>
      {products.length === 0 ? (
        <p role="status" className="rounded-md border border-border bg-surface p-4 text-sm text-muted-foreground">
          {status === "loading"
            ? "Загружаем популярные модели…"
            : status === "error"
              ? "Подборка временно недоступна. Посмотрите оправы в каталоге."
              : "В подборке пока нет моделей. Посмотрите оправы в каталоге."}
        </p>
      ) : (
      <Reveal delay={120}>
        <div
          ref={scroller}
          className="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-2 -mx-4 px-4 lg:mx-0 lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {products.map((p) => (
            <div
              key={p.slug}
              className="snap-start shrink-0 w-[70%] sm:w-[42%] md:w-[31%] lg:w-[23.5%]"
            >
              <ProductCard product={p} city={city} showPurchase />
            </div>
          ))}
        </div>
      </Reveal>
      )}
    </section>
  );
}

function MainV2ContactLensCarousel({
  products,
  promo,
  region,
}: {
  products: Product[];
  promo: HomepageLensPromo | null;
  region: RegionCode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const city = useCityStore((state) => state.city);
  // Главная пререндерится при деплое, поэтому срок акции проверяем и в браузере:
  // после даты окончания блок сам возвращается к обычной подборке.
  const [promoDateCheck, setPromoDateCheck] = useState<{ promo: HomepageLensPromo | null; expired: boolean }>();
  useEffect(() => setPromoDateCheck({ promo, expired: isPromoExpired(promo?.endsAt ?? null) }), [promo]);
  const checkedPromo = promoDateCheck?.promo === promo ? promoDateCheck : undefined;
  // Проверенные условия MiSight показаны в спецпредложениях, без дублирования старой записи из админки.
  const activePromo = city === "spb" && promo && !checkedPromo?.expired &&
    !isLegacyEyewearOffer(promo.title) && !isMisightOffer(promo.title, promo.href) ? promo : null;
  const lensPromo = activePromo ?? DEFAULT_LENS_PROMO;
  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div>
      <style>{`
        .o100-lens-nav-btn{
          transition:background-color 200ms ease, color 200ms ease, border-color 200ms ease;
        }
        .o100-lens-nav-btn:hover{
          background:var(--brand)!important;
          color:#fff!important;
          border-color:var(--brand)!important;
        }
        .o100-lens-scroller{
          padding-top:24px;
          padding-bottom:32px;
          margin-top:-24px;
          margin-bottom:-24px;
        }
      `}</style>
      <Reveal className="flex items-end justify-between gap-4 mb-8 lg:mb-10">
        <AdminEditableArea
          href={region === "nvk" ? undefined : homepageEditor("promo", "spb")}
          label="Редактировать оформление акции на контактные линзы"
          action="Редактировать акцию"
        >
          <div
            className="text-[11px] uppercase tracking-[0.22em] mb-3"
            style={{ color: "var(--brand)" }}
          >
            {activePromo ? formatPromoEyebrow(activePromo.endsAt) : "Контактные линзы"}
          </div>
          <h2
            className="font-serif text-foreground"
            style={{
              fontSize: "clamp(28px, 3.4vw, 42px)",
              lineHeight: 1.1,
              letterSpacing: "-0.01em",
            }}
          >
            {lensPromo.title}
          </h2>
          {lensPromo.description && (
            <p
              className="mt-3 max-w-[36rem] text-sm text-muted-foreground"
              style={{ lineHeight: 1.55 }}
            >
              {lensPromo.description}
            </p>
          )}
          {activePromo?.ctaLabel && activePromo.ctaHref && (
            <div className="mt-5 max-w-[36rem]">
              <a
                href={activePromo.ctaHref}
                {...(/^https?:\/\//.test(activePromo.ctaHref)
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                {activePromo.ctaLabel} <ArrowRight className="h-4 w-4" />
              </a>
              {activePromo.ctaNote && (
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                  {activePromo.ctaNote}
                </p>
              )}
            </div>
          )}
        </AdminEditableArea>
        <div className="flex items-center gap-4">
          <a
            href={regionalCatalogHref(lensPromo.href, city)}
            className="o100-lens-all-link hidden sm:inline-flex items-center gap-1.5 text-sm font-medium"
            style={{ color: "var(--brand)" }}
          >
            Все линзы <ArrowRight className="h-4 w-4" />
          </a>
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              aria-label="Назад"
              className="o100-lens-nav-btn flex items-center justify-center rounded-full bg-background"
              style={{
                width: 40,
                height: 40,
                border: "1px solid var(--border)",
                color: "var(--foreground)",
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              aria-label="Вперед"
              className="o100-lens-nav-btn flex items-center justify-center rounded-full bg-background"
              style={{
                width: 40,
                height: 40,
                border: "1px solid var(--border)",
                color: "var(--foreground)",
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Reveal>
      <Reveal delay={120}>
        <AdminEditableArea
          href={homepageEditor("lens", region)}
          label="Редактировать подборку контактных линз"
          action="Редактировать подборку"
        >
          <div
            ref={scroller}
            className="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory o100-lens-scroller -mx-4 px-4 lg:mx-0 lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {products.map((product) => (
              <div
                key={product.slug}
                className="snap-start shrink-0 w-[72%] first:ml-2 last:mr-2 sm:w-[44%] md:w-[31%] lg:w-[23.5%] lg:first:ml-6 lg:last:mr-6"
              >
                <ProductCard product={product} city={city} compactLensPreview showPurchase />
              </div>
            ))}
          </div>
        </AdminEditableArea>
      </Reveal>
      <div className="mt-6 sm:hidden">
        <a
          href={regionalCatalogHref(lensPromo.href, city)}
          className="inline-flex items-center gap-1.5 text-sm font-medium"
          style={{ color: "var(--brand)" }}
        >
          Все линзы <ArrowRight className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}

function CategoryTile({ cell }: { cell: (typeof CAT_CELLS)[number] }) {
  const city = useCityStore((state) => state.city);
  return (
    <a
      href={regionalCatalogHref(cell.href, city)}
      className="o100-cat-tile group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <div className="relative aspect-[5/3] lg:aspect-auto lg:min-h-0 lg:flex-1 overflow-hidden bg-cream">
        <img
          src={cell.image}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
          style={{ objectPosition: cell.position }}
        />
      </div>
      <div className="o100-cat-label flex shrink-0 items-center justify-between gap-2 p-2.5 lg:p-4">
        <div className="min-w-0">
          <h3 className="break-words font-serif text-sm font-medium leading-tight max-[359px]:text-[13px] sm:text-base lg:text-[clamp(22px,2.2vw,30px)]">
            {cell.title}
          </h3>
          <p className="mt-1 hidden lg:block text-sm leading-snug text-muted-foreground">{cell.subtitle}</p>
        </div>
        <ArrowRight aria-hidden="true" className="size-4 shrink-0 max-[359px]:hidden" />
      </div>
    </a>
  );
}

function HeadphonesPromoCard({ button }: { button: string }) {
  return (
    <article className="overflow-hidden rounded-[20px] border border-border bg-cream">
      {/* Картинку не обрезаем: в углу логотип Essilor. */}
      <img
        src={HEADPHONES_PROMO.image}
        alt="Девочка в очках и наушниках с кошачьими ушками, логотип Essilor"
        loading="lazy"
        width={1254}
        height={712}
        className="h-auto w-full"
      />
      <div className="p-6 sm:p-8 xl:p-12">
        <h3 className="font-serif text-[clamp(2rem,3.6vw,3rem)] font-medium leading-[1.08] tracking-tight text-brand">
          {HEADPHONES_PROMO.title}
        </h3>
        <p className="mt-3 font-serif text-[clamp(1.25rem,2vw,1.6rem)] leading-tight">{HEADPHONES_PROMO.condition}</p>
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-foreground sm:max-lg:text-base xl:text-base">
          {HEADPHONES_PROMO.paragraphs.map((text) => <p key={text}>{text}</p>)}
        </div>
        <p className="mt-4 border-t border-border pt-4 text-sm leading-relaxed text-foreground">
          {HEADPHONES_PROMO.note}
        </p>
        <Link
          to="/contacts/"
          search={HEADPHONES_PROMO.salonsSearch}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full bg-brand px-5 py-3 text-center text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none sm:w-fit sm:px-6"
        >
          {button} <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      </div>
    </article>
  );
}

function MainV2PromoBlock() {
  const city = useCityStore((state) => state.city);
  // Временная акция — только для выбранного Санкт-Петербурга, не для «Всей России».
  const showHeadphones = useCityStore((state) => state.region) === "spb";
  const content = useStorefrontContent();
  // Карточки редактируются в админке: у Новокузнецка свой список.
  const specialsBlock = city === "nvk" ? "specials_nvk" : "specials";
  const main = content.specials_main;
  const cards = content[specialsBlock].cards;
  const hasRegionalPromotions = cards.length > 0;

  return (
    <>
      <h2 id="home-promotions-title" className="mb-5 font-serif text-2xl sm:mb-6 lg:mb-7 lg:text-3xl">
        Специальные предложения
      </h2>
      <div className="mb-3 flex flex-wrap gap-2 empty:hidden">
        <AdminEditAction href={siteContentEditor(specialsBlock)}
          label="Редактировать карточки специальных предложений" action="Редактировать карточки" />
        <AdminEditAction href={siteContentEditor("specials_main")}
          label={showHeadphones ? "Редактировать карточку «−20%»" : "Редактировать крупную карточку специальных предложений"}
          action={showHeadphones ? "Редактировать карточку «−20%»" : "Редактировать крупную карточку"} />
      </div>
      <div className={`grid gap-4 lg:gap-5 ${hasRegionalPromotions ? "lg:grid-cols-2" : ""}`}>
        {showHeadphones ? <HeadphonesPromoCard button={main.button} /> : <article
          id={EYEWEAR_PROMO.id}
          className={`grid scroll-mt-24 overflow-hidden rounded-[20px] border border-border bg-cream ${hasRegionalPromotions ? "lg:grid-rows-[auto_1fr]" : "lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]"}`}
        >
          {/* Фото не увеличиваем и прижимаем к правому краю, где стоит семья: обрезается только пустая
              стена слева. Рядом со списком акций рамку не тянем на высоту колонки, иначе от широкого
              фото остаётся узкая полоса без половины семьи. */}
          <div
            className={`relative aspect-[3/2] overflow-hidden sm:aspect-auto sm:h-[clamp(15rem,37vw,22rem)] lg:h-auto ${hasRegionalPromotions ? "lg:aspect-[5/4]" : ""}`}
          >
            <img
              src="/main_banner_v2.webp"
              alt=""
              loading="lazy"
              width={1600}
              height={679}
              className={`absolute inset-0 size-full object-cover object-[100%_30%] ${hasRegionalPromotions ? "" : "lg:object-[81%_50%] xl:object-[91%_50%]"}`}
            />
          </div>
          <div className={`p-6 sm:p-8 xl:p-12 ${hasRegionalPromotions ? "lg:self-center" : ""}`}>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-brand-600 dark:text-brand-300">СПЕЦИАЛЬНОЕ ПРЕДЛОЖЕНИЕ</p>
            <p className="mt-2 font-serif text-[clamp(3.25rem,6vw,4.5rem)] font-medium leading-none tracking-tight text-brand">
              {main.discount}
            </p>
            <h3 className="mt-3 font-serif text-[clamp(1.6rem,2.8vw,2.25rem)] leading-[1.12]">
              {main.title}
            </h3>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-foreground sm:max-lg:text-base xl:text-base">
              <p>{main.text}</p>
              <p>{main.note}</p>
            </div>
            <p className="mt-4 border-t border-border pt-4 text-sm leading-relaxed text-foreground">
              {main.extra}
            </p>
            <a
              href={main.link}
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full bg-brand px-5 py-3 text-center text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none sm:w-fit sm:px-6"
            >
              {main.button} <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
          </div>
        </article>}
        {/* Одну-две карточки не растягиваем на всю высоту крупной. */}
        {hasRegionalPromotions && <div className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-1 ${showHeadphones ? "xl:grid-cols-2" : ""} ${cards.length < 3 ? "content-start" : ""}`}>
          {showHeadphones && (
            <a id={EYEWEAR_PROMO.id} href={main.link} className="flex scroll-mt-24 flex-col rounded-xl border border-border bg-cream p-3 transition-colors hover:border-brand lg:p-5">
              <h3 className="font-serif text-base font-medium leading-tight lg:text-lg">
                <span className="text-brand">{main.discount}</span> {main.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground lg:text-sm">{main.text} {main.note}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground lg:text-sm">{main.extra}</p>
              <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-brand">
                {main.button} <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
              </span>
            </a>
          )}
          {cards.map((card, index) => (
            <a key={`${index}-${card.href}`} href={card.href} className="flex flex-col rounded-xl border border-border bg-cream p-3 transition-colors hover:border-brand lg:p-5">
              {card.badge && <span className="mb-1 text-xs font-medium text-muted-foreground">{card.badge}</span>}
              <h3 className="font-serif text-base font-medium leading-tight lg:text-lg">{card.title}</h3>
              {card.text && <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-muted-foreground lg:text-sm">
                {card.text}
              </p>}
              <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-brand">
                {card.button || "Подробнее"} <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
              </span>
            </a>
          ))}
        </div>}
      </div>
    </>
  );
}
