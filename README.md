# Pen Name

A Chrome extension for posting without your name. It points out the habits in your writing that
could link an anonymous post back to you, and fixes them. Nothing leaves your browser.

A sibling of Stand-In: Stand-In hides facts about you from an AI chat; Pen Name hides how you
write, wherever you post (a throwaway account, a forum, an employer review, a tip).

- **Opened when asked, never on its own**: the toolbar button ("Check what I'm writing"), the
  right-click item on a text box, or Alt+Shift+K. Each puts the content script in the current tab
  through `activeTab`; the extension has no host permissions and no content script in its manifest.
- **The panel** (bottom right, in a closed shadow root) lists the tells of the focused box, grouped:
  details about you (Stand-In's detectors), phrases from your usual writing, pet phrases and
  filler, British or American spelling, regional words, shorthand, punctuation habits, emoji and
  laughter, greetings and sign-offs, and the formats of dates, money and units. Each shows where it
  is in the post, and most have a one-click fix; "Fix all" makes every fix. It checks again as you
  type. A meter says how much the post gives away, and one line says what it can't promise.
  Asked again while it's open, it moves the keyboard focus between the box and the panel; Esc
  closes it; "Undo" takes back a fix. A live region reads out the count of tells, and
  each fix button is named by what it fixes. The end-to-end test runs axe-core on every page of
  the extension, light and dark.
- **Fixes touch only the words that differ** (`src/core/text-diff.ts`, `src/page/composer.ts`), so
  links and formatting stay, and are announced to rich editors as typing is, so the site sends what
  the box shows. The end-to-end test runs them in Lexical, ProseMirror and Quill.
- **What isn't the writer's own words is left alone**: links, code, @names and quoted lines
  (`src/core/others-words.ts`). `tests/kept-as-written.test.ts` lists what must not be flagged.
- **Languages**: English, Spanish, French, German and Portuguese, told apart by their commonest
  words (`src/core/languages/`). In any other language only names, numbers, punctuation, emoji and
  money are checked, and the panel says so.
- **Your usual writing**: on the settings page, paste things you've written under your own name.
  Habits a post shares with them are marked and count double, and phrases of three words or more
  that both share are listed.
- **The writing pad** (`pad.html`): the same checks on a page of the extension's own, with Copy,
  "Put back in the box" when opened from a page, and **Rewrite in a plain voice** where Chrome has
  its built-in language model (the Prompt API, Chrome 138+ on capable computers). The rewrite runs
  on the computer; where Chrome has no model the button is hidden, in the pad and in the panel.

The plan it carries out is "Plan: Pen Name" in the project's ideas doc. Not built yet: a check
of sentence rhythm against the usual writing; word lists for more languages.

## Commands

```bash
npm install
npm run typecheck && npm run lint && npm test   # strict tsc, Biome, the checks' unit tests
npm run e2e                                     # build, then the extension in Chromium on made-up forum pages
npm run build                                   # dist/, to load unpacked at chrome://extensions
node tools/copy-from-stand-in.ts ../stand-in   # bring over Stand-In's detectors, lists and their tests
npm run package                                 # pen-name-<version>.zip for the Web Store
node tools/make-icons.ts                        # redraw the PNG icons from src/icons/*.svg
node tools/make-store-images.ts                 # after a build: the store screenshots and tiles
node tools/make-promo-videos.ts                 # after a build: the trailer, the 15-second cut and the upright short
```

## Layout

| Path | What it is |
|---|---|
| `src/core/check-*.ts` | The checks, one file per kind of habit, and `check-writing.ts`, which runs them, compares with the usual writing and rates the post. Pure; no browser objects. |
| `src/core/stand-in/`, `src/data/` | Stand-In's detectors and lists, copied from the Stand-In repository by `tools/copy-from-stand-in.ts`. `places.ts` and `first-names.ts` come from GeoNames (CC BY 4.0) and the Moby lists (public domain); `less-common-first-names.ts` from the US Social Security lists (CC0). |
| `src/core/plain-voice.ts`, `src/plain-voice-model.ts` | The rewrite's instructions and the call to Chrome's built-in model. |
| `src/page/` | What runs in a page: the panel, the tells list (shared with the pad and the welcome page), the box adapter. |
| `dist/checks.js` | The checks and their lists, built once (`tools/build-extension.ts`) and shared by the content script, the pad and the welcome page. |
| `src/content-script.ts`, `src/background.ts` | The injected script that opens the panel; the service worker with the right-click item, the shortcut and the hand-off to the pad. |
| `src/popup.*`, `src/options.*`, `src/pad.*`, `src/welcome.*`, `src/privacy.html` | The family's popup, settings page, writing pad, welcome page (with a try-it box) and privacy page. |
| `store/`, `docs/store/listing.md` | The store images, the made-up forum page they're taken on, and the listing's text. |
