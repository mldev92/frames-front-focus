import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { lensLineDescription, lensLineSummary } from "../../src/lib/lens-line-description.ts";

const line = {
  title: "AS Ormix",
  designs: ["single"],
  indexes: [1.6],
  variantLabels: ["Прозрачные", "Для компьютера"],
};
const offer = (extra = {}) => ({
  index: 1.6,
  coating: "Crizal Rock",
  treatment: "Прозрачные",
  lineDescription: "Тонкая линза 1.60.",
  lineAdvantage: "За индекс 1.60.",
  customerText: "Стойкое к царапинам.",
  treatmentText: "",
  ...extra,
});

test("одно описание на линейку: текст владельца показан целиком, без разбивки", () => {
  const result = lensLineDescription(line, [offer(), offer({ coating: "Crizal Easy Pro", customerText: "Легко очищается." })]);
  assert.equal(result.lead, "Тонкая линза 1.60.");
  assert.equal(result.advantage, "За индекс 1.60.");
  assert.deepEqual(result.byIndex, []);
  assert.deepEqual(result.features, [
    { name: "Crizal Rock", text: "Стойкое к царапинам." },
    { name: "Crizal Easy Pro", text: "Легко очищается." },
  ]);
});

test("описания вариантов разные: сверху общие сведения, тексты — по индексам", () => {
  const result = lensLineDescription({ ...line, indexes: [1.5, 1.6] }, [
    offer({ index: 1.6, lineDescription: "Для 1.6." }),
    offer({ index: 1.5, lineDescription: "Для 1.5." }),
    offer({ index: 1.5, lineDescription: "Для 1.5.", coating: "Другое" }),
  ]);
  assert.equal(result.lead, "Однофокальные линзы для очков, индекс 1.5–1.6. Прозрачные, Для компьютера.");
  assert.equal(result.advantage, "");
  assert.deepEqual(result.byIndex, [
    { label: "Индекс 1.5", texts: ["Для 1.5."] },
    { label: "Индекс 1.6", texts: ["Для 1.6."] },
  ]);
});

test("текста владельца нет или варианты не загружены: сведения из базы, пустых блоков нет", () => {
  const empty = offer({ lineDescription: "", lineAdvantage: "", customerText: " ", treatmentText: "" });
  for (const offers of [null, [], [empty]]) {
    const result = lensLineDescription(line, offers);
    assert.equal(result.lead, lensLineSummary(line));
    assert.deepEqual([result.advantage, result.byIndex, result.features], ["", [], []]);
  }
});

test("обработка с текстом попадает в список один раз, без текста — не попадает", () => {
  const sensity = offer({ treatment: "Sensity 2", treatmentText: "Темнеют на улице." });
  const names = lensLineDescription(line, [sensity, sensity, offer()]).features.map(({ name }) => name);
  assert.deepEqual(names, ["Crizal Rock", "Sensity 2"]);
});

test("страница линейки: описание и условия стоят раньше всех кнопок", async () => {
  const page = await readFile(new URL("../../src/components/LensLinePage.tsx", import.meta.url), "utf8");
  const at = (text) => {
    const index = page.indexOf(text);
    assert.notEqual(index, -1, text);
    return index;
  };
  // Первая кнопка страницы — «Варианты» (верхняя «В корзину» убрана, дизайнер, правка 10).
  const firstButton = at("variantsRef.current?.scrollIntoView");
  assert.equal(page.indexOf("<button"), page.lastIndexOf("<button", firstButton));
  assert.ok(at("{description.lead}") < firstButton);
  assert.ok(at("<LensLineConditions") < firstButton);
  assert.ok(at("<LensLineDetails") < at("id={LENS_LINE_VARIANTS_ID}"));
  assert.match(page, />\s*Заказать звонок\s*</);
  assert.doesNotMatch(page, /Консультация по телефону/);
});

test("пара покрытий Drive / Prevencia описана двумя строками и не повторяет уже описанное", () => {
  const paired = (coating) => offer({ coating, customerText: "" });
  for (const coating of ["Crizal Drive/ Prevenсia", "Crizal Drive / Prevencia"]) {
    const names = lensLineDescription(line, [offer(), paired(coating)]).features.map(({ name }) => name);
    assert.deepEqual(names, ["Crizal Rock", "Crizal Drive", "Crizal Prevencia"]);
  }
  const own = offer({ coating: "Crizal Prevenсia", customerText: "Текст из базы." });
  const features = lensLineDescription(line, [paired("Crizal Drive/ Prevenсia"), own]).features;
  assert.deepEqual(features.map(({ name }) => name), ["Crizal Prevenсia", "Crizal Drive"]);
  assert.equal(features[0].text, "Текст из базы.");
});
