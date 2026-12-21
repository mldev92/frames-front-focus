import test from "node:test";
import assert from "node:assert/strict";
import { exactRedirectConflict, exactReleaseRedirect, multifocalSource, multifocalTarget } from "../scripts/storefront-release-mode.mjs";

const oldMyoCareS = "/catalog_s/linzy_dlya_ochkov/detskie/zeiss_myocares_1_59_dv_kids_uv_ot_10_let/";
const newMyoCareS = "/catalog_s/linzy_dlya_ochkov/detskie/zeiss_myocare_s_1_59_duravision_kids_uv_ot_10_let/";
const plain = String.raw`RewriteRule ^catalog_s/linzy_dlya_ochkov/detskie/zeiss_myocares_1_59_dv_kids_uv_ot_10_let/?$ https://optika100.com` +
  newMyoCareS + " [R=301,END]";

test("обычный точный 301 без SEO-маршрутизации не считается конфликтом", () => {
  const redirect = exactReleaseRedirect(plain);
  assert.deepEqual(redirect, { source: oldMyoCareS, target: newMyoCareS });
  const context = { routes: [newMyoCareS], listed: new Set(), retired: [] };
  assert.equal(exactRedirectConflict(redirect, context), false);
  assert.equal(exactRedirectConflict(redirect, { ...context, seoRouting: undefined }), false);
});

test("точный 301 останавливает выпуск при настоящем конфликте", () => {
  const redirect = exactReleaseRedirect(plain);
  const base = { routes: [newMyoCareS], listed: new Set(), retired: [] };
  assert.equal(exactRedirectConflict(redirect, { ...base, routes: [newMyoCareS, oldMyoCareS] }), true);
  assert.equal(exactRedirectConflict(redirect, { ...base, routes: [] }), true);
  assert.equal(exactRedirectConflict(redirect, { ...base, listed: new Set([oldMyoCareS]) }), true);
  assert.equal(exactRedirectConflict(redirect, { ...base, retired: [oldMyoCareS] }), true);
});

test("перенацеливание и замена мультифокальной строки требуют источник в списке редиректов", () => {
  const retarget = { source: "/ochkovye-linzy/dizayn/progressivnye.php/", target: "/catalog_s/linzy_dlya_ochkov/progressivnye/", retarget: true };
  const routes = [retarget.target, multifocalTarget];
  assert.equal(exactRedirectConflict(retarget, { routes, listed: new Set([retarget.source]), retired: [] }), false);
  assert.equal(exactRedirectConflict(retarget, { routes, listed: new Set(), retired: [] }), true);
  const multifocal = { source: multifocalSource, target: multifocalTarget };
  assert.equal(exactRedirectConflict(multifocal, { routes, listed: new Set([multifocalSource]), retired: [], seoRouting: true }), false);
  assert.equal(exactRedirectConflict(multifocal, { routes, listed: new Set([multifocalSource]), retired: [] }), true);
});
