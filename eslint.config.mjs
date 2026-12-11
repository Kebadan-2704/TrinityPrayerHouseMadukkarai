import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/components/**/*.ts", "src/components/**/*.tsx", "src/app/**/*Client.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/server/*", "**/lib/server/*"],
              message: "Server-only modules cannot be imported into client components.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/lib/server/**/*.ts", "src/app/api/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Use node:crypto (randomBytes/randomUUID) for server tokens or randomness.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "TrinityPrayerHouseMadukkarai/**",
  ]),
]);

export default eslintConfig;
