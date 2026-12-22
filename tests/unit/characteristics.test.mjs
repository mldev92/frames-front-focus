import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { isImageLinksOnly } from "../../src/lib/characteristics.ts";

test("ссылки на фото не считаются характеристикой", () => {
  assert.ok(isImageLinksOnly("https://optika100.com/upload/iblock/0c4/a.jpg, https://optika100.com/upload/iblock/0d8/b.JPEG"));
  assert.ok(isImageLinksOnly("/upload/iblock/0c4/a.webp"));
});

test("обычные значения остаются", () => {
  for (const value of ["Асферический", "14", "3 месяца", "8,4, 8,8", "", null, "https://optika100.com/", "Фото a.jpg"]) {
    assert.equal(isImageLinksOnly(value), false, String(value));
  }
});

test("блок характеристик применяет проверку", async () => {
  const source = await readFile(new URL("../../src/components/ProductInfoSections.tsx", import.meta.url), "utf8");
  assert.match(source, /!isImageLinksOnly\(spec\.value\)/);
});
