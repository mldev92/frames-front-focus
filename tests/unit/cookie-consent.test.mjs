import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import {
  COOKIE_CHOICE_KEY,
  GOOGLE_ANALYTICS_BOOTSTRAP,
  YANDEX_METRIKA_BOOTSTRAP,
  YANDEX_METRIKA_ID,
} from "../../src/lib/google-analytics.ts";

function run(code, { hostname = "optika100.com", choice = null, storageThrows = false } = {}) {
  const appended = [];
  const elements = new Map();
  const window = {};
  const firstScript = { parentNode: { insertBefore: (node) => appended.push(node) } };
  const context = {
    window,
    location: { hostname },
    localStorage: {
      getItem: (key) => {
        if (storageThrows) throw new Error("blocked");
        return key === COOKIE_CHOICE_KEY ? choice : null;
      },
    },
    document: {
      scripts: [],
      getElementById: (id) => elements.get(id) ?? null,
      createElement: () => ({}),
      getElementsByTagName: () => [firstScript],
      head: {
        appendChild: (node) => {
          appended.push(node);
          elements.set(node.id, node);
        },
      },
    },
  };
  vm.runInNewContext(code, context);
  return { appended, window };
}

test("GA4 не загружается без согласия: первый визит, крестик, недоступное хранилище", () => {
  assert.equal(run(GOOGLE_ANALYTICS_BOOTSTRAP).appended.length, 0);
  assert.equal(run(GOOGLE_ANALYTICS_BOOTSTRAP, { choice: "necessary" }).appended.length, 0);
  assert.equal(run(GOOGLE_ANALYTICS_BOOTSTRAP, { choice: "accepted" }).appended.length, 0);
  assert.equal(run(GOOGLE_ANALYTICS_BOOTSTRAP, { storageThrows: true }).appended.length, 0);
});

test("GA4 загружается при сохранённом согласии и один раз после «Принять все»", () => {
  const consented = run(GOOGLE_ANALYTICS_BOOTSTRAP, { choice: "analytics" });
  assert.equal(consented.appended.length, 1);
  assert.match(consented.appended[0].src, /G-167W399Z32/);

  const firstVisit = run(GOOGLE_ANALYTICS_BOOTSTRAP);
  assert.equal(typeof firstVisit.window.o100LoadAnalytics, "function");
  firstVisit.window.o100LoadAnalytics();
  firstVisit.window.o100LoadAnalytics();
  assert.equal(firstVisit.appended.length, 1);

  const local = run(GOOGLE_ANALYTICS_BOOTSTRAP, { hostname: "127.0.0.1", choice: "analytics" });
  assert.equal(local.appended.length, 0);
});

test("Метрика 47843477 загружается у всех посетителей, независимо от выбора в баннере", () => {
  assert.equal(YANDEX_METRIKA_ID, 47843477);
  for (const choice of [null, "necessary", "analytics"]) {
    const { appended, window } = run(YANDEX_METRIKA_BOOTSTRAP, { choice });
    assert.equal(appended.length, 1, String(choice));
    assert.equal(appended[0].src, "https://mc.yandex.ru/metrika/tag.js");
    assert.equal(window.ym.a[0][0], 47843477);
  }
  assert.equal(run(YANDEX_METRIKA_BOOTSTRAP, { hostname: "localhost" }).appended.length, 0);
});

test("баннер: текст и ссылка прежние, «Принять все» и крестик, «Настройки cookie» в подвале", async () => {
  const footer = await readFile(new URL("../../src/components/layout/Footer.tsx", import.meta.url), "utf8");
  assert.match(footer, /<CookieConsentPreview \/>/);
  const banner = await readFile(
    new URL("../../src/components/layout/CookieConsentPreview.tsx", import.meta.url),
    "utf8",
  );
  const text = banner.replace(/<[^>]+>/g, " ").replace(/\{" "\}/g, " ").replace(/\s+/g, " ");
  assert.match(text, /Мы используем cookies для работы сайта и сбора статистики\./);
  assert.match(text, /Используя сайт, вы принимаете политику конфиденциальности и обработки персональных данных/);
  assert.match(banner, /to="\/politika-konfidentsialnosti"/);
  assert.match(banner, />\s*Принять все\s*</);
  assert.match(banner, /aria-label="Закрыть"\s+onClick=\{\(\) => saveChoice\("necessary"\)\}/);
  assert.match(banner, /onClick=\{\(\) => saveChoice\("analytics"\)\}/);
  assert.match(banner, /if \(nextChoice === "analytics"\) window\.o100LoadAnalytics\?\.\(\)/);
  assert.match(banner, />\s*Настройки cookie\s*</);
  assert.doesNotMatch(banner, /Только необходимые|>\s*Хорошо\s*</);
});

test("переходы внутри сайта отправляются в Метрику отдельными хитами", async () => {
  const root = await readFile(new URL("../../src/routes/__root.tsx", import.meta.url), "utf8");
  assert.match(root, /YANDEX_METRIKA_BOOTSTRAP/);
  assert.match(root, /window\.ym\?\.\(YANDEX_METRIKA_ID, "hit"/);
});
