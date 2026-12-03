import { useEffect, useId, useState, type ReactNode } from "react";
import { useCityStore, type CityCode } from "@/lib/store/city";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Circle,
  Droplets,
  Glasses,
  Layers,
  Palette,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { catalogHref } from "@/data/categories";
import { featuredEyewearBrandLabels, headerBrandLogos, matchEyewearHeaderBrands } from "@/data/header-brands";
import { contactLensSubcategories } from "@/data/contact-lens-catalog-seo";
import { EXPANDABLE_FACET_PARAMS } from "@/lib/catalog-route";
import { regionalSiteHref } from "@/lib/city-routing";
import { PROGRESSIVE_CATALOG, PROGRESSIVE_LENS_TYPE } from "@/lib/progressive-lenses";
import { cn } from "@/lib/utils";
import { getCatalogSectionPaths, type CatalogFacetSummary } from "@/lib/api/bitrix";
import { availableHeaderMenuItems, isHeaderMenuHrefAvailable } from "@/lib/header-menu-facets";

type FrameCategory = "opravy" | "solntsezashchitnye";

type CountChip = {
  count?: string;
  href: string;
  label: string;
};

type CardLink = {
  count?: string;
  href: string;
  icon?: ReactNode;
  label: string;
  description?: string;
  tag?: string;
  group?: "shape" | "style" | "type";
};

type UtilityLink = {
  href?: string;
  icon: ReactNode;
  label: string;
};

type FramesMegaMenu = {
  kind: "frames";
  allHref: string;
  allLabel: string;
  category: FrameCategory;
  brandStrip: CountChip[];
  brandStripHref?: string;
  title: string;
  shapes: CardLink[];
  construction: CardLink[];
  demographics: CardLink[];
  kidsGroup: {
    href?: string;
    items: CardLink[];
  };
};

type ContactMegaMenu = {
  kind: "contact";
  allHref: string;
  brands: CardLink[];
  sections: readonly CountChip[];
  contactModes: CardLink[];
  designs: CardLink[];
  sphereValues: CountChip[];
  cylinder: CountChip[];
  addition: CountChip[];
  bcValues: CountChip[];
  discountHref?: string;
};

type GlassesMegaMenu = {
  kind: "glasses";
  allHref: string;
  lensTypes: CardLink[];
  manufacturers: CardLink[];
  designs: CardLink[];
  purposes: CardLink[];
  lightTransmission: CardLink[];
};

type AccessoriesGroup = {
  title: string;
  allHref: string;
  items: CardLink[];
};

type AccessoriesMegaMenu = {
  kind: "accessories";
  allHref: string;
  groups: AccessoriesGroup[];
  utilities: UtilityLink[];
};

export type HeaderMegaMenu =
  | FramesMegaMenu
  | ContactMegaMenu
  | GlassesMegaMenu
  | AccessoriesMegaMenu;

export interface HeaderNavItem {
  href: string;
  label: string;
  mega?: HeaderMegaMenu;
}

const menuHref = (category: Parameters<typeof catalogHref>[0], params?: Record<string, string>) => {
  const href = catalogHref(category);
  if (!params) return href;

  const search = new URLSearchParams();
  let expandedFacet: string | undefined;
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
    if (
      !expandedFacet &&
      value &&
      EXPANDABLE_FACET_PARAMS.includes(key as (typeof EXPANDABLE_FACET_PARAMS)[number])
    ) {
      expandedFacet = key;
    }
  }
  if (expandedFacet) search.set("expand", expandedFacet);

  const query = search.toString();
  const catalogTarget = category === "kontaktnye-linzy" && query ? "#catalog-products" : "";
  return query ? `${href}?${query}${catalogTarget}` : href;
};

const frameHref = (category: FrameCategory, params?: Record<string, string>) =>
  menuHref(category, params);
const progressiveFilterHref = menuHref("linzy-dlya-ochkov", { lensType: PROGRESSIVE_LENS_TYPE });
const regionalMenuHref = (href: string, city: CityCode) =>
  city === "spb" && href === progressiveFilterHref ? PROGRESSIVE_CATALOG : regionalSiteHref(href, city);
const panelShellClass =
  "overflow-hidden rounded-b-[28px] border border-[#e7e2db] bg-white shadow-[0_12px_30px_rgba(33,24,18,0.08),0_28px_80px_rgba(33,24,18,0.10)]";
const sectionNameClass =
  "font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground";
const sectionActionClass =
  "inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e4dbcf] bg-white px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:border-brand hover:text-brand";
const chipClass =
  "inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-[12.5px] text-foreground transition-colors hover:border-brand hover:text-brand";
const primaryMenuActionClass =
  "rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand-700";

const assetIcon = ({
  alt,
  boxClassName,
  className,
  scale = 1,
  src,
}: {
  alt: string;
  boxClassName?: string;
  className?: string;
  scale?: number;
  src: string;
}) => (
  <span className={cn("flex items-center justify-center", boxClassName)}>
    <img
      src={src}
      alt={alt}
      className={cn("object-contain", className)}
      style={{
        transform: `scale(${scale})`,
        transformOrigin: "center center",
      }}
    />
  </span>
);

