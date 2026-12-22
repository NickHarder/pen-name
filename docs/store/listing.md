# Pen Name: Chrome Web Store listing

## Name

Pen Name

## Summary (121 characters; the manifest's description)

Points out the writing habits that could give you away in an anonymous post, and fixes them. Nothing leaves your browser.

## Description

Points out the writing habits that could link an anonymous post back to you, and fixes them.

- Checks the box you're writing in when you ask: the toolbar button, the right-click menu or Alt+Shift+K.
- Finds details about you: names, places, schools, employers, ages and contact details.
- Finds the habits people recognise: pet phrases, British or American spelling, regional words, shorthand like "tbh", ellipses, "!!", emoji, greetings and sign-offs.
- Points out dates, money and units that say where you live.
- Fixes each one in a click, or all at once, and undoes it as easily. Your links and formatting stay.
- Compares a post with your usual writing, if you paste some in the settings, and marks what they share.
- Rewrites a post in a plain voice where Chrome has its built-in language model. It runs on your computer.

Works on posts in English, Spanish, French, German and Portuguese, on nearly any site. Where Chrome won't let it read a box, use its writing pad.

Pen Name lowers the chance your writing is recognised. It can't promise anonymity, and it doesn't hide your account or your connection. It reads only the box you ask it to check, has no server, makes no network requests and keeps nothing but its settings. Nothing leaves your browser.

## Category

Privacy & Security (Tools as a second choice).

## Single purpose

Checks a post the person is writing for habits and details that could identify its author, and
rewrites them in plainer words in the page.

## Permission justifications

- **activeTab** and **scripting**: when the person clicks "Check what I'm writing", picks the
  right-click item or presses the shortcut, Pen Name puts its script in that tab to read the box
  they're writing in, show its panel and make the fixes there. It has no access to any site
  otherwise.
- **storage**: keeps the person's settings (the spelling to fix toward, what to check) and the
  usual writing they paste on the settings page, in local storage on the device; and, in session
  memory, a post handed from a page to the writing pad.
- **contextMenus**: adds "Check my writing with Pen Name" to the right-click menu on text boxes.

## Remote code

No. Every script, rule and list is in the package, and the extension pages' content security policy
allows no connection and no script from anywhere else. The plain-voice rewrite calls Chrome's own
built-in language model through the Prompt API; Pen Name downloads no model and no code.

## Data usage (privacy practices tab)

Chrome's [user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
asks for data to be disclosed even when it is only handled on the device, so tick what Pen Name
reads or keeps:

- **Personally identifiable information**: the names, addresses, contact details and ID numbers it
  looks for in the post being checked, and any in the usual writing the person pastes.
- **Financial and payment information**: the card and bank account numbers it looks for in the post.
- **Authentication information**: the secret keys it looks for in the post.
- **Personal communications**: the box being checked can hold a message, and the usual writing can
  hold emails and messages.
- **Website content**: the text of the box the person asks it to check.

None of it is sent anywhere. The post is read in the page's memory and not kept; one handed to the
writing pad waits in the browser's session memory until the pad opens. The usual writing stays in the
extension's local storage on the device, never synced.

- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single
  purpose; not used for creditworthiness or lending.

## Privacy policy URL

https://nickharder.github.io/plot-armor-site/pen-name/privacy.html (a copy of `src/privacy.html`,
kept in the plot-armor-site repository).

## Images and video

Made from the built extension on the made-up forum `store/demo-forum.html`, in the family's frames
(`tools/store-frames.ts`, shared with the other extensions), by `node tools/make-store-images.ts`
and `node tools/make-promo-videos.ts` after `npm run build`:

| File | What it shows |
|---|---|
| `store/images/screenshot-1-effect.png` | "Your writing has a fingerprint." A post with everything Pen Name finds in it marked for the picture, beside a close-up of two findings in its panel. |
| `store/images/screenshot-2-before-after.png` | "Post it without the tells." The post without and with Pen Name's fixes. |
| `store/images/screenshot-3-popup.png` | "Check any post, on any site." The popup. |
| `store/images/screenshot-4-control.png` | "Compare it with how you usually write." A close-up of the phrases a post shares with the usual writing. |
| `store/images/screenshot-5-privacy.png` | "Nothing leaves your browser." No account, no network requests, runs only when asked. |
| `store/images/promo-tile-440x280.png` | Small promo tile: icon and name, full bleed in teal. |
| `store/images/marquee-tile-1400x560.png` | Marquee tile, in teal: icon, name, "An extension by Nick Harder" and a close-up of the panel's findings. |
| `store/promo-trailer.mp4` | 30 seconds, 1920x1080, with music in D major, for the listing's YouTube video, one story in everyday words: "You post without your name." "But your words give you away." (the boss: "That's how Jamie talks!") "Pen Name shows you which words." "It swaps them for plain ones." (the boss: "Who wrote this?"), and the end card. |
| `store/promo-video.mp4` | 15 seconds, 1280x720, with music, for X and LinkedIn, the same story with a one-line post: "Your words give you away." "Pen Name swaps them for plain ones." "Who wrote this?" |
| `store/promo-short.mp4` | The same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok. |

The tells lit in the videos and the fixed post are what the extension's own checks find and write.
The boss and the name Jamie are made up.
The captions are drafts for the owner's review.
