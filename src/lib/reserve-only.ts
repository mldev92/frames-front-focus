/**
 * Товары, которые нельзя продавать через интернет: производитель MiSight (CooperVision)
 * запрещает это по договору. Вместо корзины — «Записаться на консультацию» со звонком
 * в салон. Касается всех упаковок MiSight в обоих городах. Карточка оплаты
 * «MS 1 day (90шт.)», которую салон присылает по акции, сюда не попадает.
 */
export function isReserveOnlyProduct(product: { slug: string; name: string }): boolean {
  return /mi[\s_-]*sight/i.test(`${product.slug} ${product.name}`);
}

export const CONSULTATION_LABEL = "Записаться на консультацию";
