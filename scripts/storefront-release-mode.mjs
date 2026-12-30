import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { registry, standalonePages } from "./standalone-pages.mjs";
import { allowStellestCanonical, stellestDataFile, stellestRock } from "./stellest-published-catalog.mjs";
import { progressiveDataFile } from "./progressive-published-catalog.mjs";
import { lensLineDataFile } from "./lens-line-published-catalog.mjs";
import { newProductDataFile } from "./new-product-published-catalog.mjs";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const presentation = new Set([
  "component",
  "errorComponent",
  "pendingComponent",
  "notFoundComponent",
  "shellComponent",
  "head",
]);
// Проверка query не загружает данные; её код остаётся в отслеживаемой сигнатуре маршрута.
const staticOptions = new Set([...presentation, "validateSearch"]);
const print = ts.createPrinter({ removeComments: true });
const apacheTemplate = "deploy/production.htaccess";
const robotsTemplate = "deploy/robots.production.txt";
const redirectTemplate = "deploy/redirects.production.txt";
const progressiveRedirectPrefix = String.raw`RedirectMatch 301 ^/ochkovye\-linzy/dizayn/progressivnye\.php/?$ https://optika100.com`;
const progressiveCategory = "/catalog_s/linzy_dlya_ochkov/progressivnye/";
const progressivePrevious = "/blog/linzy-dlya-ochkov/progressivnye-linzy/";
const progressiveRedirect = progressiveRedirectPrefix + progressiveCategory;
export const multifocalSource = "/catalog_n/multifokalnye/";
export const multifocalTarget = "/catalog_n/kontaktnye_linzy/multifokalnye/";
const multifocalRedirect = `RedirectMatch 301 ^${multifocalSource}?$ https://optika100.com${multifocalTarget}`;

function reviewedSeoRouting(parent, target) {
  const original = git("show", parent + ":" + apacheTemplate);
  const next = git("show", target + ":" + apacheTemplate);
  const block = next.match(/^# BEGIN O100 PUBLIC SLASH\n[\s\S]*?^# END O100 PUBLIC SLASH\n/m)?.[0];
  if (!block || createHash("sha256").update(block).digest("hex") !==
    "ae937f854cfdd5069ae07c2bc4987978b398d6c79efd535a76e10933dab0eb2e"
    || next.replace("\n" + block + "\n", "") !== original) return false;
  const oldRedirects = git("show", parent + ":" + redirectTemplate);
  const newRedirects = git("show", target + ":" + redirectTemplate);
  return !oldRedirects.includes(multifocalRedirect)
    && newRedirects.replace(multifocalRedirect + "\n", "") === oldRedirects;
}

// Маршрутизация выпуска UX-аудита: страница 404, город в ссылке на каталог и
// фильтры, которые открывают оболочку вместо чужого статического снимка.
// Те же строки вносит deploy/merge-routing.php; совпадение проверяет тест.
const uxRoutingEdits = [
  {
    after: String.raw`RewriteRule ^o100_frontend_ - [R=404,END]`,
    insert: [String.raw`RewriteRule ^404(?:\.html|\.php)?/?$ - [R=404,END]`],
  },
  {
    before: "# Фильтры загружают своё состояние без гидратации чужого статического снимка.",
    insert: [
      "# Ссылка из регионального раздела устанавливает его город при первом открытии каталога.",
      String.raw`RewriteCond %{QUERY_STRING} (^|&)city=nvk(&|$)`,
      String.raw`RewriteRule ^katalog/?$ /o100_frontend_current/_shell.html [END]`,
      "",
    ],
  },
  {
    replace: String.raw`RewriteCond %{QUERY_STRING} (^|&)(page|sort|priceMin|priceMax|priceFrom|priceTo|expand|gender|brand|shape|material|color|size|discount|templeLength|bridgeWidth|rimWidth|construction|availability)= [NC]`,
    insert: [String.raw`RewriteCond %{QUERY_STRING} (^|&)(page|sort|priceMin|priceMax|priceFrom|priceTo|expand|gender|brand|shape|material|color|size|discount|templeLength|bridgeWidth|rimWidth|construction|availability|design|wearMode|wearingMode|sphere|cylinder|axis|addition|bc)= [NC]`],
  },
  {
    replace: String.raw`RewriteRule ^catalog_s/opravy(?:/(zhenskie|muzhskie|detskie_1|lions-heart|guess|stepper|silhouette|carrera|hugo))?/?$ /o100_frontend_current/_shell.html [END]`,
    insert: [String.raw`RewriteRule ^(?:catalog_[sn]/(?:opravy|solntsezashchitnye_ochki|soputstvuyushchie_tovary)|catalog_s/opravy/(?:zhenskie|muzhskie|detskie_1|lions-heart|guess|stepper|silhouette|carrera|hugo)|(?:catalog_s/kontaktnye_linzy_|catalog_n/kontaktnye_linzy)(?:/(?:prozrachnye|toricheskie|tsvetnye|multifokalnye|dlya_kontrolya_miopii))?)/?$ /o100_frontend_current/_shell.html [END]`],
  },
  {
    after: String.raw`RewriteRule ^catalog_(s|n)/(opravy|solntsezashchitnye_ochki|kontaktnye_linzy_)/?$ /o100_frontend_current/_shell.html [END]`,
    insert: [
      "",
      String.raw`RewriteCond %{QUERY_STRING} (^|&)(lensType|design|purpose|brand)= [NC]`,
      String.raw`RewriteRule ^catalog_s/linzy_dlya_ochkov/?$ /o100_frontend_current/_shell.html [END]`,
    ],
  },
];

// Каждая привязка должна встретиться ровно один раз, а новых строк ещё не должно быть.
export function applyUxRouting(text) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(eol);
  for (const { after, before, replace, insert } of uxRoutingEdits) {
    const anchor = after ?? before ?? replace;
    const at = lines.indexOf(anchor);
    if (at < 0 || lines.indexOf(anchor, at + 1) >= 0) return;
    if (insert.some((line) => line && lines.includes(line))) return;
    if (replace) lines.splice(at, 1, ...insert);
    else lines.splice(after ? at + 1 : at, 0, ...insert);
  }
  return lines.join(eol);
}

