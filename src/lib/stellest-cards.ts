import type { Product } from "../data/types";

/**
 * Карточки Stellest первого поколения (СПб). Яндекс не держит их в поиске: тексты на 86–87 %
 * совпадали с карточками Stellest 2.0 (проверка 20.12.2026). Здесь у них свои заголовок,
 * описание для поиска и вводный текст; перекрёстные ссылки связывают оба поколения.
 *
 * Тексты согласованы владельцем 20.12.2026.
 */
const BASE = "/catalog_s/linzy_dlya_ochkov/detskie/";
export const STELLEST_LANDING = "/stellest-katalog-s-linzami/";

type Coating = "rock" | "prevencia";

interface PlainCard {
  heading: string;
  metaDescription: string;
  coating: Coating;
}

const PLAIN_CARDS: Record<string, PlainCard> = {
  as_stellest_crizal_rock: {
    heading: "Линзы Stellest Airwear Crizal Rock 1.59",
    metaDescription:
      "Линзы Essilor Stellest первого поколения с покрытием Crizal Rock для контроля миопии у детей. " +
      "Материал Airwear 1.59, цена за одну линзу, подбор после диагностики в Санкт-Петербурге.",
    coating: "rock",
  },
  as_stellest_crizal_prevencia: {
    heading: "Линзы Stellest Airwear Crizal Prevencia 1.59",
    metaDescription:
      "Линзы Essilor Stellest первого поколения с покрытием Crizal Prevencia: контроль миопии у детей " +
      "и защита от сине-фиолетового света. Airwear 1.59, цена за одну линзу, подбор в Санкт-Петербурге.",
    coating: "prevencia",
  },
};

const COATING_TEXT: Record<Coating, string> = {
  rock:
    "Crizal Rock — покрытие с повышенной стойкостью к царапинам: подходит активным детям, " +
    "которые носят очки весь день. Антибликовый, водо- и грязеотталкивающий слои облегчают уход за линзой.",
  prevencia:
    "Crizal Prevencia — покрытие, которое дополнительно отсекает часть сине-фиолетового света " +
    "от экранов и ламп и снижает зрительное напряжение. Антибликовый, водо- и грязеотталкивающий слои облегчают уход за линзой.",
};

const SLUG = /^as_stellest_(2_0_)?crizal_(rock|prevencia)$/;

function spbCard(product: Pick<Product, "slug" | "canonicalPath">) {
  const match = SLUG.exec(product.slug);
  return match && product.canonicalPath === `${BASE}${product.slug}/` ? match : null;
}

function plainCard(product: Pick<Product, "slug" | "canonicalPath">): PlainCard | undefined {
  const match = spbCard(product);
  return match && !match[1] ? PLAIN_CARDS[product.slug] : undefined;
}

/** Заголовок карточки (H1 и название в разметке); у остальных товаров — имя из каталога. */
export function stellestCardHeading(product: Pick<Product, "slug" | "canonicalPath" | "name">): string {
  return plainCard(product)?.heading ?? product.name;
}

export function stellestCardTitle(product: Pick<Product, "slug" | "canonicalPath">): string | undefined {
  const card = plainCard(product);
  return card && `${card.heading} — купить в Санкт-Петербурге · ОПТИКА 100%`;
}

export function stellestCardMetaDescription(product: Pick<Product, "slug" | "canonicalPath">): string | undefined {
  return plainCard(product)?.metaDescription;
}

/**
 * Длинные списки межзрачковых расстояний одинаковы на всех карточках Stellest и покупателю не нужны.
 * «Цена для НЗК» — новокузнецкая цена, на петербургской карточке её быть не должно (владелец, 20.12.2026).
 */
export function hidesStellestSpec(product: Pick<Product, "slug" | "canonicalPath">, label: string): boolean {
  return spbCard(product) !== null && (label.startsWith("Межзрачковое расстояние") || label.startsWith("Цена для НЗК"));
}

export interface StellestCardIntro {
  title: string;
  paragraphs: string[];
}

/** Вводный текст карточки первого поколения. Цена пары считается от текущей цены линзы. */
export function stellestCardIntro(
  product: Pick<Product, "slug" | "canonicalPath" | "price">,
): StellestCardIntro | undefined {
  const card = plainCard(product);
  if (!card) return undefined;
  const pair = product.price > 0
    ? ` Пара линз стоит ${(product.price * 2).toLocaleString("ru-RU").replace(/\u00a0/g, " ")} ₽.`
    : "";
  return {
    title: "Stellest первого поколения",
    paragraphs: [
      "Stellest — очковые линзы Essilor для контроля миопии у детей. Технология H.A.L.T. — «созвездие» " +
        "микролинз вокруг центральной зоны чёткого зрения — замедляет прогрессирование близорукости, " +
        "а очки при этом выглядят как обычные.",
      "Чем отличается от Stellest 2.0: во втором поколении применяется технология H.A.L.T. MAX с более сильным " +
        "сигналом, и стоят такие линзы дороже. Первое поколение — более доступный вариант той же линейки. " +
        "Какое поколение подойдёт ребёнку, врач определяет на приёме.",
      COATING_TEXT[card.coating],
      `Цена указана за одну линзу, для очков нужны две.${pair} Линзы изготавливаются по рецепту после диагностики зрения.`,
    ],
  };
}

export interface StellestCardLink {
  label: string;
  href: string;
}

/** Ссылки между поколениями и покрытиями; на карточках Stellest 2.0 — обратная ссылка на первое поколение. */
export function stellestCardLinks(product: Pick<Product, "slug" | "canonicalPath">): StellestCardLink[] {
  const match = spbCard(product);
  if (!match) return [];
  const second = Boolean(match[1]);
  const coating = match[2] as Coating;
  const coatingName = { rock: "Crizal Rock", prevencia: "Crizal Prevencia" };
  const other: Coating = coating === "rock" ? "prevencia" : "rock";
  const links: StellestCardLink[] = [
    second
      ? { label: `Stellest первого поколения ${coatingName[coating]}`, href: `${BASE}as_stellest_crizal_${coating}/` }
      : { label: `Stellest 2.0 ${coatingName[coating]}`, href: `${BASE}as_stellest_2_0_crizal_${coating}/` },
  ];
  if (!second) {
    links.push({ label: `Stellest ${coatingName[other]}`, href: `${BASE}as_stellest_crizal_${other}/` });
  }
  links.push({ label: "Все линзы Stellest и цены", href: STELLEST_LANDING });
  return links;
}
