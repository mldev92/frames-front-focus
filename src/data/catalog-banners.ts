import { EYEWEAR_PROMO } from "./promotions";

export type CatalogBannerVariant = "service" | "guide" | "promo";

export interface CatalogBannerData {
  id: string;
  image: string;
  eyebrow: string;
  title: string;
  description?: string;
  cta?: string;
  href?: string;
  variant: CatalogBannerVariant;
  badge?: string;
  note?: string;
  meta?: string;
}

// Баннеров других категорий в сетке товаров нет: они уводили из открытого каталога.
export const catalogBanners: CatalogBannerData[] = [
  {
    id: "diag",
    image: "/konsultaciya_oftalmologa.webp",
    eyebrow: "УСЛУГА",
    title: "Бесплатная проверка зрения",
    description: "Приём врача-оптометриста в салоне",
    cta: "Записаться",
    href: "/kabinet-diagnostiki-spb",
    variant: "service",
  },
  {
    id: "guide",
    image: "/article-pokrytiya-linz/combined-coatings.webp",
    eyebrow: "ЖУРНАЛ · ГАЙД",
    title: "Какое покрытие линз выбрать",
    description: "Антиблик, фотохром и защита от синего света",
    cta: "Читать в журнале",
    href: "/blog/linzy-dlya-ochkov/pokrytiya-linz-dlya-ochkov/",
    variant: "guide",
  },
  {
    id: "promo",
    image: "/2_banner.webp",
    eyebrow: "АКЦИЯ",
    title: EYEWEAR_PROMO.title,
    variant: "promo",
    note: EYEWEAR_PROMO.validity,
    cta: "Условия акции",
    href: `/#${EYEWEAR_PROMO.id}`,
  },
];
