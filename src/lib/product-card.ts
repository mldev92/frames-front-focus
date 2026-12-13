import type { Product, ProductColor } from "@/data/types";
import { hasProductPrice } from "@/lib/product-price";

const packInName = /\(\s*(\d+)\s*шт\.?\s*\)\.?|\b(\d+)\s*шт(?!\p{L})\.?/giu;
const replacementPeriods = [
  {
    catalog: /^(однодневные|1 день)$/iu,
    title: /(?<!\p{L})однодневн|(?:^|\s)1[ -]?(?:день|day)(?!\p{L})/iu,
  },
  {
    catalog: /^(месячные|1 месяц)$/iu,
    title: /(?<!\p{L})месячн|(?:^|\s)1[ -]?(?:месяц|month)(?!\p{L})/iu,
  },
];

export function productCardCopy(product: Product) {
  let brand = typeof product.brand === "string" ? product.brand.trim() : "";
  let name = product.name.trim();
  let lensMeta = "";

  if (product.category === "kontaktnye-linzy") {
    if (/^cooper\s*vision$/i.test(brand)) brand = "CooperVision";
    name = name.replace(/\bcooper\s*vision\b/gi, "CooperVision");
    let hasPackInName = false;
    name = name.replace(packInName, (_, wrapped: string | undefined, plain: string | undefined) => {
      hasPackInName = true;
      return `(${wrapped ?? plain} шт.)`;
    });
    const pack = [...(product.specs ?? []), ...(product.characteristics ?? [])]
      .find(({ label }) =>
        /^(упаковка|количество в упаковке|количество линз в упаковке)$/iu.test(label.trim()),
      )
      ?.value?.match(/^\s*(\d+)\s*(?:шт\.?|линз[аы]?)?\s*$/iu)?.[1];
    const period = product.wearMode?.trim();
    const repeatsPeriod =
      period &&
      (name.toLocaleLowerCase("ru").includes(period.toLocaleLowerCase("ru")) ||
        replacementPeriods.some(({ catalog, title }) => catalog.test(period) && title.test(name)));
    lensMeta = [
      repeatsPeriod ? undefined : period,
      !hasPackInName && pack ? `${pack} шт.` : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (brand) {
    const escapedBrand = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const prefix = new RegExp(
      `^(?:(?:оправа|очки|контактные линзы)\\s*:\\s*)?${escapedBrand}(?![\\p{L}\\p{N}])\\s*[:–—]?\\s*`,
      "iu",
    );
    const model = name.replace(prefix, "");
    if (model && model !== name) name = model;
    else if (new RegExp(`(?<![\\p{L}\\p{N}])${escapedBrand}(?![\\p{L}\\p{N}])`, "iu").test(name))
      brand = "";
  }

  return { brand, name, lensMeta };
}

/**
 * Фото карточки. Основное: первое из списка и галереи, которое не дало ошибку загрузки.
 * Ховер есть, только когда есть второе такое фото.
 */
export function productCardPhotos(listed: string[], gallery: string[], failed: ReadonlySet<string>) {
  const [primary, hover] = [...new Set([...listed, ...gallery])]
    .filter((image) => image && !failed.has(image));
  return { primary: primary as string | undefined, hover: hover as string | undefined };
}

export function productColorHex(color: ProductColor): string | undefined {
  if (/^(ч[её]рный|black)$/iu.test(color.name.trim())) return "#161616";
  const hex = color.hex?.trim();
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex ?? "")) return hex;
}

export function productColorChoices(product: Product): ProductColor[] {
  const colors = product.colors?.filter(({ name, offerId }) =>
    name.trim() && (offerId === undefined || (Number.isInteger(offerId) && offerId > 0)),
  ) ?? [];
  const offers = colors.filter(({ offerId }) => offerId !== undefined);
  const choices = offers.length ? offers : colors;
  return Array.from(new Map(choices.map((color) => [color.offerId ?? color.name, color])).values());
}

export function productColorLabel(color: ProductColor, choices: ProductColor[]): string {
  return color.offerId && choices.some((item) => item !== color && item.name === color.name)
    ? `${color.offerName ?? color.name} · № ${color.offerId}`
    : color.name;
}

/** Вариант, запрошенный в адресе товара: ?offer= для предложений, ?color= для цвета карточки. */
export function requestedProductColor(choices: ProductColor[], search: string): ProductColor | undefined {
  const requested = new URLSearchParams(search);
  return choices.find((item) =>
    item.inStock !== false && (item.offerId
      ? String(item.offerId) === requested.get("offer") && item.inStock && hasProductPrice(item.price)
      : item.name === requested.get("color")),
  );
}

export function productColorHref(href: string, color: ProductColor): string {
  const [pathname, query] = href.split("#")[0].split("?");
  const params = new URLSearchParams(query);
  if (color.offerId) params.set("offer", String(color.offerId));
  else params.set("color", color.name);
  return `${pathname}?${params}#product-purchase`;
}
