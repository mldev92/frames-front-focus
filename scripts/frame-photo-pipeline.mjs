#!/usr/bin/env node

import { File } from "node:buffer";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { argv, cwd, env } from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..");
const defaultReferenceDir = join(scriptDir, "photo-pipeline", "references");
const defaultTargets = {
  front: join(defaultReferenceDir, "target-front.jpg"),
  angle: join(defaultReferenceDir, "target-angle.jpg"),
};

const supportedImageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const restorationPrompt = [
  "Quality restoration mode: the source product image may be low-resolution, blurry, compressed, or poorly lit.",
  "Reconstruct a clean high-resolution catalog photo with crisp product edges, clearer lens contours, cleaner rim lines, reduced compression artifacts, smoother background, and balanced exposure.",
  "Restore visible materials faithfully: keep metal/plastic colors, lens tint or lens transparency, lens reflectivity, reflections, nose pads, hinges, and temple tips consistent with Image 1.",
  "Do not invent new decorations, logos, readable markings, model numbers, colors, or parts that are not supported by Image 1. If small text is blurry or unreadable, leave it absent or softly indistinct rather than hallucinating text.",
  "The result should look like a professionally retouched product photo of the same frame, not a different model.",
].join("\n");

const poseSpecs = {
  front: {
    targetOption: "targetFront",
    prompt: [
      "Create a standardized ecommerce catalog product photo of the eyeglass frame from Image 1.",
      "Image 1 is the only source of product identity: preserve its frame shape, lens shape, bridge, rim thickness, colors, material finish, hinge style, temple colors, visible markings, proportions, and overall character.",
      "Preserve lens material exactly as product identity. If Image 1 has tinted, sun-protection, mirrored, gradient, smoky, brown, gray, green, blue, yellow, polarized-looking, or colored lenses, keep that lens tint, opacity, darkness, reflectivity, and gradient in the output.",
      "Do not automatically make lenses transparent or clear. Use clear transparent lenses only when Image 1 clearly has clear optical demo lenses.",
      "Image 2 is only a pose and composition reference. Match its straight-on front view, centered composition, camera height, white background, and catalog framing.",
      "Mandatory front-view pose: the glasses are open, but the side temples must sit behind the front frame like Image 2 and must be mostly hidden from the lens openings. This is a clean frontal catalog view, not an x-ray view through the lenses.",
      "The lens openings must look empty and clean. Do not draw any temple arms, side arms, spring hinges, horizontal bars, diagonal bars, curved arms, or temple tips inside either lens opening.",
      "If the open temples would be visible through transparent lenses, hide or occlude them behind the front rim/top outer frame instead. It is better to show only small rear temple hints above/behind the top outer corners than to place arms across the lenses.",
      "Preserve physical part ownership: colored caps, round disks, buttons, rubber sleeves, decorative pads, logos, or markings located on temple tips or earpieces in Image 1 must remain attached to the far ends of the temples after the pose change. If the temple tips are hidden in this front view, those attached caps/details must be hidden too.",
      "Do not transplant temple-tip caps/details onto the front rim, lens corners, hinges, bridge, or any area beside the lenses. Do not duplicate them as loose circular ornaments near the frame.",
      "Never output folded, closed, collapsed, crossed, stacked, or temple arms visible through the lenses. Do not preserve a folded source pose; convert it into the clean open front catalog pose from Image 2.",
      "Do not copy the product, brand, color, lens shape, text, or decorative details from Image 2.",
      "If Image 1 shows folded or hidden temples, reconstruct them naturally from the visible hinges and temple design while keeping the result plausible for the same frame. If a tiny marking is not legible, omit it instead of inventing text.",
      "Final quality check before output: both lens openings must remain clean and unobstructed; no side-arm geometry may appear inside the lenses; no temple-tip cap or earpiece detail may appear on the front rim or beside the lenses.",
      "The entire eyeglass frame must be fully visible inside the image. Do not crop, cut off, or let any part touch the image edge, including outer rims, hinges, temples, and temple tips.",
      "Leave clear white safety margin around the full product: at least 8% of image width on the left and right, and at least 6% of image height above and below.",
      "If the frame is wide, make it smaller within the canvas rather than cropping it.",
      "Use a clean pure-white studio background, even product lighting, sharp focus, no hands, no props, no watermark, no added labels, no text overlays, and no heavy shadow.",
      "Output exactly one finished catalog image.",
    ].join("\n"),
  },
  angle: {
    targetOption: "targetAngle",
    prompt: [
      "Create a standardized ecommerce catalog product photo of the eyeglass frame from Image 1.",
      "Image 1 is the only source of product identity: preserve its frame shape, lens shape, bridge, rim thickness, colors, material finish, hinge style, temple colors, visible markings, proportions, and overall character.",
      "Preserve lens material exactly as product identity. If Image 1 has tinted, sun-protection, mirrored, gradient, smoky, brown, gray, green, blue, yellow, polarized-looking, or colored lenses, keep that lens tint, opacity, darkness, reflectivity, and gradient in the output.",
      "Do not automatically make lenses transparent or clear. Use clear transparent lenses only when Image 1 clearly has clear optical demo lenses.",
      "Image 2 is only a pose and composition reference. Match its three-quarter angled product view, opened temples, camera perspective, white background, and wide catalog composition.",
      "Mandatory pose requirement: the final eyeglass frame must be fully open and ready to wear. Both temples must be unfolded from the hinges: the near temple should extend outward/backward in the three-quarter view, and the far temple should also be open and visible where the reference pose shows it.",
      "The temples must not run across, cover, or fill the lens openings. They should attach at the outer hinges and extend backward in perspective, separate from the clear lens areas.",
      "Preserve physical part ownership: colored caps, round disks, buttons, rubber sleeves, decorative pads, logos, or markings located on temple tips or earpieces in Image 1 must remain attached to the far ends of the temples after the pose change.",
      "Do not transplant temple-tip caps/details onto the front rim, lens corners, hinges, bridge, or any area beside the lenses. Do not duplicate them as loose circular ornaments near the frame.",
      "Never output folded, closed, collapsed, crossed, stacked, or partially hidden temples. Never place temple arms inside the lenses. Do not preserve a folded source pose; convert it into the open catalog pose from Image 2.",
      "Do not copy the product, brand, color, lens shape, text, or decorative details from Image 2.",
      "If Image 1 shows folded or hidden temples, reconstruct them naturally from the visible hinges and temple design while keeping the result plausible for the same frame. If a tiny marking is not legible, omit it instead of inventing text.",
      "Final quality check before output: both lens openings must remain clean and unobstructed, both open temples must be visibly attached to the hinges behind/outside the front frame, and all temple-tip caps/details must stay on temple tips only.",
      "The entire eyeglass frame must be fully visible inside the image. Do not crop, cut off, or let any part touch the image edge, including outer rims, hinges, temples, and temple tips.",
      "Leave clear white safety margin around the full product: at least 8% of image width on the left and right, and at least 6% of image height above and below.",
      "If the frame is wide, make it smaller within the canvas rather than cropping it.",
      "Use a clean pure-white studio background, even product lighting, sharp focus, no hands, no props, no watermark, no added labels, no text overlays, and no heavy shadow.",
      "Output exactly one finished catalog image.",
    ].join("\n"),
  },
};