function reviewedUxRouting(parent, target) {
  const lf = (ref) => git("show", ref + ":" + apacheTemplate).replaceAll("\r\n", "\n");
  return applyUxRouting(lf(parent)) === lf(target);
}

// Отборы на страницах брендов обоих городов открывают оболочку, как в самом каталоге: иначе
// сервер отдавал бы снимок страницы без отбора. Ту же строку заменяет deploy/merge-routing.php.
export const brandRoutingEdit = {
  before: String.raw`RewriteRule ^(?:catalog_[sn]/(?:opravy|solntsezashchitnye_ochki|soputstvuyushchie_tovary)|catalog_s/opravy/(?:zhenskie|muzhskie|detskie_1|lions-heart|guess|stepper|silhouette|carrera|hugo)|(?:catalog_s/kontaktnye_linzy_|catalog_n/kontaktnye_linzy)(?:/(?:prozrachnye|toricheskie|tsvetnye|multifokalnye|dlya_kontrolya_miopii))?)/?$ /o100_frontend_current/_shell.html [END]`,
  after: String.raw`RewriteRule ^(?:catalog_[sn]/(?:opravy|solntsezashchitnye_ochki|soputstvuyushchie_tovary)|catalog_s/opravy/(?:zhenskie|muzhskie|detskie_1|hugo)|catalog_[sn]/opravy/(?:lions-heart|guess|stepper|silhouette|carrera|vogue|polaroid|safilo-seventh-street)|(?:catalog_s/kontaktnye_linzy_|catalog_n/kontaktnye_linzy)(?:/(?:prozrachnye|toricheskie|tsvetnye|multifokalnye|dlya_kontrolya_miopii))?)/?$ /o100_frontend_current/_shell.html [END]`,
};

function reviewedBrandRouting(parent, target) {
  const lf = (ref) => git("show", ref + ":" + apacheTemplate).replaceAll("\r\n", "\n").split("\n");
  const before = lf(parent);
  if (before.filter((line) => line === brandRoutingEdit.before).length !== 1) return false;
  return isDeepStrictEqual(before.map((line) => (line === brandRoutingEdit.before ? brandRoutingEdit.after : line)), lf(target));
}

// Страницы брендов в обоих каталогах (SEO 22.12.2026). Загрузчики получили только новые адреса
// брендов: для остальных страниц ответы и ключи прежние. Каждый файл закреплён парой «было — стало»,
// поэтому посторонние выпуски между подготовкой и публикацией не мешают, а любая другая правка
// этих файлов снова требует полного снимка.
export const brandPageReview = new Map([
  ["src/data/frame-brand-landings.ts", ["b38dc7da2efe49d702fda55b9ea253e29646d3ff", "05e5f182754d25861f3f4f25c77b463a780c2a4c"]],
  ["src/lib/catalog-route.ts", ["b88311b814cbea0fb12d4a03511bbd70f8fdea37", "60bb8d4d20a4cea5b290b3692e44ce10201f1499"]],
  ["src/lib/frame-landing.ts", ["335f4a6dbd27d19a78a416ce5b2ab59d790c55d4", "a7103876da0e52f679be93e66f81261f921156da"]],
  // Поиск по сайту: страницы брендов Новокузнецка. Данных готовых страниц справочник не меняет.
  ["src/data/site-search.ts", ["9132367c4f7c2733d2ed0be0efdd61533a07c28c", "515c4e913c98329c965979a2332f106b0b778c32"]],
  ["src/lib/search-query.ts", ["f58f0839234f9de1ddf23332df96a479872f2463", "f440e2448016d9dd8ef47b9df32f698a540dc22b"]],
]);

