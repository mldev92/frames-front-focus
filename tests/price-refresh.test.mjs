import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import {
  addDescriptions,
  addLensLines,
  addStellestOffers,
  fetchLensLines,
  readDescriptionList,
  fetchLivePrices,
  preparePriceRefresh,
  readPriceFile,
  refreshPrices,
} from "../scripts/price-refresh.mjs";
import { releaseMode } from "../scripts/storefront-release-mode.mjs";

const live = (entries) =>
  new Map(
    entries.map(([id, slug, price, oldPrice = null, discountPercent = null]) => [
      id,
      { slug, price, oldPrice, discountPercent },
    ]),
  );
const card = (id, slug, price, extra = {}) => ({
  id,
  slug,
  price,
  category: "kontaktnye-linzy",
  ...extra,
});
const temporary = (t) => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "o100-prices-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

test("текущая цена заменяет опубликованную в любой карточке товара на странице", () => {
  const product = card(50253, "misight_30", 3800, { badges: ["В наличии"] });
  const shared = card(50254, "misight_90", 9800);
  const matches = [
    { id: "__root__", data: undefined },
    { id: "page", data: { data: { product, related: [shared] }, popular: [shared] } },
  ];
  const changes = refreshPrices(
    matches,
    live([
      [50253, "misight_30", 3450],
      [50254, "misight_90", 9450],
    ]),
  );
  assert.equal(product.price, 3450);
  assert.equal(shared.price, 9450);
  assert.deepEqual(product.badges, ["В наличии"]);
  assert.equal(matches[1].data.data.related[0], matches[1].data.popular[0]);
  assert.deepEqual(changes, [
    { id: 50253, slug: "misight_30", from: 3800, to: 3450 },
    { id: 50254, slug: "misight_90", from: 9800, to: 9450 },
  ]);
});

test("скидка появляется и снимается вместе со старой ценой и значком", () => {
  const starts = card(1, "a", 1000, { badges: ["В наличии"] });
  const ends = card(2, "b", 800, {
    oldPrice: 1000,
    discountPercent: 20,
    badges: ["Скидка", "В наличии"],
  });
  refreshPrices(
    [{ id: "p", data: [starts, ends] }],
    live([
      [1, "a", 900, 1000, 10],
      [2, "b", 1000],
    ]),
  );
  assert.deepEqual(
    [starts.price, starts.oldPrice, starts.discountPercent, starts.badges],
    [900, 1000, 10, ["В наличии", "Скидка"]],
  );
  assert.equal(ends.price, 1000);
  assert.equal("oldPrice" in ends, false);
  assert.equal("discountPercent" in ends, false);
  assert.deepEqual(ends.badges, ["В наличии"]);
});

test("не трогаются чужие карточки, неизвестные товары, пустые цены и непохожие данные", () => {
  const matches = [
    {
      id: "p",
      data: {
        products: [
          card(1, "renamed", 500),
          card(2, "unknown", 500),
          card(3, "unpriced", 500),
          card(4, "zero", 500),
        ],
        lensLines: [{ id: "1", slug: "a", price: 500 }],
        priceBounds: { min: 500, max: 900 },
        same: card(5, "same", 500, { badges: ["Скидка"] }),
      },
    },
  ];
  const original = structuredClone(matches);
  const changes = refreshPrices(
    matches,
    live([
      [1, "a", 100],
      [3, "unpriced", null],
      [4, "zero", 0],
      [5, "same", 500],
    ]),
  );
  assert.deepEqual(matches, original);
  assert.deepEqual(changes, []);
});

