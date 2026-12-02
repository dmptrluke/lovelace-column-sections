import { readFile } from "node:fs/promises";
import { build } from "esbuild";

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const license = await readFile(new URL("../LICENSE", import.meta.url), "utf8");

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  outfile: "dist/column-sections.js",
  legalComments: "none",
  banner: { js: `/*! Column Sections v${version}\n${license.trimEnd()}\n*/` },
  logLevel: "info",
});
