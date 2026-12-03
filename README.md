# Nudge (local)

Nudge as it is in your project, rebuilt to run on your phone with no Claude, no account and no server. It works offline, and your entries never leave your phone.

**Open it:** https://everonovo-coder.github.io/nudge/

## Pages

Home is the hub. Every other page opens from it and has "← Nudge" to go back (the phone's Back works too).

| Page | Leads with | Logs |
| --- | --- | --- |
| **Home** | Today's must, led by its payoff, with Mark done | The must, Today, Coming up, Done |
| **Status** | Level, XP and the bar (tap the level badge or the XP bar) | Nothing; XP is 10 for each day the must is marked done |
| **Rest** | One big Rest button in a dial | Rest on and off; a rest of 90 minutes or more becomes a night in Health |
| **Fuel** | Right now: the caffeine gauge beside what medication is active | Caffeine, medication, supplements, other |
| **Health** | Last night's sleep | Sleep fixes, movement |
| **Stuck** | The current CBT step | Only the current step |
| **Balance** | The balance, then goals | Money in and out, savings, goals, streams, game shelf |
| **Auto** | Repeating items, then on/off for must roll-over and the dose reminder, and refill warning days | Its own settings only; Home shows what's due in a small Now card |

Not in the local app, because they ran on Claude: Null, the weekly usage bar, and the "← Chat" link. Check-in and food logging are left out on purpose.

## What's where

| File | What it is |
| --- | --- |
| `settings.js` | **The knobs.** Level curve, drinks and their caffeine, gauge limits, sleep goal, sales tax, game platforms. Start here. |
| `index.html` | The look: colours and layout, in `<style>`. |
| `core.js` | Saving, moving between pages, Rest, shared pieces, animations. |
| `pages/home.js` | Home and Status. |
| `pages/rest.js`, `pages/stuck.js` | Rest and Stuck. |
| `pages/fuel.js` | Fuel, with the medication timing table and its sources. |
| `pages/health.js` | Health. |
| `pages/balance.js` | Balance and the game shelf. |
| `pages/meds.js` | My meds, how each dose worked, and the med guide (part of Fuel). |
| `pages/more.js` | Backup: save, share, restore, storage. |
| `pages/notes.js` | Patch notes: tap the version next to the title on Home. |
| `pages/claude.js` | Send to Claude: the update you paste into your ADHD project. |
| `pages/auto.js` | Auto: repeating items, times on items, must roll-over, dose reminder, and its page. Runs only while Nudge is open. |
| `tests/` | Automated checks. Run `bash tests/run.sh`. |
| `manifest.webmanifest`, `sw.js`, `icons/`, `fonts/` | Let it install and open offline. Fonts are IBM Plex (OFL licence in `fonts/OFL.txt`). |

## Your data stays on the phone

Everything you enter is saved in the browser on your phone. None of it is in these files, so this public repository holds the app only, and editing the files can't touch your data. Anything you type into `settings.js` *is* public.

Install from one browser and stick with it: Samsung Internet, Chrome and Firefox keep separate data.

## Backups

Home → **Backup** (at the bottom). Save a backup to Downloads, share it to Google Drive or email, or restore one on any device. The Backup link shows how old your last backup is once it's more than a week.

## Change it

Edit a file on github.com with the pencil icon, then **Commit changes**. The phone picks up the change the next time you open Nudge online; if it doesn't, close Nudge fully and open it again. If you add a file, also add it to the list at the top of `sw.js`.

## Changing it with Claude

`CLAUDE.md` explains how the app is built and released, for any Claude Code session working on this repository. Start a new session on this repository for each batch of changes; it runs the tests before anything goes live.
