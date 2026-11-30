import type { Locator, Page } from "playwright";

export interface Composition {
  updates: readonly string[];
  commit: string;
}
export interface InputSample {
  type: string;
  data?: string;
  key?: string;
  composing?: boolean;
}
export const presets = {
  hangul: { updates: ["ㅎ", "하", "한"], commit: "한" },
  kana: { updates: ["に", "にほ", "にほん"], commit: "日本" },
  pinyin: { updates: ["n", "ni", "nih", "nihao"], commit: "你好" },
} as const satisfies Record<string, Composition>;

export function fromCapture(file: unknown): Composition {
  if (
    !file ||
    typeof file !== "object" ||
    !("version" in file) ||
    file.version !== 1 ||
    !("events" in file) ||
    !Array.isArray(file.events)
  )
    throw new Error("expected a version 1 recording");
  const updates: string[] = [];
  let started = false;
  let commit: string | undefined;
  for (const item of file.events) {
    if (!item || typeof item.type !== "string")
      throw new Error("invalid recorded event");
    if (item.type === "compositionstart") {
      if (started) throw new Error("record exactly one composition per file");
      started = true;
    } else if (
      item.type === "compositionupdate" ||
      item.type === "compositionend"
    ) {
      if (!started || commit !== undefined || typeof item.data !== "string")
        throw new Error("invalid composition sequence");
      if (item.type === "compositionend") commit = item.data;
      else if (item.data) updates.push(item.data);
    }
  }
  if (!updates.length || !commit)
    throw new Error("record a complete, nonempty composition");
  return { updates, commit };
}

export interface CompositionResult {
  value: string;
  events: InputSample[];
}
const activePages = new WeakSet<Page>();

export async function compose(
  target: Locator,
  sequence: Composition,
  options: { enterDuringComposition?: boolean } = {},
): Promise<CompositionResult> {
  const page = target.page();
  if (activePages.has(page))
    throw new Error("another composition is active on this page");
  activePages.add(page);
  try {
    return await driveComposition(target, sequence, options);
  } finally {
    activePages.delete(page);
  }
}

async function driveComposition(
  target: Locator,
  sequence: Composition,
  options: { enterDuringComposition?: boolean } = {},
): Promise<CompositionResult> {
  const page = target.page();
  if (page.context().browser()?.browserType().name() !== "chromium") {
    throw new Error("compose requires a Playwright Chromium browser");
  }
  if (
    !sequence.updates.length ||
    !sequence.commit ||
    sequence.updates.some((s) => typeof s !== "string" || !s)
  ) {
    throw new Error(
      "composition requires nonempty update strings and a commit string",
    );
  }
  const handle = await target.elementHandle();
  if (!handle) throw new Error("input element not found");
  const session = await page.context().newCDPSession(page);
  let active = false;
  try {
    const recorder = await handle.evaluateHandle((element) => {
      if (
        window.top !== window ||
        !(element instanceof HTMLElement) ||
        !(
          element.isContentEditable ||
          element instanceof HTMLTextAreaElement ||
          (element instanceof HTMLInputElement &&
            /^(text|search|tel|url|email)$/.test(element.type))
        )
      ) {
        throw new Error("expected a main-frame editable text element");
      }
      if (
        (element instanceof HTMLTextAreaElement ||
          element instanceof HTMLInputElement) &&
        (element.disabled || element.readOnly)
      ) {
        throw new Error("input must be enabled and writable");
      }
      element.focus();
      const events: InputSample[] = [];
      const types = [
        "compositionstart",
        "compositionupdate",
        "compositionend",
        "beforeinput",
        "input",
        "keydown",
        "keyup",
      ];
      const sample = (event: Event) => {
        const row: InputSample = { type: event.type };
        if (event instanceof CompositionEvent || event instanceof InputEvent)
          row.data = event.data ?? "";
        if (event instanceof KeyboardEvent) row.key = event.key;
        if (event instanceof KeyboardEvent || event instanceof InputEvent)
          row.composing = event.isComposing;
        events.push(row);
      };
      for (const type of types) element.addEventListener(type, sample, true);
      return {
        read: () => ({
          events,
          value:
            element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement
              ? element.value
              : (element.textContent ?? ""),
        }),
        stop: () => {
          for (const type of types)
            element.removeEventListener(type, sample, true);
        },
      };
    });
    async function focused() {
      return handle!.evaluate(
        (el) =>
          el.isConnected &&
          el.getRootNode() instanceof Document &&
          document.activeElement === el,
      );
    }
    async function requireFocus() {
      if (!(await focused()))
        throw new Error("composition target lost focus or was replaced");
    }
    try {
      for (const text of sequence.updates) {
        await requireFocus();
        await session.send("Input.imeSetComposition", {
          text,
          selectionStart: text.length,
          selectionEnd: text.length,
        });
        active = true;
      }
      if (options.enterDuringComposition) {
        await requireFocus();
        const key = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
        await session.send("Input.dispatchKeyEvent", {
          type: "rawKeyDown",
          ...key,
        });
        await session.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
      }
      await requireFocus();
      await session.send("Input.insertText", { text: sequence.commit });
      active = false;
      return await recorder.evaluate((r) => r.read());
    } finally {
      if (active && (await focused().catch(() => false))) {
        await session
          .send("Input.imeSetComposition", {
            text: "",
            selectionStart: 0,
            selectionEnd: 0,
          })
          .catch(() => {});
      }
      await recorder.evaluate((r) => r.stop()).catch(() => {});
      await recorder.dispose();
    }
  } finally {
    await session.detach().catch(() => {});
    await handle.dispose();
  }
}
