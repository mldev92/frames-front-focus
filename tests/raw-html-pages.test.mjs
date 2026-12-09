import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// React 19 заново записывает innerHTML, если при перерисовке передан новый объект { __html }.
// Эти страницы вешают на вставленную разметку наблюдатели и обработчики, поэтому объект должен быть постоянным.
for (const path of [
  "../src/routes/stellest-katalog-s-linzami.tsx",
  "../src/components/pages/LensCoatingsArticlePage.tsx",
]) {
  test(`injected HTML is not rewritten on re-render: ${path.split("/").at(-1)}`, async () => {
    const source = await read(path);
    assert.match(source, /dangerouslySetInnerHTML=\{[A-Z_]+\}/);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML=\{\{/);
  });
}