function printHelp() {
  console.log(`
Usage:
  node scripts/frame-photo-pipeline.mjs --product <file-or-folder> [options]

Examples:
  node scripts/frame-photo-pipeline.mjs --product "C:\\Users\\stavo\\Downloads\\photo_pipeline_examp_1.jpg" --dry-run
  node scripts/frame-photo-pipeline.mjs --product "C:\\photos\\raw" --out-dir generated/frame-photo-pipeline --force
  node scripts/frame-photo-pipeline.mjs --product "C:\\photos\\soft.jpg" --restore-quality --size 2048x1024 --force

Options:
  --product <path>       Product image file, or a folder of jpg/png/webp files.
  --out-dir <path>       Output folder. Default: generated/frame-photo-pipeline
  --target-front <path>  Front pose reference. Default: scripts/photo-pipeline/references/target-front.jpg
  --target-angle <path>  Angled pose reference. Default: scripts/photo-pipeline/references/target-angle.jpg
  --only <pose>          Process only "front" or "angle". Default: both.
  --provider <name>      openai (default), openrouter, or server (self-hosted Qwen server).
  --model <model>        Image model. Default: gpt-image-2; with --provider openrouter: bytedance-seed/seedream-5-0-pro
                         (also bytedance-seed/seedream-5-0-lite, qwen/qwen-image-3).
  --size <size>          Output size. Default: 1536x768
  --quality <quality>    low, medium, high, or auto. Default: high
  --format <format>      jpeg, png, or webp. Default: jpeg
  --input-fidelity <v>   high, low, or auto. Default: auto
  --restore-quality      Add prompt instructions for blurry/compressed/low-quality source photos.
  --retries <count>      Retry count for 429/5xx/API gateway failures. Default: 3
  --extra <text>         Extra instruction appended to both prompts.
  --force                Overwrite existing output files.
  --dry-run              Write prompt/manifest files only; do not call the API.
  --api-key-env <name>   Environment variable containing the API key. Default: OPENAI_API_KEY
  --base-url <url>       Image API base URL. Default: PHOTO_PIPELINE_BASE_URL or https://api.openai.com/v1
                         Point it at the self-hosted Qwen server (scripts/photo-pipeline/qwen-server)
                         to run without OpenAI, e.g. http://gpu-host:8000/v1
  --seed <number>        Fixed seed for the Qwen server and OpenRouter (OpenAI ignores it).
  --resolution <tier>    OpenRouter only: 1K, 2K or 4K. Default: 2K (Qwen: 1K/2K, Seedream: 2K/4K).
  --aspect-ratio <r>     OpenRouter only, e.g. 2:1. Default: taken from --size.
  --help                 Show this help.

Environment:
  Set OPENAI_API_KEY before live runs. The script also reads .env.local and .env from this repo if present.
  With any other --base-url the script reads PHOTO_PIPELINE_TOKEN instead (the Qwen server's
  QWEN_SERVER_TOKEN), so the OpenAI key is never sent to a self-hosted server.
  With --provider openrouter the script reads OPENROUTER_API_KEY. OpenRouter returns its own
  size for the tier (about 2048 px wide at 2K), not exactly --size.
  OpenRouter's terms forbid using a model from a country its provider blocks (OpenAI and Google
  block Russia), so the script refuses openai/ and google/ models there unless you pass
  --allow-restricted-model.
`);
}

