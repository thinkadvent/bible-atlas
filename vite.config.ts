import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // Both HTML entries are real files. Do not hide broken Pages URLs behind
  // Vite's single-page fallback when previewing a project subdirectory.
  appType: "mpa",
  base: "./",
  build:
    mode === "portable"
      ? {}
      : {
          rolldownOptions: { input: ["index.html", "editor.html"] },
        },
  server: {
    fs: {
      // Keep private source texts out of the dev server as well as the build.
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/scripture.local/**",
      ],
    },
  },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
}));
