import assert from "node:assert/strict";
import test from "node:test";
import { createStore } from "zustand/vanilla";
import { persist, createJSONStorage } from "zustand/middleware";
import { mergePersistedCart } from "../../src/lib/cart-persistence.ts";

test("checkout rehydration retains pickup and quotation dependencies for unchanged cart", async () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const store = createStore(persist(() => ({ lines: [{ lineId: "nvk:42", qty: 1, parameters: { color: "brown" } }] }), { name: "cart", storage: createJSONStorage(() => storage), merge: mergePersistedCart }));
  store.setState({ lines: [...store.getState().lines] });
  const selectedLines = store.getState().lines;
  let invalidations = 0;
  store.subscribe((state, previous) => { if (state.lines !== previous.lines) invalidations++; });
  await store.persist.rehydrate();
  await store.persist.rehydrate();
  assert.equal(store.getState().lines, selectedLines);
  assert.equal(invalidations, 0);
  const fromOtherTab = JSON.parse(values.get("cart"));
  fromOtherTab.state.lines[0].qty = 2;
  values.set("cart", JSON.stringify(fromOtherTab));
  await store.persist.rehydrate();
  assert.equal(store.getState().lines[0].qty, 2);
  assert.equal(invalidations, 1);
});

test("changed prescriptions invalidate checkout, while absent storage preserves current cart", () => {
  const current = { lines: [{ qty: 1, parameters: { prescription: { right: { sphere: "-2" } } } }], consume: () => {} };
  assert.equal(mergePersistedCart(null, current), current);
  const next = mergePersistedCart({ lines: [{ qty: 1, parameters: { prescription: { right: { sphere: "-3" } } } }] }, current);
  assert.notEqual(next.lines, current.lines);
  assert.equal(next.consume, current.consume);
  assert.equal(next.lines[0].parameters.prescription.right.sphere, "-3");
});

test("открытая панель корзины не сохраняется и не открывается сама после загрузки страницы", async () => {
  const { persistedCartState } = await import("../../src/lib/cart-persistence.ts");
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const options = { name: "cart", storage: createJSONStorage(() => storage), merge: mergePersistedCart, partialize: persistedCartState, skipHydration: true };
  const initial = () => ({ lines: [], isOpen: false, accessorySource: null, legacySyncStatus: "idle" });

  // Покупатель добавил товар: панель открылась, корзина записана в хранилище.
  const shopping = createStore(persist(initial, options));
  shopping.setState({ lines: [{ lineId: "spb:57320", qty: 2 }], isOpen: true, accessorySource: { slug: "frame" } });
  const saved = JSON.parse(values.get("cart")).state;
  assert.deepEqual(saved.lines, [{ lineId: "spb:57320", qty: 2 }]);
  for (const key of ["isOpen", "accessorySource", "legacySyncStatus"]) assert.ok(!(key in saved), key);

  // Следующая страница: товары на месте, панель закрыта.
  const nextPage = createStore(persist(initial, options));
  await nextPage.persist.rehydrate();
  assert.equal(nextPage.getState().lines.length, 1);
  assert.equal(nextPage.getState().isOpen, false);

  // В хранилище прежних посетителей признак уже записан: его тоже не восстанавливаем.
  values.set("cart", JSON.stringify({ state: { lines: [{ lineId: "spb:1", qty: 1 }], isOpen: true }, version: 0 }));
  const returning = createStore(persist(initial, options));
  await returning.persist.rehydrate();
  assert.equal(returning.getState().lines[0].lineId, "spb:1");
  assert.equal(returning.getState().isOpen, false);

  // Повторное чтение хранилища (другая вкладка) не закрывает открытую панель.
  returning.setState({ isOpen: true });
  await returning.persist.rehydrate();
  assert.equal(returning.getState().isOpen, true);
});

test("корзина сохраняет состояние через общую функцию", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../../src/lib/store/cart.ts", import.meta.url), "utf8");
  assert.match(source, /partialize: persistedCartState,/);
});
