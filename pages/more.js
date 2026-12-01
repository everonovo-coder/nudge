'use strict';
/* =====================================================================
   BACKUP: backup, restore, home screen, storage
   ===================================================================== */
PAGES.backup = {
  theme: 'home',
  render() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); } });
    const canShare = !!(navigator.canShare && window.File && navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] }));
    const standalone = matchMedia('(display-mode: standalone)').matches;
    const counts = [
      S.musts.length + ' musts', S.fuel.entries.length + ' Fuel logs', nightSleeps().length + ' nights',
      S.health.entries.filter(e => e.kind === 'move').length + ' moves', S.money.entries.length + ' money entries', S.money.games.length + ' games',
    ];
    return [
      pageHead('Backup', 'version ' + VERSION),
      hud(null,
        h('span', { class: 'k', text: 'Backup' }),
        h('p', { text: 'Everything you enter stays in this browser on this phone. Save a backup now and then. You can restore it here or on another device.' }),
        h('p', { class: 'small', style: 'font-family:var(--mono)', text: 'Last backup: ' + (S.lastBackup ? dayLabel(dayKey(S.lastBackup)) + ', ' + time12(S.lastBackup) : 'never') }),
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn primary', type: 'button', onclick: download }, 'Save a backup'),
          canShare && h('button', { class: 'btn', type: 'button', onclick: share }, 'Share…'),
          h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Restore'),
          file),
        h('p', { class: 'small', text: 'On this phone: ' + counts.join(' · ') + '.' })),
      !standalone && sec('m-home', 'Home screen', () => UI.installEvt
        ? h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', type: 'button', onclick: install }, 'Add to home screen'))
        : h('p', { text: 'Firefox or Chrome: open the menu ⋮ and pick the Home screen option. Samsung Internet: menu ≡ → Add page to → Home screen.' }), { fold: false }),
      sec('m-claude', 'Your ADHD project', () => h('div', { class: 'blk' },
        h('p', { class: 'small', text: 'Send to Claude copies a short update (no money) to paste into your project. The project sends musts, items and meds back as add links: open one, or paste it below.' }),
        h('button', { class: 'btn wide', type: 'button', onclick: openClaude }, 'Send to Claude')), { open: true }),
      sec('m-add', 'Add from a link', () => {
        const f = field({ 'data-keep': 'add-code', placeholder: 'Paste a Nudge add link', 'aria-label': 'Nudge add link' });
        return h('div', { class: 'form' },
          h('p', { class: 'small', text: 'A link ending in #add= adds things here without replacing anything. Opening the link does the same.' }),
          f, h('button', { class: 'btn', type: 'button', onclick: () => { const p = decodeAdd(f.value); f.value = ''; offerAdd(p); } }, 'Check it'));
      }),
      sec('m-edit', 'Change the app', () => h('div', { class: 'blk' },
        h('p', { text: 'The settings are in settings.js: name, level curve, drinks, sleep goal, tax, game platforms and more. Each page has its own file in pages/. Edit them on github.com with the pencil icon; your phone picks up the change the next time you open Nudge online.' }),
        h('p', { class: 'small', text: 'Your entries are never in those files, so editing them can’t touch your data.' }))),
      sec('m-storage', 'Storage', () => h('div', { class: 'blk' },
        h('p', { class: 'small', id: 'persist', text: 'Checking…' }),
        h('div', { class: 'row-btns' }, h('button', { class: 'btn danger', type: 'button', onclick: eraseAll }, 'Erase all data')))),
      h('p', { class: 'small', style: 'text-align:center;font-family:var(--mono)', text: CONFIG.name + ' ' + VERSION + ' · runs offline · no account' }),
    ];
  },
  after() { showPersist(); },
};

function backupBlob() {
  S.lastBackup = Date.now(); save();
  return new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
}
const backupName = () => 'nudge-backup-' + keyOf(new Date()) + '.json';
function download() {
  const url = URL.createObjectURL(backupBlob());
  const a = h('a', { href: url, download: backupName() });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  render(); toast('Backup saved to Downloads.');
}
async function share() {
  try { await navigator.share({ files: [new File([backupBlob()], backupName(), { type: 'application/json' })], title: 'Nudge backup' }); } catch (e) {}
  render();
}
async function restore(f) {
  let s;
  try {
    s = JSON.parse(await f.text());
    if (!s || !(s.v === 1 || s.v === 2) || !Array.isArray(s.musts)) throw new Error('not a backup');
  } catch (e) { toast('That file isn’t a Nudge backup.'); return; }
  const when = s.lastBackup ? ' from ' + dayLabel(dayKey(s.lastBackup)) : '';
  confirmSheet('Restore', 'Replace everything on this device with the backup' + when + '?', 'Replace with the backup', () => {
    try {
      const seen = S.seenVersion;
      S = upgrade(s); S.seenVersion = seen; commit(); toast('Backup restored.');
    } catch (e) { toast('That file isn’t a Nudge backup.'); }
  });
}
function eraseAll() {
  confirmSheet('Erase all data', 'Erase all Nudge data on this device? This can’t be undone unless you have a backup.', 'Erase everything', () => { S = fresh(); commit(); toast('Erased.'); }, true);
}
async function install() {
  const e = UI.installEvt; if (!e) return;
  e.prompt();
  try { await e.userChoice; } catch (err) {}
  UI.installEvt = null; render();
}
async function showPersist() {
  let kept = false;
  try { kept = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) {}
  const el = $('#persist'); if (!el) return;
  el.textContent = kept
    ? 'Your data is kept: the phone won’t clear it to free space.'
    : 'The phone may clear this data if it runs very low on space, so keep a backup. Adding Nudge to the home screen helps.';
}
