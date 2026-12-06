import type { CityCode } from "@/lib/store/city";

export type PromoVisual = "brand" | "cream" | "dark" | "neutral";

export interface Promotion {
  id: string;
  badge?: string;
  badgeVariant?: "brand" | "neutral";
  visual: PromoVisual;
  pct?: string;
  image?: string;
  title: string;
  description: string;
  href: string;
  ctaLabel?: string;
  expiresAt?: Date;
  location?: CityCode;
}

export interface PromoBannerData {
  tag: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  endsAt: Date;
}

export const EYEWEAR_PROMO = {
  id: "eyewear-offer",
  title: "Скидка 20% на повторный заказ очков",
  qualifyingOrder:
    "Оформите заказ на готовые очки. Мы установим наши линзы в оправу, купленную у нас, или в вашу собственную.",
  validity: "Скидка действует в течение 6 месяцев после первого заказа.",
  recipients: "Скидкой могут воспользоваться ваши близкие и друзья.",
  redemption:
    "Скидка доступна вам и любому другому человеку. В салоне назовите номер телефона клиента, оформившего первый заказ.",
  availability: "Предложение действует бессрочно.",
} as const;

const misightBenefits = "20 линз в подарок и скидка 2 000 ₽";

/**
 * Акция CooperVision «100 дней ношения» для MiSight 1 day (90 шт.): клиент открывает
 * страницу производителя, получает персональный QR-код и присылает его менеджеру,
 * а салон активирует купон на скидку. Кнопка была на старом сайте в карточке
 * misight_1_day_90sht_; ссылка — с идентификатором салона у CooperVision.
 */
export const MISIGHT_PROMO = {
  productHref: "/catalog_s/kontaktnye_linzy_/dlya_kontrolya_miopii/misight_1_day_90sht_/",
  headerTitle: `Санкт-Петербург · MiSight 1 Day 90: ${misightBenefits}`,
  ctaLabel: "Участвовать в акции",
  ctaHref: "https://bts90.coopervision-pro.ru/?id=4ddc2edc-afa3-40d3-aeb5-f3f736a33524",
  terms: `При покупке двух упаковок по 90 линз — ${misightBenefits}.`,
  note:
    "Сделайте скриншот личного QR-кода на сайте производителя и отправьте его нашему менеджеру в мессенджере. " +
    "Мы активируем персональный купон на скидку к заказу.",
} as const;

/** MiSight 1 day по 90 шт. (СПб: misight_1_day_90sht_, НВК: misight_1_day_90sht_8359); акция — только СПб. */
export function isMisightPromoProduct(product: { slug: string; name: string }): boolean {
  const slug = product.slug.toLowerCase();
  return slug.includes("misight") && /(^|[^0-9])90\s*(шт|sht)/i.test(`${slug} ${product.name}`);
}

export function isLegacyEyewearOffer(title: string): boolean {
  return /втор(?:ая|ую|ой)\s+пар|покупайте\s+вместе|каждый\s+следующий\s+заказ/i.test(title);
}

export function isMisightOffer(title: string, href: string): boolean {
  return /mi[\s-]*sight/i.test(`${title} ${href}`);
}

export function isSpbHeaderOffer(title: string, href: string): boolean {
  if (isMisightOffer(title, href) || /санкт[\s‑–-]+петербург|(?:^|[^\p{L}])спб(?!\p{L})/iu.test(title)) return true;
  try {
    const { pathname } = new URL(href, "https://optika100.com");
    return pathname.startsWith("/catalog_s/") || pathname.replace(/\/$/, "") === "/stellest-katalog-s-linzami";
  } catch {
    return false;
  }
}

export function matchesMisightHomepagePromo(
  product: { slug: string; name: string },
  promoHref: string | undefined,
): boolean {
  if (!promoHref || !isMisightPromoProduct(product)) return false;
  try {
    const target = new URL(promoHref, "https://optika100.com");
    const parts = target.pathname.split("/").filter(Boolean);
    return target.protocol === "https:"
      && ["optika100.com", "www.optika100.com"].includes(target.host)
      && parts[0] === "catalog_s" && parts[1] === "kontaktnye_linzy_"
      && parts.length >= 3 && parts.at(-1) === product.slug;
  } catch {
    return false;
  }
}

export const promotions: Promotion[] = [
  {
    id: "progressive-spb",
    badge: "Санкт-Петербург",
    badgeVariant: "brand",
    visual: "brand",
    pct: "−25%",
    title: "25% на прогрессивные линзы Varilux",
    description:
      "ESSILOR VARILUX COMFORT MAX\nESSILOR VARILUX COMFORT MAX F-360\nESSILOR VARILUX LIBERTY 3.0 BCT",
    href: "/catalog_s/linzy_dlya_ochkov/?brand=ESSILOR&lensType=%D0%9F%D1%80%D0%BE%D0%B3%D1%80%D0%B5%D1%81%D1%81%D0%B8%D0%B2%D0%BD%D1%8B%D0%B5&technology=Varilux&discount=25",
    location: "spb",
  },
  {
    id: "stellest-spb",
    badge: "Санкт-Петербург",
    badgeVariant: "brand",
    visual: "cream",
    pct: "−90%",
    title: "До 90% на линзы Stellest",
    description:
      "50% — Stellest Airwear Crizal Prevencia Plano\n20% — Stellest Airwear Crizal Rock\n90% — Stellest Airwear Tint при покупке прозрачных линз Stellest\n50% — Stellest 2.0 Airwear Tint при покупке прозрачных линз Stellest 2.0",
    href: "/stellest-katalog-s-linzami/#stellest-offers",
    location: "spb",
  },
  {
    id: "sunglasses-spb",
    badge: "Санкт-Петербург",
    badgeVariant: "neutral",
    visual: "dark",
    pct: "−30%",
    title: "От 30% на солнцезащитные очки",
    description: "Скидка от 30% на солнцезащитные очки в Санкт-Петербурге. На некоторые модели скидка выше.",
    href: "/catalog_s/solntsezashchitnye_ochki/?discount=30,40",
    location: "spb",
  },
  {
    id: "frames-spb",
    badge: "Санкт-Петербург",
    visual: "neutral",
    pct: "−15%",
    title: "Оправы со скидкой 15%",
    description: "Модели со скидкой 15% в каталоге Санкт-Петербурга.",
    href: "/catalog_s/opravy/?discount=15#catalog-products",
    location: "spb",
  },
  {
    id: "misight-spb",
    badge: "Санкт-Петербург",
    visual: "cream",
    title: "MiSight 1 Day 90: подарок и скидка",
    description: `${MISIGHT_PROMO.terms}\nАкция действует в Санкт-Петербурге.`,
    href: MISIGHT_PROMO.productHref,
    ctaLabel: MISIGHT_PROMO.ctaLabel,
    location: "spb",
  },
];
