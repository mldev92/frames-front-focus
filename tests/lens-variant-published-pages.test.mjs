import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import {
  isLensVariantPath,
  lensVariantHtmlProblems,
  lensVariantLoaderData,
  lensVariantRouteId,
  matchesLensVariantRoute,
  missingLensVariantPaths,
  publishedLensLine,
  stellestListing,
} from "../scripts/lens-variant-published-pages.mjs";
import { lensVariantReview, releaseMode } from "../scripts/storefront-release-mode.mjs";
import { lensLinePath } from "../src/lib/lens-line-pages.ts";
import { lensVariantPaths, STELLEST_PLANO_PATH } from "../src/lib/lens-variant-pages.ts";

const { cards } = JSON.parse(readFileSync("deploy/lens-line-published-catalog.json", "utf8"));
const comfort = cards.find((card) => card.title === "VARILUX COMFORT MAX");
const other = cards.find((card) => !/varilux|stellest/i.test(card.title));
const linePath = lensLinePath(comfort);
const pages = lensVariantPaths(comfort);

test("сборка добавляет только страницы вариантов, которых ещё нет", () => {
  const published = [linePath, lensLinePath(other), stellestListing];
  const missing = missingLensVariantPaths([comfort, other], published);
  assert.deepEqual(missing, [...pages, STELLEST_PLANO_PATH].sort());
  assert.ok(missing.every(isLensVariantPath));
  // Следующий выпуск: всё опубликовано; в базе появился новый вариант — добавляется он один.
  assert.deepEqual(missingLensVariantPaths([comfort, other], [...published, ...missing]), []);
  const added = { ...comfort.filterVariants[0], offerId: "new", index: 1.67 };
  const grown = { ...comfort, filterVariants: [...comfort.filterVariants, added] };
  assert.deepEqual(missingLensVariantPaths([grown], [...published, ...missing]), [
    linePath + "1-67-crizal-easy-pro-prozrachnye/",
  ]);
  // Без опубликованного каталога Stellest страницы Plano нет.
  assert.deepEqual(missingLensVariantPaths([], [linePath]), []);
  assert.equal(isLensVariantPath(linePath), false);
  assert.equal(isLensVariantPath("/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_rock/"), false);
});

test("данные новой страницы — карточка линейки из её опубликованной страницы", () => {
  const matches = [{ id: "__root__/", data: undefined }, { id: "line", data: { line: comfort, city: "spb" } }];
  assert.equal(publishedLensLine(matches), comfort);
  assert.throws(() => publishedLensLine([{ id: "__root__/", data: undefined }]), /no line card/);
  const read = (path) => (path === linePath ? comfort : undefined);
  assert.deepEqual(lensVariantLoaderData(pages[0], read), { line: comfort, city: "spb" });
  assert.deepEqual(lensVariantLoaderData(STELLEST_PLANO_PATH, read), { line: null, city: "spb" });
  assert.throws(() => lensVariantLoaderData(linePath + "1-9-net-takogo/", read), /No published lens line/);
  assert.throws(() => lensVariantLoaderData(lensLinePath(other) + "1-5-x/", read), /No published lens line/);

  const data = { line: comfort, city: "spb" };
  const rendered = [
    { id: "__root__/", data: undefined },
    { id: lensVariantRouteId + pages[0], data: structuredClone(data) },
  ];
  assert.equal(matchesLensVariantRoute(rendered, data), true);
  assert.equal(matchesLensVariantRoute([rendered[0], { ...rendered[1], data: { line: other, city: "spb" } }], data), false);
  assert.equal(matchesLensVariantRoute([rendered[0], { ...rendered[1], data: { line: comfort, city: "nvk" } }], data), false);
  assert.equal(matchesLensVariantRoute([{ id: "__root__/", data: {} }, rendered[1]], data), false);
  assert.equal(
    matchesLensVariantRoute([rendered[0], { id: "/catalog_s/linzy_dlya_ochkov/lineyka/$line" + pages[0], data }], data),
    false,
  );
});

test("серверный HTML новой страницы: canonical на линейку, цена, без noindex", () => {
  const html = (canonical, extra = "") =>
    `<head><link rel="canonical" href="https://optika100.com${canonical}"/>${extra}</head>` +
    `<main><h1>VARILUX</h1><div class="mt-5" data-lens-variant-price="true"><span>33 000 ₽</span></div></main>`;
  assert.deepEqual(lensVariantHtmlProblems(html(linePath), pages[0]), []);
  assert.deepEqual(lensVariantHtmlProblems(html(pages[0]), pages[0]), ["canonical"]);
  assert.deepEqual(lensVariantHtmlProblems(html(linePath, '<meta name="robots" content="noindex, follow"/>'), pages[0]), ["robots"]);
  assert.deepEqual(lensVariantHtmlProblems(html(linePath).replace("33 000 ₽", ""), pages[0]), ["price"]);
  assert.deepEqual(lensVariantHtmlProblems(html(linePath).replace("<h1>VARILUX</h1>", ""), pages[0]), ["h1"]);
  // Plano читает цену в браузере, canonical — каталог Stellest.
  assert.deepEqual(lensVariantHtmlProblems(html(stellestListing).replace("33 000 ₽", ""), STELLEST_PLANO_PATH), []);
});