// Повторяет контракт products.php: Петербург отдаёт не больше 500 товаров раздела.
test("список линеек с неправдоподобной ценой не берётся целиком", async () => {
  const good = lensLine();
  const read = (cards) =>
    fetchLensLines("https://optika100.com", {
      fetch: async () => ({ ok: true, json: async () => ({ cards }) }),
    });
  assert.equal((await read([good, lensLine({ id: "second" })])).length, 2);
  for (const [extra, message] of [
    [{ fromPriceRub: null }, /нет цены/],
    [{ fromPriceRub: 0 }, /нет цены/],
    [{ offerCount: 0 }, /нет вариантов/],
    [{ fromDiscountPercent: null }, /наполовину/],
    [{ fromPriceBeforeDiscountRub: 11650 }, /не выше цены/],
    [{ fromPriceBeforeDiscountRub: 9000 }, /не выше цены/],
    [{ fromDiscountPercent: 100 }, /вне 1–99/],
    [{ filterVariants: [{ offerId: "a1", priceRub: 0 }] }, /вариант без цены/],
    [{ filterVariants: [{ offerId: "a1", priceRub: 9000 }] }, /самым дешёвым/],
    [{ fromPriceRub: 1165 }, /самым дешёвым/],
  ]) {
    // Одна такая карточка отменяет обновление всех линеек.
    await assert.rejects(
      read([lensLine({ id: "second" }), lensLine(extra)]),
      (error) => /выглядит неверно/.test(error.message) && /variluxliberty30/.test(error.message) && message.test(error.message),
      JSON.stringify(extra),
    );
  }
});

function storeApi({ failures = 0 } = {}) {
  const requests = [];
  const product = (id) => ({ id, slug: "item_" + id, price: 1000 + id });
  const women = Array.from({ length: 700 }, (_, index) => product(index + 1));
  const lenses = [
    { ...product(9001), oldPrice: 12000, discountPercent: 5 },
    { ...product(9002), price: null },
  ];
  const sections = {
    spb: ["opravy", "opravy/zhenskie", "linzy_dlya_ochkov"].map((p) => ({
      path: `/catalog_s/${p}/`,
    })),
    nvk: ["kontaktnye_linzy"].map((p) => ({ path: `/catalog_n/${p}/` })),
  };
  const fetch = async (address) => {
    const url = new URL(address);
    if (url.pathname.endsWith("lens_lines.php"))
      return { ok: true, json: async () => ({ cards: [lensLine()] }) };
    if (url.pathname.endsWith("lens_search.php"))
      return { ok: true, json: async () => ({ matches: [stellestOffer("Crizal Rock", 14170, 15750)] }) };
    requests.push(url);
    if (failures-- > 0) return { ok: false, status: 503 };
    const city = url.searchParams.get("city");
    if (url.pathname.endsWith("catalog_sections.php")) {
      return { ok: true, json: async () => ({ city, sections: sections[city] }) };
    }
    const category = url.searchParams.get("category");
    const sort = url.searchParams.get("sort");
    let all =
      category === "linzy_dlya_ochkov"
        ? lenses
        : category === "kontaktnye_linzy"
          ? [product(7001)]
          : women;
    if (sort === "price_desc") all = [...all].reverse();
    all = all.slice(0, 500);
    const page = Number(url.searchParams.get("page"));
    const limit = Number(url.searchParams.get("limit"));
    return {
      ok: true,
      json: async () => ({
        products: all.slice((page - 1) * limit, page * limit),
        total: all.length,
        pages: Math.ceil(all.length / limit),
      }),
    };
  };
  return { fetch, requests };
}

test("цены собираются из всех разделов, включая обрезанные пятью сотнями", async () => {
  const api = storeApi();
  const pauses = [];
  const result = await fetchLivePrices("https://optika100.com", {
    fetch: api.fetch,
    pause: async (ms) => pauses.push(ms),
  });
  const prices = new Map(result.products.map(([id, ...rest]) => [id, rest]));
  assert.equal([...prices.keys()].filter((id) => id <= 700).length, 700);
  assert.deepEqual(prices.get(700), ["item_700", 1700, null, null]);
  assert.deepEqual(prices.get(9001), ["item_9001", 10001, 12000, 5]);
  assert.equal(prices.has(9002), false);
  assert.deepEqual(prices.get(7001), ["item_7001", 8001, null, null]);
  assert.equal(result.origin, "https://optika100.com");
  assert.ok(Number.isFinite(Date.parse(result.fetchedAt)));
  assert.ok(api.requests.every((url) => url.origin === "https://optika100.com"));
  // Не чаще одного запроса в секунду.
  assert.equal(pauses.length, api.requests.length - 1);
  assert.ok(pauses.every((ms) => ms > 0 && ms <= 1000));
});

