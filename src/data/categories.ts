import type { Category, Product } from "./types";
import type { CityCode } from "@/lib/store/city";

export const CATALOG_HOME = "/katalog/";
export const catalogHomeHref = (city: CityCode) =>
  city === "nvk" ? `${CATALOG_HOME}?city=nvk` : CATALOG_HOME;

export interface CategoryInfo {
  slug: Category;
  title: string;
  short: string;
  href: string;
  image?: string;
}

// Live optika100.com (Bitrix) URL segment <-> internal data category key.
// The catalog lives under /catalog_s/{segment}/ on the production site.
export const categoryToSegment: Record<Category, string> = {
  opravy: "opravy",
  solntsezashchitnye: "solntsezashchitnye_ochki",
  "kontaktnye-linzy": "kontaktnye_linzy_",
  "linzy-dlya-ochkov": "linzy_dlya_ochkov",
  aksessuary: "soputstvuyushchie_tovary",
};

export const segmentToCategory: Record<string, Category> = Object.fromEntries(
  Object.entries(categoryToSegment).map(([cat, seg]) => [seg, cat as Category]),
) as Record<string, Category>;

const sectionCategoryAliases: Record<string, Category> = {
  ochki: "opravy",
  muzhskie: "opravy",
  zhenskie: "opravy",
  detskie: "opravy",
  muzhskie_1: "solntsezashchitnye",
  zhenskie_1: "solntsezashchitnye",
  detskie_1: "solntsezashchitnye",
  kontaktnye_linzy: "kontaktnye-linzy",
  prozrachnye: "kontaktnye-linzy",
  toricheskie: "kontaktnye-linzy",
  tsvetnye: "kontaktnye-linzy",
  multifokalnye: "kontaktnye-linzy",
  dlya_kontrolya_miopii: "kontaktnye-linzy",
  futlyary: "aksessuary",
  aksessuary: "aksessuary",
  rastvory: "aksessuary",
  ochistiteli_i_kapli: "aksessuary",
  dlya_ochkov: "aksessuary",
  okkllyudery: "aksessuary",
  salfetki: "aksessuary",
  stoper: "aksessuary",
  tsepochki: "aksessuary",
};

const sectionTitles: Record<string, string> = {
  muzhskie: "Мужские оправы",
  zhenskie: "Женские оправы",
  detskie: "Детские оправы",
  muzhskie_1: "Мужские солнцезащитные очки",
  zhenskie_1: "Женские солнцезащитные очки",
  detskie_1: "Детские солнцезащитные очки",
  prozrachnye: "Прозрачные контактные линзы",
  toricheskie: "Торические контактные линзы",
  tsvetnye: "Цветные контактные линзы",
  multifokalnye: "Мультифокальные контактные линзы",
  dlya_kontrolya_miopii: "Линзы для контроля миопии",
  ochistiteli_i_kapli: "Очистители и капли",
  rastvory: "Растворы",
  okkllyudery: "Окклюдеры",
  salfetki: "Салфетки",
  stoper: "Стопперы",
  tsepochki: "Цепочки/шнурки",
  dlya_ochkov: "Аксессуары для очков",
};

export const catalogPrefix = (city: CityCode = "spb") =>
  city === "nvk" ? "/catalog_n" : "/catalog_s";

export const catalogHref = (category: Category, city: CityCode = "spb") =>
  `${catalogPrefix(city)}/${city === "nvk" && category === "kontaktnye-linzy" ? "kontaktnye_linzy" : categoryToSegment[category]}/`;

export const productHref = (category: Category, slug: string, city: CityCode = "spb") =>
  `${catalogHref(category, city)}${slug}/`;

// Старый SEO-адрес карточки не определяет существующий родительский раздел.
export function productCatalogHref(
  product: Pick<Product, "canonicalPath" | "category">,
  city: CityCode = "spb",
) {
  const path = product.canonicalPath;
  if (path && /^\/catalog_[sn]\/[^/]+\/.+/.test(path)) {
    return path.replace(/\/[^/]+\/?$/, "/");
  }
  return catalogHref(product.category, city);
}

// Фото, название и сохранённые ссылки должны вести на один региональный URL.
export function productCardHref(
  product: Pick<Product, "canonicalPath" | "category" | "slug">,
  city: CityCode = "spb",
  catalogPath?: string,
  override?: string,
) {
  if (override) return override;
  const prefix = catalogPath?.match(/^\/catalog_[sn](?=\/|$)/)?.[0] ?? catalogPrefix(city);
  if (product.canonicalPath) return product.canonicalPath;
  // Без адреса товара используем известный корень категории, а не текущий фильтр.
  return productHref(product.category, product.slug, prefix === "/catalog_n" ? "nvk" : "spb");
}

