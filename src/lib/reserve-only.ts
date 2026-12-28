/** Любая упаковка MiSight. Карточка оплаты «MS 1 day (90шт.)» сюда не попадает. */
export function isMisightProduct(product: { slug: string; name: string }): boolean {
  return /mi[\s_-]*sight/i.test(`${product.slug} ${product.name}`);
}

/** Карточки MiSight каталога СПб, которым 28.12.2026 вернули «Добавить в корзину». */
const MISIGHT_ONLINE_SLUGS = new Set(["misight_1_day_90sht_", "misight_1_day_30sht_"]);

/**
 * Товары без корзины: с 20.12.2026 вместо неё «Записаться на консультацию» со звонком
 * в салон (требование производителя MiSight, CooperVision). Исключение — карточки
 * из MISIGHT_ONLINE_SLUGS: у них есть и корзина, и запись.
 */
export function isReserveOnlyProduct(product: { slug: string; name: string }): boolean {
  return isMisightProduct(product) && !MISIGHT_ONLINE_SLUGS.has(product.slug.toLowerCase());
}

export const CONSULTATION_LABEL = "Записаться на консультацию";
