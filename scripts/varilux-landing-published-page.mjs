import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { VARILUX_ARTICLE_SLUG, VARILUX_LINE_KEYS, VARILUX_PATH, variluxArticle, variluxLines } from "../src/lib/varilux-landing.ts";
import { publishedLensLine } from "./lens-variant-published-pages.mjs";
import { publishedMatches } from "./published-page.mjs";

// Посадочная «Прогрессивные линзы Varilux» (дизайнер, 30.12.2026) заменила старую статью по тому же
// адресу. Её загрузчик читает карточки пяти линеек, а офлайн-сборка берёт данные из опубликованной
// страницы, где карточек ещё нет. При первой публикации они берутся из опубликованных страниц
// линеек; затем данные уже лежат в самой странице, и этот шаг ничего не меняет.
const linePage = /^catalog_s\/linzy_dlya_ochkov\/lineyka\/varilux-[a-z0-9-]+\/index\.html$/;

/** Карточки пяти линеек из опубликованных страниц, проверенных по манифесту. */
export function publishedVariluxLines(parent, manifest) {
  const cards = Object.keys(manifest.files)
    .filter((file) => linePage.test(file))
    .map((file) => {
      const bytes = readFileSync(path.join(parent, file));
      if (createHash("sha256").update(bytes).digest("hex") !== manifest.files[file])
        throw Error("Published page changed: " + file);
      return publishedLensLine(publishedMatches(bytes.toString("utf8")));
    });
  const lines = variluxLines(cards);
  if (lines.length !== VARILUX_LINE_KEYS.length)
    throw Error("Published Varilux line pages are incomplete: " + lines.map((line) => line.title).join(", "));
  return lines;
}

/** Старая статья без карточек получает данные новой страницы; цены затем обновляет refreshPrices. */
export function needsVariluxLines(matches, route) {
  if (route !== VARILUX_PATH) return false;
  const data = matches.at(-1)?.data;
  if (data?.article?.slug !== VARILUX_ARTICLE_SLUG) throw Error("Published Varilux article is missing");
  return data.lines === undefined;
}

export function amendVariluxMatches(matches, route, readLines) {
  if (!needsVariluxLines(matches, route)) return matches;
  const leaf = matches.at(-1);
  const data = { article: variluxArticle(leaf.data.article), lines: structuredClone(readLines()), city: "spb" };
  return [...matches.slice(0, -1), { ...leaf, data }];
}
