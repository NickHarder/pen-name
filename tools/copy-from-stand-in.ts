/**
 * Copy Stand-In's detectors, their lists and their tests from a checkout of the Stand-In repository,
 * so both extensions find the same details. Only the import paths change on the way; everything
 * else is edited in Stand-In.
 *
 * Run: `node tools/copy-from-stand-in.ts ../stand-in`, then `npm run format && npm test`.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Stand-In's core files that find and replace details; the rest is about chat sites. */
const DETECTOR_FILES =
  /^(?:custom-terms|detect-[\w-]+|first-names|foreign-words|rewrite|sha256|stand-ins|text-tools|types)\.ts$/;

/** The tests of those files. */
const TEST_FILES = ["custom-terms", "everyday-messages", "numbered-ids", "rewrite"];

const standIn = resolve(process.argv[2] ?? "../stand-in");

/** Copy one file, its imports pointed at where the copies are. */
function copy(from: string, to: string, imports: readonly [string, string]): void {
  const source = readFileSync(join(standIn, from), "utf8");
  writeFileSync(join(REPOSITORY_ROOT, to), source.replaceAll(imports[0], imports[1]));
}

for (const name of readdirSync(join(standIn, "src/core"))) {
  if (DETECTOR_FILES.test(name)) {
    copy(`src/core/${name}`, `src/core/stand-in/${name}`, ['"../data/', '"../../data/']);
  }
}
for (const name of readdirSync(join(standIn, "src/data"))) {
  copy(`src/data/${name}`, `src/data/${name}`, ["\u0000", ""]);
}
for (const name of TEST_FILES) {
  copy(`tests/${name}.test.ts`, `tests/stand-in/${name}.test.ts`, [
    '"../src/core/',
    '"../../src/core/stand-in/',
  ]);
}
