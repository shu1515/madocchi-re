// ESLint flat config (CODING_RULES #6).
// Not installed in this repo by default — run with:  npx eslint src build.mjs scripts
// The site code is a classic (non-module) browser script assembled by
// build.mjs from fragments of one IIFE, so sources are parsed as scripts
// with browser globals. Cross-fragment references are expected (the
// fragments only become a whole after concatenation), hence warnings.
export default [
  {
    files: ["src/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        location: "readonly",
        localStorage: "readonly",
        navigator: "readonly",
        history: "readonly",
        fetch: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        Blob: "readonly",
        Image: "readonly",
        Audio: "readonly",
        WebSocket: "readonly",
        performance: "readonly",
        getComputedStyle: "readonly",
        matchMedia: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        console: "readonly",
      },
    },
    rules: {
      "no-undef": "warn",
      "no-unused-vars": "warn",
      "no-redeclare": "error",
      eqeqeq: "off", // legacy code intentionally uses loose comparisons in places
    },
  },
  {
    files: ["build.mjs", "scripts/*.mjs"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module" },
  },
];
