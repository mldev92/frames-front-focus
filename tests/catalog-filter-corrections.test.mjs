import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("contact-lens filters expose sections without vision parameter groups", async () => {
  const listing = await read("../src/components/CatalogListing.tsx");
  const route = await read("../src/lib/catalog-route.ts");

  for (const label of [
    "Разделы линз",
    "Режим ношения",
    "Срок замены",
  ]) {
    assert.ok(listing.includes(label), `missing contact-lens filter: ${label}`);
  }

  for (const facet of ["wearingMode", "sphere", "cylinder", "axis", "addition", "bc"]) {
    assert.ok(route.includes(`"${facet}"`), `missing URL-backed facet: ${facet}`);
  }

  // Аудит № 48: только две группы разделов, без пункта «Все контактные линзы».
  assert.ok(!listing.includes("Все контактные линзы"));
  assert.ok(listing.includes("{item.filterLabel}"), "разделы должны выводить подписи фильтра");
  // Аудит № 49: у контактных линз нет фильтров по показателям зрения,
  // но параметры из меню и старых ссылок остаются видимыми и снимаемыми.
  assert.ok(!listing.includes("Параметры рецепта"));
  assert.ok(!listing.includes("Оптическая сила цилиндра"));
  assert.ok(listing.includes("CONTACT_RX_CHIP_LABELS[facet]"));
  assert.ok(!listing.includes("LENS_SPHERE_DEFS"));
  assert.ok(!listing.includes('placeholder="например 90°"'));
});

test("frame filters and homepage cards use the approved catalog targets", async () => {
  const listing = await read("../src/components/CatalogListing.tsx");
  const homepage = await read("../src/routes/index.tsx");

  for (const facet of ["discount", "templeLength", "bridgeWidth", "rimWidth"]) {
    assert.ok(listing.includes(`renderServerFacetBlock("${facet}"`), `missing frame facet: ${facet}`);
  }

  assert.match(
    homepage,
    /const frameGenderHref = .*?gender,\s+expand: "gender"/s,
    "frame tiles must expand and select the gender facet",
  );

  for (const gender of ["Женские", "Мужские", "Детские"]) {
    assert.ok(
      homepage.includes(`href: frameGenderHref("${gender}")`),
      `homepage gender-filter link missing: ${gender}`,
    );
  }

  for (const section of ["zhenskie", "muzhskie", "detskie"]) {
    assert.ok(
      !homepage.includes(`/catalog_s/opravy/${section}/`),
      `legacy homepage section link must not be used: ${section}`,
    );
  }
});