test("проверка PHP принимает страницы вариантов только внутри опубликованной линейки", (t) => {
  const fixture = mkdtempSync(join(tmpdir(), "o100-lens-variant-verify-"));
  t.after(() => {
    assert.ok(resolve(fixture).startsWith(resolve(tmpdir()) + sep + "o100-lens-variant-verify-"));
    rmSync(fixture, { recursive: true, force: true });
  });
  const parentSha = "a".repeat(40);
  const backendSha = "b".repeat(40);
  const root = join(fixture, "public_html");
  const published = join(root, "o100_frontend_current");
  const stage = join(fixture, "candidate");
  const write = (file, value) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  };
  const digest = (value) => createHash("sha256").update(value).digest("hex");
  const robots = "User-agent: *\nDisallow: */?*\n";
  const sitemap = "<urlset>\n  <url><loc>https://optika100.com" + linePath + "</loc></url>\n</urlset>\n";
  const page = "<main><h1>Линзы</h1></main>";
  const parent = {
    frontendSha: parentSha,
    backendSha,
    backendFiles: { "api/store/lens_lines.php": "c".repeat(64) },
    catalogFingerprint: "d".repeat(64),
    inventorySha256: "e".repeat(64),
    inventoryGeneratedAt: "2026-12-28",
    settings: {},
    retiredPaths: [],
    queryAcceptancePaths: [],
    routeCount: 2,
    acceptancePaths: [linePath],
    files: {
      "robots.txt": digest(robots),
      "sitemap.xml": digest(sitemap),
      [linePath.slice(1) + "index.html"]: digest(page),
      "stellest-katalog-s-linzami/index.html": digest(page),
    },
  };
  const manifest = JSON.stringify(parent);
  write(join(fixture, ".o100-backend-release.json"), JSON.stringify({ sha: backendSha, files: parent.backendFiles }));
  write(join(published, ".release-sha"), parentSha);
  write(join(published, "release-manifest.json"), manifest);
  write(join(published, "robots.txt"), robots);
  write(join(published, "sitemap.xml"), sitemap);
  const verify = (candidate) => {
    write(join(stage, "release-manifest.json"), JSON.stringify(candidate));
    return spawnSync("php", ["-d", "display_errors=stderr", "deploy/verify-code-only.php", stage, root], { encoding: "utf8" });
  };
  const candidate = (paths, listed = paths) => ({
    ...parent,
    routeCount: parent.routeCount + paths.length,
    acceptancePaths: [...parent.acceptancePaths, ...paths],
    codeOnly: { parentSha, parentManifestSha256: digest(manifest), lensVariantPaths: listed },
    files: {
      ...parent.files,
      ...Object.fromEntries(paths.map((path) => [path.slice(1) + "index.html", "0".repeat(64)])),
    },
  });

  // Карта сайта не меняется: страницы вариантов в неё не входят.
  const accepted = verify(candidate([...pages, STELLEST_PLANO_PATH]));
  assert.equal(accepted.status, 0, accepted.stderr);

  const orphan = lensLinePath(other) + "1-5-shmc-prozrachnye/";
  const noLine = verify(candidate([orphan]));
  assert.notEqual(noLine.status, 0);
  assert.match(noLine.stderr, /lacks its published lens line/);

  const outside = "/catalog_s/linzy_dlya_ochkov/progressivnye/new/";
  const wrongPath = verify(candidate([outside]));
  assert.notEqual(wrongPath.status, 0);
  assert.match(wrongPath.stderr, /Invalid lens variant page path/);

  const unlisted = verify(candidate(pages, pages.slice(1)));
  assert.notEqual(unlisted.status, 0);
  assert.match(unlisted.stderr, /Changed published routes outside the reviewed update/);

  const duplicate = verify(candidate(pages, [...pages, pages[0]]));
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /Duplicate lens variant page path/);
});

test("закрепление: просмотрены текущие версии файлов нового маршрута", () => {
  for (const [file, [before, after]] of lensVariantReview) {
    if (before !== null) assert.match(before, /^[a-f0-9]{40}$/);
    assert.equal(spawnSync("git", ["hash-object", file], { encoding: "utf8" }).stdout.trim(), after, "обновите хеш " + file);
  }
});

test("выпуск со страницами вариантов остаётся офлайн-выпуском, а правка закреплённого файла — нет", (t) => {
  const git = (...args) => spawnSync("git", args, { encoding: "utf8" }).stdout.trim();
  // Родитель — последний выпуск, от которого отходит ветка; в неглубокой копии CI его может не быть.
  const parent = git("merge-base", "HEAD", "origin/release/storefront");
  if (!/^[a-f0-9]{40}$/.test(parent)) return t.skip("нет истории ветки выпуска");
  const blob = (file) => git("ls-tree", parent, "--", file).match(/^100644 blob ([a-f0-9]{40})\t/)?.[1] ?? null;
  if ([...lensVariantReview].some(([file, [before]]) => blob(file) !== before)) return t.skip("родитель уже другой");
  if (git("status", "--porcelain", "--", ...lensVariantReview.keys())) return t.skip("есть незакоммиченные правки");
  const decision = releaseMode(parent, "HEAD");
  assert.deepEqual(decision.reasons.filter((file) => lensVariantReview.has(file)), []);
});
