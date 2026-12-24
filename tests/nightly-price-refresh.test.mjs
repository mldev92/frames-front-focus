import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  lensLineState,
  markerCommit,
  nightlyRefresh,
  pendingCode,
  priceState,
} from "../scripts/nightly-price-refresh.mjs";

const row = (id, price, oldPrice = null) => [id, "slug-" + id, price, oldPrice, null];
const live = "a".repeat(40);
const marker = "b".repeat(40);

function manifest(changed, extra = {}) {
  return {
    frontendSha: marker,
    codeOnly: { parentSha: live, priceRefresh: { changed } },
    ...extra,
  };
}

function night(overrides = {}) {
  const calls = [];
  const io = {
    mode: "publish",
    liveSha: async () => (calls.some((c) => c[0] === "deploy-production.yml") ? marker : live),
    pendingCode: () => false,
    fetchPrices: async () => [row(1, 100)],
    readState: () => ({ 1: [200, null] }),
    writeState: (state) => calls.push(["state", state]),
    markerCommit: () => (calls.push(["marker"]), marker),
    runWorkflow: async (name, inputs) => (calls.push([name, inputs]), "77"),
    startWorkflow: (name) => calls.push([name]),
    candidateManifest: async () => manifest(1),
    log: () => {},
    ...overrides,
  };
  return { io, calls, names: () => calls.map((c) => c[0]) };
}

test("изменение цены и новый товар замечаются отдельно, исчезнувшие не считаются", () => {
  const previous = { 1: [100, null], 2: [500, null] };
  assert.equal(priceState(previous, [row(1, 100)]).changed, false);
  const fresh = priceState(previous, [row(1, 100), row(3, 9)]);
  assert.deepEqual([fresh.changed, fresh.count, fresh.added], [true, 0, [3]]);
  assert.deepEqual(priceState(null, [row(1, 90)]).added, []);
  assert.equal(priceState(previous, [row(1, 90, 100)]).changed, true);
  assert.equal(priceState(previous, [row(1, 90), row(2, 400)]).count, 2);
  assert.equal(priceState(null, [row(1, 90)]).count, null);
  assert.deepEqual(priceState(previous, [row(1, 90, 100)]).state, {
    1: [90, 100],
    2: [500, null],
  });
  assert.equal(priceState(null, [row(1, 100)]).changed, true);
});

test("изменившиеся цены публикуются, старые выпуски убираются", async () => {
  const { io, calls, names } = night();
  assert.equal(await nightlyRefresh(io), "published");
  assert.deepEqual(names(), [
    "marker",
    "prepare-production.yml",
    "deploy-production.yml",
    "state",
    "retain-production.yml",
  ]);
  assert.deepEqual(calls[1][1], { storefront_ref: marker });
  assert.deepEqual(calls[2][1], { candidate_run_id: "77", expected_sha: marker });
});

test("новый товар без изменения цен публикуется, если сборка добавила страницу", async () => {
  const changes = { readState: () => ({ 1: [100, null] }), fetchPrices: async () => [row(1, 100), row(3, 9)] };
  const pages = (codeOnly) => async () => {
    const value = manifest(0);
    return { ...value, codeOnly: { ...value.codeOnly, ...codeOnly } };
  };
  const added = night({ ...changes, candidateManifest: pages({ automaticPages: 1 }) });
  assert.equal(await nightlyRefresh(added.io), "published");
  assert.deepEqual(added.calls.find(([name]) => name === "state")[1], { 1: [100, null], 3: [9, null] });
  // Страница уже была или карточка пропущена: публиковать нечего, товар запоминается.
  const nothing = night({ ...changes, candidateManifest: pages({}) });
  assert.equal(await nightlyRefresh(nothing.io), "nothing-to-publish");
  assert.equal(nothing.names().includes("deploy-production.yml"), false);
  // Часть отложена лимитом: следующая ночь снова увидит новые товары.
  const partial = night({ ...changes, candidateManifest: pages({ automaticPages: 150, automaticPagesLeft: 5 }) });
  assert.equal(await nightlyRefresh(partial.io), "published");
  assert.deepEqual(partial.calls.find(([name]) => name === "state")[1], { 1: [100, null] });
});

