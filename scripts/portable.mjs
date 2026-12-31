import assert from "node:assert/strict";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { build } from "vite";

// Browsers restrict external module scripts and font files opened over file://.
// Bundle them in the page so the extracted atlas needs no server or network.
async function inline(entry) {
  const result = await build({
    logLevel: "error",
    mode: "portable",
    build: {
      rolldownOptions: { input: entry },
      write: false,
      assetsInlineLimit: () => true,
      cssCodeSplit: false,
      modulePreload: false,
    },
  });
  const files = (Array.isArray(result) ? result : [result]).flatMap(
    (r) => r.output,
  );
  assert.equal(files.length, 3, "免安装版需要单一入口、样式表和脚本");
  const html = files.find((f) => f.fileName === entry).source;
  const css = files.find((f) => f.fileName.endsWith(".css")).source;
  const js = files.find((f) => f.type === "chunk").code;
  const page = html
    .replace(
      /<script[^>]* src="[^"]+"><\/script>/,
      () =>
        `<script type="module">${js.replace(/<\/script/gi, "<\\/script")}</script>`,
    )
    .replace(/<link rel="stylesheet"[^>]+>/, () => `<style>${css}</style>`);
  assert.ok(
    page.includes("<style>") && page.includes('<script type="module">'),
  );
  return page;
}
const target = new URL("../release/portable/", import.meta.url);
await mkdir(target, { recursive: true });
await cp(
  new URL("../public/licenses", import.meta.url),
  new URL("licenses", target),
  { recursive: true },
);
for (const entry of ["index.html", "editor.html"]) {
  await writeFile(new URL(entry, target), await inline(entry));
  console.log(`免安装版：release/portable/${entry}`);
}
