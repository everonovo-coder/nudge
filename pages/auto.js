'use strict';
/* =====================================================================
   AUTO: what Nudge does by itself, and the one page that sets it.
   - Repeating items: daily, weekly or monthly. Ticking one makes the next.
   - Times on items: an item waits at the bottom of Today until its time.
   - Roll-over: a call must whose hours have passed moves itself, once,
     to the next open day that has no must, and Home says so once.
   - Dose reminder: from your usual time (set, or learned from your logs)
     until you log the dose or hide it for the day.
   - Refill warning: how many days ahead My meds and the Fuel tile warn.
   All of it runs inside Nudge, on this phone, when Nudge is open.
   Firefox on Android can't show a notification at a set time while
   Nudge is closed without a server sending it, and Nudge has no server.
   ===================================================================== */

const autoOf = () => S.auto || (S.auto = fresh().auto);

/* ── Repeating items ──────────────────────────────────────── */
const REPEATS = [{ v: '', l: 'Once' }, { v: 'daily', l: 'Daily' }, { v: 'weekly', l: 'Weekly' }, { v: 'monthly', l: 'Monthly' }];
const isRepeat = r => r === 'daily' || r === 'weekly' || r === 'monthly';
const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const dayOfMonth = k => Number(k.slice(8));
// The same day next month, or the month's last day when it's shorter (31st → Feb 28).
function addMonth(k, anchor) {
  const [y, m] = k.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return ny + '-' + pad(nm) + '-' + pad(Math.min(anchor, new Date(ny, nm, 0).getDate()));
}
// The next date after today on the item's own schedule, so a weekly item ticked late still comes back on its weekday.
function nextDate(it, k = today()) {
  const base = isDay(it.date) ? it.date : k, anchor = it.anchor || dayOfMonth(base);
  const step = d => (it.repeat === 'daily' ? addDays(d, 1) : it.repeat === 'weekly' ? addDays(d, 7) : addMonth(d, anchor));
  let d = base, i = 0;
  do d = step(d); while (d <= k && ++i < 4000);
  return d;
}
function repeatLabel(it) {
  const base = isDay(it.date) ? it.date : today();
  if (it.repeat === 'daily') return 'Daily';
  if (it.repeat === 'weekly') return 'Weekly · ' + weekday(base);
  if (it.repeat === 'monthly') return 'Monthly · ' + ordinal(it.anchor || dayOfMonth(base));
  return '';
}
// Ticking a repeating item adds the next one (once). Unticking it takes that one back off.
function spawnNext(it) {
  if (!it || !isRepeat(it.repeat)) return null;
  if (it.nextId && S.items.some(x => x.id === it.nextId)) return null;
  const k = today(), date = nextDate(it, k);
  const n = { id: uid(), text: it.text, value: it.value || '', date, list: date > k ? 'coming' : 'today', doneAt: null, created: Date.now(), repeat: it.repeat };
  if (it.repeat === 'monthly') n.anchor = it.anchor || dayOfMonth(isDay(it.date) ? it.date : k);
  if (isHHMM(it.time)) n.time = it.time;
  S.items.push(n); it.nextId = n.id;
  return n;
}
function unspawn(it) {
  if (!it || !it.nextId) return;
  const n = S.items.find(x => x.id === it.nextId);
  if (n && !n.doneAt) S.items = S.items.filter(x => x !== n);
  delete it.nextId;
}
const repIcon = () => sv('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
  sv('path', { d: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h16M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4' }));

/* ── Times on items ───────────────────────────────────────── */
const itemTs = (it, k = today()) => (isHHMM(it.time) ? atOnDay(k, it.time) : null);
// Today's order: items whose time has come, then the rest as they are, then items still waiting for their time.
function sortToday(items, now = Date.now()) {
  const rank = it => { const t = itemTs(it); return t == null ? 1 : t <= now ? 0 : 2; };
  return items.map((it, i) => ({ it, i, r: rank(it), t: itemTs(it) || 0 }))
    .sort((a, b) => a.r - b.r || (a.r !== 1 ? a.t - b.t : 0) || a.i - b.i).map(x => x.it);
}

/* ── Must roll-over ───────────────────────────────────────── */
const ROLL_DAYS = 4;   // a call must missed in the last few days rolls on; older ones stay where they are
// The next open day that has no must yet (or already has this one).
function rollTarget(m, now) {
  let t = now;
  for (let i = 0; i < 14; i++) {
    const w = callWindow(m, t);
    if (!w) return null;
    const there = mustFor(w.day);
    if (!there || there === m) return w;
    t = w.close;
  }
  return null;
}
function rollMusts(now = Date.now()) {
  const A = autoOf();
  if (A.roll === false) return 0;
  const k = today();
  let n = 0;
  [mustFor(k), carryCandidate(k)].forEach(m => {
    if (!m || m.doneAt || m.movedTo || m.rolled || m.kind !== 'call' || !m.open || !m.close || m.day < addDays(k, -ROLL_DAYS)) return;
    const w0 = callWindow(m, now);
    if (!w0 || (m.day === k && w0.day === k)) return;   // still open today, or opens later today
    const w = rollTarget(m, now);
    if (!w || w.day === m.day) return;
    S.musts = S.musts.filter(x => x !== m);
    S.musts.push(Object.assign({ day: w.day, text: m.text, why: m.why || '', doneAt: null, setAt: Date.now(), from: m.day }, extrasOf(m), { rolled: 1 }));
    A.moved = (A.moved || []).filter(x => x.on === k).concat({ text: m.text, from: m.day, to: w.day, open: w.open, on: k });
    n++;
  });
  return n;
}
// "Did it" on the notice: the must goes back to its own day (when that day is free) and is marked done.
function doneAfterAll(note) {
  const m = S.musts.find(x => x.day === note.to && x.text === note.text && !x.doneAt);
  note.gone = true;
  if (!m) { commit(); return; }
  const was = m.day;
  if (!mustFor(note.from)) m.day = note.from;
  UI.xpFrom = xpNow().xp; m.doneAt = Date.now(); commit();
  toast('Must done · +' + CONFIG.xpPerMust + ' XP', () => { m.doneAt = null; m.day = was; note.gone = false; commit(); });
}

/* ── Dose reminder ────────────────────────────────────────── */
// When you usually log a med: the middle of your first dose times on at least 3 of the last 14 days.
function learnedTime(med, k = today()) {
  const first = {};
  S.fuel.entries.forEach(e => {
    if (e.type !== 'medication' || e.item !== med.item) return;
    const d = dayKey(e.at);
    if (d >= k || d < addDays(k, -14)) return;
    if (!first[d] || e.at < first[d]) first[d] = e.at;
  });
  const mins = Object.keys(first).map(d => (first[d] - dayStartTs(d)) / 60e3);
  if (mins.length < 3) return null;
  const m = (Math.round((median(mins) + CONFIG.dayStartsAt * 60) / 5) * 5) % (24 * 60);
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}
const usualTime = med => (isHHMM(med.time) ? med.time : learnedTime(med));
const medKey = med => med.id || med.item;
function dosesDue(now = Date.now()) {
  const A = autoOf(), k = today(), skip = A.skip || {};
  if (A.dose === false) return [];
  return myMeds().map(m => ({ m, time: usualTime(m) }))
    .filter(x => x.time && !takenToday(x.m, k) && skip[medKey(x.m)] !== k && now >= atOnDay(k, x.time));
}

/* ── Runs when Nudge opens, comes back into view, or a new day starts ── */
function autoRun(now = Date.now()) {
  const A = autoOf(), k = today();
  let changed = rollMusts(now) > 0;
  const moved = (A.moved || []).filter(x => x.on === k);
  if (moved.length !== (A.moved || []).length) { A.moved = moved; changed = true; }
  for (const id in A.skip || {}) if (A.skip[id] !== k) { delete A.skip[id]; changed = true; }
  if (changed) save();
  return changed;
}

/* ── Home: Now, only when something is due ────────────────── */
function nowCard(now = Date.now()) {
  const A = autoOf(), k = today();
  const doses = dosesDue(now), notes = (A.moved || []).filter(x => x.on === k && !x.gone);
  if (!doses.length && !notes.length) return null;
  return h('section', { class: 'card nowcard', 'aria-label': 'Now' },
    doses.map(({ m, time }) => h('div', { class: 'nr dose' },
      h('span', { class: 'nt' }, h('b', { text: medName(m) }), h('span', { text: 'usually ' + hm12(time) })),
      h('button', { class: 'btn primary fixed', type: 'button', onclick: e => { pop(e.currentTarget); logEntry({ type: 'medication', item: m.item, dose: m.dose || null, at: Date.now() }); } }, 'Took it'),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Not today', onclick: () => {
        const key = medKey(m); A.skip = A.skip || {}; A.skip[key] = k; commit();
        toast('Hidden for today.', () => { delete A.skip[key]; commit(); });
      } }, '×'))),
    notes.map(x => h('div', { class: 'nr moved' },
      h('span', { class: 'nt' }, h('b', { text: 'Moved to ' + (x.to === k ? 'today' : dayWord(x.to)) }), h('span', { text: x.text })),
      h('button', { class: 'btn fixed', type: 'button', 'aria-label': 'Did it already', onclick: e => celebrate(e, () => doneAfterAll(x)) }, 'Did it'),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Dismiss', onclick: () => { x.gone = true; commit(); } }, '×'))));
}

/* ── The Auto page ────────────────────────────────────────── */
function addRepeating() {
  const A = UI.autoAdd = { repeat: 'daily' };
  formSheet('repeat', 'Repeating item', () => {
    const t = field({ 'data-keep': 'ra-text', placeholder: 'What', maxlength: 140, enterkeyhint: 'done', 'aria-label': 'What' });
    const d = field({ 'data-keep': 'ra-date', type: 'date', value: today(), 'aria-label': 'Starts' });
    const tm = field({ 'data-keep': 'ra-time', type: 'time', 'aria-label': 'At (optional)' });
    return h('div', { class: 'form' }, t,
      seg(REPEATS.slice(1), A.repeat, v => { A.repeat = v; refresh(); }),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Starts' }), d),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'At' }), tm),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const text = t.value.trim();
        if (!text) { t.focus(); return; }
        const date = isDay(d.value) ? d.value : today();
        const it = { id: uid(), text: text.slice(0, 140), value: '', date, list: date > today() ? 'coming' : 'today', doneAt: null, created: Date.now(), repeat: A.repeat };
        if (A.repeat === 'monthly') it.anchor = dayOfMonth(date);
        if (isHHMM(tm.value)) it.time = tm.value;
        S.items.push(it); t.value = tm.value = '';
        commit(); closeSheet(); toast('Added.');
      } }, 'Add'));
  });
}
function onOff(value, set) {
  return seg([{ v: true, l: 'On' }, { v: false, l: 'Off' }], value !== false, v => { set(v); commit(); }, 'sm onoff');
}
PAGES.auto = {
  theme: 'home',
  render() {
    const A = autoOf();
    const reps = S.items.filter(i => !i.doneAt && isRepeat(i.repeat)).sort((a, b) => (a.date || today()).localeCompare(b.date || today()));
    const warn = warnDays(), opts = [3, 5, 7, 10].concat([3, 5, 7, 10].includes(warn) ? [] : [warn]).sort((a, b) => a - b);
    return [
      pageHead('Auto', 'on this phone'),
      sec('au-rep', 'Repeating', () => h('div', { class: 'card list-card' },
        reps.length > 0 && h('div', { class: 'list' }, reps.map(it => h('div', { class: 'tl tap', role: 'button', tabindex: '0', 'aria-label': 'Edit ' + it.text, onclick: () => openItem(it) },
          h('span', { class: 'w', text: it.text }),
          h('span', { class: 'd', text: repeatLabel(it) })))),
        h('button', { class: 'link acc', type: 'button', onclick: addRepeating }, '+ Add')), { fold: false, right: reps.length ? String(reps.length) : null }),
      sec('au-must', 'Must', () => h('div', { class: 'card' },
        h('div', { class: 'frow' }, h('span', { class: 'lbl', text: 'Roll over calls' }), onOff(A.roll, v => { A.roll = v; }))), { fold: false }),
      sec('au-meds', 'Meds', () => h('div', { class: 'card' },
        h('div', { class: 'frow' }, h('span', { class: 'lbl', text: 'Dose reminder' }), onOff(A.dose, v => { A.dose = v; })),
        A.dose !== false && myMeds().length > 0 && h('div', { class: 'list' }, myMeds().map(m => {
          const set = isHHMM(m.time), t = usualTime(m);
          return logRow(t ? hm12(t) : '–', medName(m), set ? 'set' : t ? 'from logs' : 'not enough logs');
        })),
        h('span', { class: 'k', text: 'Refill warning' }),
        seg(opts.map(n => ({ v: n, l: n + ' days' })), warn, v => { A.refillDays = v; commit(); }, 'sm')), { fold: false }),
    ];
  },
};
