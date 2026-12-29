// Покупатель получает текущую цену из Bitrix уже в браузере, а поисковики читают
// опубликованную страницу. Перед офлайн-выпуском берём цены из списков магазина
// и вписываем их в данные страниц, не собирая полный снимок каталога.
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

const ORIGIN = "https://optika100.com";
const PAGE_SIZE = 96;
// Столько товаров петербургский products.php отдаёт из раздела в одной сортировке.
const SECTION_CAP = 500;
const MAX_AGE_MS = 24 * 3600_000;
// Файл наличия переписывается на сервере раз в час (feeds/generate_store_feeds.php).
const STATE_MAX_AGE_MS = 3 * 3600_000;

export async function fetchLivePrices(origin, { fetch = globalThis.fetch, pause = delay } = {}) {
  let started = 0;
  async function read(file, query) {
    const url = new URL("/api/store/" + file, origin);
    url.search = new URLSearchParams(query);
    for (let attempt = 1; ; attempt++) {
      // Не чаще одного запроса в секунду, чтобы не нагружать магазин.
      if (started) await pause(Math.max(1, started + 1000 - Date.now()));
      started = Date.now();
      try {
        const response = await fetch(url, {
          headers: { "User-Agent": "o100-price-refresh" },
          signal: AbortSignal.timeout(60_000),
        });
        if (!response.ok) throw Error("HTTP " + response.status);
        return await response.json();
      } catch (error) {
        if (attempt === 2)
          throw Error(`Price request failed: ${url.pathname}${url.search}: ${error.message}`);
      }
    }
  }

  const found = new Map();
  async function list(city, category, sort) {
    let total = 0;
    for (let page = 1, pages = 1; page <= pages; page++) {
      const data = await read("products.php", {
        category,
        city,
        limit: PAGE_SIZE,
        page,
        ...(sort && { sort }),
      });
      if (!Array.isArray(data.products)) throw Error("Unexpected product list: " + category);
      for (const p of data.products) {
        if (Number.isFinite(p.price) && p.price > 0)
          found.set(p.id, [p.id, p.slug, p.price, p.oldPrice ?? null, p.discountPercent ?? null]);
      }
      ({ total, pages } = data);
    }
    return total;
  }

  for (const city of ["spb", "nvk"]) {
    const { sections } = await read("catalog_sections.php", { city });
    const paths = sections.map((section) => section.path.split("/").filter(Boolean).slice(1));
    // Обрезанный раздел дочитываем с обоих концов по цене и по его подразделам.
    async function cover(parts) {
      const code = parts.at(-1);
      if ((await list(city, code)) !== SECTION_CAP) return;
      await list(city, code, "price_asc");
      await list(city, code, "price_desc");
      for (const child of paths) {
        if (child.length === parts.length + 1 && parts.every((part, i) => child[i] === part))
          await cover(child);
      }
    }
    for (const root of paths.filter((parts) => parts.length === 1)) await cover(root);
  }
  if (!found.size) throw Error("The store returned no prices");
  return {
    version: 1,
    origin,
    fetchedAt: new Date().toISOString(),
    products: [...found.values()],
  };
}

