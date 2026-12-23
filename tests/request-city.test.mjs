import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// Сервер выбирает ящик заявки по полю city: без него письмо уходит в СПб.
test("callback form on a service page sends the selected city", async () => {
  const source = await read("../src/components/ServiceDetail.tsx");
  const call = source.slice(source.indexOf("await submitCallback("));
  assert.match(call.slice(0, 400), /city: city === "nvk" \? "Новокузнецк" : "Санкт-Петербург"/);
});

test("lens selection request sends the selected city", async () => {
  const source = await read("../src/lib/api/lens-selection.ts");
  assert.match(source, /import \{ useCityStore \} from "@\/lib\/store\/city"/);
  assert.match(source, /city: useCityStore\.getState\(\)\.city === "nvk" \? "Новокузнецк" : "Санкт-Петербург"/);
});

// Письмо сотрудникам показывает requestedTime строкой «Удобное время»: без него выбор посетителя терялся.
test("service page form sends the chosen date and time", async () => {
  const source = await read("../src/components/ServiceDetail.tsx");
  const call = source.slice(source.indexOf("await submitCallback("));
  assert.match(call.slice(0, 500), /requestedTime: \[sdDate, sdTime\]\.filter\(Boolean\)\.join\(" "\)/);
  assert.match(source, /type="date"[\s\S]{0,120}value=\{sdDate\}[\s\S]{0,120}setSdDate\(e\.target\.value\)/);
});
