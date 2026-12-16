#!/usr/bin/env node
// Builds one HTML page that shows each frame side by side: source, OpenAI, Qwen.
// Usage:
//   node scripts/photo-pipeline-compare.mjs --source <folder> --a <openai-out> --b <qwen-out> [--out compare.html]
// Open the page in a browser, rate each row, then press "Скачать CSV".

import { existsSync } from "node:fs";
import { readdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { argv } from "node:process";

const imageExts = [".jpg", ".jpeg", ".png", ".webp"];

function parseArgs(args) {
  const options = { source: null, a: null, b: null, labelA: "OpenAI", labelB: "Qwen", out: null };
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i];
    const value = args[i + 1];
    const take = () => {
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${key}`);
      i += 1;
      return value;
    };
    if (key === "--source") options.source = resolve(take());
    else if (key === "--a") options.a = resolve(take());
    else if (key === "--b") options.b = resolve(take());
    else if (key === "--label-a") options.labelA = take();
    else if (key === "--label-b") options.labelB = take();
    else if (key === "--out") options.out = resolve(take());
    else throw new Error(`Unknown option: ${key}`);
  }
  if (!options.source || !options.a || !options.b) {
    throw new Error("Need --source, --a and --b folders.");
  }
  options.out ??= resolve(dirname(options.b), "compare.html");
  return options;
}

// Same slug rule as frame-photo-pipeline.mjs.
function slugFromPath(filePath) {
  return (
    basename(filePath, extname(filePath))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "frame"
  );
}

function findOutput(folder, slug, pose) {
  for (const ext of [".jpg", ".png", ".webp"]) {
    const candidate = join(folder, `${slug}-${pose}${ext}`);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

async function main() {
  const options = parseArgs(argv.slice(2));
  const outDir = dirname(options.out);
  const rel = (path) => (path ? relative(outDir, path).split("\\").join("/") : null);
  const sources = (await readdir(options.source))
    .filter((name) => imageExts.includes(extname(name).toLowerCase()))
    .sort()
    .map((name) => join(options.source, name));

  const rows = [];
  for (const source of sources) {
    const slug = slugFromPath(source);
    for (const pose of ["front", "angle"]) {
      const a = findOutput(options.a, slug, pose);
      const b = findOutput(options.b, slug, pose);
      if (a || b) rows.push({ id: `${slug}-${pose}`, source, pose, a, b });
    }
  }
  if (rows.length === 0) throw new Error("No matching outputs found in --a or --b.");

  const cell = (path) =>
    path ? `<a href="${escapeHtml(rel(path))}" target="_blank"><img src="${escapeHtml(rel(path))}"></a>` : "<em>нет файла</em>";
  const choice = (id) =>
    `<select data-id="${escapeHtml(id)}"><option value="">—</option><option>${escapeHtml(options.labelA)} лучше</option><option>Одинаково</option><option>${escapeHtml(options.labelB)} лучше</option><option>${escapeHtml(options.labelB)} не годится</option></select>
     <input data-note="${escapeHtml(id)}" placeholder="что не так: форма, цвет, логотип, края">`;

  const html = `<!doctype html><meta charset="utf-8"><title>Сравнение: ${escapeHtml(options.labelA)} и ${escapeHtml(options.labelB)}</title>
<style>body{font:14px system-ui;margin:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;vertical-align:top}
img{max-width:100%;max-height:320px;display:block}td{width:30%}td.c{width:10%}input{width:100%;margin-top:6px}</style>
<h1>Сравнение: ${escapeHtml(options.labelA)} и ${escapeHtml(options.labelB)}</h1>
<p>${rows.length} кадров. Оценки сохраняются в браузере. <button id="csv">Скачать CSV</button></p>
<table><tr><th>Исходник</th><th>${escapeHtml(options.labelA)}</th><th>${escapeHtml(options.labelB)}</th><th>Оценка</th></tr>
${rows.map((r) => `<tr><td>${cell(r.source)}<div>${escapeHtml(r.id)}</div></td><td>${cell(r.a)}</td><td>${cell(r.b)}</td><td class="c">${choice(r.id)}</td></tr>`).join("\n")}
</table>
<script>
const key = "photo-compare:" + location.pathname;
const saved = JSON.parse(localStorage.getItem(key) || "{}");
for (const el of document.querySelectorAll("[data-id],[data-note]")) {
  const id = el.dataset.id ? "v:" + el.dataset.id : "n:" + el.dataset.note;
  if (saved[id]) el.value = saved[id];
  el.addEventListener("input", () => { saved[id] = el.value; localStorage.setItem(key, JSON.stringify(saved)); });
}
document.getElementById("csv").onclick = () => {
  const ids = [...document.querySelectorAll("[data-id]")].map((el) => el.dataset.id);
  const q = (s) => '"' + String(s || "").replace(/"/g, '""') + '"';
  const csv = "id,verdict,note\\n" + ids.map((id) => [id, saved["v:" + id], saved["n:" + id]].map(q).join(",")).join("\\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\\ufeff" + csv], { type: "text/csv" }));
  a.download = "photo-compare.csv";
  a.click();
};
</script>`;
  await writeFile(options.out, html, "utf8");
  console.log(`Wrote ${options.out} (${rows.length} rows)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
