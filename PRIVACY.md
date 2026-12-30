# Privacy Policy for Pen Name

**Last updated:** December 30, 2026

Pen Name is a local-first Chrome extension that flags stylometric writing habits and identifying details before you publish an anonymous post, and optionally suggests neutral rewrites using Chrome's built-in on-device language model when available.

## Data Collection and Transmission

- **No accounts or sign-in:** Pen Name does not require or create any user account.
- **No analytics or telemetry:** Pen Name does not collect usage analytics, crash reports, advertising identifiers, or browsing history.
- **No off-device text transmission:** All writing checks run locally inside your browser. Draft text is never sent to external servers, third-party APIs, or the developer. When you trigger an on-demand rewrite, it runs exclusively through Chrome's built-in local on-device model.
- **No sale or sharing of user data:** Pen Name never sells, rents, or transfers user data to third parties.

## Local Browser Storage and Permissions

- **`storage` (`chrome.storage.local` and `chrome.storage.session`):** Stores your extension settings (such as spelling preference and toggled check groups) locally in `chrome.storage.local`, and temporarily hands off a draft between a page panel and the extension's writing pad in `chrome.storage.session` (kept in memory only and cleared immediately after loading or when Chrome closes).
- **`activeTab`, `scripting`, and `contextMenus`:** Used strictly on demand when you click the toolbar button, press the keyboard shortcut, or select the right-click menu item so Pen Name can inspect the active text box on the current page. Pen Name never runs automatically in the background across pages you visit.

## Contact

For privacy questions or issues, email **me@nickharder.dev** or open an issue at https://github.com/NickHarder/pen-name/issues.