// Страницы вариантов линеек очковых линз (дизайнер, правка 10, 28.12.2026): новый маршрут
// /catalog_s/linzy_dlya_ochkov/lineyka/$line/$variant и модуль адресов вариантов. Загрузчики
// опубликованных страниц не тронуты: файлы новые (null — файла в опубликованном выпуске нет),
// а дерево маршрутов получило только новый маршрут. Новые страницы сборка собирает из карточек
// опубликованных страниц линеек и сверяет с ними (scripts/lens-variant-published-pages.mjs).
// Любая другая версия этих файлов снова требует полного снимка.
export const lensVariantReview = new Map([
  ["src/lib/lens-variant-pages.ts", [null, "06777d4e4c9b35754744b45c02a6a23e0f8a8030"]],
  ["src/routes/catalog_s.linzy_dlya_ochkov.lineyka.$line_.$variant.tsx", [null, "50fec7863f564c070fa47ce8674dca7e637ed2a3"]],
  ["src/routeTree.gen.ts", ["e7f3437f73c75138dd7f1113870ab9ba4428d25d", "e3dbb53344cdba612b7a76cdf3671bb1244d5da7"]],
]);

// Посадочная «Прогрессивные линзы Varilux» (дизайнер, 30.12.2026) на месте старой статьи блога.
// Загрузчик статьи для одного адреса отдаёт ещё и карточки пяти линеек; остальные статьи получают
// прежние данные. При первой публикации карточки берутся из опубликованных страниц линеек
// (scripts/varilux-landing-published-page.mjs). Любая другая версия файлов снова требует полного снимка.
export const variluxLandingReview = new Map([
  ["src/lib/varilux-landing.ts", [null, "37194dd0ed6a8cb311094461e6a335919a02bffe"]],
  ["src/routes/blog.$category.$slug.tsx", ["9184e73c24d0a4d8b532258ae837eb76829f7b17", "f9a5dde6e6779a6ec1b1b778e948f50144252c58"]],
]);

function reviewedTransitions(parent, target) {
  const blob = (ref, file) => git("ls-tree", ref, "--", file).match(/^100644 blob ([a-f0-9]{40})\t/)?.[1] ?? null;
  return new Set(
    [...brandPageReview, ...lensVariantReview, ...variluxLandingReview]
      .filter(([file, [before, after]]) => blob(parent, file) === before && blob(target, file) === after)
      .map(([file]) => file),
  );
}

// Просмотренные изменения файлов загрузчиков для выпуска поверх одного родителя. Офлайн-сборка
// не выполняет загрузчики: каждая страница собирается из опубликованных данных и сверяется с
// ними вместе с идентификаторами страниц. Любая другая версия такого файла или другой родитель
// снова требуют полного снимка. Закрепления выпуска UX-аудита (поверх d729018) отработали 09.12.
//
// Закрепления поверх 7fbb7e1 (ключ загрузчика без посторонних параметров адреса) отработали 09.12.
//
// Закрепления поверх 5eadce7 (пустой ключ загрузчика готовой карточки товара) отработали.
//
// Закрепление поверх 4002a25 (из списка салонов убран пр. Бардина, 42) отработало 22.12.
//
// Поверх 3f2ebad: салон на пр. Бардина, 42 возвращён в список (владелец 26.12.2026), файл совпадает
// с версией до 22.12. До загрузчиков contact.ts доходит через страницу контактных линз СПб (берёт
// только первый салон, Кирочную) и серверный list_salons, которого нет в готовых страницах.
// Данные загрузчиков и идентификаторы страниц не меняются.
export const uxAuditReview = {
  parent: "3f2ebad9f3ed4d925473bb7876aee5ef6052c546",
  files: new Map([
    ["src/data/contact.ts", "77170844a9dd8f6382562881a2b00f266542eca2"],
  ]),
};

function reviewedFiles(review, parent, target) {
  if (review.parent !== parent) return new Set();
  return new Set(
    [...review.files]
      .filter(([file, blob]) => git("ls-tree", target, "--", file).trim() === `100644 blob ${blob}\t${file}`)
      .map(([file]) => file),
  );
}