function parseArgs(args) {
  const options = {
    product: null,
    outDir: resolve(cwd(), "generated", "frame-photo-pipeline"),
    targetFront: defaultTargets.front,
    targetAngle: defaultTargets.angle,
    only: null,
    model: "gpt-image-2",
    size: "1536x768",
    quality: "high",
    format: "jpeg",
    inputFidelity: "auto",
    restoreQuality: false,
    retries: 3,
    extra: "",
    force: false,
    dryRun: false,
    apiKeyEnv: "OPENAI_API_KEY",
    baseUrl: null,
    seed: null,
    provider: null,
    resolution: "2K",
    aspectRatio: null,
    modelExplicit: false,
    allowRestrictedModel: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const readValue = () => {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`Missing value for ${arg}`);
      }
      index += 1;
      return value;
    };

    switch (arg) {
      case "--product":
        options.product = readValue();
        break;
      case "--out-dir":
        options.outDir = resolve(readValue());
        break;
      case "--target-front":
        options.targetFront = resolve(readValue());
        break;
      case "--target-angle":
        options.targetAngle = resolve(readValue());
        break;
      case "--only":
        options.only = readValue();
        break;
      case "--model":
        options.model = readValue();
        options.modelExplicit = true;
        break;
      case "--provider":
        options.provider = readValue();
        break;
      case "--resolution":
        options.resolution = readValue();
        break;
      case "--aspect-ratio":
        options.aspectRatio = readValue();
        break;
      case "--allow-restricted-model":
        options.allowRestrictedModel = true;
        break;
      case "--size":
        options.size = readValue();
        break;
      case "--quality":
        options.quality = readValue();
        break;
      case "--format":
        options.format = readValue();
        break;
      case "--input-fidelity":
        options.inputFidelity = readValue();
        break;
      case "--restore-quality":
        options.restoreQuality = true;
        break;
      case "--retries":
        options.retries = Number.parseInt(readValue(), 10);
        break;
      case "--extra":
        options.extra = readValue();
        break;
      case "--api-key-env":
        options.apiKeyEnv = readValue();
        options.apiKeyEnvExplicit = true;
        break;
      case "--base-url":
        options.baseUrl = readValue();
        break;
      case "--seed":
        options.seed = Number.parseInt(readValue(), 10);
        break;
      case "--force":
        options.force = true;
        break;
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exitCode = 0;
        return null;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!options.product) {
    throw new Error("Missing required --product path.");
  }
  if (options.only && !["front", "angle"].includes(options.only)) {
    throw new Error('--only must be "front" or "angle".');
  }
  if (!["jpeg", "png", "webp"].includes(options.format)) {
    throw new Error('--format must be "jpeg", "png", or "webp".');
  }
  if (!["auto", "high", "low"].includes(options.inputFidelity)) {
    throw new Error('--input-fidelity must be "auto", "high", or "low".');
  }
  if (!Number.isInteger(options.retries) || options.retries < 0) {
    throw new Error("--retries must be a non-negative integer.");
  }
  if (options.seed !== null && !Number.isInteger(options.seed)) {
    throw new Error("--seed must be an integer.");
  }
  if (options.provider && !["openai", "openrouter", "server"].includes(options.provider)) {
    throw new Error('--provider must be "openai", "openrouter", or "server".');
  }
  if (!["512", "768", "1K", "1.5K", "2K", "4K"].includes(options.resolution)) {
    throw new Error("--resolution must be 1K, 2K or 4K (or 512, 768, 1.5K).");
  }
  if (options.aspectRatio && !/^\d+(\.\d+)?:\d+(\.\d+)?$/.test(options.aspectRatio)) {
    throw new Error("--aspect-ratio must look like 2:1.");
  }

  options.product = resolve(options.product);
  return options;
}

