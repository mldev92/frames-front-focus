import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../src/content/stellest-katalog-s-linzami.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/content/stellest-katalog-s-linzami.css", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/routes/stellest-katalog-s-linzami.tsx", import.meta.url), "utf8");

test("строки ленты про Санкт-Петербург помечены и скрываются вне СПб", () => {
  const items = [...html.matchAll(/<span class="promo-item[^"]*">(?:(?!<\/span><span class="promo-item).)*/gs)].map((m) => m[0]);
  const spbItems = items.filter((item) => /Санкт-Петербург|Кирочн/.test(item));
  assert.equal(spbItems.length, 4);
  for (const item of spbItems) assert.match(item, /class="promo-item promo-spb"/);
  assert.match(css, /\.stellest-page:not\(\[data-city="spb"\]\) \.promo-spb \{ display: none; \}/);
  assert.match(route, /className="stellest-page reveal-off" data-city=\{city\}/);
});

test("Новокузнецк: выделенная строка «Линзы Stellest в наличии» только для НВКЗ", () => {
  const lines = [...html.matchAll(/<span class="promo-item promo-nvk"><span class="star">✦<\/span> <b class="promo-hl">Линзы Stellest в наличии<\/b> в Новокузнецке/g)];
  assert.equal(lines.length, 2);
  assert.match(css, /\.stellest-page:not\(\[data-city="nvk"\]\) \.promo-nvk \{ display: none; \}/);
  assert.match(css, /\.promo-item \.promo-hl \{/);
});