// Маршрут /blog/guide/ может лежать в src/routes/blog/guide.tsx или в blog.guide.index.tsx.
function routeFiles(route) {
  const nested = `src/routes${route.slice(0, -1)}`;
  const flat = "src/routes/" + route.slice(1, -1).replaceAll("/", ".");
  return [...new Set([`${nested}.tsx`, `${nested}/index.tsx`, `${flat}.tsx`, `${flat}.index.tsx`])];
}

// Разовая замена данных загрузчика только для опубликованной страницы.
// Любые другие изменения этих файлов снова требуют полного снимка.
const progressiveSource = new Map([
  ["scripts/build-api-snapshot.mjs", "fc96db614720ce20818e7ee20f2bbd20aa9d4b00"],
  ["scripts/seo-acceptance-cases.mjs", "233abc7e6a1960dc626fd9748f8db6048749850e"],
  ["scripts/validate-production-build.mjs", "3b07544bae4621755e035d6b2f85ff99c3861a87"],
  ["src/lib/api/lens-recommend.ts", "ac15e602eb9bc1f670032b051f6465fd59eac1f9"],
  ["src/lib/catalog-route.ts", "ae34845778d991b0216dad36b28506638fcb451b"],
  ["src/lib/progressive-lenses.ts", "d1f277e060a19131c774143b42e80eb3fe4f51fe"],
]);

// Первая публикация страниц линеек очковых линз поверх выпуска 5646b1a (дизайнер 16.12.2026):
// новые адреса раздела lineyka собираются из проверенного lens_lines.php?city=spb без снимка API.
// Любая другая версия этих файлов или другой родитель снова требуют полного снимка.
const lensLineParent = "5646b1a8c5c5190a22ea8969d9f200ad81e0383c";
export const lensLineSource = new Map([
  ["scripts/generate-production-manifest.mjs", "b8c386582a6715cfba881b93e0b9f9f3457e5d37"],
  ["scripts/lens-line-published-catalog.mjs", "99f747dd7a103eab8129b71757e6a3b0bfdb6907"],
  ["src/lib/api/lens-recommend.ts", "9c263a7d115c3e55ed897da635b1c3dd7b3a4d84"],
  ["src/lib/lens-line-pages.ts", "0cfa04b173ab1e3fe95f3da227c60c217b78d2c9"],
  ["src/lib/lens-lines-cache.ts", "38455da84af71e0df2905498486c007f7bd6f337"],
  ["src/routeTree.gen.ts", "e7f3437f73c75138dd7f1113870ab9ba4428d25d"],
  ["src/routes/catalog_s.linzy_dlya_ochkov.lineyka.$line.tsx", "30a2fec5468bddbd75fcc17785905ca99e12a81e"],
]);

// Первая публикация новых карточек товаров: страницы рендерятся настоящим загрузчиком
// /catalog_s/$ или /catalog_n/$ на записанных ответах API. Первая партия — ZEISS MyoCare и
// MyoCare S (SEO 18.12.2026) поверх 92de297; вторая — оправы обоих городов из проверки
// объявлений 21.12.2026 поверх 87c4c90; третья — все остальные оправы без страницы поверх 7e893b3.
// Поэтому файл данных может быть и новым, и заменённым.
// Хеши закрепляют просмотренные версии загрузчика и запросов; другая версия или другой
// опубликованный родитель снова требуют полного снимка (или новой записи и закрепления).
export const newProductParent = "7e893b3d06bc8ea9132ae5ca59bab1c746f35824";
export const newProductSource = new Map([
  ["scripts/capture-new-product-pages.mjs", "f34acd27de18ab721df2d72b066edeefda47e88d"],
  ["scripts/new-product-published-catalog.mjs", "0d2718ab742015dcc1f7c2f3e9609ef1ddaf96c4"],
  ["src/lib/api/bitrix.ts", "600dddd05f628812e2fb6860cee72885ca0e2278"],
  ["src/lib/catalog-route.ts", "60bb8d4d20a4cea5b290b3692e44ce10201f1499"],
  ["src/routes/catalog_n.$.tsx", "dd9182f80ec6d41baf978783367a2c6038363794"],
  ["src/routes/catalog_s.$.tsx", "65b392b160ec4a7f1381802bd14e7b2959d45c55"],
]);

export function exactReleaseRedirect(line) {
  if (line === multifocalRedirect) return { source: multifocalSource, target: multifocalTarget };
  if (line === progressiveRedirect) {
    return {
      source: "/ochkovye-linzy/dizayn/progressivnye.php/",
      target: progressiveCategory,
      retarget: true,
    };
  }
  return exactCatalogRedirect(line);
}

