// Smoke test for the built site (CODING_RULES #7).
// Usage: node scripts/smoke.mjs
// Checks, without a browser:
//   1. build reproducibility — rebuilding from src/ changes nothing
//   2. the concatenated main script and the build scripts parse
//   3. key elements / markers for every feature are present in the build
//   4. all localStorage access lives in src/js/storage.js only
//   5. the version label stays v24 (refactor must not bump it)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
let failures = 0;
const check = (ok, label) => {
  console.log((ok ? "ok   " : "FAIL ") + label);
  if (!ok) failures++;
};

// 1. build reproducibility
const before = readFileSync(join(root, "index.html"));
execFileSync("node", [join(root, "build.mjs")], { stdio: "pipe" });
const after = readFileSync(join(root, "index.html"));
check(sha(before) === sha(after), "build is reproducible (index.html unchanged)");

// 2. syntax: build scripts, and the main script assembled from fragments
for (const f of ["build.mjs", "scripts/smoke.mjs"]) {
  try {
    execFileSync("node", ["--check", join(root, f)], { stdio: "pipe" });
    check(true, "syntax " + f);
  } catch {
    check(false, "syntax " + f);
  }
}
const html = after.toString("utf8");
const m = html.match(
  /<script src="https:\/\/embed\.twitch\.tv\/embed\/v1\.js"><\/script>\n {4}<script>\n([\s\S]*?)\n {4}<\/script>/
);
check(!!m, "main script block found in built index.html");
if (m) {
  const tmp = join(tmpdir(), "madocchi-main-check.js");
  writeFileSync(tmp, m[1]);
  try {
    execFileSync("node", ["--check", tmp], { stdio: "pipe" });
    check(true, "syntax of assembled main script");
  } catch {
    check(false, "syntax of assembled main script");
  } finally {
    rmSync(tmp, { force: true });
  }
}

// 3. feature markers
const markers = [
  "<title>まどっち</title>",
  "v24",
  'id="stage"',
  'id="splitV"',
  'id="splitH"',
  'id="countSeg"',
  'id="theaterBtn"',
  'id="theaterCountSeg"',
  'id="theaterSwapSeg"',
  'id="dmAllBtn"',
  'id="dmColor"',
  'id="dmOpacity"',
  'id="sinkSel"',
  'id="extZip"',
  "https://embed.twitch.tv/embed/v1.js",
  "まどっち音声ブリッジ",
  '"version": "1.4.0"',
];
for (const marker of markers) check(html.includes(marker), "marker " + marker);
check(!html.includes("/*__CSS__*/") && !html.includes("/*__MAIN__*/"), "no placeholders left in build");

// 4. storage centralisation
const jsFiles = readdirSync(join(root, "src/js")).filter((f) => f.endsWith(".js"));
for (const f of jsFiles) {
  const src = readFileSync(join(root, "src/js", f), "utf8");
  if (f === "storage.js") {
    check(/localStorage\.getItem/.test(src) && /localStorage\.setItem/.test(src), "storage.js wraps localStorage");
  } else {
    check(!src.includes("localStorage"), "no localStorage in " + f);
  }
}
check(html.includes('madocchi-multiviewer:v1'), "storage key kept (madocchi-multiviewer:v1)");

console.log(failures ? `\n${failures} check(s) FAILED` : "\nall smoke checks passed");
process.exit(failures ? 1 : 0);
