// Покупатель получает текущую цену из Bitrix уже в браузере, а поисковики читают
// опубликованную страницу. Перед офлайн-выпуском берём цены из списков магазина
// и вписываем их в данные страниц, не собирая полный снимок каталога.
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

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
  return new Map(
    data.products.map(([id, slug, price, oldPrice, discountPercent, inStock]) => [
      id,
      { slug, price, oldPrice, discountPercent, inStock },
    ]),
  );
}

export async function preparePriceRefresh(
  file,
  { env = process.env, fetch, pause, warn = console.warn } = {},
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
  return {
    file: path.resolve(source),
    sha256: createHash("sha256").update(bytes).digest("hex"),
    fetchedAt: JSON.parse(bytes).fetchedAt,
    products: readPriceFile(source).size,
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

// Меняет только карточки товаров, у которых совпали и ID, и символьный код.
export function refreshPrices(matches, prices) {
  const changes = new Map();
  if (!prices) return [];
  const seen = new Set();
  function visit(value) {
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    Object.values(value).forEach(visit);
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
    if (Object.keys(change).length)
      changes.set(value.id, { id: value.id, slug: value.slug, ...change });
  }
  matches.forEach((match) => visit(match.data));
  return [...changes.values()];
}