test("разовый сбой запроса повторяется, устойчивый — прерывает сбор", async () => {
  const pause = async () => {};
  const once = storeApi({ failures: 1 });
  const result = await fetchLivePrices("https://optika100.com", { fetch: once.fetch, pause });
  assert.ok(result.products.length > 700);
  const broken = storeApi({ failures: 99 });
  await assert.rejects(
    fetchLivePrices("https://optika100.com", { fetch: broken.fetch, pause }),
    /503/,
  );
  assert.equal(broken.requests.length, 2);
});

test("выпуск получает файл цен или продолжается без него с предупреждением", async (t) => {
  const directory = temporary(t);
  const file = path.join(directory, "live-prices.json");
  const summary = path.join(directory, "summary.md");
  const pause = async () => {};
  const log = [];
  const options = { fetch: storeApi().fetch, pause, warn: (line) => log.push(line) };

  const ready = await preparePriceRefresh(file, { ...options, env: {} });
  assert.equal(ready.file, file);
  assert.equal(ready.sha256, createHash("sha256").update(readFileSync(file)).digest("hex"));
  assert.equal(readPriceFile(file).get(700).price, 1700);
  assert.deepEqual([...readPriceFile(file).lensLines.keys()], ["variluxliberty30"]);
  assert.equal(ready.products, readPriceFile(file).size);
  assert.equal(ready.lensLines, 1);

  assert.equal(
    await preparePriceRefresh(file, { ...options, env: { O100_PRICE_REFRESH: "off" } }),
    null,
  );
  const failed = await preparePriceRefresh(path.join(directory, "none.json"), {
    ...options,
    fetch: storeApi({ failures: 99 }).fetch,
    env: { GITHUB_STEP_SUMMARY: summary },
  });
  assert.equal(failed, null);
  assert.match(log.join("\n"), /503/);
  assert.match(readFileSync(summary, "utf8"), /не обновлены/);

  const reused = await preparePriceRefresh(path.join(directory, "unused.json"), {
    ...options,
    fetch: () => assert.fail("готовый файл не должен скачиваться заново"),
    env: { O100_PRICE_FILE: file },
  });
  assert.equal(reused.file, file);
});

test("офлайн-загрузчик отдаёт опубликованной странице текущую цену", (t) => {
  const directory = temporary(t);
  const html =
    '<script>$_TSR.router=($R=>$R[0]={matches:[$R[1]={i:"/p/",s:"success",' +
    'l:{id:50253,slug:"misight_30",price:3800}}]})($R["tsr"])</script>';
  mkdirSync(path.join(directory, "p"));
  writeFileSync(path.join(directory, "p", "index.html"), html);
  writeFileSync(
    path.join(directory, "release-manifest.json"),
    JSON.stringify({
      frontendSha: "0".repeat(40),
      files: { "p/index.html": createHash("sha256").update(html).digest("hex") },
    }),
  );
  const prices = path.join(directory, "live-prices.json");
  writeFileSync(
    prices,
    JSON.stringify({
      version: 1,
      origin: "https://optika100.com",
      fetchedAt: new Date().toISOString(),
      products: [[50253, "misight_30", 3450, null, null]],
    }),
  );
  const probe = path.join(directory, "probe.mjs");
  writeFileSync(
    probe,
    `
    const route = { id: "/p/", options: { loader() {} } };
    globalThis.o100PublishedLoaders({
      looseRoutesById: { route }, matchRoutes: () => [{ routeId: "/p/", id: "/p/" }],
    });
    console.log(JSON.stringify(route.options.loader({ location: { pathname: "/p/", search: {} } })));
  `,
  );
  const run = (priceFile) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        ["--import", pathToFileURL(path.resolve("scripts/published-loaders.mjs")).href, probe],
        {
          encoding: "utf8",
          env: { ...process.env, O100_PUBLISHED_DIR: directory, O100_PRICE_FILE: priceFile },
        },
      ),
    );
  assert.equal(run(prices).price, 3450);
  assert.equal(run("").price, 3800);
});

