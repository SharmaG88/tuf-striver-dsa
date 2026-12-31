import { build } from "esbuild";

await build({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  outfile: "dist/extension.js",
  sourcemap: false,
  minify: true,
  external: ["vscode"],
  logLevel: "info",
});
