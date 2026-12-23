import assert from "node:assert/strict";
import test from "node:test";
import { lensLineGuarantee, lensLineTerms } from "../../src/lib/lens-line-terms.ts";

const line = (extra = {}) => ({ title: "AS Ormix", designs: ["single"], availability: "order", ...extra });
const term = (label, value, city = "spb") => lensLineTerms(value, city).find((row) => row.label === label);

test("сроки — по ответу владельца: отдельно для каждого города, индивидуальные — 21 рабочий день", () => {
  assert.match(term("Срок", line()).text, /под заказ.*в день заказа или до 5 дней, индивидуальные — 21 рабочий день/);
  assert.match(term("Срок", line({ availability: "warehouse" }), "nvk").text, /на складе.*от 1 до 5 дней/);
});

test("получение и установка: СДЭК для линз по рецепту, полная оплата, бесплатно от 5 000 ₽", () => {
  assert.match(term("Получение", line()).text, /Кирочной 17 или СДЭК.*по рецепту.*после полной оплаты/);
  assert.match(term("Получение", line(), "nvk").text, /салонов Новокузнецка/);
  assert.match(term("Установка", line()).text, /от 5 000 ₽ — бесплатно/);
  assert.equal(term("Установка", line()).link.href, "/remont-ochkov/");
});

test("гарантия на привыкание — только у прогрессивных и офисных линз", () => {
  for (const design of ["progressive", "office"]) {
    assert.match(term("Гарантия", line({ designs: [design] })).text, /в течение месяца/);
  }
  for (const design of ["single", "bifocal", "myopia_control"]) {
    assert.doesNotMatch(term("Гарантия", line({ designs: [design] })).text, /месяца/);
  }
});

test("программа производителя — у Stellest, MiYOSMART и MyoCare; у остальных ни блока, ни ссылки", () => {
  const cases = [
    ["AS Stellest 2.0 Airwear Tint", /Stellest/],
    ["Рецептурные линзы MiYOSMART iQ: бесцветные и фотохромные Chameleon", /MiYOSMART/],
    ["ZEISS MyoCare S", /MyoCare/],
  ];
  for (const [title, expected] of cases) {
    assert.match(lensLineGuarantee({ title }).title, expected);
    assert.equal(term("Гарантия", line({ title })).link.href, "#garantiya");
  }
  for (const title of ["AS Ormix", "Myopilux Plus Orma", "ZEISS Single Vision ClearView"]) {
    assert.equal(lensLineGuarantee({ title }), null);
    assert.equal(term("Гарантия", line({ title })).link, undefined);
  }
});

test("возврат: общее правило, у Stellest — с оговоркой о гарантийной программе", () => {
  assert.match(term("Возврат", line()).text, /не подлежат возврату\.$/);
  assert.match(term("Возврат", line({ title: "AS Stellest Airwear" })).text, /кроме случаев из гарантийной программы/);
});
