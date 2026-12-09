import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { matchesStandaloneRoute } from "../scripts/published-page.mjs";
import { applyUxRouting, releaseMode } from "../scripts/storefront-release-mode.mjs";
import { registry } from "../scripts/standalone-pages.mjs";

const mergeRouting = fileURLToPath(new URL("../deploy/merge-routing.php", import.meta.url));

// Действующий шаблон до выпуска UX-аудита: только строки, к которым привязаны правки.
const routingBefore = String.raw`# BEGIN O100 FRONTEND
RewriteEngine On
RewriteRule ^o100_frontend_ - [R=404,END]
RewriteRule ^(api|auth|bitrix|sale|upload|local|order)(/|$) - [L]

# Служебный поиск не использует статический снимок пустой выдачи.
RewriteRule ^search/?$ /o100_frontend_current/_shell.html [END]

# Фильтры загружают своё состояние без гидратации чужого статического снимка.
RewriteCond %{QUERY_STRING} (^|&)(page|sort|priceMin|priceMax|priceFrom|priceTo|expand|gender|brand|shape|material|color|size|discount|templeLength|bridgeWidth|rimWidth|construction|availability)= [NC]
RewriteRule ^catalog_s/opravy(?:/(zhenskie|muzhskie|detskie_1|lions-heart|guess|stepper|silhouette|carrera|hugo))?/?$ /o100_frontend_current/_shell.html [END]

# Прямые ссылки глобального поиска загружают собственное состояние запроса.
RewriteCond %{QUERY_STRING} (^|&)lensQuery= [NC]
RewriteRule ^catalog_(s|n)/linzy_dlya_ochkov/?$ /o100_frontend_current/_shell.html [END]
RewriteCond %{QUERY_STRING} (^|&)brand= [NC]
RewriteRule ^catalog_(s|n)/(opravy|solntsezashchitnye_ochki|kontaktnye_linzy_)/?$ /o100_frontend_current/_shell.html [END]

RewriteCond %{DOCUMENT_ROOT}/o100_frontend_current/$1 -f
RewriteRule ^(.+)$ /o100_frontend_current/$1 [END]
# END O100 FRONTEND
`;

function repository(t) {
  const previous = process.cwd();
  const repo = mkdtempSync(path.join(os.tmpdir(), "o100-ux-release-"));
  t.after(() => {
    process.chdir(previous);
    rmSync(repo, { recursive: true, force: true });
  });
  process.chdir(repo);
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init");
  git("config", "core.autocrlf", "false");
  for (const dir of ["src/routes", "src/lib", "src/data", "src/content", "deploy", "scripts"])
    mkdirSync(dir, { recursive: true });
  const commit = () => {
    git("add", ".");
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-m", "test");
    return git("rev-parse", "HEAD");
  };
  return { git, commit };
}

const loaderRoute =
  'import { get } from "@/lib/data"; export const Route=createFileRoute("/product")({loader:()=>get(),component:Page}); function Page(){return <p>old</p>}';
const staticRoute = (route, options = "") => `import { createFileRoute } from "@tanstack/react-router";
  export const Route = createFileRoute("${route}")({${options}component: Page});
  function Page() { return <p>Page</p>; }`;

test("страницы без загрузчика допускают плоские имена, проверку query и опубликованный родитель", (t) => {
  const { commit } = repository(t);
  writeFileSync("src/routes/product.tsx", loaderRoute);
  writeFileSync("src/lib/data.ts", "export const get=()=>100;");
  writeFileSync("src/routes/blog.tsx", staticRoute("/blog"));
  writeFileSync(
    "src/routes/blog.index.tsx",
    'import { get } from "@/lib/data"; export const Route=createFileRoute("/blog/")({loader:()=>get(),component:Page}); function Page(){return null}',
  );
  writeFileSync(registry, "[]");
  const parent = commit();

  writeFileSync(
    "src/routes/katalog.tsx",
    staticRoute("/katalog", 'validateSearch: (search) => ({ city: search.city === "nvk" ? "nvk" : undefined }), '),
  );
  writeFileSync("src/routes/blog.guide.index.tsx", staticRoute("/blog/guide/"));
  writeFileSync("src/routeTree.gen.ts", "// generated\n");
  writeFileSync(registry, '["/blog/guide/","/katalog/"]');
  assert.deepEqual(releaseMode(parent, commit()), {
    mode: "code-only",
    reasons: [],
    standalonePaths: ["/blog/guide/", "/katalog/"],
  });

  // Родителя нет ни среди опубликованных маршрутов, ни в реестре.
  writeFileSync("src/routes/news.guide.index.tsx", staticRoute("/news/guide/"));
  writeFileSync(registry, '["/blog/guide/","/katalog/","/news/guide/"]');
  assert.equal(releaseMode(parent, commit()).mode, "full");
  rmSync("src/routes/news.guide.index.tsx");
  writeFileSync(registry, '["/blog/guide/","/katalog/"]');

  // Загрузчик на новой странице по-прежнему требует полной сборки.
  writeFileSync(
    "src/routes/katalog.tsx",
    staticRoute("/katalog", "loader: () => 1, "),
  );
  assert.equal(releaseMode(parent, commit()).mode, "full");
});

