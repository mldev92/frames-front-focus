import assert from "node:assert/strict";
import test from "node:test";
import { accessorySuggestionsTitle, suggestionCategory } from "../../src/lib/accessory-suggestions.ts";

test("suggestions are offered for frames, sunglasses and contact lenses only", () => {
  assert.equal(suggestionCategory("opravy"), "opravy");
  assert.equal(suggestionCategory("solntsezashchitnye"), "solntsezashchitnye");
  assert.equal(suggestionCategory("kontaktnye-linzy"), "kontaktnye-linzy");
  for (const other of ["aksessuary", "aksessuary-i-uhod", "linzy-dlya-ochkov", "", undefined]) {
    assert.equal(suggestionCategory(other), null, String(other));
  }
});

test("contact lens suggestions are titled as lens care, others as accessories", () => {
  assert.equal(accessorySuggestionsTitle("kontaktnye-linzy"), "Для ухода за линзами");
  assert.equal(accessorySuggestionsTitle("opravy"), "Аксессуары к покупке");
  assert.equal(accessorySuggestionsTitle("solntsezashchitnye"), "Аксессуары к покупке");
});
