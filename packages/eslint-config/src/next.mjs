import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { gatoRules, ignores } from "./rules.mjs";

// WHY: eslint-config-next/typescript brings its own typescript-eslint plugin, so this variant does not spread
// base (which registers the same plugin name again).
const filesNextConfigLoads = [
  "next.config.ts",
  "src/gato.next.ts",
  "src/shared/lib/next-config/**",
];

const noAliasInFilesNextConfigLoads = {
  files: filesNextConfigLoads,
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            regex: "^@/",
            message:
              "next.config.ts loads this file without the @/ alias; use a relative import",
          },
        ],
      },
    ],
  },
};

const next = [
  { ignores },
  js.configs.recommended,
  ...nextVitals,
  ...nextTs,
  ...gatoRules,
  noAliasInFilesNextConfigLoads,
];

export default next;
