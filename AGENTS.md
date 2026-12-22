# Pen Name: instructions for coding agents

Read `README.md` first. Before a commit: `npm run typecheck && npm run lint && npm test`, and
`npm run e2e` when anything under `src/page/`, `src/content-script.ts` or the manifest changes.

- Strict TypeScript, Biome, `.ts` suffixes on relative imports. Names say what the thing is; a doc
  comment on every module, class, function and exported constant.
- Test first under `tests/` with vitest. Never weaken a test to make it pass.
- `src/core/` is pure: no `chrome`, no DOM, no network. Every check returns tells with ranges and,
  when a mechanical fix is safe, edits.
- `src/core/stand-in/` and `src/data/` are copied from the Stand-In repository; change them there
  first and run `node tools/copy-from-stand-in.ts`, so the two extensions find the same details.
- The page is hostile: build DOM with `src/page/dom.ts`, never with HTML strings (Trusted Types),
  draw only in the closed shadow root, and put text in through `src/page/composer.ts`.
- Pen Name runs on a page only when the person asks (`activeTab`); it has no host permissions and
  no content script in the manifest. Keep it that way.
- Nothing leaves the browser: no `fetch`, no remote code, no analytics, no model of our own (the
  rewrite uses Chrome's built-in one). A new permission needs the owner's say and a line in
  `docs/store/listing.md`.
- It must never claim to make anyone anonymous: it lowers the chance a post is recognised.
- Wording follows the family's brand guide: "your browser", one-line popup instructions, no
  exclamation marks, no "AI", "powerful", "seamless" or "simply" in the extension's own words.
- Conventional Commits. Work on a branch and open a pull request; never push to `main`.