const openAiBaseUrl = "https://api.openai.com/v1";
const openRouterBaseUrl = "https://openrouter.ai/api/v1";
const openRouterDefaultModel = "bytedance-seed/seedream-5-0-pro";
// Model providers that block Russia; OpenRouter's terms (s. 5.7) forbid reaching them from there.
const restrictedOpenRouterPrefixes = ["openai/", "google/", "anthropic/"];
const openRouterAspectRatios = [
  "1:1", "2:1", "1:2", "3:2", "2:3", "4:3", "3:4", "5:4", "4:5", "16:9", "9:16", "21:9", "9:21",
];

function resolveBaseUrl(options) {
  const fallback = options.provider === "openrouter" ? openRouterBaseUrl : openAiBaseUrl;
  const raw = options.baseUrl || env.PHOTO_PIPELINE_BASE_URL || fallback;
  return raw.replace(/\/+$/, "");
}

function isOpenRouter(baseUrl) {
  return /^https:\/\/openrouter\.ai(\/|$)/.test(baseUrl);
}

function aspectRatioFromSize(size) {
  const match = /^(\d+)x(\d+)$/.exec(size || "");
  if (!match) return "auto";
  const target = Number(match[1]) / Number(match[2]);
  let best = "1:1";
  let bestDistance = Infinity;
  for (const ratio of openRouterAspectRatios) {
    const [w, h] = ratio.split(":").map(Number);
    const distance = Math.abs(Math.log(w / h) - Math.log(target));
    if (distance < bestDistance) {
      best = ratio;
      bestDistance = distance;
    }
  }
  return best;
}

function extensionFromMediaType(mediaType) {
  if (mediaType === "image/png") return "png";
  if (mediaType === "image/webp") return "webp";
  if (mediaType === "image/jpeg") return "jpg";
  return null;
}

function isOpenAi(baseUrl) {
  return /^https:\/\/api\.openai\.com(\/|$)/.test(baseUrl);
}

