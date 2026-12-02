import { readFile } from "node:fs/promises";
import { build } from "esbuild";

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const license = await readFile(new URL("../LICENSE", import.meta.url), "utf8");

const { metafile } = await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  metafile: true,
  format: "iife",
  target: "es2022",
  outfile: "dist/column-sections.js",
  legalComments: "none",
  banner: { js: `/*! Column Sections v${version}\n${license.trimEnd()}\n*/` },
  logLevel: "info",
});

// Keep the production bundle dependency-free by rejecting non-source modules and external imports.
const unexpectedInputs = Object.keys(metafile.inputs).filter((path) => !path.startsWith("src/"));
const externalImports = Object.values(metafile.outputs).flatMap((output) =>
  output.imports.filter((entry) => entry.external).map((entry) => entry.path),
);
if (unexpectedInputs.length || externalImports.length) {
  throw new Error(
    "Unexpected production bundle dependencies: " +
      [...unexpectedInputs, ...externalImports].join(", "),
  );
}