/** Rewrite catalog links to use the correct city prefix (/catalog_s vs /catalog_n). */
export const regionalCatalogHref = (href: string, city: CityCode = "spb") => {
  href = href.replace(/^https:\/\/(?:www\.)?optika100\.com(?=\/)/, "");
  if (!href.startsWith("/catalog_s/") && !href.startsWith("/catalog_n/")) return href;
  // У одной акции разные реальные коды товара в двух инфоблоках.
  if (href === "/catalog_s/kontaktnye_linzy_/dlya_kontrolya_miopii/misight_1_day_90sht_/" && city === "nvk") {
    return "/catalog_n/kontaktnye_linzy/dlya_kontrolya_miopii/misight_1_day_90sht_8359/";
  }
  const path = href.replace(/^\/catalog_[sn]\//, "/")
    .replace(/^\/kontaktnye_linzy_?(?=\/|$)/, city === "nvk" ? "/kontaktnye_linzy" : "/kontaktnye_linzy_");
  return `${catalogPrefix(city)}${path}`;
};

export function categoryForCatalogPath(path: string): Category | undefined {
  const segments = path.split("/").filter(Boolean);
  for (const segment of segments) {
    const category = segmentToCategory[segment] ?? sectionCategoryAliases[segment];
    if (category) return category;
  }
  return undefined;
}

export function catalogSectionTitle(path: string, fallback: string): string {
  const segments = path.split("/").filter(Boolean);
  const category = categoryForCatalogPath(path);
  // Один и тот же код detskie встречается в разных ветках Битрикса.
  const contextualTitles: Partial<Record<Category, Record<string, string>>> = {
    opravy: {
      muzhskie: "Мужские оправы", zhenskie: "Женские оправы",
      detskie: "Детские оправы", detskie_1: "Детские оправы",
      dlya_malchikov: "Оправы для мальчиков", dlya_devochek: "Оправы для девочек",
    },
    solntsezashchitnye: {
      muzhskie_: "Мужские солнцезащитные очки", muzhskie_1: "Мужские солнцезащитные очки",
      zhenskie_: "Женские солнцезащитные очки", zhenskie_1: "Женские солнцезащитные очки",
      detskie_: "Детские солнцезащитные очки", detskie_1: "Детские солнцезащитные очки",
      dlya_malchikov_: "Солнцезащитные очки для мальчиков", dlya_devochek_: "Солнцезащитные очки для девочек",
      dlya_malchikov_1: "Солнцезащитные очки для мальчиков", dlya_devochek_1: "Солнцезащитные очки для девочек",
    },
    "linzy-dlya-ochkov": {
      detskie: "Детские линзы для очков", odnofokalnye: "Однофокальные линзы для очков",
      progressivnye: "Прогрессивные линзы для очков", ofisnye: "Офисные линзы для очков",
      bifokalnye: "Бифокальные линзы для очков", s_podderzhkoy_akkomodatsii: "Линзы с поддержкой аккомодации",
    },
  };
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const contextual = category && contextualTitles[category]?.[segments[index]];
    if (contextual) return contextual;
    const title = sectionTitles[segments[index]];
    if (title) return title;
  }
  return fallback;
}

export const categories: CategoryInfo[] = [
  {
    slug: "opravy",
    title: "Оправы",
    short: "Современные модели для повседневной носки",
    href: catalogHref("opravy"),
    image: "/categ_frames_v4.webp",
  },
  {
    slug: "solntsezashchitnye",
    title: "Солнцезащитные очки",
    short: "Защита от UV и стиль на каждый день",
    href: catalogHref("solntsezashchitnye"),
    image: "/categ_sunglasses_v4.webp",
  },
  {
    slug: "kontaktnye-linzy",
    title: "Контактные линзы",
    short: "Однодневные, месячные, торические",
    href: catalogHref("kontaktnye-linzy"),
    image: "/categ_contact_lens_v4.webp",
  },
  {
    slug: "linzy-dlya-ochkov",
    title: "Линзы для очков",
    short: "ZEISS, Essilor, Hoya и другие",
    href: catalogHref("linzy-dlya-ochkov"),
    image: "/categ_glasses_lens_v4.webp",
  },
  {
    slug: "aksessuary",
    title: "Аксессуары",
    short: "Футляры, цепочки, средства ухода",
    href: catalogHref("aksessuary"),
    image: "/categ_accessories_v4.webp",
  },
];
