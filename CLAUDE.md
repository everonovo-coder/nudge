# Working on Nudge

Nudge is a personal ADHD app: a phone web app (PWA) in plain JavaScript, with no build step and no server. It's hosted on GitHub Pages from `main` at https://everonovo-coder.github.io/nudge/ and installed on the owner's Android phone from Firefox.

## Ground rules

- **This repository is public.** Never commit personal details: names, the owner's real tasks or musts, money amounts tied to them, their health or medication details, ID or account numbers, add links (`#add=`), or links to their Claude projects. Tests use made-up data. `settings.js` is public too.
- Before every push, read the diff for anything personal, and ask the owner whether there are private words to check for. Commit and push only when the owner asks.
- The owner's data lives only in their phone's browser (`localStorage` key `nudge-local-v1`). Nothing here can see it, so a change must never break existing data or older backups.
- Plain wording, no quips. 12-hour times. Dark, IBM Plex, one accent colour per page. One-tap actions where possible. Nothing may scroll sideways at 360 px wide.
- Medication facts (the timing table in `pages/fuel.js`, the med guide in `pages/meds.js`) come from Health Canada product monographs and CADDRA. Don't add a medical claim without a source. Treatment decisions belong to the prescriber.

## How it fits together

- `index.html` holds all the CSS and the script tags. Scripts are classic (no modules) and share one global scope; `settings.js` and `core.js` load first, then the pages.
- `settings.js` sets `CONFIG`; `core.js` fills any missing key from `CONFIG_DEFAULTS`.
- `core.js`: the saved state `S` (`fresh()` for a new install, `upgrade()` brings old data up to date), `save()` and `commit()`, the `h()` DOM helper, pages and bottom sheets, navigation (Home is the hub; `go(page)`), add links (`decodeAdd`, `applyAdd`), and boot.
- Each page registers `PAGES.<name> = { theme, render() }` and redraws in full on every change. Inputs with `data-keep` keep half-typed text across redraws.
- `pages/`: `home.js` (Home, the must with call and form mode, lists, Plan tomorrow, calendar files, Status), `fuel.js` (caffeine and medication timing), `meds.js` (My meds, how it worked, med guide), `health.js`, `balance.js`, `card.js` (the credit card on Balance), `stuck.js`, `rest.js`, `more.js` (Backup), `notes.js` (patch notes), `claude.js` (Send to Claude), `auto.js` (Auto: repeating items, times on items, must roll-over, dose reminder, Home's Now card, and the Auto settings page; its settings are saved in `S.auto`, on the phone).
- Auto runs inside the app only (`runAuto` in `core.js`: at boot, when the app comes back into view, and when a new day starts). Firefox on Android can't show a notification at a set time while the app is closed without a server, and there is no server, so nothing is scheduled outside the app.
- `sw.js`: network first, falling back to the saved copy after 4 seconds. The cache name carries the version.

## The link to the owner's ADHD project

- Send to Claude (`pages/claude.js`) builds a plain-text "Nudge update" that the owner pastes into their Claude project. Money is left out on purpose.
- The project sends things back as add links: `https://everonovo-coder.github.io/nudge/#add=` followed by base64url JSON `{ v: 1, id, title?, must?, items?, meds?, xp? }`. They only ever add, never replace (see `applyAdd`). Keep the format backward compatible: links already sent must keep working.
- Since V5.18 an item in `items` can also have `repeat` (`'daily'`, `'weekly'` or `'monthly'`) and `time` (`'HH:MM'`, when it can be done).

## Releasing a version

Version numbers (pick the number yourself; the owner shouldn't have to):

- A bug fix or small tweak bumps the last part: 5.9 to 5.9.1, then 5.9.2.
- A new feature or a rework bumps the middle part and drops the last: 5.9.2 to 5.10, then 5.11. A big redesign bumps the first: 6.0.
- Versions never go backwards. They compare part by part (`verCmp` in `pages/notes.js`), so 5.10 is newer than 5.9.

1. Bump `VERSION` in `core.js`, every `?v=` in `index.html`, and `CACHE` and `V` in `sw.js` to the same number. A new file goes in both `index.html` and the `FILES` list in `sw.js`.
2. Add an entry at the top of `NOTES` in `pages/notes.js`, dated in the owner's local time (Eastern). Home shows "Updated to" once after each release.
3. New saved fields go in `fresh()`, and `upgrade()` must handle data that doesn't have them.
4. Run `bash tests/run.sh`; every suite must pass. Add or update tests for what changed.
5. Check the diff for personal details, commit, push to `main`. The "Test and deploy" workflow runs every suite again and deploys only if they all pass, in about five minutes (`gh run list`). If it fails, the live app stays on the last good version. The installed app picks up the new version the next time it's opened.

## Tests

`bash tests/run.sh` serves this folder on port 8123 and runs each suite in Chromium with Playwright, at phone size, on a fixed clock in Eastern time. Screenshots go to the system temp folder (set `OUT` to change that).

`.github/workflows/test-and-deploy.yml` runs the same suites on every push and pull request to `main`, with Playwright pinned to the version the tests were written against. Pages' source is "GitHub Actions", so nothing deploys while a suite fails.
