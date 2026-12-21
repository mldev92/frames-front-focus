import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = (file) => readFile(new URL("../../src/components/" + file, import.meta.url), "utf8");
const policy = /href="\/politika-konfidentsialnosti\/?"/;

test("формы обратного звонка и записи на услугу ссылаются на политику конфиденциальности", async () => {
  for (const file of ["CallbackModal.tsx", "ServiceDetail.tsx"]) {
    const text = await source(file);
    const consent = text.slice(text.indexOf("Нажимая кнопку, вы соглашаетесь"));
    assert.match(consent.slice(0, 400), policy, file);
    assert.match(consent.slice(0, 400), /политике конфиденциальности/, file);
  }
});

test("заявка «под заказ» требует согласия на обработку персональных данных", async () => {
  const text = await source("CatalogListing.tsx");
  const form = text.slice(text.indexOf("<form onSubmit={handlePreorderSubmit}"), text.indexOf("Отправить заявку"));
  assert.match(form, /type="checkbox"[\s\S]*checked=\{preorderConsent\}[\s\S]*required/);
  assert.match(form, /Я согласен\(а\) на обработку персональных данных/);
  assert.match(form, policy);
  // Закрытая и открытая заново форма не сохраняет прежнюю отметку.
  assert.match(text, /setPreorderConsent\(false\)/);
});
