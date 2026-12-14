---
name: verify-home
description: Hand finished work to a human for acceptance through verify-home. Use when the user asks for a verification or acceptance checklist (验收单, 验收), wants to check finished work from a phone or another computer, asks to publish an HTML page or static site as a link, or says they have finished reviewing and the results should be read back.
---

# verify-home

Send the user a short checklist of what only a human can confirm, then act on the results.

Every command goes through `scripts/verify-home.sh` next to this file. Run it with `sh <skill directory>/scripts/verify-home.sh`. If it reports several configured projects, choose the one that matches this repository with `--project SLUG`; ask when it is unclear. Never print the token or copy it into the repository.

Checklists live on a verify-home server or in a GitHub repository; `check` tells which. The commands are the same, and the differences are marked **GitHub** below.

## Create a checklist

1. Read the change, the code around it and its tests. Do not judge test coverage from the diff alone.
2. List what could still go wrong and rate it by consequence:
   - `crit`: costs money, leaks or loses data, or is hard to undo.
   - `warn`: edge cases, permissions, compatibility, neighbouring features.
   - `calm`: visuals, wording, accessibility.
3. Drop what deterministic tests already prove and what anyone would notice at once in normal use. Keep what depends on real services, devices, browsers, existing data or human eyes.
4. Write the remaining items to a temporary JSON file outside the repository and run `push FILE.json`.
5. Give the user the returned `checklistUrl` with one sentence on what needs their attention, then end your turn. Do not poll. **GitHub**: if the output says `"publicRepository": true`, mention that anyone can read the checklist, notes and screenshots.

If nothing is left after step 3, say so instead of inventing checks.

### Writing good items

- Aim for 3–8 items. Each one covers a single failure.
- Write in the user's language.
- Give every item three fields: the **action** (where to start, what to click or enter, which data), the **expected** result (something visible, with `"tone": "expect"`), and what to **report on failure** (screenshot, ID, time, log, with `"tone": "fail"`).
- Put any links the user needs, such as a preview address, in the action or in `path`.
- Set `needsScreenshot` only when a picture is useful evidence.
- Never write "check that it works" or "make sure nothing broke".

### Format

Unknown properties are rejected. **GitHub**: only the JSON syntax and the slug are checked when you push, so follow the format closely or the page cannot show the checklist.

```json
{
  "slug": "checkout-retry",
  "title": "Checkout retry",
  "requirementKey": "PAY-142",
  "lede": "Only what the automated tests cannot cover.",
  "groups": [
    {
      "key": "money",
      "title": "Money and data",
      "risk": "crit",
      "layout": "card",
      "items": [
        {
          "key": "double-click",
          "title": "Double-clicking Pay charges once",
          "path": "/checkout",
          "needsScreenshot": true,
          "fields": [
            { "label": "Action", "text": "With the test merchant, double-click Pay on the confirmation page." },
            { "label": "Expected", "text": "One charge and one order number.", "tone": "expect" },
            { "label": "If it fails", "text": "Order number, time and a screenshot of the result page.", "tone": "fail" }
          ]
        }
      ]
    }
  ]
}
```

| Property | Rules |
| --- | --- |
| `slug` | Required. Lowercase letters, digits and hyphens, up to 120. Identifies the checklist within the project. |
| `title` | Required, up to 255. |
| `requirementKey` | Required, up to 128. Use the ticket number, or a short name for the feature. |
| `lede`, group `note` | Optional, up to 2,000. |
| `groups` | 1–40. `key` up to 32 and unique. `risk` is `crit`, `warn` or `calm`. `layout` is `card` (default) or `compact`. |
| `items` | 1–60 per group. `key` up to 64 and unique in the whole checklist. |
| `path` | Optional, up to 500. |
| `fields` | 1–8. `label` up to 40, `text` up to 1,000, `tone` is `expect` or `fail`. |

## Read the results

When the user says they are done, run `feedback SLUG`.

- `submittedAt: null` means the review has not been handed back. Tell the user, and do not change code based on it.
- `counts` covers every item. `items` leaves out those that passed without a note or screenshots, so a missing item is a pass.
- Fix `failed` items first. Read their `note` and open the attached screenshots before asking for more. Screenshot links expire after a few minutes; run the command again for new ones. **GitHub**: screenshots have a `path` instead of a link. `screenshot PATH` downloads one and prints the local file.
- `skipped` and `pending` are not passes. Report them separately.
- `staleNote: true` means the note was written before the item last changed.

## Send another round

After fixing, push again with the **same `slug` and item `key`s**. Results of unchanged items are kept. Changing an item's text, path or fields resets it to pending, so to have a fixed item checked again, update its text to say what changed. Items you leave out are deleted along with their screenshots.

## Publish a page

`preview FILE TITLE` publishes one `.html` file or a `.zip` with `index.html` at its root, and returns `previewUrl` and `id`. To update the same link, pass the `id` as the third argument.

Anyone with the link can open it, and it does not expire, so do not publish secrets. Use relative asset paths. Pages run in a sandbox without network requests, cookies or local storage, up to 20 MiB.

**GitHub**: only a single `.html` file works, so put CSS, scripts and images inside it. The page lives in the repository: with `"publicRepository": false` only people with access to it can open the link, with `true` anyone can read it on GitHub.
