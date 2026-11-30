# Nudge (local)

Your ADHD dashboard: Today, Fuel, Health and Balance, the same pages as the original Nudge, rebuilt to run on your phone.
No Claude, no account, no server. It works offline, and your entries never leave your phone.

**Open it:** https://everonovo-coder.github.io/nudge/ (in Samsung Internet: menu ≡ → Add page to → Home screen)

## What's where

| File | What it is |
| --- | --- |
| `settings.js` | **The knobs.** Name, drinks and their caffeine, sleep goal, sales tax, game platforms, when a new day starts. Start here. |
| `index.html` | The look: colours and layout, in `<style>`. Each tab's colours are near the top. |
| `core.js` | Saving, tabs, Rest, the shared pieces and the animations. |
| `pages/today.js` | Today: the must, Stuck (the 7 CBT steps, 2-minute start, too much at once), check-in, lists, past days. |
| `pages/fuel.js` | Fuel: meds and caffeine, the timeline, the doctor summary, and the medication timing table with sources. |
| `pages/health.js` | Health: sleep from the Rest button, meals, movement. |
| `pages/balance.js` | Balance: balance, savings, goals, streams, entries, the game shelf. |
| `pages/more.js` | More: backup, restore, home screen, storage. |
| `manifest.webmanifest`, `sw.js`, `icons/`, `fonts/` | Let it install and open offline. The fonts are IBM Plex (OFL licence in `fonts/OFL.txt`). |

## Your data stays on the phone

Everything you enter (musts, check-ins, meds, sleep, money, games, your Stuck pattern) is saved in the browser on your phone. None of it is in these files, so this public repository holds the app only. Editing the files can't touch your data.

Anything you type into `settings.js` *is* public, so keep personal details out of it.

Install from one browser and stick with it: Samsung Internet and Chrome keep separate data.

## Backups

- **More → Save a backup** saves a file to Downloads. **Share…** sends it to Google Drive, email and so on.
- **More → Restore** loads a backup on any device. It's also how you move to a new phone.
- Today shows a reminder when your last backup is more than a week old.
- Clearing the browser's site data or uninstalling the browser erases what's on the phone, so back up now and then.

## Change it

- Edit a file on github.com with the pencil icon (works from the phone too), then **Commit changes**.
- The phone picks up the change the next time you open Nudge online. If it doesn't, close Nudge fully and open it again.
- If you add a new file, also add it to the list at the top of `sw.js` so it works offline.

## How it behaves

- **Day:** a new day starts at 5 am, so a late night still counts as the day before.
- **Must:** one thing a day. If yesterday's wasn't done, Today offers to carry it over. **Stuck?** walks through the 7 CBT steps; your first step and "when" show on the must card.
- **Check-in:** mood, sleep, energy (1 rough to 5 great) and meds. "Took" also logs your usual medication in Fuel. The last 14 days show as a strip.
- **Rest:** tap Rest when you lie down and "I'm up" when you get up. It feeds Health's sleep chart. If it's been on for more than 16 hours, it asks whether you forgot it.
- **Fuel:** estimates only, not your dose. The timeline uses typical published timing for each medication (sources under "Sources and details"). Questions about timing or doses go to your prescriber.
- **Balance:** set your balance once, then log money in and out. Your spendable money fills your goals in order, top goal first. Goals add 13% tax unless you switch it off.
