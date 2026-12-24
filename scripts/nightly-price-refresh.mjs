// Ночное обновление: если в магазине изменились цены товаров, карточки линеек очковых линз
// («Цены линз») или появились новые товары, выпускаем ту же витрину ещё раз. Страницы новых товаров добавляет сборка (scripts/live-catalog-pages.mjs витрины).
// Скрипты выпуска не меняются: пустой коммит-метка даёт новый SHA, дальше штатные workflow.
// Метка проходит через pull request: прямые коммиты в release/storefront запрещены. Открывает и
// сливает его токен человека (PR_TOKEN): с токеном Actions обязательные проверки не засчитываются.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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

// Изменением цены считается только цена товара, который уже видели. Невиданные товары — added:
// у них, скорее всего, ещё нет страницы.
export function priceState(previous, products) {
  const state = { ...previous };
  let count = previous === null ? null : 0;
  const added = [];
  for (const [id, , price, oldPrice] of products) {
    const before = previous?.[id];
    if (before && (before[0] !== price || before[1] !== oldPrice)) count++;
    if (previous !== null && !before) added.push(id);
    state[id] = [price, oldPrice];
  }
  return { state, changed: count !== 0 || added.length > 0, count, added };
}

// Страница линейки очковых линз хранит всю карточку линейки: цену «от», старую цену, скидку,
// наличие и варианты. Поэтому сравнивается отпечаток карточки целиком. Невиданная линейка тоже
// считается изменением: сборка сама сверит её страницу с магазином и ничего не выпустит зря.
const LINE_KEY = "lens-line:";
// Цена «от», изменившаяся за ночь больше чем втрое, похожа на ошибку в «Ценах линз» или выгрузке.
export const LINE_PRICE_RATIO = 3;
// Если из списка пропало больше пятой части линеек, это похоже на сбой, а не на правку каталога.
export const LINE_SHARE = 0.8;

export function lensLineState(previous, lines) {
  const state = {};
  const suspicious = [];
  let count = 0;
  for (const line of lines) {
    const hash = createHash("sha256").update(JSON.stringify(line)).digest("hex").slice(0, 16);
    const before = previous?.[LINE_KEY + line.id];
    if (!before || before[2] !== hash) count++;
    if (before && !(line.fromPriceRub <= before[0] * LINE_PRICE_RATIO && line.fromPriceRub * LINE_PRICE_RATIO >= before[0]))
      suspicious.push(`${line.title}: ${before[0]} → ${line.fromPriceRub} ₽`);
    state[LINE_KEY + line.id] = [line.fromPriceRub, line.fromPriceBeforeDiscountRub ?? null, hash];
  }
  const known = Object.keys(previous ?? {}).filter((key) => key.startsWith(LINE_KEY)).length;
  if (lines.length < known * LINE_SHARE)
    suspicious.push(`в списке осталось линеек: ${lines.length} из ${known}`);
  return { state, count: previous === null ? null : count, suspicious };
}