// Точный 301 выпуска допустим, если его источник не опубликован и не выведен из каталога,
// а цель опубликована. Источник уже есть в списке редиректов только у перенацеливания
// (прогрессивные линзы) и у замены строки мультифокальных линз в выпуске SEO-маршрутизации.
export function exactRedirectConflict({ source, target, retarget = false }, { routes, listed, retired, seoRouting = false }) {
  const replacesListedSource = Boolean(seoRouting) && source === multifocalSource;
  return routes.includes(source)
    || listed.has(source) !== (Boolean(retarget) || replacesListedSource)
    || retired.includes(source)
    || !routes.includes(target);
}

function retargetsProgressiveRedirect(parent, target) {
  const before = git("show", parent + ":" + redirectTemplate).split(/\r?\n/);
  const after = git("show", target + ":" + redirectTemplate).split(/\r?\n/);
  const previous = progressiveRedirectPrefix + progressivePrevious;
  if (before.filter((line) => line === previous).length !== 1) return false;
  return isDeepStrictEqual(before.map((line) => line === previous ? progressiveRedirect : line), after);
}
const exactRedirect =
  /^RewriteRule \^(catalog_[sn]\/(?:[a-z0-9_-]+(?:\\x20[a-z0-9_-]+)*\/)*[a-z0-9_-]+(?:\\x20[a-z0-9_-]+)*)\/\?\$ https:\/\/optika100\.com(\/(?:[a-z0-9_-]+\/)+) \[R=301,END\]$/;

export function exactCatalogRedirect(line) {
  const match = exactRedirect.exec(line);
  if (!match) return;
  return { source: "/" + match[1].replaceAll("\\x20", " ") + "/", target: match[2] };
}

function addedExactRedirects(parent, target) {
  const original = git("show", parent + ":" + apacheTemplate).split(/\r?\n/);
  const final = git("show", target + ":" + apacheTemplate).split(/\r?\n/);
  let next = 0;
  const added = [];
  const sources = new Set(
    original.flatMap((line) => {
      const route = exactCatalogRedirect(line);
      return route ? [route.source] : [];
    }),
  );

  for (const line of final) {
    if (line === original[next]) {
      next++;
      continue;
    }
    const route = exactCatalogRedirect(line);
    if (!route || route.source === route.target || sources.has(route.source)) return;
    sources.add(route.source);
    added.push(line);
  }
  if (next === original.length && added.length) return added;
}

const buildTools = new Set([
  "vite.config.code-only.ts",
  "deploy/deploy_production.ps1",
  "deploy/release.sh",
  "deploy/merge-routing.php",
  "deploy/verify-release.php",
  "deploy/verify-code-only.php",
  "deploy/accept-catalog-release.php",
  // Список карточек, чьи описания сборка перечитывает из магазина (price-refresh.mjs).
  "deploy/description-refresh.json",
  ...[
    "published-page",
    "published-loaders",
    "price-refresh",
    "published-render",
    "standalone-pages",
    "progressive-published-catalog",
    "new-product-published-catalog",
    "capture-new-product-pages",
    "live-catalog-pages",
    "brand-landing-pages",
    "lens-variant-published-pages",
    "varilux-landing-published-page",
    "release-sitemap",
    "storefront-release-mode",
    "build-code-only",
    "code-only-workflow",
  ].map((n) => "scripts/" + n + ".mjs"),
]);