// Списки магазина не показывают снятые с продажи товары, поэтому наличие берётся из файла,
// который сервер строит из всего каталога. Цены товаров из списков он не заменяет.
export async function addStoreState(data, origin, { fetch = globalThis.fetch } = {}) {
  const response = await fetch(new URL("/feeds/store-state.json", origin), {
    headers: { "User-Agent": "o100-price-refresh" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  const state = await response.json();
  if (state.version !== 1 || !Array.isArray(state.products)) throw Error("неизвестный формат файла");
  if (!(Date.now() - Date.parse(state.generatedAt) < STATE_MAX_AGE_MS))
    throw Error("файл устарел: " + state.generatedAt);
  const entries = new Map(data.products.map((entry) => [entry[0], entry]));
  for (const [id, slug, price, oldPrice, discountPercent, inStock] of state.products) {
    if (typeof inStock !== "boolean") continue;
    const listed = entries.get(id);
    if (!listed) entries.set(id, [id, slug, price, oldPrice, discountPercent, inStock]);
    else if (listed[1] === slug) entries.set(id, [...listed.slice(0, 5), inStock]);
  }
  return { ...data, products: [...entries.values()] };
}

// Описание карточки меняют в Bitrix, а готовая страница хранит текст на момент публикации.
// Списки магазина описаний не отдают, поэтому текст перечитывается только у товаров
// из проверенного списка deploy/description-refresh.json, по одному запросу на товар.
export const descriptionListFile = "deploy/description-refresh.json";
const MAX_DESCRIPTIONS = 50;
const MAX_DESCRIPTION_LENGTH = 20_000;

export function readDescriptionList(file = descriptionListFile) {
  const list = JSON.parse(readFileSync(file, "utf8"));
  if (
    !Array.isArray(list) ||
    list.length > MAX_DESCRIPTIONS ||
    list.some(
      (item) =>
        !Number.isSafeInteger(item.id) ||
        !/^[a-z0-9_-]+$/.test(item.slug) ||
        !["spb", "nvk"].includes(item.city),
    ) ||
    new Set(list.map((item) => item.id)).size !== list.length
  )
    throw Error("Invalid description list: " + file);
  return list;
}

export async function addDescriptions(data, list, origin, { fetch = globalThis.fetch, pause = delay } = {}) {
  const descriptions = [];
  for (const { id, slug, city } of list) {
    if (descriptions.length) await pause(1000);
    const url = new URL("/api/store/product.php", origin);
    url.search = new URLSearchParams({ slug, city });
    const response = await fetch(url, {
      headers: { "User-Agent": "o100-price-refresh" },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw Error(`${slug}: HTTP ${response.status}`);
    const product = await response.json();
    const text = product.descriptionHtml;
    // Пустой или подозрительно длинный ответ не должен стереть опубликованный текст.
    if (
      Number(product.id) !== id ||
      product.slug !== slug ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > MAX_DESCRIPTION_LENGTH
    )
      throw Error(`${slug}: неожиданный ответ карточки`);
    descriptions.push([id, slug, text]);
  }
  return descriptions.length ? { ...data, descriptions } : data;
}

// Страница линейки очковых линз хранит карточку из lens_lines.php на момент публикации,
// а цены и скидки линеек меняются в «Ценах линз» без выпуска. Сборка и ночная задача
// перечитывают весь список Санкт-Петербурга одним запросом: готовые страницы линеек есть
// только по адресам /catalog_s/, цены Новокузнецка посетитель получает уже в браузере.
const lensLineArrays = ["indexes", "treatments", "variantLabels", "designs", "filterVariants"];

// Что не так с карточкой линейки; null — всё в порядке. Список с такой карточкой не берётся
// целиком: страницы сохраняют прежние цены, а ночная задача ничего не публикует.
function lensLineProblem(card) {
  if (
    !card ||
    typeof card !== "object" ||
    typeof card.id !== "string" ||
    !card.id ||
    typeof card.title !== "string" ||
    !card.title.trim() ||
    !Number.isSafeInteger(card.offerCount) ||
    !["warehouse", "order"].includes(card.availability) ||
    !lensLineArrays.every((key) => Array.isArray(card[key]))
  )
    return "неизвестный формат карточки";
  const price = card.fromPriceRub;
  const before = card.fromPriceBeforeDiscountRub;
  const percent = card.fromDiscountPercent;
  if (!Number.isFinite(price) || price <= 0) return "нет цены";
  if (card.offerCount < 1) return "нет вариантов";
  if ((before === null) !== (percent === null)) return "скидка указана наполовину";
  if (before !== null && !(Number.isFinite(before) && before > price))
    return "цена до скидки не выше цены";
  if (percent !== null && !(Number.isFinite(percent) && percent > 0 && percent < 100))
    return "скидка вне 1–99 %";
  // Цена «от» — это цена самого дешёвого варианта линейки.
  const variants = card.filterVariants.map((variant) => variant?.priceRub);
  if (variants.some((value) => !Number.isFinite(value) || value <= 0)) return "вариант без цены";
  if (variants.length && Math.min(...variants) !== price)
    return "цена «от» не совпадает с самым дешёвым вариантом";
  return null;
}

function lensLinesProblem(cards) {
  if (!Array.isArray(cards) || !cards.length) return "список пуст";
  for (const card of cards) {
    const problem = lensLineProblem(card);
    if (problem) return (typeof card?.id === "string" && card.id ? card.id : "?") + ": " + problem;
  }
  if (new Set(cards.map((card) => card.id)).size !== cards.length) return "повтор линейки";
  return null;
}

export async function fetchLensLines(origin, { fetch = globalThis.fetch } = {}) {
  const url = new URL("/api/store/lens_lines.php?city=spb", origin);
  const response = await fetch(url, {
    headers: { "User-Agent": "o100-price-refresh" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  const { cards } = await response.json();
  if (!Array.isArray(cards)) throw Error("неожиданный ответ списка линеек");
  // Те же значения по умолчанию, что ставит сайт (normalizeLensLine в src/lib/api/lens-recommend.ts).
  const lensLines = cards.map((card) => ({
    ...card,
    variantLabels: card?.variantLabels ?? [],
    fromPriceBeforeDiscountRub: card?.fromPriceBeforeDiscountRub ?? null,
    fromDiscountPercent: card?.fromDiscountPercent ?? null,
  }));
  const problem = lensLinesProblem(lensLines);
  if (problem) throw Error("список линеек выглядит неверно (" + problem + ")");
  return lensLines;
}

export async function addLensLines(data, origin, options) {
  return { ...data, lensLines: await fetchLensLines(origin, options) };
}

// «Линзы Essilor Stellest» хранит цены очковых линз на момент публикации, а меняет их 1С.
// Страница одна и готовится с ценами Санкт-Петербурга.
const stellestOfferKey = (offer) => [offer.supplier, offer.line, offer.index, offer.coating].join("|");
const stellestPriceFields = ["id", "retailPriceRub", "priceRub", "priceBeforeDiscountRub", "discountPercent"];

function stellestOffersProblem(offers) {
  if (!Array.isArray(offers) || !offers.length) return "список пуст";
  for (const offer of offers) {
    const { priceRub: price, priceBeforeDiscountRub: before, discountPercent: percent } = offer ?? {};
    if (typeof offer?.id !== "string" || !offer.line || !offer.coating) return "неизвестный формат";
    if (!Number.isFinite(price) || price <= 0) return "нет цены";
    if ((before === null) !== (percent === null)) return "скидка указана наполовину";
    if (before !== null && !(Number.isFinite(before) && before > price)) return "цена до скидки не выше цены";
  }
  if (new Set(offers.map(stellestOfferKey)).size !== offers.length) return "повтор линзы";
  return null;
}

export async function addStellestOffers(data, origin, { fetch = globalThis.fetch } = {}) {
  const url = new URL("/api/store/lens_search.php?q=Stellest&city=spb&limit=100", origin);
  const response = await fetch(url, {
    headers: { "User-Agent": "o100-price-refresh" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  const { matches } = await response.json();
  const stellestOffers = Array.isArray(matches)
    ? matches.filter((offer) => String(offer?.line).toLowerCase().includes("stellest"))
    : [];
  const problem = stellestOffersProblem(stellestOffers);
  if (problem) throw Error("цены Stellest выглядят неверно (" + problem + ")");
  return { ...data, stellestOffers };
}

export function readPriceFile(file) {
  if (!file) return null;
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (
    data.version !== 1 ||
    data.origin !== ORIGIN ||
    !(Date.now() - Date.parse(data.fetchedAt) < MAX_AGE_MS) ||
    !Array.isArray(data.products) ||
    !data.products.length
  )
    throw Error("Invalid or outdated price file: " + file);
  const prices = new Map(
    data.products.map(([id, slug, price, oldPrice, discountPercent, inStock]) => [
      id,
      { slug, price, oldPrice, discountPercent, inStock },
    ]),
  );
  for (const [id, slug, descriptionHtml] of data.descriptions ?? []) {
    if (typeof descriptionHtml !== "string" || !descriptionHtml.trim())
      throw Error("Invalid description in price file: " + file);
    const listed = prices.get(id);
    if (!listed) prices.set(id, { slug, price: null, descriptionHtml });
    else if (listed.slug === slug) listed.descriptionHtml = descriptionHtml;
  }
  if (data.lensLines !== undefined) {
    const problem = lensLinesProblem(data.lensLines);
    if (problem) throw Error("Invalid lens lines in price file: " + file + " (" + problem + ")");
    prices.lensLines = new Map(data.lensLines.map((card) => [card.id, card]));
  }
  if (data.stellestOffers !== undefined) {
    const problem = stellestOffersProblem(data.stellestOffers);
    if (problem) throw Error("Invalid Stellest offers in price file: " + file + " (" + problem + ")");
    prices.stellestOffers = new Map(data.stellestOffers.map((offer) => [stellestOfferKey(offer), offer]));
  }
  return prices;
}

export async function preparePriceRefresh(
  file,
  { env = process.env, fetch, pause, warn = console.warn, descriptionList = [] } = {},
) {
  if (env.O100_PRICE_REFRESH === "off") return null;
  const report = (message) => {
    warn(message);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, message + "\n");
  };
  let source = env.O100_PRICE_FILE;
  if (!source) {
    try {
      let data = await fetchLivePrices(ORIGIN, { fetch, pause });
      try {
        data = await addStoreState(data, ORIGIN, { fetch });
      } catch (error) {
        report("Наличие в готовых страницах не обновлено. " + error.message);
      }
      try {
        data = await addDescriptions(data, descriptionList, ORIGIN, { fetch, pause });
      } catch (error) {
        report("Описания в готовых страницах не обновлены. " + error.message);
      }
      try {
        data = await addLensLines(data, ORIGIN, { fetch });
      } catch (error) {
        report("Линейки очковых линз в готовых страницах не обновлены. " + error.message);
      }
      try {
        data = await addStellestOffers(data, ORIGIN, { fetch });
      } catch (error) {
        report("Цены на странице Stellest не обновлены. " + error.message);
      }
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(data) + "\n");
      source = file;
    } catch (error) {
      // Правки кода должны выходить и при недоступном каталоге: страницы сохранят прежние цены.
      report("Цены в готовых страницах не обновлены. " + error.message);
      return null;
    }
  }
  const bytes = readFileSync(source);
  const prices = readPriceFile(source);
  return {
    file: path.resolve(source),
    sha256: createHash("sha256").update(bytes).digest("hex"),
    fetchedAt: JSON.parse(bytes).fetchedAt,
    products: prices.size,
    // 0 — список линеек не прочитался: их страницы сохранили прежние цены.
    lensLines: prices.lensLines?.size ?? 0,
  };
}

function setStock(card, inStock) {
  card.inStock = inStock;
  const badges = (card.badges ?? []).filter((badge) => badge !== "В наличии");
  if (inStock) badges.push("В наличии");
  if (badges.length) card.badges = badges;
  else delete card.badges;
}

function setPrice(card, current) {
  const oldPrice = current.oldPrice ?? undefined;
  card.price = current.price;
  delete card.oldPrice;
  delete card.discountPercent;
  const badges = (card.badges ?? []).filter((badge) => badge !== "Скидка");
  if (oldPrice !== undefined) {
    card.oldPrice = oldPrice;
    if (current.discountPercent != null) card.discountPercent = current.discountPercent;
    badges.push("Скидка");
  }
  if (badges.length) card.badges = badges;
  else delete card.badges;
}

// Карточка линейки заменяется целиком: цена «от», скидка, наличие и варианты связаны.
// Адрес страницы строится из названия, поэтому переименованная линейка не трогается.
function refreshLensLine(card, lensLines, changes) {
  const current = lensLines?.get(card.id);
  if (!current || current.title !== card.title || isDeepStrictEqual(card, current)) return;
  const change = { id: "lens-line:" + card.id, slug: card.id, lensLine: true };
  if (current.fromPriceRub > 0 && card.fromPriceRub !== current.fromPriceRub) {
    change.from = card.fromPriceRub;
    change.to = current.fromPriceRub;
  }
  for (const key of Object.keys(card)) delete card[key];
  Object.assign(card, structuredClone(current));
  changes.set(change.id, change);
}

function refreshStellestOffer(offer, stellestOffers, changes) {
  const current = stellestOffers?.get(stellestOfferKey(offer));
  if (!current || stellestPriceFields.every((field) => offer[field] === current[field])) return;
  const id = "stellest:" + stellestOfferKey(offer);
  changes.set(id, { id, slug: id, from: offer.priceRub, to: current.priceRub });
  for (const field of stellestPriceFields) offer[field] = current[field];
}

// Меняет только карточки товаров, у которых совпали и ID, и символьный код.
export function refreshPrices(matches, prices) {
  const changes = new Map();
  if (!prices) return [];
  const seen = new Set();
  function visit(value) {
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    Object.values(value).forEach(visit);
    if (Array.isArray(value.spectacleLenses))
      value.spectacleLenses.forEach((offer) => refreshStellestOffer(offer, prices.stellestOffers, changes));
    if (typeof value.id === "string" && typeof value.title === "string" && "fromPriceRub" in value)
      return refreshLensLine(value, prices.lensLines, changes);
    if (typeof value.id !== "number" || typeof value.price !== "number") return;
    const current = prices.get(value.id);
    if (!current || current.slug !== value.slug) return;
    const change = {};
    if (
      current.price > 0 &&
      (value.price !== current.price || value.oldPrice !== (current.oldPrice ?? undefined))
    ) {
      change.from = value.price;
      change.to = current.price;
      setPrice(value, current);
    }
    if (typeof current.inStock === "boolean" && value.inStock !== current.inStock) {
      change.inStock = current.inStock;
      setStock(value, current.inStock);
    }
    // Описание есть только у полной карточки товара; в списках и «Похожих» его нет.
    if (
      typeof current.descriptionHtml === "string" &&
      typeof value.descriptionHtml === "string" &&
      value.descriptionHtml !== current.descriptionHtml
    ) {
      change.description = true;
      value.descriptionHtml = current.descriptionHtml;
    }
    if (Object.keys(change).length)
      changes.set(value.id, { id: value.id, slug: value.slug, ...change });
  }
  matches.forEach((match) => visit(match.data));
  return [...changes.values()];
}
