# Nudge (local)

A small app for one must a day, a check-in, one-tap logs and rest.
No Claude, no account, no server. It runs offline, and your entries never leave your phone.

## What's in the folder

| File | What it is |
| --- | --- |
| `index.html` | The whole app. This is the only file you edit. |
| `manifest.webmanifest` | Name and icon for the home screen. |
| `sw.js` | Lets it open with no internet. |
| `icons/`, `fonts/` | The icon and the IBM Plex fonts (OFL licence in `fonts/OFL.txt`). |

## Put it on your Samsung (once, about 10 minutes, from your PC)

Android can only install an app like this from a web address. A free GitHub Pages site works:

1. Make a free account at github.com.
2. Click **+** (top right) → **New repository**. Name it `nudge`, choose **Public**, then **Create repository**.
3. On the new page, click **uploading an existing file**. Drag in everything inside this folder, including the `icons` and `fonts` folders. Click **Commit changes**.
4. Go to **Settings** → **Pages**. Under Branch, pick `main` and `/ (root)`, then **Save**. After a minute or two, your address is `https://YOUR-NAME.github.io/nudge/`.
5. On the phone, open that address in **Samsung Internet**. Tap the menu (≡) → **Add page to** → **Home screen**.
   In Chrome: ⋮ → **Add to home screen** → **Install**.
6. Open Nudge from the home screen once while you're online. After that, it works without internet.

The repository is public, but it holds only the app's code. What you type into Nudge is stored on the phone, not on GitHub. If you add personal text to the settings in `index.html`, that text will be public.

Install it from one browser and stick with that browser. Samsung Internet and Chrome keep separate data.

## Change it

- Open `index.html` in any text editor (Notepad works; VS Code is nicer).
- **Settings** are at the top of the `<script>` part: the name, the Log buttons, when a new day starts, the Stuck tips, the line shown after the must is done.
- **Colours** are at the top of the `<style>` part.
- To try a change on your PC, double-click `index.html`. Data on the PC is separate from the phone.
- To send a change to the phone, upload the new `index.html` to the repository (**Add file** → **Upload files** → **Commit**). You can also edit it on github.com with the pencil icon, including from the phone.
- The phone picks up the new version the next time you open Nudge online. If it doesn't, close Nudge fully and open it again.

## Backups

Your data lives in the browser's storage on the phone. Clearing that browser's site data, or uninstalling the browser, erases it.

- **More → Save a backup** saves a file to Downloads. **Share…** sends it to Google Drive, email and so on.
- **More → Restore** loads a backup on any device, which is also how you move your data to a new phone or to your PC.
- Today shows a small reminder when your last backup is more than 7 days old.

## How it behaves

- **Day:** a new day starts at 5 am, so a late night still counts as the day before.
- **Must:** one thing per day. If yesterday's must wasn't done, Today offers to carry it over. Only the most recent one is offered, so old ones don't pile up.
- **Stuck?:** write a first step small enough for 2 minutes, then start a 2-minute timer. The step stays on the must card.
- **Rest:** tap Rest when you lie down and "I'm up" when you get up. Everything else is hidden while it's on. Rest shorter than 15 minutes isn't logged. If Rest has been on for more than 16 hours, it asks whether you forgot to turn it off.
- **Log:** one tap per coffee, meds dose and so on, with the time and how long ago. Undo is in the bar at the bottom.
- **History:** the last 21 days: the must, rest, check-in, items done and log counts.
