import { catalogHomeHref, catalogHref, categoryForCatalogPath } from "../data/categories.ts";
import { breadcrumbSchema } from "./seo-schema.ts";

export const PROGRESSIVE_SECTION = "linzy_dlya_ochkov/progressivnye";
export const PROGRESSIVE_CATALOG = `/catalog_s/${PROGRESSIVE_SECTION}/`;
export const PROGRESSIVE_LENS_TYPE = "Прогрессивные";

export const progressiveArticles = [
  { slug: "progressivnye-linzy", title: "Как работают прогрессивные линзы" },
  { slug: "kak-vybrat-progressivnye-linzy", title: "Как выбрать прогрессивные линзы" },
  {
    slug: "skolko-stoyat-progressivnye-ochki163",
    title: "Из чего складывается цена прогрессивных очков",
  },
  { slug: "progressivnye-linzy-dlya-ochkov-varilux", title: "Прогрессивные линзы Varilux" },
] as const;

// Разметка повторяет видимые «хлебные крошки» страницы категории.
export function progressiveSchemas(sectionPath: string) {
  if (sectionPath.replace(/^\/+|\/+$/g, "") !== PROGRESSIVE_SECTION) return [];
  const category = categoryForCatalogPath(sectionPath);
  if (!category) return [];
  return [
    breadcrumbSchema([
      { label: "Главная", href: "/" },
      { label: "Каталог", href: catalogHomeHref("spb") },
      { label: "Линзы для очков", href: catalogHref(category, "spb") },
      { label: "Прогрессивные линзы для очков" },
    ]),
  ];
}