function supportsInputFidelity(model) {
  return model !== "gpt-image-2" && model !== "gpt-image-2-2026-04-21";
}

async function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = await readFile(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [rawKey, ...rawValue] = trimmed.split("=");
    const key = rawKey.trim();
    if (!key || env[key]) continue;
    let value = rawValue.join("=").trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
}

function assertPathExists(filePath, label) {
  if (!existsSync(filePath)) {
    throw new Error(`${label} does not exist: ${filePath}`);
  }
}

function imageMimeType(filePath) {
  const extension = extname(filePath).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".png") return "image/png";
  if (extension === ".webp") return "image/webp";
  throw new Error(`Unsupported image type: ${filePath}`);
}

function outputExtension(format) {
  return format === "jpeg" ? "jpg" : format;
}

function slugFromPath(filePath) {
  return (
    basename(filePath, extname(filePath))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "frame"
  );
}

async function listProducts(productPath) {
  const productStat = await stat(productPath);
  if (productStat.isFile()) {
    if (!supportedImageExtensions.has(extname(productPath).toLowerCase())) {
      throw new Error(`Unsupported product image type: ${productPath}`);
    }
    return [productPath];
  }
  if (!productStat.isDirectory()) {
    throw new Error(`--product must be a file or folder: ${productPath}`);
  }

  const entries = await readdir(productPath);
  return entries
    .map((entry) => join(productPath, entry))
    .filter((entry) => supportedImageExtensions.has(extname(entry).toLowerCase()))
    .sort((left, right) => left.localeCompare(right));
}

function buildPrompt(pose, options) {
  const promptParts = [poseSpecs[pose].prompt];
  if (options.restoreQuality) {
    promptParts.push(restorationPrompt);
  }
  if (options.extra) {
    promptParts.push(`Additional instruction: ${options.extra}`);
  }
  return promptParts.join("\n\n");
}

async function filePart(filePath) {
  const bytes = await readFile(filePath);
  return new File([bytes], basename(filePath), { type: imageMimeType(filePath) });
}

function sleep(ms) {
  return new Promise((resolveSleep) => {
    setTimeout(resolveSleep, ms);
  });
}

function compactErrorBody(body) {
  if (!body) return "";
  const withoutHtml = body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return withoutHtml.length > 500 ? `${withoutHtml.slice(0, 500)}...` : withoutHtml;
}

