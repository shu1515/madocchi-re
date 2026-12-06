// Build script: assemble the single-file index.html from src/.
// Usage: node build.mjs
// Sources are the source of truth; index.html is a generated artifact.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\n$/, "");

// CSS files, concatenated in this order into the <style> block.
const CSS_FILES = ["src/css/main.css"];
// JS files, concatenated in this order into the main <script> block.
// They are fragments of one IIFE (core.js opens it, main.js closes it),
// so the order must not change.
const JS_FILES = [
  "src/js/core.js",
  "src/js/storage.js",
  "src/js/windows.js",
  "src/js/player.js",
  "src/js/layout.js",
  "src/js/swap.js",
  "src/js/danmaku.js",
  "src/js/favorites.js",
  "src/js/toolbar.js",
  "src/js/volume-controls.js",
  "src/js/theater.js",
  "src/js/devices.js",
  "src/js/extension.js",
  "src/js/main.js",
];

let out = read("src/template.html");
out = out.replace("/*__CSS__*/", () => CSS_FILES.map(read).join("\n"));
out = out.replace("/*__MAIN__*/", () => JS_FILES.map(read).join("\n"));
writeFileSync(join(root, "index.html"), out + "\n");
console.log("built index.html", Buffer.byteLength(out + "\n"), "bytes");
