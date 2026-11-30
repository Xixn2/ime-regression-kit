import test from "node:test";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { compose, fromCapture, presets } from "../dist/index.js";

const engines = { chromium, firefox, webkit };
if (process.env.TEST_EDGE) engines.edge = chromium;
if (process.env.TEST_CHROME) engines.chrome = chromium;
for (const [name, engine] of Object.entries(engines)) {
  test(
    name +
      " composes inside selected text, probes Enter, and exports a recording",
    async () => {
      const browser = await engine.launch(
        name === "edge"
          ? { channel: "msedge" }
          : name === "chrome"
            ? { channel: "chrome" }
            : {},
      );
      try {
        const page = await browser.newPage({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
        });
        await page.setContent(
          "<textarea>leftXXXright</textarea><output>0</output>",
        );
        const field = page.locator("textarea");
        await field.evaluate((el) => {
          el.focus();
          el.setSelectionRange(4, 7);
          el.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.isComposing)
              document.querySelector("output").value = "1";
          });
        });
        const r = await compose(field, presets.kana, {
          enterDuringComposition: true,
        });
        assert.equal(
          r.driver,
          ["chromium", "edge", "chrome"].includes(name)
            ? "chromium-cdp"
            : "dom-events",
        );
        assert.equal(r.value, "left日本right");
        assert.equal(await page.locator("output").textContent(), "0");
        assert.ok(r.events.some((e) => e.type === "keydown" && e.composing));
        await field.press("Enter");
        assert.equal(await page.locator("output").textContent(), "1");

        await page.setContent("<div contenteditable><b>abc</b> xyz</div>");
        const rich = page.locator("[contenteditable]");
        await rich.evaluate((el) => {
          el.focus();
          const range = document.createRange();
          range.selectNodeContents(el.querySelector("b"));
          const s = getSelection();
          s.removeAllRanges();
          s.addRange(range);
        });
        assert.equal(
          (await compose(rich, presets.hangul, { driver: "dom-events" })).value,
          "한 xyz",
        );
        assert.equal(await rich.locator("b").count(), 1);
        await page.goto(new URL("../dist/recorder.html", import.meta.url).href);
        await page.getByText("Start a new recording").click();
        await compose(page.locator("#sample"), presets.pinyin);
        assert.equal(
          fromCapture(JSON.parse(await page.locator("#preview").inputValue()))
            .commit,
          "你好",
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
      } finally {
        await browser.close();
      }
    },
  );
}
