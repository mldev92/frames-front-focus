import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import { COOKIE_CHOICE_KEY, GOOGLE_ANALYTICS_BOOTSTRAP } from "../../src/lib/google-analytics.ts";

function run({ hostname = "optika100.com", choice = null, storageThrows = false } = {}) {
  const appended = [];
  const elements = new Map();
  const window = {};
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
      getElementById: (id) => elements.get(id) ?? null,
      createElement: () => ({}),
      head: {
        appendChild: (node) => {
          appended.push(node);
          elements.set(node.id, node);
        },
      },
    },
  };
  vm.runInNewContext(GOOGLE_ANALYTICS_BOOTSTRAP, context);
  return { appended, window };
}

test("GA4 не загружается без согласия на аналитические cookie", () => {
  assert.equal(run().appended.length, 0);
  assert.equal(run({ choice: "necessary" }).appended.length, 0);
  assert.equal(run({ storageThrows: true }).appended.length, 0);
});

test("GA4 загружается при сохранённом согласии и один раз после «Принять все»", () => {
  const consented = run({ choice: "analytics" });
  assert.equal(consented.appended.length, 1);
  assert.match(consented.appended[0].src, /G-167W399Z32/);

  const firstVisit = run();
  assert.equal(typeof firstVisit.window.o100LoadAnalytics, "function");
  firstVisit.window.o100LoadAnalytics();
  firstVisit.window.o100LoadAnalytics();
  assert.equal(firstVisit.appended.length, 1);
});

test("на других адресах GA4 не включается совсем", () => {
  const local = run({ hostname: "127.0.0.1", choice: "analytics" });
  assert.equal(local.appended.length, 0);
  assert.equal(local.window.o100LoadAnalytics, undefined);
});

test("баннер согласия показывается на рабочем сайте и включает аналитику по согласию", async () => {
  const footer = await readFile(new URL("../../src/components/layout/Footer.tsx", import.meta.url), "utf8");
  assert.match(footer, /<CookieConsentPreview \/>/);
  assert.doesNotMatch(footer, /import\.meta\.env\.DEV && <CookieConsentPreview/);
  const banner = await readFile(
    new URL("../../src/components/layout/CookieConsentPreview.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(banner, /loopbackHosts/);
  assert.match(banner, /to="\/politika-konfidentsialnosti"/);
  assert.match(banner, /nextChoice === "analytics"\) window\.o100LoadAnalytics\?\.\(\)/);
});
