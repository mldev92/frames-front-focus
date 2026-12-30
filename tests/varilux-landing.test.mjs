import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { refreshPrices } from "../scripts/price-refresh.mjs";
import { releaseMode, variluxLandingReview } from "../scripts/storefront-release-mode.mjs";
import { amendVariluxMatches, needsVariluxLines, publishedVariluxLines } from "../scripts/varilux-landing-published-page.mjs";
import { lensLinePath } from "../src/lib/lens-line-pages.ts";
import { VARILUX_ARTICLE_SLUG, VARILUX_LINE_KEYS, VARILUX_PATH, variluxLineKey, variluxLines } from "../src/lib/varilux-landing.ts";

const { cards } = JSON.parse(readFileSync("deploy/lens-line-published-catalog.json", "utf8"));
const page = readFileSync("src/components/pages/VariluxLandingPage.tsx", "utf8");
const route = readFileSync("src/routes/blog.$category.$slug.tsx", "utf8");
const oldPage = () => [
  { id: "__root__/", data: undefined },
  { id: "/blog/$category/$slug" + VARILUX_PATH, data: { article: { slug: VARILUX_ARTICLE_SLUG, title: "Varilux", contentHtml: "<p>от 8 500 ₽</p>" } } },
];

test("на странице пять линеек по порядку, офисной Start Orma нет", () => {
  assert.ok(cards.some((card) => /start orma/i.test(card.title)), "в списке магазина есть Start Orma");
  const lines = variluxLines([...cards].reverse());
  assert.deepEqual(lines.map(variluxLineKey), [...VARILUX_LINE_KEYS]);
  assert.equal(VARILUX_LINE_KEYS.length, 5);
  // Пропавшая из базы линейка не ломает остальные.
  assert.equal(variluxLines(lines.slice(1)).length, 4);
});

test("цены, скидки и сроки акций в коде страницы не записаны", () => {
  for (const [name, source] of [["страница", page], ["маршрут", route]]) {
    assert.doesNotMatch(source, /\d\s*(?:₽|руб)/i, name);
    // «ОПТИКА 100%» — название сети, проценты без пробела перед «_», «/», «)» и «]» — размеры в классах.
    assert.doesNotMatch(source.replaceAll("ОПТИКА 100%", ""), /\d\s*%(?![-_/\])])/, name);
    assert.doesNotMatch(source, /\d{2}[\s ]\d{3}/, name);
  }
  assert.match(page, /<LensLinePrice card=\{line\}/);
  assert.match(page, /цены за пару/);
  assert.doesNotMatch(page, /В корзину|за 1 час|В наличии|в наличии|рассрочк/);
});

