import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { compose, fromCapture, presets } from "../dist/index.js";

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

async function inPage(fn) {
  const page = await browser.newPage();
  try {
    await fn(page);
  } finally {
    await page.close();
  }
}
for (const [name, seq] of Object.entries(presets)) {
  test(name + " commits through browser composition events", () =>
    inPage(async (page) => {
      await page.setContent("<textarea></textarea>");
      const result = await compose(page.locator("textarea"), seq);
      assert.equal(result.value, seq.commit);
      assert.deepEqual(
        fromCapture({ version: 1, events: result.events }).commit,
        seq.commit,
      );
      assert.ok(result.events.some((e) => e.type === "input"));
    }),
  );
}
for (const guarded of [true, false]) {
  test(
    "composing Enter exposes a " +
      (guarded ? "guarded" : "premature") +
      " send",
    () =>
      inPage(async (page) => {
        await page.setContent("<input><output>0</output>");
        await page.evaluate((guard) => {
          document.querySelector("input").addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !(guard && e.isComposing))
              document.querySelector("output").value++;
          });
        }, guarded);
        const result = await compose(page.locator("input"), presets.hangul, {
          enterDuringComposition: true,
        });
        assert.ok(result.events.some((e) => e.key === "Enter" && e.composing));
        assert.equal(
          await page.locator("output").textContent(),
          guarded ? "0" : "1",
        );
        await page.locator("input").press("Enter");
        assert.equal(
          await page.locator("output").textContent(),
          guarded ? "1" : "2",
        );
      }),
  );
}
test("contenteditable preserves existing content at the caret", () =>
  inPage(async (page) => {
    await page.setContent("<div contenteditable>Hello!</div>");
    const el = page.locator("[contenteditable]");
    await el.press("End");
    const result = await compose(el, presets.kana);
    assert.equal(result.value, "Hello!日本");
  }));
test("replacing a focused input aborts before sending subsequent composition updates", () =>
  inPage(async (page) => {
    await page.setContent('<input id="first"><input id="other">');
    await page.locator("#first").evaluate((el) =>
      el.addEventListener(
        "compositionupdate",
        () => {
          el.remove();
          document.querySelector("#other").focus();
        },
        { once: true },
      ),
    );
    await assert.rejects(
      compose(page.locator("#first"), presets.hangul),
      /lost focus/,
    );
    // Chromium may finish the in-flight update after the app redirects focus.
    assert.ok(
      ["", presets.hangul.updates[0]].includes(
        await page.locator("#other").inputValue(),
      ),
    );
  }));
test("sample recorder produces an importable capture", () =>
  inPage(async (page) => {
    await page.goto(new URL("../examples/record.html", import.meta.url).href);
    await page.getByText("Start a new recording").click();
    await compose(page.locator("#sample"), presets.kana);
    const download = page.waitForEvent("download");
    await page.getByText("Download JSON").click();
    const capture = JSON.parse(
      await readFile(await (await download).path(), "utf8"),
    );
    assert.equal(fromCapture(capture).commit, "日本");
  }));
test("rejects truncated, cancelled and concatenated recordings", () => {
  for (const events of [
    [],
    [{ type: "compositionend", data: "x" }],
    [
      { type: "compositionstart" },
      { type: "compositionupdate", data: "x" },
      { type: "compositionend", data: "" },
    ],
    [{ type: "compositionstart" }, { type: "compositionstart" }],
  ]) {
    assert.throws(() => fromCapture({ version: 1, events }));
  }
});
test("rejects concurrent composition on the same page and releases the page lock", () =>
  inPage(async (page) => {
    await page.setContent("<input>");
    const field = page.locator("input");
    const first = compose(field, presets.kana);
    await assert.rejects(compose(field, presets.kana), /already|active/);
    await first;
    assert.equal((await compose(field, presets.hangul)).value, "日本한");
  }));
