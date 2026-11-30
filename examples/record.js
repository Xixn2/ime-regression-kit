const byId = (id) => document.getElementById(id);
const sample = byId("sample");
const events = [];
let recording = false;
byId("start").onclick = () => {
  events.length = 0;
  byId("preview").value = "";
  recording = true;
  sample.disabled = false;
  sample.value = "";
  byId("save").disabled = true;
  byId("status").textContent = "Recording one composition.";
  sample.focus();
};
for (const type of [
  "compositionstart",
  "compositionupdate",
  "compositionend",
]) {
  sample.addEventListener(type, (event) => {
    if (!recording) return;
    events.push({ type, data: event.data });
    if (type === "compositionend") {
      recording = false;
      const complete =
        Boolean(event.data) &&
        events.some((row) => row.type === "compositionupdate" && row.data);
      byId("save").disabled = !complete;
      byId("preview").value = JSON.stringify(
        { version: 1, platform: byId("platform").value, events },
        null,
        2,
      );
      byId("status").textContent = complete
        ? "Ready to download."
        : "No complete pre-edit sequence was observed. Start again using an IME.";
    }
  });
}
byId("save").onclick = () => {
  const file = { version: 1, platform: byId("platform").value, events };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "ime-recording.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};