test("обновление цен не требует полного снимка каталога", (t) => {
  const previous = process.cwd();
  const repo = temporary(t);
  t.after(() => process.chdir(previous));
  process.chdir(repo);
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  writeFileSync("README.md", "base\n");
  git("add", ".");
  git("commit", "-m", "base");
  const parent = git("rev-parse", "HEAD");
  mkdirSync("scripts");
  writeFileSync("scripts/price-refresh.mjs", "export {};\n");
  git("add", ".");
  git("commit", "-m", "prices");
  assert.equal(releaseMode(parent).mode, "code-only");
  process.chdir(previous);
});

const stock = (entries) =>
  new Map(
    entries.map(([id, slug, inStock, price = null]) => [
      id,
      { slug, price, oldPrice: null, discountPercent: null, inStock },
    ]),
  );

test("проданный товар перестаёт числиться в наличии, а появившийся возвращается", () => {
  const sold = card(1, "sold", 500, { inStock: true, badges: ["Скидка", "В наличии"], oldPrice: 600 });
  const back = card(2, "back", 700, { inStock: false });
  const unknown = card(3, "unknown", 900, { inStock: true, badges: ["В наличии"] });
  const changes = refreshPrices(
    [{ id: "page", data: { products: [sold, back, unknown] } }],
    stock([
      [1, "sold", false],
      [2, "back", true, 700],
      [3, "unknown", undefined],
    ]),
  );
  assert.deepEqual(
    [sold.inStock, sold.price, sold.oldPrice, sold.badges],
    [false, 500, 600, ["Скидка"]],
  );
  assert.deepEqual([back.inStock, back.badges], [true, ["В наличии"]]);
  assert.deepEqual([unknown.inStock, unknown.badges], [true, ["В наличии"]]);
  // Смена наличия не считается сменой цены.
  assert.deepEqual(changes, [
    { id: 1, slug: "sold", inStock: false },
    { id: 2, slug: "back", inStock: true },
  ]);
});

const stateResponse = (products, generatedAt = new Date().toISOString()) => ({
  ok: true,
  json: async () => ({ version: 1, generatedAt, products }),
});

test("выпуск берёт наличие из файла магазина, а цены из списков", async (t) => {
  const directory = temporary(t);
  const api = storeApi();
  const fetch = async (address) =>
    String(address).endsWith("/feeds/store-state.json")
      ? stateResponse([
          [9001, "item_9001", 99999, null, null, true],
          [9003, "item_9003", null, null, null, false],
        ])
      : api.fetch(address);
  const file = path.join(directory, "live-prices.json");
  await preparePriceRefresh(file, { env: {}, fetch, pause: async () => {} });
  const prices = readPriceFile(file);
  assert.equal(prices.get(9001).price, 10001);
  assert.equal(prices.get(9001).inStock, true);
  assert.deepEqual(
    [prices.get(9003).price, prices.get(9003).inStock],
    [null, false],
  );
  assert.equal(prices.get(7001).inStock, undefined);
});

test("без свежего файла наличия выпуск обновляет только цены и предупреждает", async (t) => {
  const directory = temporary(t);
  const old = new Date(Date.now() - 4 * 3600_000).toISOString();
  for (const answer of [{ ok: false, status: 404 }, stateResponse([[9001, "item_9001", 1, null, null, false]], old)]) {
    const api = storeApi();
    const warnings = [];
    const file = path.join(directory, "live-prices.json");
    const result = await preparePriceRefresh(file, {
      env: {},
      fetch: async (address) =>
        String(address).endsWith("/feeds/store-state.json") ? answer : api.fetch(address),
      pause: async () => {},
      warn: (message) => warnings.push(message),
    });
    assert.ok(result.products > 700);
    assert.equal(readPriceFile(file).get(9001).inStock, undefined);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Наличие/);
  }
});

