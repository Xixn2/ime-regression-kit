import type { Composition } from "./index.js";

// Playwright serializes this entire function into the target document.
export async function replayEvents(
  element: Element,
  opts: { sequence: Composition; enter: boolean },
) {
  const field =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
      ? element
      : null;
  const root = element.getRootNode();
  const focused = () => {
    if (
      !element.isConnected ||
      !(root instanceof Document || root instanceof ShadowRoot) ||
      root.activeElement !== element
    )
      throw new Error("composition target lost focus or was replaced");
  };
  let start = 0;
  let end = 0;
  let range: Range | undefined;
  if (field) {
    if (field.selectionStart === null || field.selectionEnd === null)
      throw new Error(
        "this input type does not expose a text selection for DOM replay",
      );
    start = field.selectionStart;
    end = field.selectionEnd;
  } else {
    const selection = window.getSelection();
    if (!selection?.rangeCount)
      throw new Error("contenteditable target needs a caret");
    range = selection.getRangeAt(0).cloneRange();
    if (!element.contains(range.commonAncestorContainer))
      throw new Error("selection is outside the editable target");
  }
  let previous = field ? field.value.slice(start, end) : range?.toString();
  function replace(text: string) {
    focused();
    if (field) {
      if (field.value.slice(start, end) !== previous)
        throw new Error("application replaced the composing text");
      field.setRangeText(text, start, end, "end");
      end = start + text.length;
    } else if (range) {
      if (
        !element.contains(range.commonAncestorContainer) ||
        range.toString() !== previous
      )
        throw new Error("application replaced the composing range");
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.selectNodeContents(node);
      const caret = range.cloneRange();
      caret.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(caret);
    }
    previous = text;
  }
  function composition(type: string, data: string) {
    focused();
    element.dispatchEvent(
      new CompositionEvent(type, { data, bubbles: true, composed: true }),
    );
  }
  function input(type: string, data: string) {
    focused();
    element.dispatchEvent(
      new InputEvent(type, {
        data,
        inputType: "insertCompositionText",
        isComposing: true,
        bubbles: true,
        composed: true,
      }),
    );
  }
  function update(text: string) {
    composition("compositionupdate", text);
    input("beforeinput", text);
    replace(text);
    input("input", text);
  }
  composition("compositionstart", "");
  for (const text of opts.sequence.updates) {
    update(text);
    await Promise.resolve();
  }
  if (opts.enter) {
    for (const type of ["keydown", "keyup"]) {
      focused();
      element.dispatchEvent(
        new KeyboardEvent(type, {
          key: "Enter",
          code: "Enter",
          isComposing: true,
          bubbles: true,
          cancelable: true,
          composed: true,
        }),
      );
    }
  }
  if (previous !== opts.sequence.commit) update(opts.sequence.commit);
  composition("compositionend", opts.sequence.commit);
}
