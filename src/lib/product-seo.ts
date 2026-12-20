import { decodeHTML } from "entities";
import type { Product } from "../data/types";
import { getProductArticle } from "./product.ts";
import { hasProductPrice } from "./product-price.ts";
import { stellestCardHeading, stellestCardMetaDescription, stellestCardTitle } from "./stellest-cards.ts";

// Канонический URL задаёт дерево товара в API, а не адрес открытого alias.
export function productCanonicalUrl(product: Pick<Product, "canonicalPath">, fallback: string): string {
  const path = product.canonicalPath;
  if (path && /^\/catalog_[sn]\//.test(path) && !/[?#<>]/.test(path) && [...path].every(char => char.charCodeAt(0) >= 32)) {
    return new URL(path, "https://optika100.com").href;
  }
  return new URL(fallback, "https://optika100.com").href;
}

// Только текст для React metadata; результат нельзя вставлять как HTML.
export function descriptionTextFromHtml(html: string): string {
  return decodeHTML(html
    .replace(/<!--[^]*?-->/g, " ")
    .replace(/<(script|style|noscript|template)\b[^>]*>[^]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function productMetaDescription(
  product: Pick<Product, "description" | "descriptionHtml" | "name"> & Partial<Pick<Product, "slug" | "canonicalPath">>,
): string {
  const own = product.slug ? stellestCardMetaDescription({ slug: product.slug, canonicalPath: product.canonicalPath }) : undefined;
  if (own) return own;
  const description = product.description?.trim();
  if (description) return description;
  const text = descriptionTextFromHtml(product.descriptionHtml ?? "");
  if (!text) return `${product.name.trim()} — информация о товаре в ОПТИКА 100%.`;
  if (text.length <= 180) return text;
  const prefix = text.slice(0, 177);
  const lastSpace = prefix.lastIndexOf(" ");
  return `${lastSpace > 120 ? prefix.slice(0, lastSpace) : prefix}…`;
}

/** <title> карточки товара; og:title — тот же текст без хвоста. */
export function productPageTitle(product: Pick<Product, "brand" | "name" | "slug" | "canonicalPath">): string {
  return stellestCardTitle(product) ?? `${product.brand} ${product.name} — купить · ОПТИКА 100%`;
}

export function productOgTitle(product: Pick<Product, "brand" | "name" | "slug" | "canonicalPath">): string {
  const heading = stellestCardHeading(product);
  return heading === product.name ? `${product.brand} ${product.name}` : heading;
}

export function isStellestPrevenciaProduct(product: Pick<Product, "category" | "slug">): boolean {
  return product.category === "linzy-dlya-ochkov"
    && /^as_stellest_(?:2_0_)?crizal_prevencia$/.test(product.slug);
}

export const stellestRockProductPath = "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_rock/";

export function isStellestRockProduct(product: Pick<Product, "id" | "canonicalPath">): boolean {
  return product.id === 56366 && product.canonicalPath === stellestRockProductPath;
}

/**
 * Разметка Schema.org для поисковиков: те же цена, наличие и канонический адрес,
 * что на странице. Рейтинг магазина рейтингом товара не является и сюда не входит.
 *
 * Срок действия цены (priceValidUntil) ставим только там, где его назвал владелец.
 * Придуманная дата («выпуск + 30 дней») превращала обычную цену в акционную, и Google
 * Merchant listings требовал validFrom (GSC, 11.12.2026).
 */
export function productSchemaScripts(product: Product, canonical: string) {
  // 500 000 ₽ — старая заглушка вместо цены: тот же порог, что в фиде.
  if (!hasProductPrice(product.price) || product.price >= 500000) return [];
  const rock = isStellestRockProduct(product)
    && canonical === "https://optika100.com" + stellestRockProductPath;
  const brand = product.brand?.trim()
    || (rock || isStellestPrevenciaProduct(product) ? "Essilor" : "");
  const images = product.images.filter(Boolean).map((image) => new URL(image, canonical).href);
  const availability = product.inStock === undefined
    ? undefined
    : `https://schema.org/${product.inStock ? "InStock" : "OutOfStock"}`;
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: stellestCardHeading(product),
    url: canonical,
    image: images.length ? images : undefined,
    description: productMetaDescription(product),
    sku: getProductArticle(product) ?? (product.id ? String(product.id) : product.slug),
    brand: brand ? { "@type": "Brand", name: brand } : undefined,
    offers: {
      "@type": "Offer",
      url: canonical,
      price: product.price,
      priceCurrency: "RUB",
      // Акция на Rock в СПб: владелец подтвердила цену до 31.12.2027 (25.11.2026).
      priceValidUntil: rock && product.price === 8760 ? "2027-12-31" : undefined,
      availability,
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "ОПТИКА 100%" },
    },
  };
  return [{ type: "application/ld+json", children: JSON.stringify(schema).replace(/</g, "\\u003c") }];
}
