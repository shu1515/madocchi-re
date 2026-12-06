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

let out = read("src/template.html");
out = out.replace("/*__CSS__*/", () => CSS_FILES.map(read).join("\n"));
writeFileSync(join(root, "index.html"), out + "\n");
console.log("built index.html", Buffer.byteLength(out + "\n"), "bytes");
