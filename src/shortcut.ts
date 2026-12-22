/**
 * The shortcut the person really has, for the pages that name it. Chrome can leave a suggested
 * shortcut unassigned, without a word, and a person can change it, so no page trusts the manifest.
 */

/** The shortcut's command name, from the manifest. */
export const CHECK_COMMAND = "check-writing";

/** Name the shortcut where a page mentions it, or hide the mention when there is none. */
export async function showShortcut(): Promise<void> {
  const commands = await chrome.commands.getAll();
  const shortcut = commands.find((command) => command.name === CHECK_COMMAND)?.shortcut ?? "";
  for (const name of document.querySelectorAll("[data-shortcut]")) name.textContent = shortcut;
  for (const mention of document.querySelectorAll<HTMLElement>("[data-shortcut-mention]")) {
    mention.hidden = shortcut === "";
  }
}
