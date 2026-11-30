(async function () {
  async function report(ok, detail) {
    await fetch("/_result", {
      method: "POST",
      body: JSON.stringify({ ok, detail, userAgent: navigator.userAgent }),
    });
  }
  try {
    document.querySelector("#start").click();
    const sample = document.querySelector("#sample");
    for (const [type, data] of [
      ["compositionstart", ""],
      ["compositionupdate", "하"],
      ["compositionend", "한"],
    ]) {
      sample.dispatchEvent(new CompositionEvent(type, { data, bubbles: true }));
    }
    const recording = JSON.parse(document.querySelector("#preview").value);
    await report(
      recording.events.length === 3 &&
        !document.querySelector("#save").disabled,
      recording.events[2].data,
    );
  } catch (error) {
    await report(false, String(error));
  }
})();
