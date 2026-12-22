// Карта сайта выпуска: дата последнего изменения у страниц, данные которых изменились,
// без переехавших и удалённых карточек и со всеми товарами из фидов.
// То же преобразование повторяет deploy/verify-code-only.php на сервере.
const entry = /  <url><loc>https:\/\/optika100\.com([^<]*)<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?((?:<(?:changefreq|priority)>[^<]*<\/(?:changefreq|priority)>)*)<\/url>\n/g;
const dates = /^\d{4}-\d{2}-\d{2}$/;
// Столько исчезнувших карточек за один выпуск похоже на сбой выгрузки, а не на правку каталога.
export const REMOVAL_LIMIT = 500;

const locPath = (raw) => decodeURI(raw.replaceAll("&amp;", "&").replaceAll("&apos;", "'"));
const pathLoc = (path) => encodeURI(path).replaceAll("&", "&amp;").replaceAll("'", "&apos;");

export function sitemapPaths(xml) {
  return [...xml.matchAll(entry)].map(([, raw]) => locPath(raw));
}

export function applySitemapUpdate(xml, { date, updated, removed, added }) {
  if (!dates.test(date)) throw Error("Invalid sitemap date: " + date);
  const total = xml.match(/<loc>/g)?.length ?? 0;
  const present = new Set(sitemapPaths(xml));
  if (present.size !== total) throw Error("Published sitemap has unexpected entries");
  for (const path of [...updated, ...removed]) if (!present.has(path)) throw Error("Not in the published sitemap: " + path);
  for (const path of added) if (present.has(path)) throw Error("Already in the published sitemap: " + path);
  if (removed.some((path) => updated.includes(path))) throw Error("Sitemap entry is both updated and removed");
  const fresh = new Set(updated);
  const gone = new Set(removed);
  const next = xml.replace(entry, (text, raw, rest) => {
    const path = locPath(raw);
    if (gone.has(path)) return "";
    if (!fresh.has(path)) return text;
    return `  <url><loc>https://optika100.com${raw}</loc><lastmod>${date}</lastmod>${rest}</url>\n`;
  });
  const lines = added.map((path) => `  <url><loc>https://optika100.com${pathLoc(path)}</loc><lastmod>${date}</lastmod></url>\n`);
  const end = next.lastIndexOf("</urlset>");
  if (end < 0) throw Error("Published sitemap is not a URL set");
  return next.slice(0, end) + lines.join("") + next.slice(end);
}

/**
 * Что изменить в карте сайта.
 * pages — страницы карточек: адрес → id товара из HTML; products — фиды: адрес → id;
 * known — id всех товаров каталога, включая проданные (store-state.json).
 */
export function planSitemapUpdate({ paths, date, changed, pages, products, known, routes, allows, report = console.warn }) {
  const present = new Set(paths);
  const published = new Set(routes);
  const address = new Map([...products].map(([path, id]) => [id, path]));
  let removed = [];
  for (const [path, id] of pages) {
    if (!present.has(path) || products.has(path)) continue;
    const current = address.get(id);
    // Карточку перенесли в другой раздел: в карте остаётся только действующий адрес.
    if (current && current !== path && published.has(current)) removed.push(path);
    else if (!known.has(id)) removed.push(path);
  }
  if (removed.length > REMOVAL_LIMIT) {
    report(`Из карты сайта не убраны ${removed.length} адресов: больше ${REMOVAL_LIMIT} за раз. Проверьте выгрузку каталога.`);
    removed = [];
  }
  const gone = new Set(removed);
  return {
    date,
    updated: [...new Set(changed)].filter((path) => present.has(path) && !gone.has(path)).sort(),
    removed: removed.sort(),
    added: [...products.keys()].filter((path) => published.has(path) && !present.has(path) && allows(path)).sort(),
  };
}
