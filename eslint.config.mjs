import js from "@eslint/js";
import globals from "globals";

const noHtmlInjection = ["innerHTML", "outerHTML", "insertAdjacentHTML"].map((property) => ({
  property,
  message: "Usa textContent o crea los nodos con createElement."
}));

export default [
  { ignores: ["node_modules/", "vendor/", "test-results/"] },
  js.configs.recommended,
  {
    files: ["app.js", "app-storage.js", "shared.js", "publicadas/publicadas.js"],
    languageOptions: { sourceType: "script", globals: { ...globals.browser, JSZip: "readonly" } },
    rules: { "no-restricted-properties": ["error", ...noHtmlInjection] }
  },
  {
    files: ["sw.js"],
    languageOptions: { sourceType: "script", globals: globals.serviceworker }
  },
  {
    files: ["scripts/**/*.mjs", "tests/**/*.mjs", "*.config.mjs"],
    languageOptions: { globals: globals.node }
  },
  {
    files: ["tests/e2e/**/*.mjs"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  }
];
