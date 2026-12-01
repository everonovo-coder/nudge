'use strict';
/* =====================================================================
   CLAUDE: the bridge to your ADHD project.
   Send to Claude copies a short update for you to paste into the project.
   The project sends things back as add links (#add=, see core.js).
   Money is left out on purpose. Your project link is saved on this phone only.
   ===================================================================== */
const listOut = (arr, f, max = 12) => arr.slice(0, max).map(f).join('; ') + (arr.length > max ? '; +' + (arr.length - max) + ' more' : '');
function mustLine(m) {
  let s = m.text + (m.why ? ' (' + m.why + ')' : '');
  if (m.kind === 'call') s += ' · call' + (m.phone ? ' ' + m.phone : '') + (m.open && m.close ? ', open ' + hm12(m.open) + ' to ' + hm12(m.close) + (m.weekdays !== false ? ' on weekdays' : '') : '');
  if (m.kind === 'form') s += ' · form' + (m.link ? ' ' + linkOf(m.link) : '');
  if (m.notes) s += ' · notes: ' + m.notes.replace(/\s*\n\s*/g, ' / ');
  return s;
}
// What the project needs to know, as plain text. No money.
function nudgeUpdate() {
  const k = today(), now = Date.now(), L = [];
  L.push('Nudge update · ' + dayLabel(k) + ', ' + time12(now) + ' (V' + VERSION + ')');
  const m = mustFor(k);
  L.push('Must today: ' + (m ? mustLine(m) + (m.doneAt ? ' — done ' + time12(m.doneAt) : ' — not done yet') : 'not set'));
  S.musts.filter(x => x.day > k && !x.doneAt).sort((a, b) => (a.day < b.day ? -1 : 1))
    .forEach(x => L.push((x.day === addDays(k, 1) ? 'Tomorrow’s must' : 'Must on ' + dayLabel(x.day)) + ': ' + mustLine(x)));
  const wk = S.musts.filter(x => x.day > addDays(k, -7) && x.day <= k);
  if (wk.length) L.push('Musts, last 7 days: ' + wk.filter(x => x.doneAt).length + ' of ' + wk.length + ' done');
  const td = openItems('today'), cu = openItems('coming');
  L.push('Today (' + td.length + '): ' + (td.length ? listOut(td, i => i.text) : 'nothing'));
  L.push('Coming up (' + cu.length + '): ' + (cu.length ? listOut(cu, i => i.text + (i.date ? ' (' + dayLabel(i.date) + ')' : '')) : 'nothing'));
  const done = S.items.filter(i => i.doneAt && now - i.doneAt < 7 * 864e5 && !i.undated).sort((a, b) => b.doneAt - a.doneAt);
  if (done.length) L.push('Done, last 7 days (' + done.length + '): ' + listOut(done, i => i.text));
  L.push('');
  L.push('Rest: ' + (S.rest.on ? 'on since ' + shortDay(dayKey(S.rest.since)).toLowerCase() + ' ' + time12(S.rest.since) : 'off'));
  const n = lastNight();
  L.push('Last night: ' + (n.ms ? dur(n.ms) + ', ' + time12(n.start) + ' to ' + time12(n.end) + awake(n).replace(/ · /g, ', ') : 'not logged'));
  const ns = recentNights(7).filter(x => x.ms);
  if (ns.length >= 2) L.push('Sleep, last 7 nights: ' + ns.length + ' logged, average ' + dur(sum(ns, x => x.ms) / ns.length));
  const mv = healthOn(k).filter(e => e.kind === 'move');
  if (mv.length) { const rs = mv.filter(e => e.reset).length; L.push('Moved today: ' + sum(mv, e => e.minutes || 0) + ' min' + (rs ? ', ' + rs + ' quick reset' + (rs > 1 ? 's' : '') : '')); }
  L.push('');
  const meds = S.fuel.entries.filter(e => e.type === 'medication' && dayKey(e.at) === k).sort((a, b) => a.at - b.at);
  L.push('Meds today: ' + (meds.length ? meds.map(e => shortName(e.item) + (e.dose ? ' ' + e.dose + ' mg' : '') + ' at ' + time12(e.at)
    + (e.rating ? ', ' + (RATINGS.find(r => r.v === e.rating) || { l: e.rating }).l.toLowerCase() : '')
    + (e.effects && e.effects.length ? ', noticed ' + e.effects.join(', ').toLowerCase() : '')).join('; ') : 'none logged'));
  myMeds().forEach(md => {
    const r = refillOf(md);
    L.push('My med: ' + medName(md) + (md.time ? ', usually ' + hm12(md.time) : '')
      + (r ? ', refill: ' + (r.left < 0 ? 'ran out ' + dayLabel(r.runOut) : r.left + (r.left === 1 ? ' day' : ' days') + ' left (runs out ' + dayLabel(r.runOut) + ')') : ''));
  });
  const caf = S.fuel.entries.filter(e => e.type === 'caffeine' && dayKey(e.at) === k);
  L.push('Caffeine today: ' + (caf.length ? Math.round(sum(caf, e => e.mg || 0)) + ' mg from ' + caf.length + (caf.length === 1 ? ' drink' : ' drinks') + ', last at ' + time12(Math.max(...caf.map(e => e.at))) : 'none logged'));
  L.push('Stuck: step ' + (clamp(S.notes.stuckStep || 0, 0, 6) + 1) + ' of 7');
  const x = xpNow(); L.push('Level ' + levelOf(x.xp).n + ' · ' + x.xp + ' XP');
  return L.join('\n');
}
function copyText(text, done) {
  if (!navigator.clipboard) { toast('Couldn’t copy. Use Share instead.'); return; }
  navigator.clipboard.writeText(text).then(() => toast(done || 'Copied.'), () => toast('Couldn’t copy. Use Share instead.'));
}
function openClaude() {
  formSheet('claude', 'Send to Claude', () => {
    const text = nudgeUpdate(), url = S.notes.projectUrl || '';
    const f = field({ 'data-keep': 'proj-url', type: 'text', inputmode: 'url', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://claude.ai/…', 'aria-label': 'Project link' });
    return h('div', { class: 'form' },
      h('p', { class: 'small', text: 'A short update for your ADHD project: the must, your lists, sleep, meds and caffeine. Money stays out. Paste it into the project’s chat.' }),
      // A real link, so opening the project is never blocked; the copy starts on the same tap.
      url && h('a', { class: 'btn primary wide', href: url, target: '_blank', rel: 'noopener', onclick: () => copyText(text, 'Copied. Paste it in the project.') }, 'Copy and open my project'),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn' + (url ? '' : ' primary'), type: 'button', onclick: () => copyText(text) }, 'Copy'),
        navigator.share && h('button', { class: 'btn', type: 'button', onclick: () => navigator.share({ text, title: 'Nudge update' }).catch(() => {}) }, 'Share…')),
      h('div', { class: 'sumtext', text }),
      sec('c-link', url ? 'Project link · saved' : 'Project link', () => h('div', { class: 'form' },
        h('p', { class: 'small', text: 'Paste your project’s link once, and the top button copies the update and opens the project in one tap. Saved on this phone only.' }),
        f, h('div', { class: 'row-btns' },
          h('button', { class: 'btn', type: 'button', onclick: () => {
            const v = f.value.trim();
            if (!/^https:\/\/claude\.ai\/\S+$/.test(v)) { toast('Paste a claude.ai link.'); return; }
            S.notes.projectUrl = v; f.value = ''; commit(); toast('Saved.');
          } }, 'Save link'),
          url && h('button', { class: 'btn ghost', type: 'button', onclick: () => { delete S.notes.projectUrl; commit(); toast('Removed.'); } }, 'Remove'))), { open: !url }));
  });
}
