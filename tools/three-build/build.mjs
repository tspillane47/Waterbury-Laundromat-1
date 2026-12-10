import * as esbuild from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outfile = resolve(here, "../../assets/vendor/three.min.js");

await esbuild.build({
  absWorkingDir: here,
  entryPoints: ["entry.js"],
  bundle: true,
  format: "esm",
  minify: true,
  legalComments: "none",
  target: "es2020",
  outfile
});

const raw = readFileSync(outfile);
const gz = gzipSync(raw, { level: 9 });
writeFileSync(resolve(here, "../../assets/vendor/THREE_VERSION.txt"), "three 0.187.0\n");
console.log("bytes", raw.length);
console.log("gzip", gz.length);
