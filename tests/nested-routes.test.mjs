import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const routesDir = new URL("../src/routes/", import.meta.url);
const routeFiles = (await readdir(routesDir)).filter((name) => name.endsWith(".tsx") && name !== "__root.tsx");
const source = (name) => readFile(new URL(name, routesDir), "utf8");

test("every route with child routes renders them through an outlet", async () => {
  // Файл «a.tsx» — родитель для «a.b.tsx». Без <Outlet /> адрес ребёнка показывает страницу
  // родителя: так /uslugi/priem-vracha/ открывала список услуг вместо записи к врачу.
  const parents = routeFiles.filter((name) => {
    const prefix = name.replace(/\.tsx$/, ".");
    return routeFiles.some((other) => other !== name && other.startsWith(prefix));
  });
  assert.ok(parents.includes("blog.tsx"), "the parent lookup must find known layouts");

  const withoutOutlet = [];
  for (const name of parents) {
    if (!/<Outlet\s*\/>/.test(await source(name))) withoutOutlet.push(name);
  }
  assert.deepEqual(withoutOutlet, []);
});

test("the services address shows the list, a service address shows the service", async () => {
  const parent = await source("uslugi.tsx");
  assert.match(parent, /component: ServicesRoute/);
  assert.match(parent, /serviceOpen \? <Outlet \/> : <ServicesHub \/>/);
  assert.match(await source("uslugi.$slug.tsx"), /<ServiceDetail service=/);
});