const frameShapeAssetIcon = (src: string, scale?: number) =>
  assetIcon({
    alt: "",
    boxClassName: "w-full",
    className: "h-9 w-full",
    scale,
    src,
  });

const frameConstructionAssetIcon = (src: string, alt: string) =>
  assetIcon({
    alt,
    boxClassName: "h-4 w-10 shrink-0",
    className: "h-3.5 w-auto",
    src,
  });

const audienceIconBase =
  "h-[18px] w-[18px] shrink-0 text-muted-foreground transition-colors group-hover:text-brand";

const AudienceIcons = {
  male: (
    <svg
      viewBox="0 0 24 24"
      className={audienceIconBase}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="9" r="4" />
      <path d="M5 21c0-4 3-7 7-7s7 3 7 7" />
    </svg>
  ),
  female: (
    <svg
      viewBox="0 0 24 24"
      className={audienceIconBase}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M12 12v8" />
      <path d="M9 17h6" />
    </svg>
  ),
  unisex: (
    <svg
      viewBox="0 0 24 24"
      className={audienceIconBase}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="9" cy="9" r="3" />
      <circle cx="16" cy="9" r="3" />
      <path d="M4 20c0-3 2-5 5-5s5 2 5 5" />
      <path d="M11 20c0-3 2-5 5-5s5 2 5 5" />
    </svg>
  ),
  kidsTitle: (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 text-brand"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="10" r="3" />
      <path d="M7 21c0-3 2-5 5-5s5 2 5 5" />
      <path d="M9 4l3-2 3 2" />
    </svg>
  ),
  boys: (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-[oklch(0.50_0.13_240)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="3.2" />
      <path d="M7 21v-5a5 5 0 0 1 10 0v5" />
      <path d="M9 4.5l3-2 3 2" />
    </svg>
  ),
  girls: (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 text-brand"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="3.2" />
      <path d="M8 21l2-9h4l2 9" />
      <path d="M10 5.5q2-2 4 0" />
    </svg>
  ),
};

const FRAME_SHAPES: {
  label: string;
  value: string;
  frameImage: string;
  frameScale?: number;
  sunImage: string;
  description?: string;
}[] = [
  { label: "Прямоугольные", value: "Прямоугольные", frameImage: "/rectangle.webp", frameScale: 1.15, sunImage: "rectangle" },
  { label: "Квадратные", value: "Квадратные", frameImage: "/square.webp", sunImage: "square" },
  { label: "Вейфарер", value: "Трапеция", frameImage: "/wayfarer.webp", frameScale: 0.87, sunImage: "wayfarer", description: "Трапециевидный силуэт" },
  { label: "Овальные", value: "Овальные", frameImage: "/Anselm - Oval2.webp", frameScale: 1.15, sunImage: "oval" },
  { label: "Панто", value: "Панто", frameImage: "/panto.webp", frameScale: 1.15, sunImage: "panto", description: "Округлая форма с характерной верхней линией" },
  { label: "Круглые", value: "Круглые", frameImage: "/round.webp", frameScale: 1.15, sunImage: "round" },
  { label: "Авиаторы", value: "Авиатор", frameImage: "/aviator.webp", sunImage: "aviator", description: "Каплевидная форма" },
  { label: "Клабмастер", value: "Клабмастер", frameImage: "/clubman_shape.webp", frameScale: 1.275, sunImage: "clubmaster", description: "Выраженная верхняя часть оправы" },
  { label: "Бабочка", value: "Бабочка", frameImage: "/buterfly_shape22.webp", frameScale: 1.3, sunImage: "butterfly", description: "Широкая крыловидная форма" },
  { label: "Кошачий глаз", value: "Кошачий глаз", frameImage: "/cat_eye.webp", frameScale: 1.04, sunImage: "cat-eye", description: "Приподнятые внешние уголки" },
  { label: "Геометрия", value: "Геометрические", frameImage: "/Geometric22.webp", frameScale: 1.5, sunImage: "geometric" },
  { label: "Маска", value: "Маска", frameImage: "/mask_shape.webp", frameScale: 1.3, sunImage: "mask" },
  { label: "Спортивные", value: "Спорт", frameImage: "/sport_shape.webp", frameScale: 0.99, sunImage: "sport", description: "Для занятий спортом" },
  { label: "Лектор для чтения", value: "Лектор", frameImage: "/lector_shape2.webp", sunImage: "reader", description: "Узкие линзы, чтобы смотреть поверх очков" },
  { label: "Клип-он", value: "Clip", frameImage: "/clip.webp", frameScale: 1.2, sunImage: "clip-on", description: "Оправа со съёмной накладкой" },
];

function buildFrameMega(
  category: FrameCategory,
  title: string,
  allLabel: string,
): FramesMegaMenu {
  return {
    kind: "frames",
    allHref: catalogHref(category),
    allLabel,
    title,
    category,
    shapes: FRAME_SHAPES.map(({ label, value, frameImage, frameScale, sunImage, description }) => ({
      label,
      href: frameHref(category, { shape: value }),
      group: ["Прямоугольные", "Квадратные", "Овальные", "Круглые", "Геометрические"].includes(value)
        ? "shape"
        : ["Спорт", "Лектор", "Clip", "Маска"].includes(value) ? "type" : "style",
      icon: category === "opravy"
        ? frameShapeAssetIcon(frameImage, frameScale)
        : frameShapeAssetIcon(`/header-sunglasses/${sunImage}.webp`),
      description: category === "opravy" ? description : undefined,
    })),
    demographics: [
      {
        label: "Мужские",
        href: frameHref(category, { gender: "Мужские" }),
        icon: AudienceIcons.male,
      },
      {
        label: "Женские",
        href: frameHref(category, { gender: "Женские" }),
        icon: AudienceIcons.female,
      },
      {
        label: "Унисекс",
        href: frameHref(category, { gender: "Унисекс" }),
        icon: AudienceIcons.unisex,
      },
    ],
    kidsGroup: {
      href: frameHref(category, { gender: "Детские" }),
      items: [
        {
          label: "Для мальчиков",
          href: frameHref(category, { gender: "для мальчиков" }),
          icon: AudienceIcons.boys,
        },
        {
          label: "Для девочек",
          href: frameHref(category, { gender: "для девочек" }),
          icon: AudienceIcons.girls,
        },
      ],
    },
    construction: [
      {
        label: "Ободковые",
        href: frameHref(category, { construction: "Ободковые" }),
        icon: frameConstructionAssetIcon("/obodkovaea.webp", "Ободковые"),
      },
      {
        label: "Безободковые",
        href: frameHref(category, { construction: "Безободковые" }),
        icon: frameConstructionAssetIcon("/bezobodkovaea.webp", "Безободковые"),
      },
      {
        label: "Полуободковые",
        href: frameHref(category, { construction: "Полуободковые" }),
        icon: frameConstructionAssetIcon("/poluobodkovaea.webp", "Полуободковые"),
      },
    ],
    brandStrip: [],
    brandStripHref: menuHref(category, { expand: "brand" }),
  };
}

const FRAMES_MENU = buildFrameMega(
  "opravy", "Оправы", "Смотреть все оправы",
);

const SUNGLASSES_MENU = buildFrameMega(
  "solntsezashchitnye", "Солнцезащитные очки", "Смотреть все солнцезащитные",
);

const contactFacetLinks = (facet: string, labels: string[]): CardLink[] =>
  labels.map((label) => ({ label, href: menuHref("kontaktnye-linzy", { [facet]: label }) }));

const CONTACT_MENU: ContactMegaMenu = {
  kind: "contact",
  allHref: catalogHref("kontaktnye-linzy"),
  sections: contactLensSubcategories,
  contactModes: contactFacetLinks("wearMode", ["Однодневные", "Двухнедельные", "Месячные", "Квартальные"]),
  designs: contactFacetLinks("design", ["Сферические", "Асферические"]),
  sphereValues: contactFacetLinks("sphere", ["−6.00", "−4.00", "−2.00", "−1.00", "0", "+1.00", "+3.00"]),
  cylinder: contactFacetLinks("cylinder", ["−0.75", "−1.25", "−1.75", "−2.25"]),
  addition: contactFacetLinks("addition", ["Low", "Med"]),
  bcValues: contactFacetLinks("bc", ["8.4", "8.6", "8.7", "9.0"]),
  brands: [
    { label: "Acuvue", href: menuHref("kontaktnye-linzy", { brand: "Johnson & Johnson" }) },
    { label: "Bausch+Lomb", href: menuHref("kontaktnye-linzy", { brand: "Bausch & Lomb" }) },
    { label: "Alcon", href: menuHref("kontaktnye-linzy", { brand: "Alcon" }) },
    { label: "CooperVision", href: menuHref("kontaktnye-linzy", { brand: "Cooper Vision" }) },
  ],
};

const glassesFacetLinks = (facet: string, labels: string[]): CardLink[] =>
  labels.map((label) => ({ label, href: menuHref("linzy-dlya-ochkov", { [facet]: label }) }));

const GLASSES_MENU: GlassesMegaMenu = {
  kind: "glasses",
  allHref: catalogHref("linzy-dlya-ochkov"),
  lensTypes: glassesFacetLinks("lensType", [
    "Однофокальные", PROGRESSIVE_LENS_TYPE, "Офисные", "Контроль миопии",
  ]),
  manufacturers: glassesFacetLinks("brand", ["ZEISS", "ESSILOR", "HOYA"]),
  designs: glassesFacetLinks("design", [
    "FreeForm", "Асферический", "Бифокальный", "Индивидуальный", "Прогрессивный", "Сферический",
  ]),
  purposes: [
    { label: "Для работы за ПК", href: menuHref("linzy-dlya-ochkov", { purpose: "Для компьютера и гаджетов" }) },
    ...glassesFacetLinks("purpose", ["Для вождения", "Для чтения"]),
    { label: "Контроль миопии у детей", href: menuHref("linzy-dlya-ochkov", { purpose: "Контроль миопии у детей" }) },
  ],
  lightTransmission: glassesFacetLinks("lightTransmission", [
    "Прозрачная", "Фотохромная", "Тонированная", "Поляризованная",
  ]),
};

const ACCESSORIES_ROOT = "/catalog_s/soputstvuyushchie_tovary";
const accessorySection = (group: string, section: string, label: string, icon: ReactNode) => ({
  label,
  href: `${ACCESSORIES_ROOT}/${group}/${section}/`,
  icon,
});

const ACCESSORIES_MENU: AccessoriesMegaMenu = {
  kind: "accessories",
  allHref: catalogHref("aksessuary"),
  groups: [
    {
      title: "Для контактных линз",
      allHref: `${ACCESSORIES_ROOT}/aksessuary/`,
      items: [
        accessorySection("aksessuary", "ochistiteli_i_kapli", "Очистители и капли", <Droplets className="h-4 w-4" />),
        accessorySection("aksessuary", "rastvory", "Растворы", <Droplets className="h-4 w-4" />),
      ],
    },
    {
      title: "Для очков",
      allHref: `${ACCESSORIES_ROOT}/dlya_ochkov/`,
      items: [
        accessorySection("dlya_ochkov", "okkllyudery", "Окклюдеры", <ShieldCheck className="h-4 w-4" />),
        accessorySection("dlya_ochkov", "salfetki", "Салфетки", <Layers className="h-4 w-4" />),
        accessorySection("dlya_ochkov", "stoper", "Стопперы", <Circle className="h-4 w-4" />),
        accessorySection("dlya_ochkov", "tsepochki", "Цепочки/шнурки", <Palette className="h-4 w-4" />),
      ],
    },
  ],
  utilities: [
    { label: "Ремонт очков", href: "/remont-ochkov/", icon: <Glasses className="h-4 w-4" /> },
    { label: "Доставка и самовывоз", href: "/payment/", icon: <Truck className="h-4 w-4" /> },
    { label: "Гид по уходу за линзами", href: "/blog/kontaktnye-linzy/", icon: <BookOpen className="h-4 w-4" /> },
  ],
};

export const HEADER_NAV_ITEMS: HeaderNavItem[] = [
  { label: "Оправы", href: catalogHref("opravy"), mega: FRAMES_MENU },
  { label: "Солнцезащитные очки", href: catalogHref("solntsezashchitnye"), mega: SUNGLASSES_MENU },
  { label: "Контактные линзы", href: catalogHref("kontaktnye-linzy"), mega: CONTACT_MENU },
  { label: "Линзы для очков", href: catalogHref("linzy-dlya-ochkov"), mega: GLASSES_MENU },
  { label: "Аксессуары", href: catalogHref("aksessuary"), mega: ACCESSORIES_MENU },
  { label: "Услуги", href: "/#services" },
  { label: "Салоны", href: "/contacts/" },
];

export function isMegaNavItem(
  item: HeaderNavItem,
): item is HeaderNavItem & { mega: HeaderMegaMenu } {
  return Boolean(item.mega);
}

export function HeaderFrameShapeGroups({
  items,
  city,
  onNavigate,
  desktop = false,
}: {
  items: readonly CardLink[];
  city: CityCode;
  onNavigate?: () => void;
  desktop?: boolean;
}) {
  const id = useId();
  const groups = [
    ["shape", "Форма"],
    ["style", "Дизайнерский стиль"],
    ["type", "Тип оправы"],
  ] as const;

  return (
    <div className="space-y-3">
      {groups.map(([group, label]) => {
        const links = items.filter((item) => item.group === group);
        if (!links.length) return null;

        return (
          <section key={group} aria-label={label}>
            <h3 className={cn(sectionNameClass, "mb-1.5")}>{label}</h3>
            <div className={cn("grid gap-1.5", desktop ? "grid-cols-3" : "grid-cols-2")}>
              {links.map((item, index) => {
                const descriptionId = item.description ? `${id}-${group}-${index}` : undefined;
                return (
                  <a
                    key={item.href}
                    href={regionalMenuHref(item.href, city)}
                    aria-label={item.description ? item.label : undefined}
                    aria-describedby={descriptionId}
                    onClick={onNavigate}
                    className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#ece7df] bg-white px-1 py-1 text-center text-xs font-medium hover:border-brand hover:text-brand"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.description && (
                      <span id={descriptionId} className="text-[11px] leading-tight font-normal text-muted-foreground">
                        {item.description}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function FramesMegaPanel({ menu }: { menu: FramesMegaMenu }) {
  const city = useCityStore((state) => state.city);
  const audienceLinkClass =
    "inline-flex items-center gap-1.5 rounded-lg border border-[#ece7df] px-2 py-1.5 text-sm hover:border-brand hover:text-brand";

  return (
    <div className={cn(panelShellClass, "px-6 py-4 xl:px-8")}>
      <CatalogMenuTitle
        title={menu.title}
        subtitle={menu.category === "opravy" ? "Выберите по форме, размеру и материалу" : "Форма, поляризация и летние коллекции"}
        href={regionalMenuHref(menu.allHref, city)}
        label={menu.allLabel}
      />
      <div className="mt-4 grid grid-cols-[minmax(0,1.3fr)_minmax(0,0.85fr)_minmax(0,1fr)] items-start gap-6">
        <HeaderFrameShapeGroups items={menu.shapes} city={city} desktop />
        <div>
          <section aria-label="Пол">
            <h3 className={cn(sectionNameClass, "mb-2")}>Пол / возраст</h3>
            <div className="flex flex-wrap gap-1.5">
              {menu.demographics.map((item) => (
                <a key={item.label} href={regionalMenuHref(item.href, city)} className={audienceLinkClass}>
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </a>
              ))}
            </div>

            {(menu.kidsGroup.href || menu.kidsGroup.items.length > 0) && (
              <div className="mt-3 border-t border-dashed border-border pt-3">
                <h4 className={cn(sectionNameClass, "mb-2 flex items-center gap-1.5")}>
                  <span aria-hidden="true">{AudienceIcons.kidsTitle}</span>
                  {menu.kidsGroup.href ? (
                    <a href={regionalMenuHref(menu.kidsGroup.href, city)} className="underline decoration-border underline-offset-4 hover:text-brand">
                      Детские
                    </a>
                  ) : "Детские"}
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {menu.kidsGroup.items.map((item) => (
                    <a key={item.label} href={regionalMenuHref(item.href, city)} className={audienceLinkClass}>
                      <span aria-hidden="true">{item.icon}</span>
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section aria-label="Конструкция" className="mt-3 border-t border-[#ece7df] pt-2">
            <h3 className={cn(sectionNameClass, "mb-1.5")}>Конструкция</h3>
            <div className="space-y-1">
              {menu.construction.map((item) => (
                <a
                  key={item.label}
                  href={regionalMenuHref(item.href, city)}
                  className="flex items-center gap-3 rounded-[12px] px-1 py-2 text-sm hover:text-brand"
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </a>
              ))}
            </div>
          </section>
        </div>
        <EyewearBrands key={`${city}:${menu.category}`} items={menu.brandStrip} />
      </div>
      {menu.brandStripHref && (
        <div className="mt-4 flex justify-end border-t border-[#ece7df] pt-3">
          <a href={regionalMenuHref(menu.brandStripHref, city)} className={sectionActionClass}>
            Все бренды <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}

function BrandMark({ label }: { label: string }) {
  const logo = headerBrandLogos[label];
  return logo
    ? <img src={logo} alt={label} className="h-7 w-auto min-w-0 max-w-[min(100%,96px)] object-contain" />
    : <span>{label}</span>;
}

function EyewearBrands({ items }: { items: CountChip[] }) {
  const city = useCityStore((state) => state.city);
  const [page, setPage] = useState(0);
  const pageSize = 14;
  const itemsByLabel = new Map(items.map((item) => [item.label, item]));
  const featuredItems = Array.from(featuredEyewearBrandLabels).flatMap((label) => {
    const item = itemsByLabel.get(label);
    return item ? [item] : [];
  });
  const additionalItems = items.filter(({ label }) => !featuredEyewearBrandLabels.has(label));
  const laterItems = [...featuredItems.slice(pageSize), ...additionalItems];
  const pages = [
    featuredItems.slice(0, pageSize),
    ...Array.from({ length: Math.ceil(laterItems.length / pageSize) }, (_, index) =>
      laterItems.slice(index * pageSize, (index + 1) * pageSize),
    ),
  ].filter((brands) => brands.length > 0);
  const lastPage = pages.length - 1;
  const currentPage = Math.min(page, lastPage);
  if (!pages.length) return null;

  const pageButtonClass =
    "grid size-9 place-items-center rounded-full border border-[#ece7df] hover:border-brand hover:text-brand aria-disabled:opacity-35";

  return (
    <section aria-label="Бренды" className="min-w-0">
      <h3 className={cn(sectionNameClass, "mb-2 text-center")}>Бренды</h3>
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2">
        {lastPage > 0 && (
          <button
            aria-label="Предыдущие бренды"
            aria-disabled={currentPage === 0}
            type="button"
            className={cn(pageButtonClass, "col-start-1 row-start-1")}
            onClick={() => currentPage > 0 && setPage(currentPage - 1)}
          >
            <ChevronLeft aria-hidden="true" size={20} />
          </button>
        )}
        <div className="col-start-2 row-start-1 grid grid-cols-2 gap-x-2 gap-y-1" aria-live="polite">
          {pages[currentPage].map((item) => (
            <a
              key={item.href}
              href={regionalMenuHref(item.href, city)}
              className="flex min-h-10 w-full min-w-0 items-center justify-center rounded-lg border border-transparent p-1 text-center text-xs font-semibold last:odd:col-span-2 last:odd:max-w-[106px] last:odd:justify-self-center hover:border-brand hover:text-brand"
            >
              <BrandMark label={item.label} />
            </a>
          ))}
        </div>
        {lastPage > 0 && (
          <button
            aria-label="Следующие бренды"
            aria-disabled={currentPage === lastPage}
            type="button"
            className={cn(pageButtonClass, "col-start-3 row-start-1")}
            onClick={() => currentPage < lastPage && setPage(currentPage + 1)}
          >
            <ChevronRight aria-hidden="true" size={20} />
          </button>
        )}
      </div>
    </section>
  );
}

function CatalogMenuTitle({
  title,
  subtitle,
  href,
  label,
}: {
  title: string;
  subtitle: string;
  href: string;
  label: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#ece7df] pb-3">
      <div className="flex flex-wrap items-baseline gap-x-2 font-serif text-[26px] leading-tight">
        <h2 className="text-brand">
          {title}<span aria-hidden="true">.</span>
        </h2>
        <p>{subtitle}</p>
      </div>
      <a
        href={href}
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-foreground px-4 py-2 text-sm hover:bg-foreground hover:text-background"
      >
        {label}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}

function CatalogMenuGroup({
  title,
  headingHref,
  items,
  city,
  compact = false,
}: {
  title: string;
  headingHref?: string;
  items: readonly CardLink[];
  city: CityCode;
  compact?: boolean;
}) {
  if (items.length === 0 && !headingHref) return null;

  return (
    <section aria-label={title}>
      <div className="mb-2 flex min-h-7 items-center justify-between gap-2 border-b border-[#ece7df] pb-1.5">
        <h3 className={sectionNameClass}>{title}</h3>
        {headingHref && (
          <a href={headingHref} className={sectionActionClass} aria-label={`${title} — все`}>
            Все <ArrowRight className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>
      {items.length > 0 && (
        <ul className={compact ? "flex flex-wrap gap-1.5" : "space-y-1.5"}>
          {items.map(({ href, icon, label }) => (
            <li key={href}>
              <a
                href={regionalMenuHref(href, city)}
                className={compact ? chipClass : "flex min-h-9 items-center gap-2 rounded-xl border border-[#ece7df] px-3 py-1.5 text-sm hover:border-brand hover:text-brand"}
              >
                {icon && <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[#f5f0e8] text-brand">{icon}</span>}
                {label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const contactGuide = { label: "Гид по подбору", href: "/linzy-spb/" };
const novokuznetskSalons = { label: "Салоны в Новокузнецке", href: "/contacts/" };
const glassesHelp: CardLink[] = [
  {
    label: "Установка линз в свою оправу",
    href: "/#services",
  },
  { label: "Гид по индексам и толщине", href: "/blog/linzy-dlya-ochkov/vidy-ochkovykh-linz/" },
  { label: "Кабинет диагностики", href: "/kabinet-diagnostiki-spb/" },
];

function CatalogMenuHelp({ links, city }: { links: CardLink[]; city: CityCode }) {
  return (
    <nav aria-label="Помощь" className="mt-4 flex flex-wrap gap-2 border-t border-[#ece7df] pt-3">
      {links.map(({ href, icon, label }) => (
        <a key={href} href={regionalMenuHref(href, city)} className="flex flex-1 basis-auto items-center gap-2 rounded-xl border border-[#ece7df] bg-[#faf8f4] px-3 py-2 text-sm hover:border-brand hover:text-brand">
          {icon && <span aria-hidden="true">{icon}</span>}
          {label}
        </a>
      ))}
    </nav>
  );
}

const menuActionClass =
  "inline-flex items-center gap-2 rounded-full border border-brand px-3 py-2 text-sm font-medium text-brand hover:bg-brand-50 hover:text-brand-600";

function ContactMegaPanel({ menu, onBookAppointment }: { menu: ContactMegaMenu; onBookAppointment: () => void }) {
  const city = useCityStore((state) => state.city);
  const hasOpticalFilters = [menu.sphereValues, menu.cylinder, menu.addition, menu.bcValues].some((items) => items.length > 0);

  return (
    <div className={cn(panelShellClass, "px-6 py-4 xl:px-8")}>
      <CatalogMenuTitle
        title="Контактные линзы"
        subtitle="По режиму ношения, дизайну и силе"
        href={regionalMenuHref(menu.allHref, city)}
        label="Все контактные линзы"
      />
      <div className="flex flex-wrap items-center gap-3 border-b border-[#ece7df] py-3">
        <button
          type="button"
          onClick={onBookAppointment}
          className={primaryMenuActionClass}
        >
          Подбор линз с офтальмологом
        </button>
        {menu.discountHref && (
          <a href={regionalMenuHref(menu.discountHref, city)} className={menuActionClass}>
            Линзы со скидкой
          </a>
        )}
        {menu.brands.length > 0 && (
          <nav aria-label="Бренды контактных линз" className="flex flex-wrap items-center gap-2">
            <span className={sectionNameClass}>Бренды</span>
            {menu.brands.map(({ href, label }) => (
              <a key={href} href={regionalMenuHref(href, city)} className={cn(chipClass, "justify-center rounded-lg px-2.5")}>
                <BrandMark label={label} />
              </a>
            ))}
          </nav>
        )}
      </div>
      <div className={cn("mt-4 grid gap-5", hasOpticalFilters ? "grid-cols-[1fr_1fr_1fr_1.35fr]" : "grid-cols-3")}>
        <CatalogMenuGroup title="Режим замены" items={menu.contactModes} city={city} />
        <CatalogMenuGroup title="Категории" items={menu.sections} city={city} />
        <CatalogMenuGroup title="Дизайн" items={menu.designs} city={city} />
        {hasOpticalFilters && (
          <div className="space-y-3">
            <CatalogMenuGroup title="Сфера" items={menu.sphereValues} city={city} compact />
            <CatalogMenuGroup title="Цилиндр" items={menu.cylinder} city={city} compact />
            <CatalogMenuGroup title="Аддидация" items={menu.addition} city={city} compact />
            <CatalogMenuGroup title="Базовая кривизна" items={menu.bcValues} city={city} compact />
          </div>
        )}
      </div>
      <CatalogMenuHelp
        city={city}
        links={[
          city === "spb" ? contactGuide : novokuznetskSalons,
          { label: "Растворы и уход", href: catalogHref("aksessuary") },
          { label: "Доставка и самовывоз", href: "/payment/" },
        ]}
      />
    </div>
  );
}

function GlassesMegaPanel({ menu, onBookAppointment }: { menu: GlassesMegaMenu; onBookAppointment: () => void }) {
  const city = useCityStore((state) => state.city);

  return (
    <div className={cn(panelShellClass, "px-6 py-4 xl:px-8")}>
      <CatalogMenuTitle title="Линзы для очков" subtitle="Тип, производитель, технологии" href={regionalMenuHref(menu.allHref, city)} label="Все очковые линзы" />
      <div className="flex flex-wrap items-center gap-4 border-b border-[#ece7df] py-3">
        <div className="flex flex-wrap items-center gap-2">
          <a href="/podbor-linz/" className={primaryMenuActionClass}>Подобрать очковые линзы</a>
          <button type="button" className={menuActionClass} onClick={onBookAppointment}>Записаться к врачу</button>
          <a href="/stellest-katalog-s-linzami/" className={menuActionClass}>Детские линзы Essilor Stellest</a>
        </div>
        {menu.manufacturers.length > 0 && (
          <nav aria-label="Производители очковых линз" className="flex flex-wrap items-center gap-2">
            <span className={sectionNameClass}>Производители</span>
            {menu.manufacturers.map(({ href, label }) => (
              <a key={href} href={regionalMenuHref(href, city)} className={cn(chipClass, "justify-center rounded-lg px-2.5")}>
                <BrandMark label={label} />
              </a>
            ))}
          </nav>
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 items-start gap-5">
        <CatalogMenuGroup title="Тип линзы" items={menu.lensTypes} city={city} />
        <CatalogMenuGroup title="Дизайн линзы" items={menu.designs} city={city} />
        <CatalogMenuGroup title="Назначение" items={menu.purposes} city={city} />
        <CatalogMenuGroup title="Светопропускание" items={menu.lightTransmission} city={city} compact />
      </div>
      <CatalogMenuHelp links={glassesHelp} city={city} />
    </div>
  );
}

function AccessoriesMegaPanel({ menu }: { menu: AccessoriesMegaMenu }) {
  const city = useCityStore((state) => state.city);
  const [sections, setSections] = useState<{ city: CityCode; paths: Set<string> | null }>();
  useEffect(() => {
    const controller = new AbortController();
    void getCatalogSectionPaths(city, controller.signal).then(
      (paths) => { if (!controller.signal.aborted) setSections({ city, paths }); },
      () => { if (!controller.signal.aborted) setSections({ city, paths: null }); },
    );
    return () => controller.abort();
  }, [city]);

  const paths = sections?.city === city ? sections.paths : undefined;
  const allHref = regionalMenuHref(menu.allHref, city);
  const groups = paths ? menu.groups.map((group) => {
    const groupHref = regionalMenuHref(group.allHref, city);
    const items = group.items.flatMap((item) => {
      const nested = regionalMenuHref(item.href, city);
      const leaf = nested.split("/").filter(Boolean).at(-1);
      const href = [nested, `${allHref}${leaf}/`].find((candidate) => paths.has(candidate));
      return href ? [{ ...item, href }] : [];
    });
    return { ...group, items, headingHref: paths.has(groupHref) ? groupHref : undefined };
  }) : [];
  const featured = ["Растворы", "Салфетки", "Цепочки/шнурки", "Окклюдеры"].flatMap((label) =>
    groups.flatMap((group) => group.items.filter((item) => item.label === label)),
  );
  const careHref = groups[0]?.headingHref;
  return (
    <div className={cn(panelShellClass, "px-6 py-4 xl:px-8")}>
      <CatalogMenuTitle title="Аксессуары" subtitle="Уход, хранение и ремонт" href={allHref} label="Все аксессуары" />
      {!paths && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {paths === null ? "Разделы временно недоступны" : "Загружаем разделы…"}
        </p>
      )}
      {featured.length > 0 && (
        <nav aria-label="Популярные аксессуары" className="flex flex-wrap items-center gap-2 border-b border-[#ece7df] py-3">
          <span className={sectionNameClass}>Популярное</span>
          {featured.map(({ href, label }) => <a key={href} href={href} className={chipClass}>{label}</a>)}
        </nav>
      )}
      {groups.length > 0 && (
        <div className="mt-4 grid max-w-3xl grid-cols-2 gap-5">
          {groups.map((group) => (
            <CatalogMenuGroup key={group.allHref} title={group.title} headingHref={group.headingHref} items={group.items} city={city} />
          ))}
        </div>
      )}
      <CatalogMenuHelp
        city={city}
        links={[
          ...(careHref ? [{ href: careHref, label: "Все средства ухода", icon: <Droplets className="size-4" /> }] : []),
          ...menu.utilities.flatMap(({ href, ...item }) => href ? [{ ...item, href }] : []),
        ]}
      />
    </div>
  );
}

function filterMegaMenu(
  menu: HeaderMegaMenu,
  summary: CatalogFacetSummary | undefined,
): HeaderMegaMenu {
  if (menu.kind === "accessories") return menu;
  if (menu.kind === "frames") {
    const genderSummary = summary?.facets.gender ? summary : undefined;
    const brandSummary = summary?.facets.brand ? summary : undefined;
    return {
      ...menu,
      shapes: availableHeaderMenuItems(menu.shapes, summary),
      demographics: availableHeaderMenuItems(menu.demographics, genderSummary),
      kidsGroup: {
        href: menu.kidsGroup.href && isHeaderMenuHrefAvailable(menu.kidsGroup.href, genderSummary)
          ? menu.kidsGroup.href
          : undefined,
        items: availableHeaderMenuItems(menu.kidsGroup.items, genderSummary),
      },
      construction: availableHeaderMenuItems(menu.construction, summary),
      brandStrip: matchEyewearHeaderBrands(brandSummary?.facets.brand).map(({ label, value }) => ({
        label, href: frameHref(menu.category, { brand: value }),
      })),
      brandStripHref: brandSummary ? menu.brandStripHref : undefined,
    };
  }
  if (menu.kind === "contact") {
    const discounts = Object.entries(summary?.facets.discount ?? {})
      .filter(([value, count]) => count > 0 && Number(value) > 0)
      .map(([value]) => value);
    return {
      ...menu,
      contactModes: availableHeaderMenuItems(menu.contactModes, summary),
      sphereValues: availableHeaderMenuItems(menu.sphereValues, summary?.facets.sphere ? summary : undefined),
      cylinder: availableHeaderMenuItems(menu.cylinder, summary?.facets.cylinder ? summary : undefined),
      addition: availableHeaderMenuItems(menu.addition, summary?.facets.addition ? summary : undefined),
      bcValues: availableHeaderMenuItems(menu.bcValues, summary?.facets.bc ? summary : undefined),
      designs: availableHeaderMenuItems(menu.designs, summary?.facets.design ? summary : undefined),
      brands: availableHeaderMenuItems(menu.brands, summary?.facets.brand ? summary : undefined),
      discountHref: discounts.length > 0
        ? menuHref("kontaktnye-linzy", { discount: discounts.join(",") })
        : undefined,
    };
  }
  return {
    ...menu,
    lensTypes: availableHeaderMenuItems(menu.lensTypes, summary?.facets.lensType ? summary : undefined),
    manufacturers: availableHeaderMenuItems(menu.manufacturers, summary?.facets.brand ? summary : undefined),
    designs: availableHeaderMenuItems(menu.designs, summary?.facets.design ? summary : undefined),
    purposes: availableHeaderMenuItems(menu.purposes, summary?.facets.purpose ? summary : undefined),
    lightTransmission: availableHeaderMenuItems(menu.lightTransmission, summary),
  };
}

export function HeaderMegaPanel({
  menu,
  facetSummary,
  facetStatus,
  onBookAppointment,
}: {
  menu: HeaderMegaMenu;
  facetSummary?: CatalogFacetSummary;
  facetStatus: "loading" | "ready" | "error";
  onBookAppointment: () => void;
}) {
  const filteredMenu = filterMegaMenu(menu, facetSummary);
  const panel =
    filteredMenu.kind === "frames" ? (
      <FramesMegaPanel menu={filteredMenu} />
    ) : filteredMenu.kind === "contact" ? (
      <ContactMegaPanel menu={filteredMenu} onBookAppointment={onBookAppointment} />
    ) : filteredMenu.kind === "accessories" ? (
      <AccessoriesMegaPanel menu={filteredMenu} />
    ) : (
      <GlassesMegaPanel menu={filteredMenu} onBookAppointment={onBookAppointment} />
    );

  return (
    <div className="relative">
      {menu.kind !== "accessories" && facetStatus !== "ready" && (
        <div className="border-x border-[#e7e2db] bg-white px-6 pt-2 text-xs text-muted-foreground" role="status">
          {facetStatus === "error" ? "Фильтры временно недоступны" : "Проверяем наличие…"}
        </div>
      )}
      {panel}
    </div>
  );
}
