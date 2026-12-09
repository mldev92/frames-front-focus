import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

// Замечание аудита № 31: мелкий серый текст плохо читается, решение дизайнера — чёрный шрифт.
// Серый остаётся только там, где он означает «пусто» или «недоступно» (токен inactive).

const read = (file) => readFileSync(file, "utf8");
const BLACK = "oklch(0.18 0.01 250)";

test("второстепенный текст в светлой теме того же цвета, что и основной", () => {
  for (const file of [
    "src/styles.css",
    "src/content/stellest-katalog-s-linzami.css",
    "src/content/pokrytiya-linz-dlya-ochkov.css",
  ]) {
    const declared = read(file).match(/--muted-foreground:\s*([^;]+);/)?.[1].trim();
    assert.equal(declared, BLACK, file);
  }
});

// Прототип и никуда не подключённые компоненты посетителю не показываются.
const NOT_SHOWN = ["main-v2.tsx", "BrandPromiseBand.tsx", "PromoBanner.tsx", "SalonMap.tsx"];

const sources = readdirSync("src", { recursive: true })
  .map((file) => path.join("src", file))
  .filter((file) => file.endsWith(".tsx") && !NOT_SHOWN.includes(path.basename(file)));

test("текст не приглушается прозрачностью", () => {
  // Прозрачность 30% остаётся у недоступных дат и значков.
  const faded = /text-(foreground|white|primary-foreground|cream|background)\/[4-9]\d/g;
  const found = sources.flatMap((file) => (read(file).match(faded) ?? []).map((hit) => `${file}: ${hit}`));
  assert.deepEqual(found, []);
});

test("подсказки в полях и недоступные состояния остаются серыми", () => {
  const found = sources.filter((file) => /(placeholder|disabled):text-muted-foreground/.test(read(file)));
  assert.deepEqual(found, []);
  assert.match(read("src/styles.css"), /::placeholder\s*\{\s*color:\s*var\(--inactive\)/);
});

test("на тёмных блоках статей текст белый, а не полупрозрачный", () => {
  for (const file of [
    "src/content/stellest-katalog-s-linzami.css",
    "src/content/pokrytiya-linz-dlya-ochkov.css",
  ]) {
    assert.doesNotMatch(read(file), /(?<![-\w])color:\s*(rgba\(255,\s*255,\s*255|oklch\(0\.82 0 0\))/, file);
  }
});