const productResponse = (product) => ({ ok: true, json: async () => product });

test("описание из Bitrix заменяет опубликованное только в полной карточке товара", async (t) => {
  const directory = temporary(t);
  const file = path.join(directory, "live-prices.json");
  const api = storeApi();
  const asked = [];
  const fetch = async (address) => {
    const url = new URL(address);
    if (!url.pathname.endsWith("/product.php")) return api.fetch(address);
    asked.push(url.search);
    return productResponse({ id: "7001", slug: "item_7001", descriptionHtml: "<p>до -12,00</p>" });
  };
  const ready = await preparePriceRefresh(file, {
    env: {},
    fetch,
    pause: async () => {},
    descriptionList: [{ id: 7001, slug: "item_7001", city: "spb" }],
  });
  assert.deepEqual(asked, ["?slug=item_7001&city=spb"]);
  assert.equal(ready.products, readPriceFile(file).size);
  const prices = readPriceFile(file);
  const full = card(7001, "item_7001", prices.get(7001).price, { descriptionHtml: "<p>до -6,0</p>" });
  const listed = card(7001, "item_7001", prices.get(7001).price);
  const other = card(1, "item_1", prices.get(1).price, { descriptionHtml: "<p>своё</p>" });
  const changes = refreshPrices([{ id: "page", data: { product: full, related: [listed, other] } }], prices);
  assert.equal(full.descriptionHtml, "<p>до -12,00</p>");
  assert.equal("descriptionHtml" in listed, false);
  assert.equal(other.descriptionHtml, "<p>своё</p>");
  assert.deepEqual(changes, [{ id: 7001, slug: "item_7001", description: true }]);
  // Повторный проход ничего не меняет.
  assert.deepEqual(refreshPrices([{ id: "page", data: { product: full } }], prices), []);
});

test("пустой или чужой ответ карточки не стирает опубликованное описание", async (t) => {
  const directory = temporary(t);
  const list = [{ id: 7001, slug: "item_7001", city: "spb" }];
  for (const product of [
    { id: "7001", slug: "item_7001", descriptionHtml: "  " },
    { id: "7002", slug: "item_7001", descriptionHtml: "<p>текст</p>" },
    { id: "7001", slug: "item_7001" },
  ]) {
    await assert.rejects(
      addDescriptions({}, list, "https://optika100.com", { fetch: async () => productResponse(product) }),
      /неожиданный ответ/,
    );
    const api = storeApi();
    const warnings = [];
    const file = path.join(directory, "live-prices.json");
    const ready = await preparePriceRefresh(file, {
      env: {},
      fetch: async (address) =>
        String(address).includes("/product.php") ? productResponse(product) : api.fetch(address),
      pause: async () => {},
      warn: (message) => warnings.push(message),
      descriptionList: list,
    });
    // Цены при этом обновляются как обычно.
    assert.ok(ready.products > 700);
    assert.equal(readPriceFile(file).get(7001).descriptionHtml, undefined);
    assert.equal(warnings.filter((line) => /Описания/.test(line)).length, 1);
  }
});

test("список карточек для обновления описаний проверяется при чтении", (t) => {
  const directory = temporary(t);
  const file = path.join(directory, "list.json");
  assert.ok(readDescriptionList().every((item) => item.city === "spb" && item.id > 0));
  for (const bad of [
    { id: "1", slug: "a", city: "spb" },
    { id: 1, slug: "../a", city: "spb" },
    { id: 1, slug: "a", city: "msk" },
  ]) {
    writeFileSync(file, JSON.stringify([bad]));
    assert.throws(() => readDescriptionList(file), /Invalid description list/);
  }
  writeFileSync(file, JSON.stringify([{ id: 1, slug: "a", city: "spb" }, { id: 1, slug: "b", city: "spb" }]));
  assert.throws(() => readDescriptionList(file), /Invalid description list/);
});