test("старые стили и страница Nicepage не подключаются", () => {
  assert.doesNotMatch(page + route, /varilux\.css|(?<!images)\/varilux\/|dangerouslySetInnerHTML=\{\{ __html: variluxArticle/);
  assert.doesNotMatch(page, /stellest-katalog-s-linzami\.css|data-reveal|className="[^"]*\breveal\b/);
  for (const [, name] of page.matchAll(/(?:photo: |<Photo (?:eager )?name=)"([^"]+)"/g))
    assert.ok(existsSync(`public/images/${name}.webp`), name);
});

test("вопросы и ответы — один источник для страницы, каталога и разметки", () => {
  const catalog = readFileSync("src/components/ProgressiveCatalogContent.tsx", "utf8");
  const faq = readFileSync("src/data/progressive-faq.ts", "utf8");
  for (const source of [page, catalog]) assert.match(source, /progressiveQuestions[\s\S]*from "@\/data\/progressive-faq"/);
  const titles = [...faq.matchAll(/title: "([^"]+)"/g)].map(([, title]) => title);
  assert.equal(titles.length, 5);
  for (const title of titles) assert.ok(!page.includes(title) && !catalog.includes(title), title);
  assert.match(page, /faqSchema\(progressiveQuestions/);
  assert.match(page, /breadcrumbSchema\(breadcrumbs\)/);
  assert.doesNotMatch(page, /productSchema|"Product"/);
});

test("один H1, прежний заголовок и адрес", () => {
  assert.equal(page.match(/<h1\b/g).length, 1);
  assert.match(page, /\$\{article\.title\} · ОПТИКА 100%/);
  assert.match(page, /rel: "canonical", href: article\.productionUrl/);
  const articles = readFileSync("src/data/articles.ts", "utf8");
  assert.ok(articles.includes(VARILUX_ARTICLE_SLUG), "статья осталась в списках блога");
});

test("первая публикация берёт карточки из опубликованных страниц линеек, затем шаг ничего не меняет", (t) => {
  const parent = mkdtempSync(join(tmpdir(), "o100-varilux-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const files = {};
  const publish = (card) => {
    const file = lensLinePath(card).slice(1) + "index.html";
    const data = JSON.stringify({ line: card, city: "spb" });
    const html = `<script>$_TSR.router=($R=>$R[0]={matches:[{i:"__root__/",u:1,s:"success",ssr:!0},{i:"line",l:${data},u:1,s:"success",ssr:!0}]})($R["tsr"])</script>`;
    mkdirSync(dirname(join(parent, file)), { recursive: true });
    writeFileSync(join(parent, file), html);
    files[file] = createHash("sha256").update(html).digest("hex");
    return file;
  };
  const varilux = cards.filter((card) => /varilux/i.test(card.title));
  const written = varilux.map(publish);

  const read = () => publishedVariluxLines(parent, { files });
  const old = oldPage();
  assert.equal(needsVariluxLines(old, VARILUX_PATH), true);
  const matches = amendVariluxMatches(old, VARILUX_PATH, read);
  const { data } = matches[1];
  assert.deepEqual(data.lines, variluxLines(varilux));
  assert.equal(data.city, "spb");
  assert.equal("contentHtml" in data.article, false);
  assert.equal(old[1].data.lines, undefined, "исходные данные не меняются");

  const never = () => assert.fail("карточки уже опубликованы");
  assert.equal(needsVariluxLines(matches, VARILUX_PATH), false);
  assert.equal(amendVariluxMatches(matches, VARILUX_PATH, never), matches);
  const other = oldPage();
  assert.equal(amendVariluxMatches(other, "/blog/linzy-dlya-ochkov/progressivnye-linzy/", never), other);

  // Подменённая или пропавшая страница линейки останавливает сборку.
  assert.throws(() => publishedVariluxLines(parent, { files: { ...files, [written[0]]: "0".repeat(64) } }), /Published page changed/);
  const missing = written.find((file) => /comfort-max\/index/.test(file));
  const { [missing]: _removed, ...rest } = files;
  assert.throws(() => publishedVariluxLines(parent, { files: rest }), /incomplete/);
});

test("ночное обновление меняет цены всех пяти карточек в готовом HTML", () => {
  const matches = amendVariluxMatches(oldPage(), VARILUX_PATH, () => variluxLines(cards));
  const current = structuredClone(variluxLines(cards)).map((card) => ({
    ...card,
    fromPriceRub: card.fromPriceRub + 100,
    filterVariants: card.filterVariants.map((variant) => ({ ...variant, priceRub: variant.priceRub + 100 })),
  }));
  const prices = new Map();
  prices.lensLines = new Map(current.map((card) => [card.id, card]));
  const changes = refreshPrices(matches, prices);
  assert.equal(changes.length, 5);
  assert.deepEqual(matches[1].data.lines, current);
  assert.deepEqual(refreshPrices(matches, prices), []);
});

test("закрепление: просмотрены текущие версии загрузчика и модуля страницы", () => {
  for (const [file, [before, after]] of variluxLandingReview) {
    if (before !== null) assert.match(before, /^[a-f0-9]{40}$/);
    assert.equal(spawnSync("git", ["hash-object", file], { encoding: "utf8" }).stdout.trim(), after, "обновите хеш " + file);
  }
});

test("выпуск страницы остаётся офлайн-выпуском", (t) => {
  const git = (...args) => spawnSync("git", args, { encoding: "utf8" }).stdout.trim();
  const parent = git("merge-base", "HEAD", "origin/release/storefront");
  if (!/^[a-f0-9]{40}$/.test(parent)) return t.skip("нет истории ветки выпуска");
  const blob = (ref, file) => git("ls-tree", ref, "--", file).match(/^100644 blob ([a-f0-9]{40})\t/)?.[1] ?? null;
  if ([...variluxLandingReview].some(([file, [before]]) => blob(parent, file) !== before)) return t.skip("родитель уже другой");
  if ([...variluxLandingReview].some(([file, [, after]]) => blob("HEAD", file) !== after)) return t.skip("есть незакоммиченные правки");
  assert.deepEqual(releaseMode(parent, "HEAD").reasons.filter((file) => variluxLandingReview.has(file)), []);
});
