import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const src = new URL("../../src/", import.meta.url);
// Источники фото товара: карточка, строка корзины, строка заказа, вариант цвета.
const PRODUCT_PHOTO = /src=\{(?:product\.images\[0\]|primaryImage|hoverImage|currentImage|l\.image|line\.image|item\.img|option\.image)\b/;

test("фото товара показывается целиком, без обрезки", async () => {
  const files = (await readdir(src, { recursive: true })).filter((file) => file.endsWith(".tsx"));
  let checked = 0;
  for (const file of files) {
    const source = await readFile(new URL(file.replaceAll("\\", "/"), src), "utf8");
    for (const [tag] of source.matchAll(/<img\b[\s\S]*?\/>/g)) {
      if (!PRODUCT_PHOTO.test(tag)) continue;
      checked += 1;
      assert.doesNotMatch(tag, /object-cover|objectFit: "cover"/, `${file}: фото товара обрезается`);
    }
  }
  assert.ok(checked >= 10, `найдено только ${checked} фото товара`);
});

test("Stellest: строка сетки не растёт выше рамки фото", async () => {
  const css = await readFile(new URL("content/stellest-katalog-s-linzami.css", src), "utf8");
  const rule = css.match(/\.prod-photo \{[^}]*\}/)?.[0] ?? "";
  assert.match(rule, /grid-template-rows: minmax\(0, 1fr\)/);
});

test("«Специальные предложения»: семейное фото не обрезает людей", async () => {
  const source = await readFile(new URL("routes/index.tsx", src), "utf8");
  const block = source.slice(source.indexOf("function MainV2PromoBlock"));
  const photo = block.match(/<img\b[^>]*main_banner_v2[\s\S]*?\/>/)?.[0] ?? "";
  // Растянутая на высоту колонки рамка оставляла от широкого фото узкую полосу.
  assert.doesNotMatch(block, /lg:grid-rows-\[1fr_auto\]/, "рамка фото тянется на высоту списка акций");
  assert.match(block, /lg:aspect-\[5\/4\]/, "у рамки фото нет своих пропорций");
  // Увеличение срезало руку отца справа и всех по пояс.
  assert.doesNotMatch(photo, /scale-\[/, "фото увеличено");
  assert.match(photo, /object-cover object-\[100%_30%\]/, "фото прижато не к семье");
});