const lensLine = (extra = {}) => ({
  id: "variluxliberty30",
  title: "VARILUX LIBERTY 3.0",
  supplier: "essilor",
  fromPriceRub: 11650,
  fromPriceBeforeDiscountRub: 13650,
  fromDiscountPercent: 15,
  indexes: [1.5],
  treatments: ["Прозрачные"],
  variantLabels: ["Прозрачные"],
  designs: ["progressive"],
  availability: "order",
  offerCount: 1,
  filterVariants: [{ offerId: "a1", priceRub: 11650, discountPercent: 15 }],
  ...extra,
});
const currentLensLine = () =>
  lensLine({
    fromPriceRub: 10950,
    fromDiscountPercent: 20,
    filterVariants: [{ offerId: "a1", priceRub: 10950, discountPercent: 20 }],
  });
const lensLineFile = (t, lensLines) => {
  const file = path.join(temporary(t), "live-prices.json");
  writeFileSync(
    file,
    JSON.stringify({
      version: 1,
      origin: "https://optika100.com",
      fetchedAt: new Date().toISOString(),
      products: [[700, "frame", 1700, null, null]],
      lensLines,
    }),
  );
  return file;
};

test("страница линейки очковых линз получает текущую карточку из списка магазина", (t) => {
  const prices = readPriceFile(lensLineFile(t, [currentLensLine()]));
  const line = lensLine();
  const listed = lensLine();
  const renamed = lensLine({ title: "VARILUX LIBERTY 3.0 NEW" });
  const unknown = lensLine({ id: "other" });
  const matches = [
    { id: "__root__", data: undefined },
    { id: "line", data: { line, city: "spb" } },
    { id: "list", data: { result: { state: "lens_lines", initialCards: [listed, renamed, unknown] } } },
  ];
  const changes = refreshPrices(matches, prices);
  assert.deepEqual(line, currentLensLine());
  assert.deepEqual(listed, currentLensLine());
  assert.notEqual(line.filterVariants, listed.filterVariants);
  assert.equal(renamed.fromPriceRub, 11650);
  assert.equal(unknown.fromPriceRub, 11650);
  assert.deepEqual(changes, [
    { id: "lens-line:variluxliberty30", slug: "variluxliberty30", lensLine: true, from: 11650, to: 10950 },
  ]);
  // Повторный проход по обновлённым данным ничего не меняет.
  assert.deepEqual(refreshPrices(matches, prices), []);
  // Файл цен без списка линеек карточки не трогает.
  const untouched = lensLine();
  assert.deepEqual(refreshPrices([{ id: "line", data: { line: untouched } }], live([])), []);
  assert.deepEqual(untouched, lensLine());
});

test("смена наличия линейки без смены цены не считается сменой цены", (t) => {
  const prices = readPriceFile(lensLineFile(t, [lensLine({ availability: "warehouse" })]));
  const line = lensLine();
  assert.deepEqual(refreshPrices([{ id: "line", data: { line } }], prices), [
    { id: "lens-line:variluxliberty30", slug: "variluxliberty30", lensLine: true },
  ]);
  assert.equal(line.availability, "warehouse");
});

test("список линеек читается из магазина, а неожиданный ответ оставляет страницы прежними", async (t) => {
  const raw = currentLensLine();
  delete raw.variantLabels;
  delete raw.fromPriceBeforeDiscountRub;
  delete raw.fromDiscountPercent;
  const requested = [];
  const respond = (body, ok = true) => async (url) => {
    requested.push(String(url));
    return { ok, status: ok ? 200 : 503, json: async () => body };
  };
  const data = await addLensLines({ products: [] }, "https://optika100.com", {
    fetch: respond({ cards: [raw] }),
  });
  assert.deepEqual(requested, ["https://optika100.com/api/store/lens_lines.php?city=spb"]);
  const expected = { ...raw, variantLabels: [], fromPriceBeforeDiscountRub: null, fromDiscountPercent: null };
  assert.deepEqual(data.lensLines, [expected]);
  assert.deepEqual(
    await fetchLensLines("https://optika100.com", { fetch: respond({ cards: [raw] }) }),
    [expected],
  );

  for (const body of [{}, { cards: [] }, { cards: [{ ...raw, id: "" }] }, { cards: [raw, raw] }]) {
    await assert.rejects(
      addLensLines({}, "https://optika100.com", { fetch: respond(body) }),
      /неожиданный ответ|выглядит неверно/,
    );
  }
  await assert.rejects(addLensLines({}, "https://optika100.com", { fetch: respond({}, false) }), /503/);
  assert.throws(() => readPriceFile(lensLineFile(t, [{ id: "x" }])), /Invalid lens lines/);
});