function shouldRetry(status) {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

async function dataUrl(filePath) {
  const bytes = await readFile(filePath);
  return `data:${imageMimeType(filePath)};base64,${bytes.toString("base64")}`;
}

async function buildOpenRouterRequest({ productPath, targetPath, prompt, options }) {
  // Image 1 = product photo, Image 2 = pose reference, same order as the OpenAI request.
  const body = {
    model: options.model,
    prompt,
    input_references: [
      { type: "image_url", image_url: { url: await dataUrl(productPath) } },
      { type: "image_url", image_url: { url: await dataUrl(targetPath) } },
    ],
    resolution: options.resolution,
    aspect_ratio: options.aspectRatio || aspectRatioFromSize(options.size),
    n: 1,
  };
  if (options.seed !== null) body.seed = options.seed;
  if (/seedream/.test(options.model) && (options.format === "jpeg" || options.format === "png")) {
    body.output_format = options.format;
  }
  return {
    url: `${options.baseUrl}/images`,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

async function createImageEdit({ apiKey, productPath, targetPath, prompt, options }) {
  if (options.provider === "openrouter") {
    const request = await buildOpenRouterRequest({ productPath, targetPath, prompt, options });
    return sendWithRetries({
      apiKey,
      options,
      url: request.url,
      extraHeaders: request.headers,
      buildBody: () => request.body,
    });
  }

  const productFile = await filePart(productPath);
  const targetFile = await filePart(targetPath);

  const buildForm = () => {
    const form = new FormData();
    form.append("model", options.model);
    form.append("prompt", prompt);
    form.append("size", options.size);
    form.append("quality", options.quality);
    if (options.inputFidelity !== "auto" && supportsInputFidelity(options.model)) {
      form.append("input_fidelity", options.inputFidelity);
    }
    form.append("output_format", options.format);
    form.append("image[]", productFile);
    form.append("image[]", targetFile);

    if (options.format === "jpeg" || options.format === "webp") {
      form.append("output_compression", "95");
    }
    if (options.seed !== null && !isOpenAi(options.baseUrl)) {
      form.append("seed", String(options.seed));
    }

    return form;
  };

  return sendWithRetries({
    apiKey,
    options,
    url: `${options.baseUrl}/images/edits`,
    extraHeaders: {},
    buildBody: buildForm,
  });
}

async function sendWithRetries({ apiKey, options, url, extraHeaders, buildBody }) {
  for (let attempt = 0; attempt <= options.retries; attempt += 1) {
    let response;
    let responseText = "";

    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          ...extraHeaders,
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: buildBody(),
      });
      responseText = await response.text();
    } catch (error) {
      if (attempt < options.retries) {
        const delayMs = 2 ** attempt * 1500;
        console.warn(
          `  API request failed before a response (${error.message}). Retrying in ${Math.round(
            delayMs / 1000,
          )}s...`,
        );
        await sleep(delayMs);
        continue;
      }
      throw error;
    }

    if (response.ok) {
      return {
        requestId: response.headers.get("x-request-id"),
        body: JSON.parse(responseText),
      };
    }

    if (attempt < options.retries && shouldRetry(response.status)) {
      const delayMs = 2 ** attempt * 1500;
      console.warn(
        `  Image edit returned ${response.status}. Retrying in ${Math.round(
          delayMs / 1000,
        )}s...`,
      );
      await sleep(delayMs);
      continue;
    }

    const requestId = response.headers.get("x-request-id");
    const bodySummary = compactErrorBody(responseText);
    throw new Error(
      [
        `Image edit failed at ${options.baseUrl} (${response.status})`,
        requestId ? `request id: ${requestId}` : null,
        bodySummary ? `response: ${bodySummary}` : null,
      ]
        .filter(Boolean)
        .join("; "),
    );
  }

  throw new Error("Image edit failed after retries.");
}

