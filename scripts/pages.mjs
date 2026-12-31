import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { build } from "vite";

const outDir = "release/pages";
const cache = await mkdtemp(join(tmpdir(), "atlas-pages-"));
try {
  // Keep the full pixel dimensions and projection. Vite hashes the compressed
  // bytes, so updating the map also invalidates the browser's cached image.
  const relief = join(cache, "relief.webp");
  await sharp("data/maps/relief.webp").webp({ quality: 83 }).toFile(relief);
  await build({
    mode: "pages",
    publicDir: false,
    resolve: { alias: { "/data/maps/relief.webp": relief } },
    build: { outDir, emptyOutDir: true },
    plugins: [{
      name: "pages-icons",
      transformIndexHtml() {
        return ["icon", "apple-touch-icon"].map((rel) => ({
          tag: "link",
          attrs: { rel, href: "./icon.png" },
        }));
      },
    }],
  });
  await Promise.all([
    cp("public/licenses", join(outDir, "licenses"), { recursive: true }),
    writeFile(join(outDir, ".nojekyll"), ""),
    sharp("assets/desktop/icon.svg").flatten({ background: "#fcf7eb" })
      .resize(180, 180).png().toFile(join(outDir, "icon.png")),
  ]);
} finally {
  await rm(cache, { recursive: true, force: true });
}