const stellestOffer = (coating, priceRub, priceBeforeDiscountRub = null, extra = {}) => ({
  id: "old" + priceRub,
  supplier: "essilor",
  line: "AS Stellest 2.0 Airwear",
  index: 1.59,
  coating,
  retailPriceRub: priceRub,
  priceRub,
  priceBeforeDiscountRub,
  discountPercent: priceBeforeDiscountRub ? 10 : null,
  ...extra,
});

test("страница Stellest получает действующие цены и старые цены линз", async (t) => {
  const requested = [];
  const fetch = async (address) => {
    requested.push(String(address));
    return {
      ok: true,
      json: async () => ({
        matches: [
          stellestOffer("Crizal Rock", 14170, 15750, { id: "new", key: "k" }),
          stellestOffer("Crizal Prevencia", 17800, null, { id: "plain" }),
        ],
      }),
    };
  };
  const data = await addStellestOffers({ products: [[1, "a", 5, null, null]] }, "https://optika100.com", { fetch });
  assert.deepEqual(requested, [
    "https://optika100.com/api/store/lens_search.php?q=Stellest&city=spb&limit=100",
  ]);
  const file = path.join(temporary(t), "live-prices.json");
  writeFileSync(
    file,
    JSON.stringify({ version: 1, origin: "https://optika100.com", fetchedAt: new Date().toISOString(), ...data }),
  );
  const rock = stellestOffer("Crizal Rock", 14175, 15750, { customerText: "текст" });
  const prevencia = stellestOffer("Crizal Prevencia", 16020, 17800);
  const unknown = stellestOffer("Другое", 100, 200);
  const elsewhere = stellestOffer("Crizal Rock", 14175, 15750);
  const matches = [
    { id: "page", data: { contactLenses: [], spectacleLenses: [rock, prevencia, unknown] } },
    { id: "other", data: { offers: [elsewhere] } },
  ];
  const changes = refreshPrices(matches, readPriceFile(file));
  assert.deepEqual(rock, stellestOffer("Crizal Rock", 14170, 15750, { id: "new", customerText: "текст" }));
  // Скидку сняли в 1С: перечёркнутая цена исчезает и из готовой страницы.
  assert.deepEqual(prevencia, stellestOffer("Crizal Prevencia", 17800, null, { id: "plain" }));
  assert.equal(unknown.priceRub, 100);
  assert.equal(elsewhere.priceRub, 14175);
  assert.deepEqual(changes.map(({ from, to }) => [from, to]), [[14175, 14170], [16020, 17800]]);
  assert.deepEqual(refreshPrices(matches, readPriceFile(file)), []);
});

test("неполный ответ о ценах Stellest не попадает в выпуск", async () => {
  const respond = (body, ok = true) => async () => ({ ok, status: 503, json: async () => body });
  for (const body of [
    {},
    { matches: [] },
    { matches: [stellestOffer("Crizal Rock", 0)] },
    { matches: [stellestOffer("Crizal Rock", 100, 90)] },
    { matches: [stellestOffer("Crizal Rock", 100), stellestOffer("Crizal Rock", 200)] },
  ])
    await assert.rejects(addStellestOffers({}, "https://optika100.com", { fetch: respond(body) }), /Stellest/);
  await assert.rejects(addStellestOffers({}, "https://optika100.com", { fetch: respond({}, false) }), /503/);
});
