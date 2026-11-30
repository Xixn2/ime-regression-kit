import { readFile, writeFile } from "node:fs/promises";
const [html, style, js] = await Promise.all(
  ["record.html", "record.css", "record.js"].map((name) =>
    readFile("examples/" + name, "utf8"),
  ),
);
await writeFile(
  "dist/recorder.html",
  html
    .replace(
      /<link[^>]+href="record.css"[^>]*>/,
      () => "<style>" + style + "</style>",
    )
    .replace(
      '<script src="record.js"></script>',
      () => "<script>" + js + "</script>",
    ),
);
