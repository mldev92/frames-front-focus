import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Аудит, № 66: блоки не должны проявляться при прокрутке. На этих страницах содержимое
// видно сразу, в том числе в готовом HTML без JavaScript.
const pages = [
  "src/components/pages/RepairPage.tsx",
  "src/components/pages/PodborOchkovPage.tsx",
  "src/routes/payment.tsx",
  "src/routes/personal.tsx",
  "src/routes/personal_.orders.tsx",
  "src/routes/personal_.private.tsx",
];

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("страницы ремонта, подбора очков, оплаты и личного кабинета отключают проявление блоков", () => {
  for (const path of pages) {
    assert.match(
      read(path),
      /return \(\s*<div className="reveal-off bg-background">/,
      `${path}: у корневого блока страницы нет класса reveal-off`,
    );
  }
});

test("класс reveal-off показывает блоки сразу и без сдвига", () => {
  const css = read("src/styles.css");
  const rule = css.match(/([^{}]*\.reveal-off \.reveal[^{}]*)\{([^}]*)\}/);
  assert.ok(rule, "в styles.css нет правила для .reveal-off .reveal");
  assert.match(rule[2], /opacity:\s*1;/);
  assert.match(rule[2], /transform:\s*none;/);
  assert.match(rule[2], /transition:\s*none;/);
  // Правило должно стоять после базового .reveal, иначе при равном весе победит скрытие.
  assert.ok(css.indexOf(".reveal-off .reveal") > css.indexOf("\n.reveal {"));
});

test("страница Stellest показывает блоки сразу и не держит своего проявления", () => {
  const page = read("src/routes/stellest-katalog-s-linzami.tsx");
  assert.match(page, /className="stellest-page reveal-off"/);
  // Своя копия эффекта скрывала блоки до срабатывания скрипта, в том числе без JavaScript.
  assert.doesNotMatch(page, /IntersectionObserver/);
});

test("статья о покрытиях линз показывает блоки сразу", () => {
  const page = read("src/components/pages/LensCoatingsArticlePage.tsx");
  assert.match(
    page,
    /\.lens-coatings-page \.reveal \{ opacity: 1; transform: none; transition: none; \}/,
  );
  assert.match(page, /<style>\{LENS_COATINGS_CSS\}<\/style>/);
  assert.doesNotMatch(page, /IntersectionObserver/);
});