test("без изменения цен ничего не запускается", async () => {
  const { io, names } = night({ readState: () => ({ 1: [100, null] }) });
  assert.equal(await nightlyRefresh(io), "unchanged");
  assert.deepEqual(names(), ["state"]);
});

test("при невыпущенном коде публикация отклоняется до любых действий", async () => {
  const { io, names } = night({ pendingCode: () => true });
  await assert.rejects(nightlyRefresh(io), /не опубликован/);
  assert.deepEqual(names(), []);
});

test("кандидат без обновления цен, больше 200 изменений и чужой выпуск не публикуются", async () => {
  for (const [candidate, message] of [
    [manifest(1, { codeOnly: { parentSha: live } }), /не прочитались/],
    [manifest(201), /201/],
    [
      manifest(1, { codeOnly: { parentSha: marker, priceRefresh: { changed: 1 } } }),
      /другой выпуск/,
    ],
    [manifest(1, { frontendSha: live }), /другой выпуск/],
  ]) {
    const { io, names } = night({ candidateManifest: async () => candidate });
    await assert.rejects(nightlyRefresh(io), message);
    assert.deepEqual(names(), ["marker", "prepare-production.yml"]);
  }
});

test("потерянное состояние не приводит к пустой публикации", async () => {
  const { io, names } = night({
    readState: () => null,
    candidateManifest: async () => manifest(0),
  });
  assert.equal(await nightlyRefresh(io), "nothing-to-publish");
  assert.deepEqual(names(), ["marker", "prepare-production.yml", "state"]);
});

test("режим отчёта ничего не меняет и называет число изменившихся товаров", async () => {
  const lines = [];
  const { io, names } = night({ mode: "report", log: (line) => lines.push(line) });
  assert.equal(await nightlyRefresh(io), "report");
  assert.deepEqual(names(), []);
  assert.match(lines.join(), /у 1 товар/);
});

test("режим подготовки и неизвестный режим не публикуют и не запоминают цены", async () => {
  for (const mode of ["prepare", undefined]) {
    const { io, names } = night({ mode });
    if (mode === undefined) {
      assert.equal(await nightlyRefresh(io), "report");
      assert.deepEqual(names(), []);
    } else {
      assert.equal(await nightlyRefresh(io), "prepared");
      assert.deepEqual(names(), ["marker", "prepare-production.yml"]);
    }
  }
});

test("чужой код, попавший в ветку во время проверок, останавливает выпуск", async () => {
  const { io, names } = night({ pendingCode: (_, ref) => ref === marker });
  await assert.rejects(nightlyRefresh(io), /попал другой код/);
  assert.deepEqual(names(), ["marker"]);
});

test("несовпадение версии на сайте после публикации считается ошибкой", async () => {
  const { io, names } = night({ liveSha: async () => live });
  await assert.rejects(nightlyRefresh(io), /на сайте/);
  assert.ok(!names().includes("state"));
});

test("метки не считаются кодом, а правка и откат — считаются", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "o100-night-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      encoding: "utf8",
    }).trim();
  const commit = (message) => {
    git("commit", "--allow-empty", "-q", "-m", message);
    return git("rev-parse", "HEAD");
  };
  git("init", "-q");
  writeFileSync(path.join(dir, "a.txt"), "1");
  git("add", "a.txt");
  const published = commit("code");
  commit("метка после неудачной ночи");
  assert.equal(pendingCode(dir, published), false);
  writeFileSync(path.join(dir, "a.txt"), "2");
  git("add", "a.txt");
  const next = commit("fix");
  assert.equal(pendingCode(dir, published), true);
  assert.equal(pendingCode(dir, next), false);
  assert.equal(pendingCode(dir, "c".repeat(40)), true);
  assert.equal(pendingCode(dir, published, published), false);
  assert.equal(pendingCode(dir, published, next), true);
});

