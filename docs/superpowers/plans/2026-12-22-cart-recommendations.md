# Cart Recommendations Implementation Plan

**Goal:** a persistent, photo-card recommendation block driven by the whole cart, in the drawer and on `/basket`.

**Architecture:** one read-only endpoint `api/store/cart_recommendations.php?city=&categories=&ids=` returns ordered,
buyable accessories; the storefront asks it whenever the cart's composition changes and hides items already in the cart.
Contact lens cards for frame buyers come from the existing `products.php`.

**Spec:** `docs/superpowers/specs/2026-12-22-cart-recommendations-design.md`

**Global constraints:** replies/plan in English, code comments and UI copy in Russian; nothing released or committed
without the owner's yes; the release must stay `code-only`.

**Review focus:** NVK paths differ from SPb; cart with only accessories; a frame that ships with case and cloth; items
without photos; switching city with a mixed cart.

## Task 1: backend (worktree from 746cc60)

Files: `public_html/api/store/_product_accessories.php`, `public_html/api/store/cart_recommendations.php` (new),
`tests/product_accessories.php`.

- `o_accessory_kind(path, name): ?string` → case, cloth, cord, stopper, solution, drops, cleaner, tool, null.
  Test with real names from both cities (NVK root solutions included; Peroxide, occluder, «MS 1 day», «30 шт» → null).
- `o_cart_plan(string[] categories): string[]` — ordered unique kinds.
- `o_pick_accessories(candidates, kinds, isReady, limit): int[]` — round-robin over kinds; adults before «детск»,
  photo before none, then price; one size per product line.
- `o_cart_recommendations(city, categories, ids, limit=12)`; the old `product.php?accessories=1` calls it with limit 3.
- Verify: `php tests/product_accessories.php` → OK; read-only run against production data for both cities.

## Task 2: storefront (branch `claude/cart-recommendations-20261222`)

- `src/lib/cart-recommendations.ts`: `cartRecommendationQuery(cart, city)`, `visibleRecommendations(items, lines, city, limit=8)`,
  `wantsContactLenses(categories)`; tests in `tests/unit/cart-recommendations.test.mjs`.
- `getCartRecommendations(city, query, signal)` in `src/lib/api/bitrix.ts`.
- `src/components/cart/CartRecommendations.tsx` (`variant: "drawer" | "page"`), used in `CartDrawer.tsx` and `basket.tsx`.
- Delete the old one-shot path: `CartAccessorySuggestions.tsx`, `accessory-suggestions.ts`, `accessorySource` and
  related options in the cart store and callers, and their tests.

## Task 3: verify

`tsc --noEmit`, `eslint` on touched files, `npm test`, `npm run test:unit`, release mode = `code-only`, browser on
`127.0.0.1:48230` (desktop and 375 px, both cities) with the real backend answer replayed, since it is not deployed.
