#!/usr/bin/env node
// Builds one HTML page that shows each frame side by side: the source and each model's result.
// Usage:
//   node scripts/photo-pipeline-compare.mjs --source <folder> \
//     --col "OpenAI=generated/compare-openai" --col "Qwen=generated/compare-qwen" \
//     --col "Seedream=generated/compare-seedream" [--out compare.html]
// The older form --a <dir> --b <dir> [--label-a OpenAI --label-b Qwen] still works.
// Open the page in a browser, rate each row, then press "Скачать CSV".

import { existsSync } from "node:fs";
import { readdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { argv } from "node:process";

const imageExts = [".jpg", ".jpeg", ".png", ".webp"];

function parseArgs(args) {
  const options = { source: null, cols: [], a: null, b: null, labelA: "OpenAI", labelB: "Qwen", out: null };
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i];
    const value = args[i + 1];
    const take = () => {
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${key}`);
      i += 1;
      return value;
    };
    if (key === "--source") options.source = resolve(take());
    else if (key === "--col") {
      const raw = take();
      const at = raw.indexOf("=");
      if (at < 1) throw new Error(`--col must look like "Label=folder": ${raw}`);
      options.cols.push({ label: raw.slice(0, at), dir: resolve(raw.slice(at + 1)) });
    } else if (key === "--a") options.a = resolve(take());
    else if (key === "--b") options.b = resolve(take());
    else if (key === "--label-a") options.labelA = take();
    else if (key === "--label-b") options.labelB = take();
    else if (key === "--out") options.out = resolve(take());
    else throw new Error(`Unknown option: ${key}`);
  }
  if (options.a) options.cols.unshift({ label: options.labelA, dir: options.a });
  if (options.b) options.cols.splice(options.a ? 1 : 0, 0, { label: options.labelB, dir: options.b });
  if (!options.source || options.cols.length === 0) {
    throw new Error('Need --source and at least one --col "Label=folder".');
  }
  for (const col of options.cols) {
    if (!existsSync(col.dir)) throw new Error(`Folder not found for ${col.label}: ${col.dir}`);
  }
  options.out ??= resolve(dirname(options.cols[0].dir), "compare.html");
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
  const rel = (path) => relative(outDir, path).split("\\").join("/");
  const sources = (await readdir(options.source))
    .filter((name) => imageExts.includes(extname(name).toLowerCase()))
    .sort()
    .map((name) => join(options.source, name));

  const rows = [];
  for (const source of sources) {
    const slug = slugFromPath(source);
    for (const pose of ["front", "angle"]) {
      const outputs = options.cols.map((col) => findOutput(col.dir, slug, pose));
      if (outputs.some(Boolean)) rows.push({ id: `${slug}-${pose}`, source, outputs });
    }
  }
  if (rows.length === 0) throw new Error("No matching outputs found in the --col folders.");

  const labels = options.cols.map((col) => col.label);
  const title = `Сравнение: ${labels.join(", ")}`;
  const cell = (path, id, label) =>
    path
      ? `<a href="${escapeHtml(rel(path))}" target="_blank"><img src="${escapeHtml(rel(path))}"></a>` +
        `<label><input type="checkbox" data-bad="${escapeHtml(id)}" value="${escapeHtml(label)}"> не годится</label>`
      : "<em>нет файла</em>";
  const choice = (id) =>
    `<select data-id="${escapeHtml(id)}"><option value="">—</option>${labels
      .map((label) => `<option>${escapeHtml(label)}</option>`)
      .join("")}<option>Одинаково</option></select>
     <input data-note="${escapeHtml(id)}" placeholder="что не так: форма, цвет, логотип, края">`;

  const html = `<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font:14px system-ui;margin:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;vertical-align:top}
img{max-width:100%;max-height:320px;display:block}td.c{width:12%}input[data-note]{width:100%;margin-top:6px}label{display:block;margin-top:4px}</style>
<h1>${escapeHtml(title)}</h1>
<p>${rows.length} кадров. Выберите лучший вариант в каждой строке и отметьте негодные. Оценки сохраняются в браузере. <button id="csv">Скачать CSV</button></p>
<table><tr><th>Исходник</th>${labels.map((l) => `<th>${escapeHtml(l)}</th>`).join("")}<th>Лучший</th></tr>
${rows
  .map(
    (r) =>
      `<tr><td><a href="${escapeHtml(rel(r.source))}" target="_blank"><img src="${escapeHtml(rel(r.source))}"></a><div>${escapeHtml(r.id)}</div></td>${r.outputs
        .map((path, i) => `<td>${cell(path, r.id, labels[i])}</td>`)
        .join("")}<td class="c">${choice(r.id)}</td></tr>`,
  )
  .join("\n")}
</table>
<script>
const key = "photo-compare:" + location.pathname;
const saved = JSON.parse(localStorage.getItem(key) || "{}");
for (const el of document.querySelectorAll("[data-id],[data-note]")) {
  const id = el.dataset.id ? "v:" + el.dataset.id : "n:" + el.dataset.note;
  if (saved[id]) el.value = saved[id];
  el.addEventListener("input", () => { saved[id] = el.value; localStorage.setItem(key, JSON.stringify(saved)); });
}
for (const el of document.querySelectorAll("[data-bad]")) {
  const id = "b:" + el.dataset.bad + ":" + el.value;
  el.checked = saved[id] === "1";
  el.addEventListener("change", () => { saved[id] = el.checked ? "1" : ""; localStorage.setItem(key, JSON.stringify(saved)); });
}
const labels = ${JSON.stringify(labels).replace(/</g, "\\u003c")};
document.getElementById("csv").onclick = () => {
  const ids = [...document.querySelectorAll("[data-id]")].map((el) => el.dataset.id);
  const q = (s) => '"' + String(s || "").replace(/"/g, '""') + '"';
  const head = ["id", "best", ...labels.map((l) => "bad: " + l), "note"];
  const lines = ids.map((id) =>
    [id, saved["v:" + id], ...labels.map((l) => (saved["b:" + id + ":" + l] ? "да" : "")), saved["n:" + id]].map(q).join(","),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\\ufeff" + [head.map(q).join(","), ...lines].join("\\n")], { type: "text/csv" }));
  a.download = "photo-compare.csv";
  a.click();
};
</script>`;
  await writeFile(options.out, html, "utf8");
  console.log(`Wrote ${options.out} (${rows.length} rows, ${labels.length} columns)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
