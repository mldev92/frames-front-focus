import assert from "node:assert/strict";
import test from "node:test";
import { lensLineGuarantee, lensLineTerms } from "../../src/lib/lens-line-terms.ts";

const line = (extra = {}) => ({ title: "AS Ormix", designs: ["single"], availability: "order", ...extra });
const term = (label, value, city = "spb") => lensLineTerms(value, city).find((row) => row.label === label);

test("сроки: складские линзы — до 5 рабочих дней, рецептурные — до 21", () => {
  const stock = line({ availability: "warehouse", filterData: { availability: ["warehouse"] } });
  const both = line({ availability: "warehouse", filterData: { availability: ["order", "warehouse"] } });
  assert.match(term("Срок", line()).text, /под заказ: до 21 рабочего дня/);
  assert.doesNotMatch(term("Срок", line()).text, /в день заказа|склад|5 рабочих/);
  assert.match(term("Срок", stock).text, /на складе: в день заказа или до 5 рабочих дней/);
  assert.match(term("Срок", stock, "nvk").text, /от 1 до 5 рабочих дней/);
  assert.doesNotMatch(term("Срок", stock).text, /21/);
  assert.match(term("Срок", both).text, /Складские линзы — в день заказа или до 5 рабочих дней, рецептурные — до 21 рабочего дня/);
});

test("получение и установка: СДЭК для линз по рецепту, полная оплата, бесплатно от 5 000 ₽", () => {
  assert.match(term("Получение", line()).text, /Кирочной 17 или СДЭК.*по рецепту.*после полной оплаты/);
  assert.match(term("Получение", line(), "nvk").text, /салонов Новокузнецка/);
  assert.match(term("Установка", line()).text, /от 5 000 ₽ — бесплатно/);
  assert.equal(term("Установка", line()).link.href, "/remont-ochkov/");
});

test("гарантия на привыкание — только у прогрессивных и офисных линз", () => {
  for (const design of ["progressive", "office"]) {
    assert.match(term("Гарантия", line({ designs: [design] })).text, /в течение месяца со дня получения.*рецепт.*дизайн.*однофокальные/);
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

test("цена: у линейки — за пару, на карточке товара — за одну линзу или без единицы", () => {
  const stellest = line({ title: "AS Stellest Airwear", designs: [] });
  const price = (unit) => lensLineTerms(stellest, "spb", unit).find((row) => row.label === "Цена").text;
  assert.match(price(), /^Указана за пару линз\. Итоговую стоимость/);
  assert.match(price("lens"), /^Указана за одну линзу\. Итоговую стоимость/);
  assert.match(price("unstated"), /^Итоговую стоимость очков уточняют/);
  // Карточка Stellest: под заказ до 21 рабочего дня, ссылка на программу производителя на этой же странице.
  assert.match(term("Срок", stellest).text, /под заказ: до 21 рабочего дня/);
  assert.equal(term("Гарантия", stellest).link.href, "#garantiya");
  assert.match(term("Возврат", stellest).text, /кроме случаев из гарантийной программы/);
});
