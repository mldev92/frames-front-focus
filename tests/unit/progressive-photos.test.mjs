import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const folder = new URL("public/images/progressive/", root);

test("фото страницы прогрессивных линз: файлы есть, лёгкие и с указанным источником", async () => {
  const source = await readFile(new URL("src/components/ProgressiveCatalogContent.tsx", root), "utf8");
  const used = [...source.matchAll(/(?:photo: |<GuidePhoto\s+name=)"([a-z-]+)"/g)].map(([, name]) => `${name}.webp`).sort();
  const files = (await readdir(folder)).filter((file) => file.endsWith(".webp")).sort();
  assert.equal(used.length, 10);
  assert.deepEqual(used, files);
  const sources = await readFile(new URL("SOURCES.md", folder), "utf8");
  for (const file of files) {
    assert.ok((await stat(new URL(file, folder))).size < 80_000, `${file} тяжелее 80 КБ`);
    assert.ok(sources.includes("`" + file + "`"), `${file}: нет источника`);
  }
});