function marker_({ refusals = 0, checks = async () => {} } = {}) {
  const calls = [];
  let refused = 0;
  const tools = {
    day: "2026-12-12",
    id: "5",
    log: () => {},
    pause: async () => {},
    git: (...args) => (calls.push(["git", ...args]), "h".repeat(40)),
    pr: (...args) => {
      calls.push(["pr", ...args]);
      if (args[0] === "create") return "https://github.com/o/r/pull/9";
      if (args[0] === "merge" && refused++ < refusals) throw Error("not mergeable");
      return "m".repeat(40);
    },
    waitForChecks: checks,
  };
  const prCalls = (name) => calls.filter((c) => c[0] === "pr" && c[1] === name);
  return { tools, calls, prCalls };
}

test("метка сливается через pull request и не запускает вторую подготовку", async () => {
  const { tools, calls, prCalls } = marker_({ refusals: 2 });
  assert.equal(await markerCommit(tools), "m".repeat(40));
  assert.equal(prCalls("merge").length, 3);
  const merge = prCalls("merge")[0];
  assert.equal(
    merge[merge.indexOf("--subject") + 1],
    "Обновление цен в поиске 2026-12-12 [skip ci]",
  );
  assert.equal(merge[merge.indexOf("--match-head-commit") + 1], "h".repeat(40));
  const commit = calls.find((c) => c.includes("--allow-empty"));
  assert.ok(!commit.join(" ").includes("skip ci"));
  assert.equal(prCalls("close").length, 0);
});

test("после неудачных проверок pull request закрывается вместе с веткой", async () => {
  const { tools, prCalls } = marker_({
    checks: async () => {
      throw Error("checks failed");
    },
  });
  await assert.rejects(markerCommit(tools), /checks failed/);
  assert.equal(prCalls("merge").length, 0);
  assert.deepEqual(prCalls("close")[0].slice(2), [
    "https://github.com/o/r/pull/9",
    "--delete-branch",
  ]);
});

const line = (id, fromPriceRub, extra = {}) => ({
  id,
  title: "Линейка " + id,
  fromPriceRub,
  fromPriceBeforeDiscountRub: null,
  availability: "order",
  ...extra,
});
const lineManifest = (changed, lensLines, extra = {}) => {
  const value = manifest(changed);
  value.codeOnly.priceRefresh = { changed, lensLines, lensLinesChanged: changed, ...extra };
  return value;
};
// Состояние после спокойной ночи: товар 1 и две линейки.
const calm = () => ({ 1: [100, null], ...lensLineState(null, [line("a", 5000), line("b", 9000)]).state });
const lensNight = (lines, overrides = {}) =>
  night({
    readState: calm,
    fetchPrices: async () => [row(1, 100)],
    fetchLensLines: async () => lines,
    candidateManifest: async () => lineManifest(1, lines.length),
    ...overrides,
  });

test("у линейки замечается любое изменение карточки, новая линейка и подозрительная цена", () => {
  const previous = calm();
  const same = lensLineState(previous, [line("a", 5000), line("b", 9000)]);
  assert.deepEqual([same.count, same.suspicious], [0, []]);
  assert.deepEqual(same.state, lensLineState(null, [line("a", 5000), line("b", 9000)]).state);
  assert.equal(lensLineState(previous, [line("a", 4500), line("b", 9000)]).count, 1);
  assert.equal(lensLineState(previous, [line("a", 5000, { availability: "warehouse" }), line("b", 9000)]).count, 1);
  assert.equal(lensLineState(previous, [line("a", 5000), line("b", 9000), line("c", 100)]).count, 1);
  assert.equal(lensLineState(null, [line("a", 5000)]).count, null);
  assert.deepEqual(lensLineState(previous, [line("a", 15000), line("b", 3000)]).suspicious, []);
  assert.match(lensLineState(previous, [line("a", 15001), line("b", 9000)]).suspicious[0], /Линейка a: 5000 → 15001/);
  assert.match(lensLineState(previous, [line("a", 5000), line("b", 2999)]).suspicious[0], /9000 → 2999/);
  assert.match(lensLineState(previous, [line("a", 5000)]).suspicious[0], /1 из 2/);
  assert.equal(lensLineState(previous, [line("a", 5000)]).state["lens-line:b"], undefined);
});

