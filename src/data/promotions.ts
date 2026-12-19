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
  validity: "Скидка действует в течение 6 месяцев после первого заказа.",
} as const;

// Неразрывные пробелы в сумме: «₽» не должен оставаться один на новой строке.
const misightBenefits = "20 линз в подарок и скидка 2\u00A0000\u00A0₽";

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
  ctaLabel: "Участвовать в акции",
  ctaHref: "https://bts90.coopervision-pro.ru/?id=4ddc2edc-afa3-40d3-aeb5-f3f736a33524",
  terms: `При покупке двух упаковок по 90 линз — ${misightBenefits}.`,
  // Шаги для клиента (аудит № 54): QR-код рисует не сайт, а производитель, после кнопки «Участвовать в акции».
  steps: [
    "Нажмите кнопку «Участвовать в акции» — откроется сайт производителя.",
    "На сайте производителя получите свой персональный QR-код и сохраните его.",
    "Отправьте нам QR-код в Telegram или MAX — мы активируем для Вас персональный купон на скидку к заказу.",
  ],
  sendLabel: "Отправить QR-код:",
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

/** «Разные параметры»: столько упаковок на каждый глаз, всего вдвое больше — до предела корзины. */
export const PER_EYE_PACK_CHOICES = PACK_CHOICES.filter((qty) => qty * 2 <= PACK_CHOICES[PACK_CHOICES.length - 1]);

export function perEyePackLabel(qty: number): string {
  return `${packLabel(qty)} (всего ${qty * 2})`;
}

/** Общее число упаковок (например, ?packs=2 с акции) → упаковок на каждый глаз. */
export function perEyePackQty(total: number): number {
  return Math.min(PER_EYE_PACK_CHOICES[PER_EYE_PACK_CHOICES.length - 1], Math.max(1, Math.ceil(total / 2)));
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

/**
 * Товар участвует в акции: значок «Акция» ставится везде, где товар показан (аудит № 56).
 * Правило то же, что у блока акции в карточке товара, и не зависит от записи в админке:
 * карточки «Специальных предложений» редактируются отдельно и на значок не влияют.
 */
export function hasProductPromo(product: { slug: string; name: string }, city: CityCode): boolean {
  return city === "spb" && isMisightPromoProduct(product);
}
