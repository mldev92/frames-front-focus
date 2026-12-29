import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canReloadInPlace, isOutdatedRelease, releaseEntry } from "../../src/lib/release-freshness.ts";

const page = (entry) =>
  `<link rel="modulepreload" href="/assets/index-Chunk123.js"/><script type="module" async="" src="/assets/${entry}"></script>`;

test("версия витрины — имя главного скрипта страницы, а не предзагружаемой части", () => {
  assert.equal(releaseEntry(page("index-qBpugP3h.js")), "/assets/index-qBpugP3h.js");
  assert.equal(releaseEntry(page("index-y-_J8Ll1.js")), "/assets/index-y-_J8Ll1.js");
  assert.equal(releaseEntry("<h1>Технические работы</h1>"), null);
  assert.equal(releaseEntry('<script type="module" src="https://example.com/assets/index-a.js"></script>'), null);
});

test("вкладка устарела, только когда обе версии известны и различаются", () => {
  assert.equal(isOutdatedRelease("/assets/index-a.js", "/assets/index-b.js"), true);
  assert.equal(isOutdatedRelease("/assets/index-a.js", "/assets/index-a.js"), false);
  assert.equal(isOutdatedRelease("/assets/index-a.js", null), false);
  assert.equal(isOutdatedRelease(null, "/assets/index-b.js"), false);
});

test("сама страница обновляется, только если посетитель ничего не потеряет", () => {
  const idle = { pathname: "/catalog_s/linzy_dlya_ochkov/", edited: false, dialogOpen: false };
  assert.equal(canReloadInPlace(idle), true);
  assert.equal(canReloadInPlace({ ...idle, edited: true }), false);
  assert.equal(canReloadInPlace({ ...idle, dialogOpen: true }), false);
  for (const pathname of ["/checkout", "/checkout/", "/basket/", "/personal/orders", "/podbor-linz", "/auth/"]) {
    assert.equal(canReloadInPlace({ ...idle, pathname }), false, pathname);
  }
  assert.equal(canReloadInPlace({ ...idle, pathname: "/personalnye-skidki/" }), true);
});

test("проверка выпуска подключена ко всем страницам и не трогает данные посетителя", async () => {
  const root = await readFile(new URL("../../src/routes/__root.tsx", import.meta.url), "utf8");
  assert.match(root, /<ReleaseFreshness \/>/);
  const component = await readFile(new URL("../../src/components/ReleaseFreshness.tsx", import.meta.url), "utf8");
  assert.match(component, /cache: "no-store"/);
  assert.doesNotMatch(component, /localStorage|\.clear\(|document\.cookie/);
});