test("изменившаяся линейка публикуется и запоминается, хотя цены товаров прежние", async () => {
  const lines = [line("a", 4500, { fromPriceBeforeDiscountRub: 5000 }), line("b", 9000)];
  const { io, calls, names } = lensNight(lines);
  assert.equal(await nightlyRefresh(io), "published");
  assert.deepEqual(names(), ["marker", "prepare-production.yml", "deploy-production.yml", "state", "retain-production.yml"]);
  const state = calls.find(([name]) => name === "state")[1];
  assert.deepEqual(state["lens-line:a"].slice(0, 2), [4500, 5000]);
  assert.deepEqual(state[1], [100, null]);
});

test("без изменений линеек и цен ничего не запускается, исчезнувшая линейка забывается", async () => {
  const quiet = lensNight([line("a", 5000), line("b", 9000)]);
  assert.equal(await nightlyRefresh(quiet.io), "unchanged");
  assert.deepEqual(quiet.names(), ["state"]);
  const previous = { ...calm(), ...lensLineState(null, [line("c", 1), line("d", 1), line("e", 1)]).state };
  const fewer = lensNight([line("a", 5000), line("b", 9000), line("c", 1), line("d", 1)], { readState: () => previous });
  assert.equal(await nightlyRefresh(fewer.io), "unchanged");
  assert.equal("lens-line:e" in fewer.calls[0][1], false);
  assert.equal("lens-line:d" in fewer.calls[0][1], true);
});

test("если список линеек не читается или выглядит неверно, ночь ничего не меняет", async () => {
  const { io, names } = lensNight([], {
    fetchPrices: async () => [row(1, 90)],
    fetchLensLines: async () => {
      throw Error("список линеек выглядит неверно (a: нет цены)");
    },
  });
  await assert.rejects(nightlyRefresh(io), /выглядит неверно/);
  assert.deepEqual(names(), []);
});

test("кандидат, в котором линейки не перечитаны, не публикуется и цены не запоминаются", async () => {
  for (const candidate of [lineManifest(1, 0), lineManifest(0, 0), manifest(1)]) {
    const { io, names } = lensNight([line("a", 4500), line("b", 9000)], { candidateManifest: async () => candidate });
    await assert.rejects(nightlyRefresh(io), /Линейки очковых линз не прочитались/);
    assert.deepEqual(names(), ["marker", "prepare-production.yml"]);
  }
});

test("подозрительная цена линейки и пропавшие линейки останавливают публикацию после сборки", async () => {
  for (const [lines, message] of [
    [[line("a", 500), line("b", 9000)], /выглядят неверно: Линейка a: 5000 → 500 ₽/],
    [[line("a", 4500)], /осталось линеек: 1 из 2/],
  ]) {
    const { io, names } = lensNight(lines);
    await assert.rejects(nightlyRefresh(io), message);
    assert.deepEqual(names(), ["marker", "prepare-production.yml"]);
  }
  // После ручной публикации такого кандидата страницы уже совпадают с магазином: цены запоминаются.
  const healed = lensNight([line("a", 500), line("b", 9000)], { candidateManifest: async () => lineManifest(0, 2) });
  assert.equal(await nightlyRefresh(healed.io), "nothing-to-publish");
  assert.equal(healed.calls.find(([name]) => name === "state")[1]["lens-line:a"][0], 500);
});

test("первая ночь после доработки сверяет все линейки через сборку", async () => {
  const { io, names } = lensNight([line("a", 5000), line("b", 9000)], {
    readState: () => ({ 1: [100, null] }),
    candidateManifest: async () => lineManifest(0, 2),
  });
  assert.equal(await nightlyRefresh(io), "nothing-to-publish");
  assert.deepEqual(names(), ["marker", "prepare-production.yml", "state"]);
});

test("витрина без списка линеек работает как раньше, отчёт называет линейки", async () => {
  const old = night({ fetchLensLines: async () => null, readState: () => ({ 1: [100, null] }) });
  assert.equal(await nightlyRefresh(old.io), "unchanged");
  const lines = [];
  const report = lensNight([line("a", 500), line("b", 9000)], { mode: "report", log: (text) => lines.push(text) });
  assert.equal(await nightlyRefresh(report.io), "report");
  assert.deepEqual(report.names(), []);
  assert.match(lines.join(), /Линеек очковых линз с изменениями: 1 из 2\. Подозрительно: Линейка a/);
});
