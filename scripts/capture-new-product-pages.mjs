#!/usr/bin/env node
// Записывает deploy/new-product-published-catalog.json: ответы публичного API для новых
// карточек, ровно те запросы, что делает загрузчик /catalog_s/$ или /catalog_n/$. Только анонимные GET.
// Запуск (с компьютера, откуда открывается optika100.com), не раньше чем за сутки до выпуска:
//   node scripts/capture-new-product-pages.mjs --parent <frontend SHA> --backend <backend SHA> <адрес> [<адрес>...]
// SHA — опубликованные сейчас: .release-sha в o100_frontend_current и sha из .o100-backend-release.json
// (их же печатает шаг «Prepare production candidate»: PARENT и O100_BACKEND_SHA).
import { writeFile } from "node:fs/promises";
import {
  apiOrigin,
  expectedResponseKeys,
  galleryRequests,
  newProductDataFile,
  productRequests,
  validateNewProductCatalog,
} from "./new-product-published-catalog.mjs";

const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  if (index < 0 || !/^[a-f0-9]{40}$/.test(args[index + 1] ?? "")) throw Error(`${name} <40-символьный SHA> обязателен`);
  return args.splice(index, 2)[1];
};
const parent = option("--parent");
const backend = option("--backend");
const paths = args.map((value) => new URL(value, apiOrigin).pathname);
if (!paths.length) throw Error("Укажите адреса карточек");

async function read(key) {
  const response = await fetch(`${apiOrigin}/api/store/${key}`, {
    headers: { accept: "application/json" },
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw Error(`API ${response.status} для ${key}`);
  return response.json();
}

const capturedAt = new Date().toISOString();
const pages = [];
for (const path of paths) {
  const requests = productRequests(path);
  const responses = {};
  responses[requests.product] = await read(requests.product);
  responses[requests.related] = await read(requests.related);
  for (const key of galleryRequests(responses[requests.related].products ?? [], requests.city)) responses[key] = await read(key);
  const keys = expectedResponseKeys(path, responses);
  const product = responses[requests.product];
  pages.push({ path, productId: product?.id, responses: Object.fromEntries(keys.map((key) => [key, responses[key]])) });
  console.log(path);
  console.log(`  ${product?.brand ?? ""} ${product?.name ?? "(товар не найден)"}`);
  console.log(`  id ${product?.id}, цена ${product?.price}, старая цена ${product?.oldPrice ?? "—"}, в наличии ${product?.inStock}`);
  if (product?.canonicalPath !== path) console.log(`  ВНИМАНИЕ: canonicalPath API = ${product?.canonicalPath}`);
}
const data = { parent, backend, capturedAt, pages };
validateNewProductCatalog(data, backend, parent);
await writeFile(newProductDataFile, JSON.stringify(data, null, 2) + "\n");
console.log(`Записано: ${newProductDataFile} (${pages.length} стр., ${capturedAt}). Действует 24 часа.`);