async function writeJson(filePath, payload) {
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

async function ensureWritableOutput(filePath, force) {
  if (existsSync(filePath) && !force) {
    throw new Error(`Output already exists. Pass --force to overwrite: ${filePath}`);
  }
}

async function processPose({ productPath, pose, options, apiKey }) {
  const slug = slugFromPath(productPath);
  const extension = outputExtension(options.format);
  const targetPath = options[poseSpecs[pose].targetOption];
  const prompt = buildPrompt(pose, options);
  const imagePath = join(options.outDir, `${slug}-${pose}.${extension}`);
  const promptPath = join(options.outDir, `${slug}-${pose}.prompt.txt`);
  const metadataPath = join(options.outDir, `${slug}-${pose}.metadata.json`);

  await ensureWritableOutput(imagePath, options.force || options.dryRun);
  await ensureWritableOutput(promptPath, options.force || options.dryRun);
  await ensureWritableOutput(metadataPath, options.force || options.dryRun);
  await writeFile(promptPath, prompt, "utf8");

  const metadata = {
    productPath,
    targetPath,
    pose,
    provider: options.provider,
    model: options.model,
    baseUrl: options.baseUrl,
    seed: options.seed,
    ...(options.provider === "openrouter"
      ? {
          resolution: options.resolution,
          aspectRatio: options.aspectRatio || aspectRatioFromSize(options.size),
        }
      : {}),
    size: options.size,
    quality: options.quality,
    format: options.format,
    inputFidelity: options.inputFidelity,
    restoreQuality: options.restoreQuality,
    retries: options.retries,
    dryRun: options.dryRun,
    promptPath,
    imagePath,
    createdAt: new Date().toISOString(),
  };

  if (options.dryRun) {
    await writeJson(metadataPath, metadata);
    return { pose, imagePath: null, promptPath, metadataPath, dryRun: true };
  }

  const result = await createImageEdit({ apiKey, productPath, targetPath, prompt, options });
  const item = result.body?.data?.[0];
  const b64 = item?.b64_json;
  if (!b64) {
    throw new Error(`Image API response did not include an image for ${productPath} (${pose}).`);
  }

  // OpenRouter may return another format than --format; keep the real extension.
  const returnedExtension = extensionFromMediaType(item.media_type);
  let finalImagePath = imagePath;
  if (returnedExtension && returnedExtension !== extension) {
    finalImagePath = join(options.outDir, `${slug}-${pose}.${returnedExtension}`);
    await ensureWritableOutput(finalImagePath, options.force);
  }

  await writeFile(finalImagePath, Buffer.from(b64, "base64"));
  await writeJson(metadataPath, {
    ...metadata,
    imagePath: finalImagePath,
    media_type: item.media_type,
    requestId: result.requestId,
    created: result.body.created,
    background: result.body.background,
    output_format: result.body.output_format,
    usage: result.body.usage,
  });

  return { pose, imagePath: finalImagePath, promptPath, metadataPath, dryRun: false };
}

async function main() {
  const options = parseArgs(argv.slice(2));
  if (!options) return;
  await loadEnvFile(join(repoRoot, ".env.local"));
  await loadEnvFile(join(repoRoot, ".env"));

  assertPathExists(options.product, "Product path");
  assertPathExists(options.targetFront, "Front target reference");
  assertPathExists(options.targetAngle, "Angled target reference");
  await mkdir(options.outDir, { recursive: true });

  options.baseUrl = resolveBaseUrl(options);
  if (options.provider === "server" && isOpenAi(options.baseUrl)) {
    throw new Error("--provider server needs --base-url pointing at the self-hosted server.");
  }
  if (!options.provider) {
    if (isOpenAi(options.baseUrl)) options.provider = "openai";
    else if (isOpenRouter(options.baseUrl)) options.provider = "openrouter";
    else options.provider = "server";
  }
  if (options.provider === "openrouter") {
    if (!options.modelExplicit) options.model = openRouterDefaultModel;
    if (!options.apiKeyEnvExplicit) options.apiKeyEnv = "OPENROUTER_API_KEY";
    const restricted = restrictedOpenRouterPrefixes.find((prefix) => options.model.startsWith(prefix));
    if (restricted && !options.allowRestrictedModel) {
      throw new Error(
        `${options.model} comes from a provider that blocks Russia; OpenRouter's terms forbid using it from there. ` +
          "Use qwen/qwen-image-3 or bytedance-seed/seedream-5-0-lite, or pass --allow-restricted-model if you run it from a supported country.",
      );
    }
  } else if (!isOpenAi(options.baseUrl) && !options.apiKeyEnvExplicit) {
    // Never send the OpenAI key to a self-hosted server.
    options.apiKeyEnv = "PHOTO_PIPELINE_TOKEN";
  }
  const apiKey = env[options.apiKeyEnv];
  const keyRequired = options.provider === "openai" || options.provider === "openrouter";
  if (!options.dryRun && !apiKey && keyRequired) {
    throw new Error(
      `${options.apiKeyEnv} is not set. Set it in your environment, .env.local, or run with --dry-run.`,
    );
  }

  const productPaths = await listProducts(options.product);
  if (productPaths.length === 0) {
    throw new Error(`No supported product images found in ${options.product}`);
  }

  const poses = options.only ? [options.only] : ["front", "angle"];
  const results = [];

  for (const productPath of productPaths) {
    console.log(`Processing ${productPath}`);
    for (const pose of poses) {
      const result = await processPose({ productPath, pose, options, apiKey });
      results.push(result);
      console.log(
        result.dryRun
          ? `  ${pose}: dry-run prompt written to ${result.promptPath}`
          : `  ${pose}: image written to ${result.imagePath}`,
      );
    }
  }

  await writeJson(join(options.outDir, "last-run.json"), {
    productCount: productPaths.length,
    poses,
    options: {
      ...options,
      apiKeyEnv: options.apiKeyEnv,
    },
    results,
    completedAt: new Date().toISOString(),
  });

  console.log(`Done. Output folder: ${options.outDir}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
