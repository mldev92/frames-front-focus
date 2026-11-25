import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Microscope,
  HeartHandshake,
  Glasses,
  Wrench,
} from "lucide-react";
import { SalonsSection } from "@/components/SalonsSection";
import { AdminEditAction, AdminEditableArea } from "@/components/AdminEditableArea";
import { ProductCard } from "@/components/ProductCard";
import { AppointmentModal } from "@/components/AppointmentModal";
import { VirtualTryOnModal } from "@/components/VirtualTryOnModal";
import { VIRTUAL_TRY_ON_ENABLED } from "@/lib/runtime";
import { Reveal } from "@/components/Reveal";
import { catalogHomeHref, catalogHref, regionalCatalogHref } from "@/data/categories";
import { articles } from "@/data/articles";
import { serviceHref } from "@/data/services";
import { Calendar, Users, Award, Phone } from "lucide-react";
import { matchesMisightHomepagePromo, promotions } from "@/data/promotions";
import { TBankWidget } from "@/components/TBankWidget";
import type { Product } from "@/data/types";
import { siteContentEditor, storefrontContact, useStorefrontContent } from "@/lib/storefront-content";
import {
  META_EXTREMIST_NOTE,
  NEWS_CHANNELS,
  NK_SALONS,
  PRIMARY_SALON,
} from "@/data/contact";
import { DEFAULT_REGION, useCityStore, type RegionCode } from "@/lib/store/city";
import { useAdminEditMode } from "@/lib/admin-edit-mode";
import { getHomepageData, type HomepageLensPromo } from "@/lib/api/bitrix";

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
  { slug: "priem-vracha", title: "Запись к врачу", Icon: Calendar },
  { slug: "diagnostika", title: "Диагностика зрения", Icon: Microscope },
  { slug: "podbor-ochkov", title: "Подбор очков", Icon: Glasses },
  { slug: "remont", title: "Ремонт очков", Icon: Wrench },
] as const;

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
    href: frameGenderHref("Женские"),
    titlePos: "bottom" as const,
  },
  {
    slug: "solntsezashchitnye",
    title: "Солнцезащитные очки",
    subtitle: "Новые коллекции 2026",
    image: "/new_categories_2.webp",
    href: catalogHref("solntsezashchitnye"),
    titlePos: "top" as const,
  },
  {
    slug: "opravy-muzhskie",
    title: "Мужские оправы",
    subtitle: "Более 1200 моделей",
    image: "/new_categories_4.webp",
    href: frameGenderHref("Мужские"),
    titlePos: "bottom" as const,
  },
  {
    slug: "detskie-ochki",
    title: "Детские оправы",
    subtitle: "Для заботы о будущем",
    image: "/new_categories_3.webp",
    href: frameGenderHref("Детские"),
    titlePos: "bottom" as const,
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
  const contact = storefrontContact(city, content);
  const { hero, myopia_banner: myopiaBanner } = content;
  const editing = useAdminEditMode();

  const homepage = useQuery({
    queryKey: ["homepage", city, region],
    queryFn: () => getHomepageData(city, region),
    initialData: region === DEFAULT_REGION ? initialHomepageData : undefined,
    // Списки Санкт-Петербурга по умолчанию совпадают со списками «Вся Россия»: не мигаем пустым блоком, пока грузятся свои.
    placeholderData: region === "spb" ? () => initialHomepageData : undefined,
  });
  const { popularModels = [], contactLensProducts = [], lensPromo = null } = homepage.data ?? {};
  const popularLoading = homepage.isPending || (homepage.isPlaceholderData && popularModels.length === 0);
  const popularError = homepage.isError || homepage.data?.popularModelsUnavailable;

  return (
    <div className="home-page">
      {/* ─────────────────────────────────────────────────────────────
          1. HERO — full-bleed banner, text overlaid on left
         ───────────────────────────────────────────────────────────── */}
      <section
        className="relative w-full overflow-hidden"
        style={{
          minHeight: "clamp(440px, 56vw, 680px)",
        }}
      >
        <style>{`
          @keyframes _heroImgPulseV2 {
            0%, 100% { filter: brightness(0.96) contrast(1.00) saturate(1.00); transform: scale(1.00); }
            50%      { filter: brightness(1.06) contrast(1.03) saturate(1.04); transform: scale(1.012); }
          }
          @keyframes _heroLightV2 {
            0%, 100% { opacity: 1.00; background-position:   0% 50%; }
            50%      { opacity: 0.92; background-position: 100% 50%; }
          }
          @keyframes _heroSheenV2 {
            0%   { transform: translateX(-60%) skewX(-14deg); opacity: 0; }
            15%  { opacity: 0.35; }
            55%  { opacity: 0.35; }
            100% { transform: translateX(260%) skewX(-14deg); opacity: 0; }
          }
          @keyframes _heroSunV2 {
            0%, 100% { opacity: 0.45; transform: translate(0,0) scale(1.00); }
            50%      { opacity: 0.70; transform: translate(-12px, 10px) scale(1.06); }
          }
          @keyframes _bannerFadeA {
            0%, 43%  { opacity: 1; }
            50%, 93% { opacity: 0; }
            100%     { opacity: 1; }
          }
          @keyframes _bannerFadeB {
            0%, 43%  { opacity: 0; }
            50%, 93% { opacity: 1; }
            100%     { opacity: 0; }
          }
          .o100-hero-banner {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: right center;
            z-index: 0;
            will-change: filter, transform, opacity;
          }
          .o100-hero-banner-a {
            animation: _heroImgPulseV2 6s ease-in-out infinite, _bannerFadeA 14s ease-in-out infinite;
          }
          .o100-hero-banner-b {
            animation: _heroImgPulseV2 6s ease-in-out infinite, _bannerFadeB 14s ease-in-out infinite;
          }
          .o100-hero-sun {
            position: absolute;
            z-index: 1;
            top: 5%;
            right: 5%;
            width: 520px;
            height: 520px;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(255,225,170,0.95) 0%, rgba(255,195,130,0.55) 35%, rgba(255,170,110,0) 72%);
            mix-blend-mode: screen;
            filter: blur(48px);
            pointer-events: none;
            animation: _heroSunV2 7s ease-in-out infinite;
          }
          .o100-hero-wash {
            position: absolute;
            inset: 0;
            background: linear-gradient(90deg, rgba(245,239,231,0.95) 0%, rgba(245,239,231,0.78) 30%, rgba(245,239,231,0.35) 55%, rgba(245,239,231,0) 75%);
            background-size: 220% 100%;
            z-index: 2;
            animation: _heroLightV2 8s ease-in-out infinite;
          }
          .o100-hero-sheen {
            position: absolute;
            top: 0;
            bottom: 0;
            left: 20%;
            width: 45%;
            z-index: 3;
            background: linear-gradient(100deg, transparent 0%, rgba(255,240,210,0) 20%, rgba(255,240,210,0.55) 50%, rgba(255,240,210,0) 80%, transparent 100%);
            pointer-events: none;
            animation: _heroSheenV2 9s ease-in-out infinite;
          }
          @media (max-width: 767px), (prefers-reduced-motion: reduce) {
            .o100-hero-banner {
              animation: none !important;
              filter: none !important;
              transform: none !important;
            }
            .o100-hero-banner-b {
              opacity: 0 !important;
            }
            .o100-hero-sun {
              display: none !important;
            }
            .o100-hero-wash {
              animation: none !important;
              background: linear-gradient(90deg, rgba(245,239,231,0.94) 0%, rgba(245,239,231,0.82) 38%, rgba(245,239,231,0.42) 62%, rgba(245,239,231,0.08) 100%) !important;
              background-size: 100% 100% !important;
            }
            .o100-hero-sheen {
              display: none !important;
            }
          }
        `}</style>

        <img src={hero.image_first} alt="" className="o100-hero-banner o100-hero-banner-a" />
        <img src={hero.image_second} alt="" className="o100-hero-banner o100-hero-banner-b" />
        {/* Warm "sun" glow on the right — pulsing light source */}
        <div aria-hidden className="o100-hero-sun" />
        {/* Soft left-side wash so text stays legible (pulsing intensity, drifts laterally) */}
        <div aria-hidden className="o100-hero-wash" />
        {/* Diagonal sheen — bright light sweep across visible photo area */}
        <div aria-hidden className="o100-hero-sheen" />

        {/* Text content overlay */}
        <div
          className="relative mx-auto max-w-7xl flex items-center"
          style={{
            zIndex: 2,
            minHeight: "clamp(440px, 56vw, 680px)",
            padding: "clamp(48px, 8vw, 96px) clamp(24px, 5vw, 64px)",
          }}
        >
          <Reveal>
            <AdminEditableArea className="max-w-[520px]" href={siteContentEditor("hero")} label="Редактировать главный баннер" action="Редактировать баннер">
              <span
                className="inline-block text-[11px] font-semibold uppercase tracking-[0.18em] mb-5"
                style={{ color: "var(--brand)" }}
              >
                {hero.eyebrow}
              </span>
              <h1
                className="font-serif font-bold tracking-[-0.02em] text-foreground"
                style={{
                  fontSize: "clamp(40px, 6vw, 72px)",
                  lineHeight: 1.04,
                  marginBottom: 24,
                }}
              >
                {hero.headline}
                <br />
                {hero.subline} <span style={{ color: "var(--brand)" }}>{hero.accent}</span>
              </h1>
              <p
                className="text-muted-foreground"
                style={{
                  fontSize: 18,
                  lineHeight: 1.55,
                  maxWidth: 460,
                  marginBottom: 32,
                }}
              >
                {hero.description}
              </p>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setAptOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ background: "var(--brand)" }}
                >
                  {hero.button}
                </button>
                <a
                  href={catalogHomeHref(city)}
                  className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Смотреть каталог <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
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

              <div
                className={`mt-10 grid grid-cols-2 gap-4 sm:gap-6 ${city === "nvk" ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}
                style={{ maxWidth: 680 }}
              >
                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                    <Users size={16} strokeWidth={1.75} />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <strong className="font-serif text-[18px] leading-[1.1] text-foreground">
                      90 тыс+
                    </strong>
                    <span className="mt-0.5 text-[12px] leading-[1.35] text-muted-foreground">
                      довольных клиентов
                    </span>
                  </div>
                </div>

                {city !== "nvk" && (
                  <TBankWidget className="mt-0 self-start px-2" />
                )}

                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                    <Award size={16} strokeWidth={1.75} />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <strong className="font-serif text-[18px] leading-[1.1] text-foreground">
                      20+ лет
                    </strong>
                    <span className="mt-0.5 text-[12px] leading-[1.35] text-muted-foreground">
                      заботы о вашем зрении
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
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
                    <strong className="font-serif text-[18px] leading-[1.1] text-foreground">
                      Доставка
                    </strong>
                    <span className="mt-0.5 text-[12px] leading-[1.35] text-muted-foreground">
                      по всей России
                    </span>
                  </div>
                </div>
              </div>
            </AdminEditableArea>
          </Reveal>
        </div>
      </section>

      <section id="services" aria-labelledby="home-services-title" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-8 lg:px-8 lg:py-12">
        <h2 id="home-services-title" className="mb-4 font-serif text-2xl lg:text-3xl">Услуги</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {HOME_SERVICES.map(({ slug, title, Icon }) => {
            const cardClass = "group flex min-h-16 min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:border-brand hover:text-brand";
            const content = (
              <>
                <Icon aria-hidden="true" className="size-5 shrink-0 text-brand" />
                <span>{title}</span>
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
          <a href={myopiaBanner.link} className="col-span-2 flex min-h-16 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-brand hover:text-brand md:col-span-1">
            <HeartHandshake aria-hidden="true" className="size-5 shrink-0 text-brand" />
            <span>{myopiaBanner.headline} {myopiaBanner.subline}</span>
          </a>
        </div>
        <AdminEditAction className="mt-3" href={siteContentEditor("myopia_banner")} label="Редактировать вход в контроль миопии" action="Редактировать" />
      </section>

      <section id="promotions" aria-labelledby="home-promotions-title" className="mx-auto max-w-7xl scroll-mt-24 px-4 pb-8 lg:px-8 lg:pb-12">
        <MainV2PromoBlock />
      </section>

      {region === "spb" && (
        <section id="lens-selection" aria-labelledby="home-lens-selection-title" className="mx-auto max-w-7xl px-4 pb-8 lg:px-8 lg:pb-12">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-cream p-5 sm:p-6">
            <div>
              <h2 id="home-lens-selection-title" className="font-serif text-2xl">Поможем подобрать очковые линзы</h2>
              <p className="mt-1 text-sm text-muted-foreground">Ответьте на вопросы и посмотрите подходящие варианты.</p>
            </div>
            <Link to="/podbor-linz" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground hover:opacity-90">
              Начать подбор <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. CATEGORIES — Подберите свои идеальные очки (1:1 with screenshot)
         ───────────────────────────────────────────────────────────── */}
      <section id="home-categories" aria-labelledby="home-categories-title" className="bg-cream py-8 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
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
                min-height:600px;
              }
              .o100-cat-area-women{grid-area:women}
              .o100-cat-area-sun{grid-area:sun}
              .o100-cat-area-men{grid-area:men}
              .o100-cat-area-kids{grid-area:kids}
            }
            .o100-cat-btn{transition:background-color 0.25s,color 0.25s,border-color 0.25s}
            .o100-cat-tile:hover .o100-cat-btn{background:white!important;color:var(--foreground)!important;border-color:white!important}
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
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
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
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <MainV2ContactLensCarousel products={contactLensProducts} promo={lensPromo} region={region} />
          </div>
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. Почему нам доверяют
         ───────────────────────────────────────────────────────────── */}
      <section aria-label="Почему нам доверяют" style={{ background: "var(--cream)", padding: "clamp(56px, 7vw, 96px) 0" }}>
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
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
        className="mx-auto max-w-7xl px-4 lg:px-8 py-16 lg:py-20"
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

      {/* ─────────────────────────────────────────────────────────────
          9. BOTTOM CTA STRIP — appointment / contact / newsletter
         ───────────────────────────────────────────────────────────── */}
      <section style={{ background: "var(--cream)", padding: "clamp(40px, 6vw, 72px) 0" }}>
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <div className="grid md:grid-cols-3 gap-5">
            {/* 1. Appointment */}
            <div
              className="rounded-2xl bg-background p-6 flex items-start justify-between gap-4"
              style={{ boxShadow: "0 1px 2px rgba(0,0,0,0.02), 0 8px 24px -16px rgba(0,0,0,0.08)" }}
            >
              <div className="flex-1">
                <div className="font-serif text-lg" style={{ lineHeight: 1.2, marginBottom: 8 }}>
                  Запишитесь на проверку зрения
                </div>
                <p className="text-sm text-muted-foreground" style={{ marginBottom: 18 }}>
                  Выберите удобное время и приходите в ближайший салон.
                </p>
                <button
                  type="button"
                  onClick={() => setAptOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
                  style={{ background: "var(--brand)" }}
                >
                  Записаться
                </button>
              </div>
              <span
                className="flex items-center justify-center rounded-full shrink-0"
                style={{
                  width: 56,
                  height: 56,
                  background: "color-mix(in oklab, var(--brand) 10%, transparent)",
                  color: "var(--brand)",
                }}
              >
                <Calendar size={24} strokeWidth={1.5} />
              </span>
            </div>

            {/* 2. Contact */}
            <div
              className="rounded-2xl bg-background p-6 flex flex-col"
              style={{ boxShadow: "0 1px 2px rgba(0,0,0,0.02), 0 8px 24px -16px rgba(0,0,0,0.08)" }}
            >
              <div className="font-serif text-lg" style={{ lineHeight: 1.2, marginBottom: 8 }}>
                Свяжитесь с нами
              </div>
              <a
                href={contact.phone.href}
                className="text-lg font-semibold text-foreground hover:text-brand transition-colors"
              >
                {contact.phone.label}
              </a>
              <p className="text-xs text-muted-foreground mt-1 mb-4">
                {city === "nvk" ? NK_SALONS[0].hours : PRIMARY_SALON.hours}
              </p>
              <a
                href={city === "nvk" ? "/contacts/" : "/optika-spb/"}
                className="mb-4 inline-flex text-xs font-medium text-brand transition-opacity hover:opacity-70"
              >
                {city === "nvk" ? "Салоны в Новокузнецке →" : "Оптика в Санкт-Петербурге →"}
              </a>
              <div className="flex items-center gap-2 mt-auto">
                {(city === "nvk"
                  ? [
                      { name: "Email", href: contact.email.href },
                      { name: "Telegram", href: contact.telegram.href },
                      { name: "MAX", href: contact.max.href },
                    ]
                  : [
                      { name: "Email", href: contact.email.href },
                      { name: "Telegram", href: contact.telegram.href },
                      { name: "MAX", href: contact.max.href },
                    ]
                ).map((m) => (
                  <a
                    key={m.name}
                    href={m.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full text-xs font-medium border border-border px-3 py-1.5 hover:border-brand hover:text-brand transition-colors"
                  >
                    <Phone className="h-3 w-3" />
                    {m.name}
                  </a>
                ))}
              </div>
            </div>

            {/* 3. News channels */}
            <div
              className="rounded-2xl bg-background p-6 flex flex-col"
              style={{ boxShadow: "0 1px 2px rgba(0,0,0,0.02), 0 8px 24px -16px rgba(0,0,0,0.08)" }}
            >
              <div className="font-serif text-lg" style={{ lineHeight: 1.2, marginBottom: 8 }}>
                Новости и акции
              </div>
              <p className="text-sm text-muted-foreground" style={{ marginBottom: 18 }}>
                Публикуем актуальные предложения в наших официальных каналах.
              </p>
              <div className="mt-auto">
                <div className="flex gap-2">
                  <a
                    href={NEWS_CHANNELS.vk.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center rounded-full bg-brand px-4 py-3 text-sm font-semibold text-white"
                  >
                    {NEWS_CHANNELS.vk.label}
                  </a>
                  <a
                    href={NEWS_CHANNELS.instagram.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center rounded-full border border-brand px-4 py-3 text-sm font-semibold text-brand"
                  >
                    {NEWS_CHANNELS.instagram.label}*
                  </a>
                </div>
                <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
                  {META_EXTREMIST_NOTE}
                </p>
              </div>
            </div>
          </div>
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
  const activePromo = city === "spb" && promo && !checkedPromo?.expired ? promo : null;
  const productPromoHref = checkedPromo && activePromo?.href;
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
                <ProductCard product={product} city={city} compactLensPreview showPurchase
                  showPromotion={matchesMisightHomepagePromo(product, productPromoHref)} />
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
  const isTop = cell.titlePos === "top";
  // Gradient direction depends on text position so the dark wash is
  // always behind the text (top-anchored vs bottom-anchored).
  const gradient = isTop
    ? "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 45%, rgba(0,0,0,0) 70%)"
    : "linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.55) 100%)";
  return (
    <a
      href={regionalCatalogHref(cell.href, city)}
      className="o100-cat-tile group relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-brand lg:block lg:rounded-2xl lg:border-0"
    >
      <img
        src={cell.image}
        alt=""
        loading="lazy"
        className="aspect-[5/3] w-full object-cover transition-transform duration-700 lg:absolute lg:inset-0 lg:h-full lg:group-hover:scale-[1.04]"
      />
      <div className="absolute inset-0 hidden lg:block" style={{ background: gradient }} />
      <div className={"flex flex-1 items-center justify-between gap-2 px-2.5 py-2 text-foreground lg:absolute lg:inset-x-8 lg:block lg:p-0 lg:text-white " + (isTop ? "lg:top-8" : "lg:bottom-8")}>
        <h3 className="font-serif text-sm font-medium leading-tight sm:text-base lg:mb-1.5 lg:text-[clamp(22px,2.4vw,32px)]">
          {cell.title}
        </h3>
        <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-brand lg:hidden" />
        <p className="mb-[18px] hidden text-sm leading-snug opacity-90 lg:block">
          {cell.subtitle}
        </p>
        <span
          className="o100-cat-btn hidden items-center gap-1.5 rounded-full text-sm font-medium lg:inline-flex"
          style={{
            border: "1px solid rgba(255,255,255,0.85)",
            color: "#fff",
            padding: "8px 18px",
            background: "transparent",
          }}
        >
          Смотреть
        </span>
      </div>
    </a>
  );
}

function MainV2PromoBlock() {
  return (
    <>
      <h2 id="home-promotions-title" className="mb-4 font-serif text-2xl lg:text-3xl">
        Специальные предложения
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {promotions.map((promo) => (
          <a key={promo.id} href={promo.href} className="flex flex-col rounded-xl border border-border bg-cream p-3 transition-colors hover:border-brand lg:p-5">
            <h3 className="font-serif text-base font-medium leading-tight lg:text-lg">{promo.title}</h3>
            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-muted-foreground lg:text-sm">
              {promo.description}
            </p>
            <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-brand">
              {promo.ctaLabel ?? "Подробнее"} <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
            </span>
          </a>
        ))}
        <a href="/contacts/" className="flex flex-col rounded-xl border border-border bg-cream p-3 transition-colors hover:border-brand lg:p-5">
          <h3 className="font-serif text-base font-medium leading-tight lg:text-lg">Вторая пара очков</h3>
          <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-brand">
            Уточнить условия в салоне <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
          </span>
        </a>
      </div>
    </>
  );
}
