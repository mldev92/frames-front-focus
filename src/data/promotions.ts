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
  qualifyingOrder: "Мы установим наши линзы в оправу, купленную у нас, или в вашу собственную.",
  validity: "Скидка действует в течение 6 месяцев после первого заказа.",
  availability: "Предложение действует бессрочно.",
  // Текст дизайнера для главной и корзины (аудит № 51).
  offer: {
    title: "Покупайте вместе и экономьте",
    text: "Дарим скидку 20% на следующие очки! Купите готовую пару очков и получите скидку на следующий заказ в течение 6 месяцев. Скидкой могут воспользоваться ваши близкие или друзья.",
    note: "Для получения скидки достаточно назвать номер телефона участника акции. Подробности акции уточняйте у консультанта.",
  },
} as const;

const misightBenefits = "20 линз в подарок и скидка 2 000 ₽";

/**
 * Акция CooperVision «100 дней ношения» для MiSight 1 day (90 шт.): клиент открывает
 * страницу производителя, получает персональный QR-код и присылает его менеджеру,
 * а салон активирует купон на скидку. Кнопка была на старом сайте в карточке
 * misight_1_day_90sht_; ссылка — с идентификатором салона у CooperVision.
 */
const misightProductHref = "/catalog_s/kontaktnye_linzy_/dlya_kontrolya_miopii/misight_1_day_90sht_/";

export const MISIGHT_PROMO = {
  productHref: misightProductHref,
  // Ссылки с акции открывают карточку сразу с двумя упаковками.
  promoHref: `${misightProductHref}?packs=2`,
  headerTitle: `Санкт-Петербург · MiSight 1 Day 90: ${misightBenefits}`,
  ctaLabel: "Участвовать в акции",
  ctaHref: "https://bts90.coopervision-pro.ru/?id=4ddc2edc-afa3-40d3-aeb5-f3f736a33524",
  terms: `При покупке двух упаковок по 90 линз — ${misightBenefits}.`,
  // Первое предложение — текст дизайнера (аудит № 54) с названием кнопки, где взять QR; второе — владельца (27.10).
  note:
    "Для получения скидки Вам нужно нажать кнопку «Участвовать в акции», сохранить QR код " +
    "на сайте производителя и отправить нам его в мессенджер. " +
    "Мы активируем для Вас персональный купон на скидку к заказу.",
} as const;

/** Выбор упаковок на карточке; верхняя граница та же, что в корзине. */
export const PACK_CHOICES = Array.from({ length: 20 }, (_, index) => index + 1);

export function requestedPackQty(search: string): number | undefined {
  const qty = Number(new URLSearchParams(search).get("packs"));
  return PACK_CHOICES.includes(qty) ? qty : undefined;
}

export function packLabel(qty: number): string {
  const form = new Intl.PluralRules("ru-RU").select(qty);
  return `${qty} ${form === "one" ? "упаковка" : form === "few" ? "упаковки" : "упаковок"}`;
}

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

/**
 * Товар участвует в акции: значок «Акция» ставится везде, где товар показан (аудит № 56).
 * Правило то же, что у блока акции в карточке товара, и не зависит от записи в админке:
 * пока запись пуста или просрочена, акция всё равно идёт в «Специальных предложениях».
 */
export function hasProductPromo(product: { slug: string; name: string }, city: CityCode): boolean {
  return city === "spb" && isMisightPromoProduct(product);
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
    href: MISIGHT_PROMO.promoHref,
    ctaLabel: MISIGHT_PROMO.ctaLabel,
    location: "spb",
  },
];