// Невыпущенный код (в том числе после отката) ночью выходить не должен.
export function pendingCode(dir, live, ref = "HEAD") {
  try {
    execFileSync("git", ["-C", dir, "merge-base", "--is-ancestor", live, ref], {
      stdio: "ignore",
    });
    execFileSync("git", ["-C", dir, "diff", "--quiet", live, ref], { stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
}

export async function markerCommit({ git, pr, waitForChecks, pause, log, day, id }) {
  const title = `Обновление цен в поиске ${day}`;
  const branch = `prices/${day}-${id}`;
  git(
    "-c",
    "user.name=github-actions[bot]",
    "-c",
    "user.email=41898282+github-actions[bot]@users.noreply.github.com",
    "commit",
    "--allow-empty",
    "-q",
    "-m",
    title,
  );
  const head = git("rev-parse", "HEAD");
  git("push", "-q", "origin", `HEAD:refs/heads/${branch}`);
  let url;
  try {
    url = pr(
      "create",
      "--base",
      "release/storefront",
      "--head",
      branch,
      "--title",
      title,
      "--body",
      "Пустой коммит ночного обновления цен: код не меняется.",
    );
    log(url);
    await waitForChecks(branch, head);
    for (let attempt = 1; ; attempt++) {
      try {
        // [skip ci]: слияние от человека запустило бы вторую подготовку, а кандидата задача готовит сама.
        pr(
          "merge",
          url,
          "--merge",
          "--match-head-commit",
          head,
          "--delete-branch",
          "--subject",
          `${title} [skip ci]`,
        );
        break;
      } catch (error) {
        // GitHub не сразу засчитывает только что прошедшие проверки.
        if (attempt >= 5) throw error;
        await pause(attempt * 10_000);
      }
    }
  } catch (error) {
    // Не копим открытые PR и ветки после неудачной ночи.
    try {
      if (url) pr("close", url, "--delete-branch");
      else git("push", "-q", "origin", "--delete", branch);
    } catch (cleanup) {
      log("Не удалось убрать ветку " + branch + ": " + cleanup.message);
    }
    throw error;
  }
  git("fetch", "-q", "origin", "release/storefront");
  return pr("view", url, "--json", "mergeCommit", "--jq", ".mergeCommit.oid");
}

export async function nightlyRefresh(io) {
  const live = await io.liveSha();
  if (await io.pendingCode(live))
    throw Error(
      "В release/storefront есть код, который не опубликован на сайте: цены не обновляются, пока его не выпустят.",
    );
  const previous = io.readState();
  // Список линеек читается до любых действий: если он не читается или выглядит неверно,
  // ночь заканчивается ошибкой, страницы и запомненные цены остаются прежними.
  // null — витрина ещё не умеет его отдавать (код до этой доработки).
  const lensLines = (await io.fetchLensLines?.()) ?? null;
  const products = priceState(previous, await io.fetchPrices());
  const lines = lensLines ? lensLineState(previous, lensLines) : null;
  const { count: differing, added } = products;
  // Исчезнувшие линейки забываются, товары помнятся как раньше.
  const state = lines
    ? {
        ...Object.fromEntries(Object.entries(products.state).filter(([key]) => !key.startsWith(LINE_KEY))),
        ...lines.state,
      }
    : products.state;
  const changedLines = lines?.count ?? 0;
  if (!products.changed && changedLines === 0) {
    io.writeState(state);
    io.log(
      lines
        ? `Цены не изменились, новых товаров нет. Линеек очковых линз сверено: ${lensLines.length}.`
        : "Цены не изменились, новых товаров нет.",
    );
    return "unchanged";
  }
  const linesNote = lines
    ? ` Линеек очковых линз с изменениями: ${changedLines} из ${lensLines.length}.` +
      (lines.suspicious.length ? " Подозрительно: " + lines.suspicious.join("; ") + "." : "")
    : "";
  // Всё, кроме явно названных режимов, ничего не меняет.
  if (io.mode !== "publish" && io.mode !== "prepare") {
    io.log(
      differing === null
        ? "Сохранённых цен ещё нет, сравнить не с чем. В этом режиме ничего не меняется."
        : `Цены изменились у ${differing} товаров, новых товаров: ${added.length}.${linesNote} В этом режиме ничего не меняется.`,
    );
    return "report";
  }
  const sha = await io.markerCommit();
  if (await io.pendingCode(live, sha))
    throw Error("Пока шли проверки, в release/storefront попал другой код: выпуск отменён.");
  const candidate = await io.runWorkflow("prepare-production.yml", { storefront_ref: sha });
  const manifest = await io.candidateManifest(candidate);
  if (manifest.frontendSha !== sha || manifest.codeOnly?.parentSha !== live)
    throw Error(
      `Кандидат ${candidate} собран не из того кода, или пока он собирался, вышел другой выпуск.`,
    );
  const count = manifest.codeOnly.priceRefresh?.changed;
  if (!Number.isInteger(count))
    throw Error(`Цены не прочитались при подготовке кандидата ${candidate}.`);
  // Сборка читает список линеек сама. Если у неё не вышло, страницы линеек в кандидате
  // прежние: запомнить новые цены нельзя, иначе следующая ночь не увидит разницы.
  if (lines && !(manifest.codeOnly.priceRefresh.lensLines > 0))
    throw Error(`Линейки очковых линз не прочитались при подготовке кандидата ${candidate}.`);
  // Сколько страниц новых товаров добавила сборка и сколько отложила из-за своего лимита.
  const pages = manifest.codeOnly.automaticPages ?? 0;
  const left = manifest.codeOnly.automaticPagesLeft ?? 0;
  // Отложенные товары остаются «невиданными», чтобы следующая ночь выпустила остальные.
  if (left > 0) for (const id of added) delete state[id];
  if (count === 0 && pages === 0) {
    io.writeState(state);
    io.log("На страницах сайта менять нечего.");
    return "nothing-to-publish";
  }
  if (count > LIMIT)
    throw Error(
      `Изменилось карточек: ${count}, это больше ${LIMIT}. Проверьте выгрузку; кандидат ${candidate} можно опубликовать вручную.`,
    );
  if (lines?.suspicious.length)
    throw Error(
      `Линейки очковых линз выглядят неверно: ${lines.suspicious.join("; ")}. Проверьте «Цены линз»; если всё верно, кандидат ${candidate} можно опубликовать вручную.`,
    );
  const changedOnPages = manifest.codeOnly.priceRefresh.lensLinesChanged;
  const pagesNote = Number.isInteger(changedOnPages) ? `, из них линеек очковых линз: ${changedOnPages}` : "";
  if (io.mode !== "publish") {
    io.log(`Кандидат ${candidate} готов, изменившихся карточек ${count}${pagesNote}, новых ${pages}. Не опубликован.`);
    return "prepared";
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
  io.log(`Опубликовано, изменившихся карточек: ${count}${pagesNote}, новых: ${pages}.`);
  return "published";
}

function actions({ source, stateFile, mode }) {
  const run = (command, args, env = process.env) =>
    execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      env,
    }).trim();
  const git = (...args) => run("git", ["-C", source, ...args]);
  const gh = (...args) => run("gh", [...args, "--repo", REPO]);
  const log = (text) => {
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
  };
  // Всё про pull request делается от имени владельца токена.
  const pr = (...args) => {
    if (!process.env.PR_TOKEN) throw Error("Не задан секрет PRICE_REFRESH_TOKEN.");
    const env = { ...process.env, GH_TOKEN: process.env.PR_TOKEN };
    return run("gh", ["pr", ...args, "--repo", REPO], env);
  };
  const startWorkflow = (name, inputs = {}) =>
    gh(
      "workflow",
      "run",
      name,
      "--ref",
      "main",
      ...Object.entries(inputs).flatMap(([key, value]) => ["-f", `${key}=${value}`]),
    );

  const watch = (id) =>
    execFileSync("gh", ["run", "watch", id, "--repo", REPO, "--exit-status", "--interval", "30"], {
      stdio: ["ignore", "ignore", "inherit"],
    });

  async function runWorkflow(name, inputs) {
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
    watch(id);
    return id;
  }

  async function waitForChecks(branch, head) {
    for (let attempt = 1; ; attempt++) {
      const id = gh(
        "run",
        "list",
        "--workflow",
        "quality.yml",
        "--branch",
        branch,
        "--commit",
        head,
        "--event",
        "pull_request",
        "--json",
        "databaseId",
        "--jq",
        ".[0].databaseId // empty",
      );
      if (id) return watch(id);
      if (attempt >= 24) throw Error("Проверки для метки не запустились.");
      await delay(5000);
    }
  }

  return {
    mode,
    log,
    startWorkflow,
    runWorkflow,
    markerCommit: () =>
      markerCommit({
        git,
        pr,
        waitForChecks,
        pause: delay,
        log,
        day: new Date().toISOString().slice(0, 10),
        id: process.env.GITHUB_RUN_ID || String(Date.now()),
      }),
    pendingCode: (live, ref) => pendingCode(source, live, ref),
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
    // Тот же проверенный список, который сборка вписывает в страницы линеек.
    async fetchLensLines() {
      const module = pathToFileURL(path.resolve(source, "scripts/price-refresh.mjs"));
      const { fetchLensLines } = await import(module);
      return fetchLensLines ? fetchLensLines(ORIGIN) : null;
    },
    readState: () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : null),
    writeState(state) {
      mkdirSync(path.dirname(stateFile), { recursive: true });
      writeFileSync(stateFile, JSON.stringify(state));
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
    mode: process.env.MODE,
  });
  try {
    await nightlyRefresh(io);
  } catch (error) {
    io.log("Цены не обновлены. " + error.message);
    console.log("::error::" + error.message.replaceAll("\n", " "));
    process.exitCode = 1;
  }
}
