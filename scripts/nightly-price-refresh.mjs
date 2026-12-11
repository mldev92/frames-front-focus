// Ночное обновление цен: если цены в магазине изменились, выпускаем ту же витрину ещё раз.
// Скрипты выпуска не меняются: пустой коммит-метка даёт новый SHA, дальше штатные workflow.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = "mldev92/frames-front-focus";
const ORIGIN = "https://optika100.com";
// Столько изменившихся карточек за ночь больше похоже на ошибку выгрузки, чем на переоценку.
export const LIMIT = 200;

// Сравниваем только товары, цену которых уже видели: страниц новых товаров в выпуске нет.
export function priceState(previous, products) {
  const state = { ...previous };
  let changed = previous === null;
  for (const [id, , price, oldPrice] of products) {
    const before = previous?.[id];
    if (before && (before[0] !== price || before[1] !== oldPrice)) changed = true;
    state[id] = [price, oldPrice];
  }
  return { state, changed };
}

// Невыпущенный код (в том числе после отката) ночью выходить не должен.
export function pendingCode(dir, live) {
  try {
    execFileSync("git", ["-C", dir, "merge-base", "--is-ancestor", live, "HEAD"], {
      stdio: "ignore",
    });
    execFileSync("git", ["-C", dir, "diff", "--quiet", live, "HEAD"], { stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
}

export async function nightlyRefresh(io) {
  const live = await io.liveSha();
  if (await io.pendingCode(live))
    throw Error(
      "В release/storefront есть код, который не опубликован на сайте: цены не обновляются, пока его не выпустят.",
    );
  const { state, changed } = priceState(io.readState(), await io.fetchPrices());
  if (!changed) {
    io.writeState(state);
    io.log("Цены не изменились.");
    return "unchanged";
  }
  const sha = await io.markerCommit();
  const candidate = await io.runWorkflow("prepare-production.yml", { storefront_ref: sha });
  const manifest = await io.candidateManifest(candidate);
  if (manifest.frontendSha !== sha || manifest.codeOnly?.parentSha !== live)
    throw Error(
      `Кандидат ${candidate} собран не из того кода, или пока он собирался, вышел другой выпуск.`,
    );
  const count = manifest.codeOnly.priceRefresh?.changed;
  if (!Number.isInteger(count))
    throw Error(`Цены не прочитались при подготовке кандидата ${candidate}.`);
  if (count === 0) {
    io.writeState(state);
    io.log("На страницах сайта менять нечего.");
    return "nothing-to-publish";
  }
  if (count > LIMIT)
    throw Error(
      `Изменилось карточек: ${count}, это больше ${LIMIT}. Проверьте выгрузку; кандидат ${candidate} можно опубликовать вручную.`,
    );
  if (!io.publish) {
    io.log(
      `Пробный запуск: кандидат ${candidate}, изменившихся карточек ${count}. Не опубликован.`,
    );
    return "trial";
  }
  await io.runWorkflow("deploy-production.yml", {
    candidate_run_id: candidate,
    expected_sha: sha,
  });
  if ((await io.liveSha()) !== sha)
    throw Error("Публикация завершилась, но на сайте другая версия. Проверьте сайт.");
  io.writeState(state);
  // Запуск от токена Actions может не вызвать уборку сам, а без неё кончится место на хостинге.
  io.startWorkflow("retain-production.yml");
  io.log(`Опубликовано, изменившихся карточек: ${count}.`);
  return "published";
}

function actions({ source, stateFile, publish }) {
  const run = (command, args) =>
    execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  const git = (...args) => run("git", ["-C", source, ...args]);
  const gh = (...args) => run("gh", [...args, "--repo", REPO]);
  const startWorkflow = (name, inputs = {}) =>
    gh(
      "workflow",
      "run",
      name,
      "--ref",
      "main",
      ...Object.entries(inputs).flatMap(([key, value]) => ["-f", `${key}=${value}`]),
    );
  const log = (text) => {
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
  };
  return {
    publish,
    log,
    startWorkflow,
    pendingCode: (live) => pendingCode(source, live),
    async liveSha() {
      const response = await fetch(`${ORIGIN}/release-manifest.json?t=${Date.now()}`, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw Error("Не читается манифест сайта: HTTP " + response.status);
      return (await response.json()).frontendSha;
    },
    async fetchPrices() {
      const module = pathToFileURL(path.resolve(source, "scripts/price-refresh.mjs"));
      const { fetchLivePrices } = await import(module);
      return (await fetchLivePrices(ORIGIN)).products;
    },
    readState: () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : null),
    writeState(state) {
      mkdirSync(path.dirname(stateFile), { recursive: true });
      writeFileSync(stateFile, JSON.stringify(state));
    },
    markerCommit() {
      git(
        "-c",
        "user.name=github-actions[bot]",
        "-c",
        "user.email=41898282+github-actions[bot]@users.noreply.github.com",
        "commit",
        "--allow-empty",
        "-q",
        "-m",
        `Обновление цен в поиске ${new Date().toISOString().slice(0, 10)}`,
      );
      git("push", "-q", "origin", "HEAD:release/storefront");
      return git("rev-parse", "HEAD");
    },
    async runWorkflow(name, inputs) {
      const url = startWorkflow(name, inputs);
      const id = url.match(/\/actions\/runs\/(\d+)\b/)?.[1];
      if (!id) throw Error("Не удалось определить запуск " + name + ": " + url);
      log(`${name}: ${url}`);
      // Сразу после запуска Actions иногда ещё не видит выданный ID.
      for (let attempt = 1; ; attempt++) {
        try {
          gh("run", "view", id, "--json", "status");
          break;
        } catch (error) {
          if (attempt >= 5) throw error;
          await delay(attempt * 2000);
        }
      }
      execFileSync(
        "gh",
        ["run", "watch", id, "--repo", REPO, "--exit-status", "--interval", "30"],
        { stdio: ["ignore", "ignore", "inherit"] },
      );
      return id;
    },
    candidateManifest(id) {
      const dir = mkdtempSync(path.join(tmpdir(), "o100-candidate-"));
      gh("run", "download", id, "--pattern", "production-candidate-manifest-*", "--dir", dir);
      const file = readdirSync(dir, { recursive: true }).find(
        (name) => path.basename(name) === "release-manifest.json",
      );
      if (!file) throw Error("В запуске " + id + " нет манифеста кандидата.");
      return JSON.parse(readFileSync(path.join(dir, file), "utf8"));
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const io = actions({
    source: process.env.SOURCE_DIR || "source",
    stateFile: process.env.STATE_FILE || "state/published-prices.json",
    publish: process.env.PUBLISH === "true",
  });
  try {
    await nightlyRefresh(io);
  } catch (error) {
    io.log("Цены не обновлены. " + error.message);
    console.log("::error::" + error.message.replaceAll("\n", " "));
    process.exitCode = 1;
  }
}