// Отдельно отслеживаем параметры маршрута и все локальные значения, которые
// читает загрузчик. Изменения импортов, используемых только для вывода, допустимы.
function routeInputs(file) {
  const bindings = new Map();
  const imports = new Map();
  const roots = [];
  let staticPath;
  for (const s of file.statements) {
    if (ts.isImportDeclaration(s)) {
      const clause = s.importClause;
      if (!clause) {
        roots.push(s);
        continue;
      }
      if (clause.isTypeOnly) continue;
      const module = s.moduleSpecifier.text;
      if (clause.name) imports.set(clause.name.text, [module, "default"]);
      const named = clause.namedBindings;
      if (named && ts.isNamespaceImport(named)) imports.set(named.name.text, [module, "*"]);
      if (named && ts.isNamedImports(named))
        for (const n of named.elements) {
          if (!n.isTypeOnly) imports.set(n.name.text, [module, (n.propertyName || n.name).text]);
        }
    } else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (d.name.getText(file) !== "Route") {
          bindings.set(d.name.getText(file), d);
          continue;
        }
        const call = d.initializer;
        if (
          !call ||
          !ts.isCallExpression(call) ||
          call.arguments.length !== 1 ||
          !ts.isObjectLiteralExpression(call.arguments[0])
        ) {
          throw Error("Unknown route declaration: " + file.fileName);
        }
        if (
          ts.isCallExpression(call.expression) &&
          ts.isIdentifier(call.expression.expression) &&
          isDeepStrictEqual(imports.get(call.expression.expression.text), [
            "@tanstack/react-router",
            "createFileRoute",
          ]) &&
          call.expression.arguments.length === 1 &&
          ts.isStringLiteral(call.expression.arguments[0]) &&
          call.arguments[0].properties.every(
            (property) =>
              ts.isPropertyAssignment(property) &&
              ts.isIdentifier(property.name) &&
              staticOptions.has(property.name.text),
          ) &&
          call.arguments[0].properties.some(
            (property) => property.name?.getText(file) === "component",
          )
        ) {
          staticPath = call.expression.arguments[0].text.replace(/\/?$/, "/");
        }
        roots.push(
          call.expression,
          ...call.arguments[0].properties.filter((p) => !presentation.has(p.name?.getText(file))),
        );
      }
    } else if (s.name) bindings.set(s.name.getText(file), s);
    else if (!ts.isExportDeclaration(s)) roots.push(s);
  }
  const visited = new Set();
  const usedImports = new Map();
  function visit(n) {
    if (ts.isIdentifier(n)) {
      const name = n.text;
      if (imports.has(name)) usedImports.set(name, imports.get(name));
      const binding = bindings.get(name);
      if (binding && !visited.has(binding)) {
        visited.add(binding);
        visit(binding);
      }
    }
    ts.forEachChild(n, visit);
  }
  roots.forEach(visit);
  const source = [...roots, ...visited].map((n) =>
    print.printNode(ts.EmitHint.Unspecified, n, file),
  );
  return {
    signature: JSON.stringify([source, [...usedImports].sort()]),
    modules: [...usedImports.values()].map(([module]) => module),
    staticPath,
  };
}

function contract(ref) {
  const files = new Set(
    git("ls-tree", "-rz", "--name-only", ref, "--", "src").split("\0").filter(Boolean),
  );
  const protectedFiles = new Set();
  const routes = new Map();
  const staticRoutes = new Map();
  function inspect(file) {
    return ts.createSourceFile(
      file,
      git("show", ref + ":" + file),
      ts.ScriptTarget.Latest,
      true,
      file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
  }
  function dependency(importer, module) {
    if (!module.startsWith("@/") && !module.startsWith(".")) return;
    module = module.replace(/\?raw$/, "");
    const base = module.startsWith("@/")
      ? "src/" + module.slice(2)
      : path.posix.join(path.posix.dirname(importer), module);
    const file = [base, base + ".ts", base + ".tsx", base + "/index.ts", base + "/index.tsx"].find(
      (p) => files.has(p),
    );
    if (!file || protectedFiles.has(file)) return;
    protectedFiles.add(file);
    if (!/\.tsx?$/.test(file)) return;
    for (const s of inspect(file).statements) {
      if (
        (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) &&
        !s.importClause?.isTypeOnly &&
        !s.isTypeOnly &&
        s.moduleSpecifier
      ) {
        dependency(file, s.moduleSpecifier.text);
      }
    }
  }
  for (const name of files) {
    if (!/^src\/routes\/.+\.tsx?$/.test(name)) continue;
    const { signature, modules, staticPath } = routeInputs(inspect(name));
    routes.set(name, signature);
    if (staticPath) staticRoutes.set(name, staticPath);
    for (const module of modules) dependency(name, module);
  }
  const standalone = files.has(registry)
    ? standalonePages(JSON.parse(git("show", ref + ":" + registry)))
    : [];
  return { routes, staticRoutes, protectedFiles, standalone };
}

// При первом выпуске подключение реестра не меняет остальную логику сборки каталога.
function registryIntegration(parent, target, file) {
  const before = git("show", parent + ":" + file);
  const after = git("show", target + ":" + file);
  const importer = 'import { registry, standalonePages } from "./standalone-pages.mjs";\n';
  const entry =
    '  ...standalonePages(JSON.parse(await readFile(new URL("../" + registry, import.meta.url), "utf8"))),\n';
  return (
    after.includes(importer) &&
    after.includes(entry) &&
    after.replace(importer, "").replace(entry, "") === before
  );
}

function isLiteralSearchField(property) {
  if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name)) return false;
  const value = property.initializer;
  return property.name.text === "keywords"
    ? ts.isArrayLiteralExpression(value) && value.elements.every(ts.isStringLiteral)
    : ts.isStringLiteral(value);
}

