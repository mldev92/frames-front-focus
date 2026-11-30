import assert from "node:assert/strict";
import { chromeSession, waitFor } from "./helpers/chrome.mjs";

export async function verifyStellestInteractions(origin) {
  const base = new URL(origin);
  assert.equal(base.protocol, "http:");
  assert.ok(["localhost", "127.0.0.1"].includes(base.hostname));
  const path = "/stellest-katalog-s-linzami/";
  const browser = await chromeSession(9259);
  try {
    // Проверка работает с локальным кандидатом без внешних запросов и отправки записей.
    const local = base.origin + "/";
    await browser.send("Network.setBlockedURLs", {
      urlPatterns: [
        { urlPattern: local + "api/store/*", block: true },
        { urlPattern: local + "*", block: false },
        { urlPattern: "http://*/*", block: true },
        { urlPattern: "https://*/*", block: true },
      ],
    });
    const dialog = `[role="dialog"][data-state="open"]`;
    const quizStep = (step) => `.quiz-step.active[data-step="${step}"]`;
    const exists = (selector) => `!!document.querySelector(${JSON.stringify(selector)})`;
    const click = (selector) => browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);

    for (const width of [375, 1440]) {
      const eventStart = browser.events.length;
      await browser.send("Emulation.setDeviceMetricsOverride", {
        width, height: 900, deviceScaleFactor: 1, mobile: width === 375,
      });
      await browser.send("Page.navigate", { url: new URL(path, base).href });
      await waitFor(browser, `location.pathname === ${JSON.stringify(path)} && ${exists("#stellest-offers .coat-card")}`);
      // HTML уже содержит кнопку. Подождать нужно именно реакции на клик после гидратации.
      await waitFor(browser, `(() => {
        if (${exists(dialog)}) return true;
        document.querySelector(".stellest-page [data-open-appointment]")?.click();
        return false;
      })()`);
      await waitFor(browser, `document.querySelector(${JSON.stringify(dialog)})?.textContent.includes("Онлайн-запись к врачу")`);
      await browser.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await browser.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await waitFor(browser, `!(${exists(dialog)})`);

      await click("[data-quiz-start]");
      await waitFor(browser, exists(quizStep("1")));
      await click(`${quizStep("1")} .quiz-opt`);
      await click(`${quizStep("1")} .quiz-btn-next`);
      await waitFor(browser, exists(quizStep("2")));
      await click(".faq-q");
      await waitFor(browser, exists(".faq-item.open"));
      assert.deepEqual(browser.events.slice(eventStart).filter((event) => event.method === "Runtime.exceptionThrown"), []);
      console.log(`PASS: Stellest booking, quiz and FAQ after hydration at ${width}px.`);
    }
  } finally {
    browser.close();
  }
}
