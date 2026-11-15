import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = join(root, "public");
const workerPath = join(root, "src/index.js");
const files = {};
const types = {};
for (const name of readdirSync(publicDir).sort()) {
  const body = readFileSync(join(publicDir, name), "utf8");
  const key = `/${name}`;
  files[key] = body;
  if (name.endsWith(".css")) types[key] = "text/css; charset=utf-8";
  else if (name.endsWith(".js")) types[key] = "text/javascript; charset=utf-8";
  else types[key] = "text/html; charset=utf-8";
}
const worker = readFileSync(workerPath, "utf8");
const block = `/* INLINE_PUBLIC_START */\nconst FILES = ${JSON.stringify(files)};\nconst TYPES = ${JSON.stringify(types)};\n/* INLINE_PUBLIC_END */`;
if (!worker.includes("INLINE_PUBLIC_START")) {
  throw new Error("site worker is missing INLINE_PUBLIC_START markers");
}
const next = worker.replace(/\/\* INLINE_PUBLIC_START \*\/[\s\S]*?\/\* INLINE_PUBLIC_END \*\//, block);
writeFileSync(workerPath, next);
console.log(`inlined ${Object.keys(files).join(", ")} into ${workerPath}`);
