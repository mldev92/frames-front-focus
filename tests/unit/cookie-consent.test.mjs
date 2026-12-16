import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import {
  GOOGLE_ANALYTICS_BOOTSTRAP,
  YANDEX_METRIKA_BOOTSTRAP,
  YANDEX_METRIKA_ID,
} from "../../src/lib/google-analytics.ts";

function run(code, { hostname = "optika100.com" } = {}) {
  const appended = [];
  const window = {};
  const firstScript = { parentNode: { insertBefore: (node) => appended.push(node) } };
  const context = {
    window,
    location: { hostname },
    document: {
      scripts: [],
      getElementById: () => null,
      createElement: () => ({}),
      getElementsByTagName: () => [firstScript],
      head: { appendChild: (node) => appended.push(node) },
    },
  };
  vm.runInNewContext(code, context);
  return { appended, window };
}

test("GA4 включается у всех посетителей рабочего сайта (решение дизайнера 16.12)", () => {
  const { appended } = run(GOOGLE_ANALYTICS_BOOTSTRAP);
  assert.equal(appended.length, 1);
  assert.match(appended[0].src, /G-167W399Z32/);
  assert.equal(run(GOOGLE_ANALYTICS_BOOTSTRAP, { hostname: "127.0.0.1" }).appended.length, 0);
});

test("Метрика 47843477 с параметрами старого сайта", () => {
  assert.equal(YANDEX_METRIKA_ID, 47843477);
  const { appended, window } = run(YANDEX_METRIKA_BOOTSTRAP);
  assert.equal(appended.length, 1);
  assert.equal(appended[0].src, "https://mc.yandex.ru/metrika/tag.js");
  assert.equal(typeof window.ym, "function");
  const [init] = window.ym.a;
  assert.equal(init[0], 47843477);
  assert.equal(init[1], "init");
  assert.deepEqual(JSON.parse(JSON.stringify(init[2])), {
    webvisor: true,
    clickmap: true,
    ecommerce: "dataLayer",
    accurateTrackBounce: true,
    trackLinks: true,
  });
  const local = run(YANDEX_METRIKA_BOOTSTRAP, { hostname: "localhost" });
  assert.equal(local.appended.length, 0);
  assert.equal(local.window.ym, undefined);
});

test("уведомление о cookie: текст дизайнера, «Принять все» и крестик скрывают его одинаково", async () => {
  const footer = await readFile(new URL("../../src/components/layout/Footer.tsx", import.meta.url), "utf8");
  assert.match(footer, /<CookieConsentPreview \/>/);
  assert.doesNotMatch(footer, /import\.meta\.env\.DEV && <CookieConsentPreview/);
  const banner = await readFile(
    new URL("../../src/components/layout/CookieConsentPreview.tsx", import.meta.url),
    "utf8",
  );
  const text = banner.replace(/<[^>]+>/g, " ").replace(/\{" "\}/g, " ").replace(/\s+/g, " ");
  assert.match(text, /Мы используем cookies для работы сайта и сбора статистики\./);
  assert.match(text, /Используя сайт, вы принимаете политику конфиденциальности и обработки персональных данных/);
  assert.match(banner, /to="\/politika-konfidentsialnosti"/);
  assert.match(banner, />\s*Принять все\s*</);
  assert.match(banner, /aria-label="Закрыть"\s+onClick=\{dismiss\}/);
  assert.equal(banner.match(/onClick=\{dismiss\}/g)?.length, 2);
  assert.doesNotMatch(banner, /Только необходимые|>\s*Хорошо\s*<|o100LoadAnalytics|Настройки cookie/);
});

test("переходы внутри сайта отправляются в Метрику отдельными хитами", async () => {
  const root = await readFile(new URL("../../src/routes/__root.tsx", import.meta.url), "utf8");
  assert.match(root, /YANDEX_METRIKA_BOOTSTRAP/);
  assert.match(root, /router\.subscribe\("onResolved"/);
  assert.match(root, /window\.ym\?\.\(YANDEX_METRIKA_ID, "hit"/);
});