// Записи справочника меняют результаты запроса, но не данные пререндера без запроса.
function searchDirectoryCode(ref, file) {
  const source = git("show", ref + ":" + file);
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const entries = parsed.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find((declaration) => declaration.name.getText(parsed) === "pageEntries")?.initializer;
  if (!entries || !ts.isArrayLiteralExpression(entries) || parsed.parseDiagnostics.length) return;
  const dynamicEntries = entries.elements
    .filter(
      (entry) =>
        !ts.isObjectLiteralExpression(entry) || !entry.properties.every(isLiteralSearchField),
    )
    .map((entry) => print.printNode(ts.EmitHint.Unspecified, entry, parsed));
  return [source.slice(0, entries.getStart(parsed)), dynamicEntries, source.slice(entries.end)];
}

export function releaseMode(parent, target = "HEAD", review = uxAuditReview) {
  if (!/^[a-f0-9]{40}$/.test(parent)) throw Error("Published frontend SHA required");
  const paths = git("diff", "--no-renames", "--name-only", "-z", parent, target)
    .split("\0")
    .filter(Boolean);
  const reasons = [];
  const priorRobots = paths.includes(robotsTemplate) ? git("show", parent + ":" + robotsTemplate) : null;
  const nextRobots = priorRobots !== null ? git("show", target + ":" + robotsTemplate) : null;
  const rockAllowance = "Allow: " + stellestRock.path + "$";
  const stellestRockIndexing = nextRobots?.includes(rockAllowance)
    && !priorRobots.includes(rockAllowance)
    && allowStellestCanonical(priorRobots, stellestRock) === nextRobots;
  const stellestCatalog = paths.includes(stellestDataFile)
    && git("diff", "--name-status", parent, target, "--", stellestDataFile).startsWith("A\t")
    && priorRobots !== null
    && allowStellestCanonical(priorRobots) === nextRobots;
  const progressiveCatalog = parent === "10425d91595ba40910729e1110ccc7293996ba2e"
    && paths.includes(progressiveDataFile)
    && git("diff", "--name-status", parent, target, "--", progressiveDataFile).startsWith("A\t")
    && [...progressiveSource].every(([file, blob]) =>
      git("ls-tree", target, "--", file).trim() === `100644 blob ${blob}\t${file}`)
    && JSON.parse(git("show", target + ":" + progressiveDataFile)).parent === parent;
  const lensLineCatalog = parent === lensLineParent
    && paths.includes(lensLineDataFile)
    && git("diff", "--name-status", parent, target, "--", lensLineDataFile).startsWith("A\t")
    && [...lensLineSource].every(([file, blob]) =>
      git("ls-tree", target, "--", file).trim() === `100644 blob ${blob}\t${file}`)
    && JSON.parse(git("show", target + ":" + lensLineDataFile)).parent === parent;
  const newProductCatalog = parent === newProductParent
    && paths.includes(newProductDataFile)
    && /^[AM]\t/.test(git("diff", "--name-status", parent, target, "--", newProductDataFile))
    && [...newProductSource].every(([file, blob]) =>
      git("ls-tree", target, "--", file).trim() === `100644 blob ${blob}\t${file}`)
    && JSON.parse(git("show", target + ":" + newProductDataFile)).parent === parent;
  const seoRouting = paths.includes(apacheTemplate) && paths.includes(redirectTemplate)
    && reviewedSeoRouting(parent, target);
  const uxRouting = !seoRouting && paths.includes(apacheTemplate) && reviewedUxRouting(parent, target);
  const brandRouting = !seoRouting && !uxRouting && paths.includes(apacheTemplate) && reviewedBrandRouting(parent, target);
  const reviewed = new Set([...reviewedFiles(review, parent, target), ...reviewedTransitions(parent, target)]);
  let before, after, routingRedirects = seoRouting ? [multifocalRedirect] : undefined;
  const additions = new Map();
  if (paths.includes(registry)) {
    before = contract(parent);
    after = contract(target);
    const added = after.standalone.filter((route) => !before.standalone.includes(route));
    for (const route of added) {
      const file = routeFiles(route).find(
        (candidate) => !before.routes.has(candidate) && after.staticRoutes.get(candidate) === route,
      );
      const parentPath = route.slice(0, route.lastIndexOf("/", route.length - 2) + 1);
      // Наличие опубликованной страницы родителя сверяют сборка и verify-code-only.php.
      if (file && (parentPath === "/" || after.standalone.includes(parentPath)
        || routeFiles(parentPath).some((candidate) => before.routes.has(candidate))))
        additions.set(file, route);
    }
    if (
      added.length !== additions.size ||
      before.standalone.some((route) => !after.standalone.includes(route))
    ) {
      reasons.push(registry);
    }
  }
  for (const file of paths) {
    if (seoRouting && (file === apacheTemplate || file === redirectTemplate)) continue;
    if ((uxRouting || brandRouting) && file === apacheTemplate) continue;
    if (reviewed.has(file)) continue;
    // Стили страниц и скрипт beta-сборки не участвуют в данных и составе маршрутов.
    if (/^src\/content\/[^/]+\.css$/.test(file) || file === "scripts/generate-beta-index.mjs") continue;
    if (progressiveCatalog && (file === progressiveDataFile || progressiveSource.has(file))) continue;
    if (lensLineCatalog && (file === lensLineDataFile || lensLineSource.has(file))) continue;
    if (newProductCatalog && (file === newProductDataFile || newProductSource.has(file))) continue;
    if (stellestRockIndexing && [robotsTemplate, "scripts/stellest-published-catalog.mjs"].includes(file)) continue;
    if (stellestCatalog && [
      stellestDataFile,
      robotsTemplate,
      "scripts/build-api-snapshot.mjs",
      "scripts/stellest-published-catalog.mjs",
      "src/routes/stellest-katalog-s-linzami.tsx",
    ].includes(file)) continue;
    if (file === apacheTemplate) {
      const added = addedExactRedirects(parent, target);
      if (added) {
        routingRedirects = [...(routingRedirects ?? []), ...added];
        continue;
      }
    }
    if (file === redirectTemplate && retargetsProgressiveRedirect(parent, target)) {
      routingRedirects = [...(routingRedirects ?? []), progressiveRedirect];
      continue;
    }
    if (
      buildTools.has(file) ||
      /^(tests\/|\.github\/workflows\/)/.test(file) ||
      file.endsWith(".md")
    )
      continue;
    if (
      file === registry ||
      additions.has(file) ||
      (additions.size && file === "src/routeTree.gen.ts")
    )
      continue;
    if (
      file === "scripts/generate-production-manifest.mjs" &&
      registryIntegration(parent, target, file)
    )
      continue;
    if (file === "src/data/site-search.ts") {
      const currentSearchCode = searchDirectoryCode(parent, file);
      if (
        currentSearchCode &&
        isDeepStrictEqual(currentSearchCode, searchDirectoryCode(target, file))
      )
        continue;
    }
    if (
      /^public\/.*\.(?:ico|png|jpe?g|webp|avif|svg|woff2?)$/i.test(file) ||
      file === "public/storefront-content-defaults.json"
    ) {
      continue;
    }
    if (file === "package.json" || file === "bun.lock") {
      const buildInputs = (ref) => {
        const parsed = ts.parseConfigFileTextToJson(file, git("show", ref + ":" + file));
        if (parsed.error) throw Error("Invalid dependency manifest: " + file);
        const pkg = file === "bun.lock" ? parsed.config.workspaces[""] : parsed.config;
        // Прямое объявление уже закреплённого парсера не меняет граф пакетов.
        if (pkg.devDependencies?.acorn === "8.16.0") delete pkg.devDependencies.acorn;
        return parsed.config;
      };
      if (isDeepStrictEqual(buildInputs(parent), buildInputs(target))) continue;
    }
    // Параметры сборки, инвентарь, SEO и серверные маршруты проверяются полным путём.
    if (
      /^src\/(?:components\/|hooks\/|lib\/|routes\/|styles\.css$)/.test(file) ||
      /^src\/data\/[^/]+\.ts$/.test(file) ||
      file === "src/content/stellest-katalog-s-linzami.html"
    ) {
      before ??= contract(parent);
      after ??= contract(target);
      if (
        !before.protectedFiles.has(file) &&
        !after.protectedFiles.has(file) &&
        before.routes.get(file) === after.routes.get(file)
      )
        continue;
    }
    reasons.push(file);
  }
  return {
    mode: reasons.length ? "full" : "code-only",
    reasons,
    standalonePaths: [...additions.values()],
    ...(routingRedirects ? { routingRedirects } : {}),
    ...(seoRouting ? { seoRouting: true } : {}),
    ...(uxRouting ? { uxRouting: true } : {}),
    ...(brandRouting ? { brandRouting: true } : {}),
    ...(stellestCatalog ? { stellestCatalog: true } : {}),
    ...(stellestRockIndexing ? { stellestRockIndexing: true } : {}),
    ...(progressiveCatalog ? { progressiveCatalog: true } : {}),
    ...(lensLineCatalog ? { lensLineCatalog: true } : {}),
    ...(newProductCatalog ? { newProductCatalog: true } : {}),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = releaseMode(process.argv[2], process.argv[3]);
  if (result.reasons.length)
    console.error("Full catalog build required:", result.reasons.join(", "));
  console.log(result.mode);
}
