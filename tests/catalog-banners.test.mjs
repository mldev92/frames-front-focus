import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// Аудит № 37: «Скрыть баннеры с другими категориями» — во всех каталогах.
test("catalog grids carry no banners leading to another category", async () => {
  const banners = await read("../src/data/catalog-banners.ts");

  assert.doesNotMatch(banners, /variant: "category"/);
  assert.doesNotMatch(banners, /href: "\/catalog_[sn]\//);
  for (const id of ["diag", "guide", "promo"]) assert.match(banners, new RegExp(`id: "${id}"`));
});

// Размер заголовка задаёт ширина карточки, а не окна: иначе в узкой карточке слово рвётся.
test("catalog banner title is sized by the card, not by the viewport", async () => {
  const banner = await read("../src/components/CatalogBanner.tsx");
  const title = banner.match(/<span className="([^"]*)">\s*\{banner\.title\}/)?.[1] ?? "";

  assert.match(banner, /\[container-type:inline-size\]/);
  assert.match(title, /text-\[clamp\(21px,10cqi,28px\)\]/);
  // При 4 колонках карточка около 136 px: отступы тоже считаются от неё.
  assert.match(banner, /flex-col items-start p-\[clamp\(12px,8cqi,24px\)\]/);
  assert.doesNotMatch(title, /(sm|md|lg):text-\[|overflow-wrap:anywhere/);
});
