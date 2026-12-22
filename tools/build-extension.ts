/**
 * Build the extension into `dist/`, the folder Chrome loads unpacked and the end-to-end test runs:
 *
 * - `manifest.json`, copied from `src/`;
 * - `content-script.js`, `background.js`, `popup.js`, `options.js`, `welcome.js` and `pad.js`, each bundled
 *   into one classic script (a content script declared in the manifest cannot import);
 * - `checks.js`, the checks and their word lists, once, for the three scripts that use them: they
 *   are most of the package. The pages load it with a tag, and the content script goes in after it;
 * - the pages (`popup.html`, `options.html`, `welcome.html`, `pad.html`, `privacy.html`) and their
 *   `page-style.css`, copied;
 * - `icons/`, the PNGs the manifest names (`tools/make-icons.ts` draws them).
 *
 * Run: `node tools/build-extension.ts` (or `npm run build`).
 */
import { copyFileSync, cpSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { rolldown } from "rolldown";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Where the extension's source is. */
const SOURCE_FOLDER = join(REPOSITORY_ROOT, "src");

/** Where the built extension goes; it is rebuilt whole each time. */
export const BUILT_EXTENSION_FOLDER = join(REPOSITORY_ROOT, "dist");

/** The scripts to bundle, by entry. */
const SCRIPT_ENTRIES = [
  "content-script",
  "background",
  "popup",
  "options",
  "welcome",
  "pad",
] as const;

/** The files copied as they are. */
const COPIED_FILES = [
  "manifest.json",
  "popup.html",
  "options.html",
  "welcome.html",
  "pad.html",
  "privacy.html",
  "page-style.css",
] as const;

/** The checks, with the word lists they read: too big to bundle into each script. */
const CHECKS_FILE = join(SOURCE_FOLDER, "core", "check-writing.ts");

/** The global `checks.js` leaves the checks in, in a page's or the content script's own world. */
const CHECKS_GLOBAL = "penNameChecks";

/** Whether an import is of the checks. */
function isChecks(id: string): boolean {
  return id.endsWith("/core/check-writing.ts");
}

/** Write `checks.js`. */
async function bundleChecks(): Promise<void> {
  const bundle = await rolldown({ input: CHECKS_FILE });
  try {
    await bundle.write({
      file: join(BUILT_EXTENSION_FOLDER, "checks.js"),
      format: "iife",
      name: CHECKS_GLOBAL,
      minify: true,
    });
  } finally {
    await bundle.close();
  }
}

/** Bundle one entry of `src/` into one classic script in `dist/`. */
async function bundleScript(entryName: string): Promise<void> {
  const bundle = await rolldown({
    input: join(SOURCE_FOLDER, `${entryName}.ts`),
    external: isChecks,
  });
  try {
    await bundle.write({
      file: join(BUILT_EXTENSION_FOLDER, `${entryName}.js`),
      format: "iife",
      globals: (id) => (isChecks(id) ? CHECKS_GLOBAL : id),
      minify: true,
    });
  } finally {
    await bundle.close();
  }
}

/** Write `dist/` from `src/`. */
async function main(): Promise<void> {
  rmSync(BUILT_EXTENSION_FOLDER, { recursive: true, force: true });
  mkdirSync(BUILT_EXTENSION_FOLDER, { recursive: true });
  for (const fileName of COPIED_FILES) {
    copyFileSync(join(SOURCE_FOLDER, fileName), join(BUILT_EXTENSION_FOLDER, fileName));
  }
  await bundleChecks();
  for (const entryName of SCRIPT_ENTRIES) {
    await bundleScript(entryName);
  }
  cpSync(join(SOURCE_FOLDER, "icons"), join(BUILT_EXTENSION_FOLDER, "icons"), {
    recursive: true,
    filter: (sourcePath) => !sourcePath.endsWith(".svg"),
  });
  console.log(`built the extension in ${BUILT_EXTENSION_FOLDER}`);
}

await main();