test("стили страниц, данные вне загрузчиков и beta-скрипт не требуют снимка каталога", (t) => {
  const { commit } = repository(t);
  writeFileSync("src/routes/product.tsx", loaderRoute);
  writeFileSync("src/lib/data.ts", 'export { get } from "@/data/prices";');
  writeFileSync("src/data/prices.ts", "export const get=()=>100;");
  writeFileSync("src/data/banners.ts", 'export const banners=["a"];');
  writeFileSync("src/data/articles.json", "{}");
  writeFileSync("src/content/page.css", "p{color:red}");
  writeFileSync("scripts/generate-beta-index.mjs", "// beta\n");
  const parent = commit();

  writeFileSync("src/data/banners.ts", 'export const banners=["b"];');
  writeFileSync("src/content/page.css", "p{color:black}");
  writeFileSync("scripts/generate-beta-index.mjs", "// beta 2\n");
  assert.equal(releaseMode(parent, commit()).mode, "code-only");

  writeFileSync("src/data/prices.ts", "export const get=()=>110;");
  assert.deepEqual(releaseMode(parent, commit()).reasons, ["src/data/prices.ts"]);
  writeFileSync("src/data/prices.ts", "export const get=()=>100;");
  writeFileSync("src/data/articles.json", '{"a":1}');
  assert.deepEqual(releaseMode(parent, commit()).reasons, ["src/data/articles.json"]);
});

test("просмотренная версия файла загрузчика принимается только для своего родителя", (t) => {
  const { git, commit } = repository(t);
  writeFileSync("src/routes/product.tsx", loaderRoute);
  writeFileSync("src/lib/data.ts", "export const get=()=>100;");
  const parent = commit();
  writeFileSync("src/lib/data.ts", "export const get=()=>Number(100);");
  const target = commit();
  const blob = git("rev-parse", target + ":src/lib/data.ts");
  const review = { parent, files: new Map([["src/lib/data.ts", blob]]) };

  assert.deepEqual(releaseMode(parent, target, { parent: "0".repeat(40), files: review.files }).reasons, [
    "src/lib/data.ts",
  ]);
  assert.equal(releaseMode(parent, target, review).mode, "code-only");

  writeFileSync("src/lib/data.ts", "export const get=()=>200;");
  assert.deepEqual(releaseMode(parent, commit(), review).reasons, ["src/lib/data.ts"]);
});

test("маршрутизация UX-аудита принимается только как точный набор просмотренных правок", (t) => {
  const { commit } = repository(t);
  const apache = "deploy/production.htaccess";
  writeFileSync("src/routes/product.tsx", loaderRoute);
  writeFileSync("src/lib/data.ts", "export const get=()=>100;");
  writeFileSync(apache, routingBefore);
  const parent = commit();

  const updated = applyUxRouting(routingBefore);
  assert.ok(updated.includes(String.raw`RewriteRule ^404(?:\.html|\.php)?/?$ - [R=404,END]`));
  assert.ok(updated.includes("RewriteRule ^katalog/?$ /o100_frontend_current/_shell.html [END]"));
  assert.ok(updated.includes("(lensType|design|purpose|brand)="));
  assert.ok(!updated.includes("availability)= [NC]"));
  assert.equal(applyUxRouting(updated), undefined);

  writeFileSync(apache, updated);
  assert.deepEqual(releaseMode(parent, commit()), {
    mode: "code-only",
    reasons: [],
    standalonePaths: [],
    uxRouting: true,
  });

  writeFileSync(apache, updated + "RewriteRule ^extra/?$ - [L]\n");
  assert.deepEqual(releaseMode(parent, commit()).reasons, [apache]);
});

test("merge-routing.php вносит в действующий .htaccess те же правки, что и проверка выпуска", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "o100-ux-routing-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const live = "Options -Indexes\n" + routingBefore + "# BEGIN O100 REDIRECTS\n# END O100 REDIRECTS\n";
  const baseline = path.join(dir, "live.htaccess");
  const output = path.join(dir, "next.htaccess");
  const manifest = path.join(dir, "release-manifest.json");
  const templates = path.join(dir, "deploy");
  mkdirSync(templates);
  writeFileSync(baseline, live);
  writeFileSync(path.join(templates, "production.htaccess"), applyUxRouting(routingBefore));
  writeFileSync(manifest, JSON.stringify({ codeOnly: { uxRouting: true }, files: {}, retiredPaths: [] }));
  const hash = execFileSync("php", ["-r", 'echo hash_file("sha256", $argv[1]);', baseline], { encoding: "utf8" });
  const run = () =>
    execFileSync("php", [mergeRouting, baseline, templates, hash, output, manifest], { stdio: "pipe" });

  run();
  assert.equal(readFileSync(output, "utf8"), applyUxRouting(live));

  // Шаблон выпуска без просмотренных строк не применяется.
  writeFileSync(path.join(templates, "production.htaccess"), routingBefore);
  assert.throws(run);
  writeFileSync(path.join(templates, "production.htaccess"), applyUxRouting(routingBefore));

  // Вместе с точными редиректами правки не смешиваются.
  writeFileSync(manifest, JSON.stringify({
    codeOnly: { uxRouting: true, routingRedirects: ["RewriteRule ^catalog_s/a/?$ https://optika100.com/b/ [R=301,END]"] },
    files: {}, retiredPaths: [],
  }));
  assert.throws(run);
});

test("страница без загрузчика может лежать внутри макета без данных", () => {
  const root = { id: "__root__/", data: undefined };
  const layout = { id: "/blog/blog", data: undefined };
  const leaf = { id: "/blog/guide//blog/guide/", data: undefined };
  assert.ok(matchesStandaloneRoute([root, layout, leaf], "/blog/guide/"));
  assert.ok(!matchesStandaloneRoute([root, { ...layout, data: {} }, leaf], "/blog/guide/"));
  assert.ok(!matchesStandaloneRoute([root, { id: "/news/news", data: undefined }, leaf], "/blog/guide/"));
  assert.ok(!matchesStandaloneRoute([root, layout], "/blog/guide/"));
});
