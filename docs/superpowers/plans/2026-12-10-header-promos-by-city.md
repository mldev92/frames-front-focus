# Header promos per city Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** The admin edits header promos separately for SPb/all-Russia and for Novokuznetsk.
**Spec:** `docs/superpowers/specs/2026-12-10-header-promos-by-city-design.md`

## Global Constraints
- Local only: no commit, push or deploy.
- SPb and «Вся Россия» must see the same three links as before.
- Block names: `header_promos`, `header_promos_nvk`.

## Review Focus
1. Backend deployed before frontend: NVK editor must open with an empty list, not an error.
2. Switching city while the ticker is on item 3: no blank or crash.
3. Empty NVK list: only «Все акции».
4. Admin clears every row and saves: empty list is accepted.
5. SPb link with `?packs=2` passes the editor's path validation.

### Task 1: Backend (`ux-audit-backend-release-20261209`)
**Files:** `public_html/api/store/_site_content.php`, `public_html/local/admin/o100_site_content.php`,
`public_html/local/php_interface/o100_homepage_menu.php` (as live, from eff1367),
`public_html/local/php_interface/init.php` (add the registration hunk already live);
test `tests/header_promos_by_city.php`.
- [ ] Failing test: `header_promos_nvk` has a title; `o100_site_block` accepts `['links'=>[]]` and a
  `?packs=2` link; option name is `o100_site_header_promos_nvk`; menu callback adds an item whose URL
  has `block=header_promos` for an admin and nothing for a non-admin.
- [ ] Implement: titles «Акции в шапке: Санкт-Петербург и Вся Россия» / «Акции в шапке: Новокузнецк»;
  city switch buttons in the editor; `['links'=>[]]` fallback default for the NVK block;
  menu item «Акции в шапке (новый сайт)», sort 86.
- [ ] Run test, `php -l`, render the editor with Bitrix stubs.

### Task 2: Frontend (`ux-audit-integration-20261206`)
**Files:** `public/storefront-content-defaults.json`, `src/components/layout/Header.tsx`,
`src/data/promotions.ts`; tests `tests/header-promos-by-city.test.mjs`, update
`tests/regional-city-content.test.mjs`, `tests/owner-homepage-misight.test.mjs`.
- [ ] Failing test: defaults have `header_promos_nvk.links == []`; the SPb MiSight row equals
  [«Санкт-Петербург · MiSight 1 Day 90: 20 линз в подарок и скидка 2 000 ₽», `MISIGHT_PROMO.promoHref`];
  Header reads `header_promos_nvk` for `nvk` and no longer filters or rewrites rows.
- [ ] Implement; delete `isSpbHeaderOffer` and `MISIGHT_PROMO.headerTitle`; the edit button opens the
  current city's block.
- [ ] Run tests, type check, lint.

### Task 3: Verify on 127.0.0.1:48230
- [ ] SPb/all: three links as before. NVK: only «Все акции».
- [ ] Temporarily add one NVK default row: NVK shows it, SPb does not; revert.
