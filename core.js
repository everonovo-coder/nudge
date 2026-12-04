'use strict';
/* =====================================================================
   NUDGE CORE: saving, helpers, shared pieces, tabs, Rest, effects.
   Each page lives in pages/*.js and adds itself to PAGES.
   ===================================================================== */
const VERSION = '5.20.1';
// If settings.js is older than the pages (or a line was deleted), use these instead.
const CONFIG_DEFAULTS = {
  name: 'Nudge', dayStartsAt: 5, startXp: 15, levels: [40, 100, 190, 325, 525, 825, 1275, 1950, 2950], xpPerMust: 10, sounds: true,
  drinks: [{ name: 'Coffee, brewed (1 cup)', mg: 96 }], caffeineHalfLifeHours: 5, caffeineLimit: 400, gaugeMax: 500,
  sleepGoalHours: [7, 9], quickMoves: [{ type: 'Walk', minutes: 10 }], moveTypes: ['Walk', 'Workout', 'Stretch', 'Bike', 'Sport', 'Other'],
  resets: [{ text: 'Stand up and stretch', minutes: 2, type: 'Stretch', gentle: true }],
  currency: 'CAD', salesTax: 13, goalCategories: ['Needs', 'Tools', 'Fun'], gamePlatforms: ['PS3', 'Wii', 'Switch'], entryTags: ['Food', 'Bills', 'Transport', 'Games'],
  backupEveryDays: 7, minRestMinutes: 15, planFrom: 18, reminderHour: 9, refillWarnDays: 7, bedtime: '23:00',
};
for (const k in CONFIG_DEFAULTS) if (CONFIG[k] === undefined || CONFIG[k] === null) CONFIG[k] = CONFIG_DEFAULTS[k];
const KEY = 'nudge-local-v1';   // same key as version 1, so your data carries on
let CAN_SAVE = true, UPGRADED = false;

function fresh() {
  return {
    v: 2, created: Date.now(),
    musts: [],        // { day, text, why, step, when, after, cbt, doneAt, setAt, movedTo }
    items: [],        // { id, text, list: 'today'|'later', week, doneAt, created }
    checkins: {},     // { 'YYYY-MM-DD': { mood, sleep, energy, meds, note, at } }
    rest: { on: false, since: null },
    rests: [],        // { start, end, manual }
    fuel: { entries: [], usuals: [], meds: [] },   // meds: { id, item, dose, time, supply, pickup }
    health: { entries: [], moving: null },   // moving: { since, reset? } while a move is timing
    money: { start: null, savTarget: null, entries: [], streams: [], goals: [], games: [], shelfPaused: true, card: null },   // card: see pages/card.js
    notes: { pattern: '' },
    // Auto (pages/auto.js): roll: call musts move themselves; dose: dose reminder on Home; refillDays: null = settings;
    // skip: { medId: day hidden }; moved: notices of musts that moved themselves, shown on the day they moved
    auto: { roll: true, dose: true, refillDays: null, skip: {}, moved: [] },
    lastBackup: null,
    seenVersion: VERSION, // the version whose "Updated to" line was shown (see pages/notes.js)
  };
}

// XP only comes from musts. Carried-over XP keeps just the must points
// (check-in and Lock In points from the old Nudge don't count any more).
function mustsOnlyXp(s) {
  if (!Array.isArray(s.xpHistory) || s.xpMustsOnly) return false;
  s.xpHistory = s.xpHistory.map(d => { const m = /Must\s+(\d+)/i.exec(d.note || ''); return { label: d.label, note: 'Must', xp: m ? Number(m[1]) : 0 }; }).filter(d => d.xp > 0);
  s.xpCarry = s.xpHistory.reduce((a, d) => a + d.xp, 0);
  s.xpMustsOnly = true;
  return true;
}
// Brings older saved data up to date. Nothing is thrown away.
function upgrade(s) {
  if (s.v === 1) {
    UPGRADED = true;
    const f = { entries: [], usuals: [] }, hl = { entries: [] };
    (s.logs || []).forEach(l => {
      if (l.type === 'coffee') f.entries.push({ id: l.id, type: 'caffeine', item: 'Coffee, brewed (1 cup)', mg: 96, at: l.at });
      else if (l.type === 'meds') f.entries.push({ id: l.id, type: 'medication', item: 'Meds', dose: null, at: l.at });
      else if (l.type === 'meal') hl.entries.push({ id: l.id, kind: 'meal', size: 'Small', at: l.at });
      else f.entries.push({ id: l.id, type: 'other', item: l.type === 'water' ? 'Water' : String(l.type), amount: '', at: l.at });
    });
    delete s.logs;
    s.fuel = f; s.health = hl; s.v = 2;
  }
  // Data saved before patch notes existed came from V5.1 or earlier, so Home shows "Updated to" once.
  if (s.seenVersion === undefined) s.seenVersion = '5.1';
  const base = fresh();
  for (const k in base) if (s[k] === undefined) s[k] = base[k];
  for (const k of ['fuel', 'health', 'money', 'notes', 'rest', 'auto']) s[k] = Object.assign({}, base[k], s[k]);
  if (mustsOnlyXp(s)) UPGRADED = true;
  // Home has Today and Coming up; the old Later list becomes Coming up.
  s.items.forEach(i => { if (i.list === 'later') { i.list = 'coming'; i.value = i.value || (i.week ? 'this week' : ''); } });
  return s;
}

function load() {
  try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); }
  catch (e) { CAN_SAVE = false; }
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && (s.v === 1 || s.v === 2)) return upgrade(s);
  } catch (e) {}
  return fresh();
}
let S = load();
// Only swap in stored data when another tab or window changed it.
function reloadIfChanged() {
  if (SHEET.name) return;
  let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { return; }
  if (raw && raw !== LAST_SAVED && raw !== JSON.stringify(S)) { S = load(); LAST_SAVED = raw; }
}

let LAST_SAVED = null;
function save() {
  if (!CAN_SAVE) return;
  try { LAST_SAVED = JSON.stringify(S); localStorage.setItem(KEY, LAST_SAVED); }
  catch (e) { CAN_SAVE = false; toast('Couldn’t save: this browser is blocking storage.'); }
}
function commit() { save(); render(); if (SHEET.name) renderSheet(); }
function refresh() { SHEET.name ? renderSheet() : render(); }

/* =====================================================================
   HELPERS
   ===================================================================== */
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const keyOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };

function dayKey(t = Date.now()) { return keyOf(new Date(t - CONFIG.dayStartsAt * 3600e3)); }
const today = () => dayKey();
function addDays(k, n) { const d = fromKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
function dayStartTs(k) { const d = fromKey(k); d.setHours(CONFIG.dayStartsAt, 0, 0, 0); return d.getTime(); }
function dayLabel(k) {
  return fromKey(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');
}
function longDate(k) {
  return fromKey(k).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
function shortDay(k) {
  const diff = Math.round((fromKey(today()) - fromKey(k)) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff > 0 && diff < 7) return fromKey(k).toLocaleDateString('en-US', { weekday: 'short' });
  return fromKey(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const weekdayLetter = k => fromKey(k).toLocaleDateString('en-US', { weekday: 'narrow' });
function time12(t) {
  return new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    .replace(/[  ]/g, ' ').toLowerCase();
}
function clock12(mins) { const d = new Date(2000, 0, 1, 0, Math.round(mins)); return time12(d.getTime()); }
function dur(ms) {
  const m = Math.max(0, Math.round(ms / 60000)), hr = Math.floor(m / 60), r = m % 60;
  return hr ? (r ? hr + 'h ' + r + 'm' : hr + 'h') : r + 'm';
}
function ago(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + 'm ago';
  if (m < 24 * 60) return dur(m * 60000) + ' ago';
  return shortDay(dayKey(t));
}
function money(n) {
  const neg = n < 0, a = Math.abs(Math.round(n * 100) / 100);
  return (neg ? '−' : '') + '$' + a.toLocaleString('en-CA', { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
const sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
function median(a) { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
const nowHHMM = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
// "HH:MM" on a Nudge day → timestamp. Hours before the day start belong to the next morning.
function atOnDay(k, hhmm) {
  const [hh, mm] = hhmm.split(':').map(Number);
  const d = fromKey(k); d.setHours(hh, mm, 0, 0);
  if (hh < CONFIG.dayStartsAt) d.setDate(d.getDate() + 1);
  return d.getTime();
}
// A time picked for "today" that is still ahead of now is taken as yesterday's.
function pickedTime(hhmm) {
  let t = atOnDay(today(), hhmm);
  if (t > Date.now() + 5 * 60e3) t -= 864e5;
  return t;
}
const mustFor = k => S.musts.find(m => m.day === k) || null;
function greeting() { const hr = new Date().getHours(); return hr < 5 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; }
const shortDate = k => fromKey(k).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

/* Build an element: h('p', {class:'x', onclick: fn}, 'text', child, ...) */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}
const SVGNS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

/* =====================================================================
   SCREEN STATE (not saved) and folds (remembered on this device)
   ===================================================================== */
const UI = { page: 'home', openItem: null, showLater: false, editMust: false, ciEdit: false, installEvt: null, animate: true, pick: {} };
let FOLD = {};
try { FOLD = JSON.parse(localStorage.getItem('nudge-folds') || '{}'); } catch (e) {}
const isOpen = (key, dflt) => (key in FOLD ? FOLD[key] : !!dflt);
function setOpen(key, v) { FOLD[key] = v; try { localStorage.setItem('nudge-folds', JSON.stringify(FOLD)); } catch (e) {} }
const PAGES = {};
// The content area is the only thing that scrolls.
const toTop = () => { const el = document.getElementById('scroll'); if (el) el.scrollTop = 0; };

/* =====================================================================
   SHARED PIECES
   ===================================================================== */
function pageHead(title, sub, back) {
  return [
    back !== false && h('button', { class: 'back', type: 'button', onclick: goBack }, '\u2190 ' + (back || CONFIG.name)),
    h('div', { class: 'phead' },
      h('div', { class: 'pt' }, h('h1', { class: 'ttl', text: title }), sub && h('span', { class: 'dt', text: sub }))),
  ];
}
const hud = (cls, ...kids) => h('section', { class: 'hud' + (cls ? ' ' + cls : '') }, kids);

// A section with a label and a line. Foldable ones open and close with +.
function sec(key, label, body, opts = {}) {
  const fold = opts.fold !== false;
  const open = !fold || isOpen(key, opts.open);
  const right = opts.right == null ? null : (opts.right.nodeType ? opts.right : h('span', { class: 'sr', text: opts.right }));
  const head = fold
    ? h('button', { class: 'sec', type: 'button', 'aria-expanded': String(open), onclick: () => { setOpen(key, !open); SHEET.name ? renderSheet() : render(); } },
        h('span', { class: 'sl', text: label }), h('span', { class: 'ln' }), right, h('span', { class: 'pm', 'aria-hidden': 'true' }))
    : h('div', { class: 'sec' }, h('span', { class: 'sl', text: label }), h('span', { class: 'ln' }), right);
  return h('section', { class: 'blk' }, head, open && (typeof body === 'function' ? body() : body));
}

function seg(options, value, onpick, cls) {
  return h('div', { class: 'seg' + (cls ? ' ' + cls : ''), role: 'group' }, options.map(o => {
    const v = typeof o === 'object' ? o.v : o, l = typeof o === 'object' ? o.l : o;
    return h('button', { type: 'button', class: value === v ? 'on' : null, 'aria-pressed': String(value === v), onclick: e => { pop(e.currentTarget); onpick(v); } }, l);
  }));
}
const chip = (label, onclick, opts = {}) => h('button', { class: 'chip' + (opts.cls ? ' ' + opts.cls : ''), type: 'button', onclick, 'aria-label': opts.aria },
  opts.dot && h('i', { style: 'background:' + opts.dot }), h('span', { text: label }), opts.sub && h('b', { text: opts.sub }));
const empty = text => h('p', { class: 'empty', text });
// "1 night", "2 nights": a count with its word, singular for one.
const nOf = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const field = (props) => h('input', Object.assign({ class: 'field' }, props));
function selectField(props, options, value) {
  return h('select', Object.assign({ class: 'field' }, props), options.map(o => {
    const v = typeof o === 'object' ? o.v : o, l = typeof o === 'object' ? o.l : o;
    return h('option', { value: v, selected: v === value ? true : null }, l);
  }));
}
// One row in a list: time · what · detail · ×
function logRow(t, what, detail, onremove, dot) {
  return h('div', { class: 'tl' },
    h('span', { class: 't', text: t }),
    h('span', { class: 'w' }, dot && h('i', { class: 'dot', style: 'background:' + dot }), what),
    detail && h('span', { class: 'd', text: detail }),
    onremove && h('button', { class: 'x', type: 'button', 'aria-label': 'Remove', onclick: onremove }, '×'));
}
// Big number that counts up when you open a page.
const countNum = (value, fmt, cls) => h('span', { class: 'num ' + (cls || ''), 'data-count': String(value), 'data-fmt': fmt || 'int', text: FMT[fmt || 'int'](value) });
const FMT = { int: v => String(Math.round(v)), money: v => money(v), mg: v => String(Math.round(v)), pct: v => Math.round(v) + '%' };

/* =====================================================================
   FEEDBACK: buzz, sounds, bursts, count-ups
   ===================================================================== */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
let AC = null;
function tone(notes) {
  if (!CONFIG.sounds) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = AC.currentTime + 0.01;
    notes.forEach(([f, at, len = 0.18, vol = 0.1]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.connect(g).connect(AC.destination); o.start(t0 + at); o.stop(t0 + at + len + 0.03);
    });
  } catch (e) {}
}
const SOUND = {
  done: () => tone([[523.25, 0], [659.25, 0.09], [783.99, 0.18, 0.4]]),
  tick: () => tone([[880, 0, 0.05, 0.04]]),
  chime: () => tone([[660, 0, 0.25], [660, 0.3, 0.25]]),
};
function pop(el) { if (REDUCED || !el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
function burstAt(rect, color) {
  if (REDUCED || !rect) return;
  const layer = h('div', { class: 'burst', style: `left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px` });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3, d = 44 + Math.random() * 40;
    layer.append(h('i', { style: `--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d).toFixed(1)}px;--c:${color};--w:${(0.06 + Math.random() * 0.14).toFixed(2)}s` }));
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1000);
}
// Call before the click re-draws the page: celebrate(event, () => { ...change...; commit(); })
function celebrate(e, change) {
  const el = e && e.currentTarget, rect = el && el.getBoundingClientRect();
  const color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6aaeff';
  change();
  burstAt(rect, color); buzz([20, 40, 70]); SOUND.done();
}
// Tick a list item off: the change is saved at once, the row fills, strikes through and folds away,
// then the page redraws. Several quick ticks share one redraw.
function tickAway(btn, change) {
  change(); save(); buzz(12); SOUND.tick();
  const row = btn && btn.closest('.item');
  if (REDUCED || !row) { render(); return; }
  row.classList.add('ticking');
  clearTimeout(tickAway.t); tickAway.t = setTimeout(() => { tickAway.t = null; render(); }, 620);
}
function runCountUps() {
  if (REDUCED) return;
  document.querySelectorAll('#app [data-count]').forEach(el => {
    const to = parseFloat(el.dataset.count), f = FMT[el.dataset.fmt] || FMT.int;
    if (!isFinite(to) || to === 0) return;
    const t0 = performance.now(), D = 650;
    const step = now => {
      const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
      el.textContent = f(to * e);
      if (p < 1) requestAnimationFrame(step); else el.textContent = f(to);
    };
    requestAnimationFrame(step);
  });
}

/* =====================================================================
   TOAST
   ===================================================================== */
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast'); t.textContent = '';
  t.append(h('span', { text: msg }));
  if (undo) t.append(h('button', { type: 'button', onclick: () => { t.hidden = true; undo(); } }, 'Undo'));
  t.hidden = false; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 6000 : 3000);
}

/* =====================================================================
   REST
   ===================================================================== */
function restOn() { S.rest = { on: true, since: Date.now() }; buzz(15); commit(); }
// Ending a rest of 15 minutes or more logs it; Health counts it as a night when it's 90 minutes or more in the night hours.
function restOff() {
  const r = S.rest, end = Date.now();
  S.rest = { on: false, since: null };
  let msg = '';
  if (r.since) {
    if (end - r.since >= CONFIG.minRestMinutes * 60e3) { S.rests.push({ start: r.since, end }); msg = 'Rest logged \u00b7 ' + dur(end - r.since); }
    else msg = 'Under ' + CONFIG.minRestMinutes + ' minutes, so it wasn\u2019t logged.';
  }
  buzz(15); commit(); if (msg) toast(msg);
}

/* =====================================================================
   BOTTOM SHEET (used by Stuck)
   ===================================================================== */
const SHEET = { name: null, render: null, onClose: null };
function openSheet(name, renderFn, onClose) {
  SHEET.name = name; SHEET.render = renderFn; SHEET.onClose = onClose || null;
  history.pushState({ sheet: name }, '');
  renderSheet();
}
// A bottom sheet with a title and a form; body() is drawn again on every change.
function formSheet(name, title, body) {
  openSheet(name, () => h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'shh' }, h('h2', { text: title }), h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: closeSheet }, '\u00d7')),
    body()));
}
// Ask before something big that Undo can't bring back: what will happen, the action, and Cancel.
function confirmSheet(title, text, yes, onYes, danger) {
  formSheet('confirm', title, () => h('div', { class: 'form' },
    h('p', { text }),
    h('button', { class: 'btn wide ' + (danger ? 'danger' : 'primary'), type: 'button', onclick: () => { closeSheet(); onYes(); } }, yes),
    h('button', { class: 'btn ghost wide', type: 'button', onclick: closeSheet }, 'Cancel')));
}
function closeSheet() { if (history.state && history.state.sheet) history.back(); else hideSheet(); }
function hideSheet(quiet) {
  const cb = SHEET.onClose;
  SHEET.name = null; SHEET.render = null; SHEET.onClose = null;
  cb && cb();
  renderSheet(); if (!quiet) render();
}
function renderSheet() {
  const root = $('#sheet');
  root.hidden = !SHEET.name;
  document.body.classList.toggle('sheet-open', !!SHEET.name);
  const scroller = root.querySelector('.sheet'), top = scroller ? scroller.scrollTop : 0;
  swapKeep(root, SHEET.name ? [SHEET.render()] : []);
  const again = root.querySelector('.sheet'); if (again && top) again.scrollTop = top;
}
// Replace a container's contents, keeping half-typed text and the cursor.
function swapKeep(box, nodes) {
  const drafts = {};
  box.querySelectorAll('[data-keep]').forEach(el => { drafts[el.dataset.keep] = el.type === 'checkbox' ? el.checked : el.value; });
  const ae = document.activeElement, focused = ae && box.contains(ae) && ae.dataset && ae.dataset.keep;
  box.textContent = '';
  box.append(...nodes.flat(Infinity).filter(Boolean));
  for (const k in drafts) {
    const el = box.querySelector('[data-keep="' + k + '"]');
    if (!el || el.dataset.fresh) continue;
    if (el.type === 'checkbox') el.checked = drafts[k];
    else if (drafts[k] !== '' && drafts[k] != null) el.value = drafts[k];
  }
  if (focused) { const el = box.querySelector('[data-keep="' + focused + '"]'); if (el) el.focus({ preventScroll: true }); }
}

/* =====================================================================
   PAGES AND DRAWING
   Home is the hub. Other pages open on top of it; Back (or \u2190) returns.
   ===================================================================== */
const THEME_BG = { home: '#070c12', fuel: '#170b04', health: '#140709', balance: '#06120c', stuck: '#06110f', rest: '#0e0e11', resting: '#0c0618' };
const ICONS = {
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  sun: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  balance: 'M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7l11-3v3M16 13h1',
  fuel: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3',
  health: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  stuck: 'M4 19h4v-4h4v-4h4V7h4',
};
const icon = name => sv('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, sv('path', { d: ICONS[name] }));
function go(page) {
  if (page === 'home') { if (history.state && history.state.page) history.back(); return; }
  history.pushState({ page }, '');
  show(page, 'fwd');
}
// dir: 'fwd' when a page opens on top, 'back' when you return; the page slides in from that side.
function show(page, dir) {
  UI.page = PAGES[page] ? page : 'home';
  UI.openItem = null; UI.editMust = false; UI.animate = true; UI.dir = dir || '';
  if (PAGES[UI.page].open) PAGES[UI.page].open();
  render(); toTop();
}
function goBack() { if (history.state && history.state.page) history.back(); else show('home'); }
window.addEventListener('popstate', () => {
  if (SHEET.name) { hideSheet(); return; }
  show((history.state && history.state.page) || 'home', 'back');
});

// Shown in place of a page that hit an error. Your data is untouched.
function crashCard(err) {
  return [
    pageHead('Something broke', 'version ' + VERSION),
    h('section', { class: 'card' },
      h('p', { text: 'This page hit an error. Your data is safe. Close Nudge fully and open it again while online.' }),
      h('p', { class: 'small', text: 'If it keeps happening, send a screenshot of this:' }),
      h('p', { class: 'sumtext', text: (err && (err.stack || err.message)) || String(err) })),
  ];
}
function render() {
  const app = $('#app');
  const page = PAGES[UI.page] || PAGES.home;
  const theme = typeof page.theme === 'function' ? page.theme() : page.theme || UI.page;
  render.count = (render.count || 0) + 1;
  if (document.documentElement.dataset.tab !== theme) {
    document.documentElement.dataset.tab = theme;
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = THEME_BG[theme] || '#0b1118';
  }
  let content;
  try { content = page.render(); }
  catch (err) { content = crashCard(err); }
  swapKeep(app, [
    !CAN_SAVE && h('p', { class: 'warnbar', text: 'This browser is blocking storage, so nothing you enter here will be kept. Open Nudge from its web address or home-screen icon instead.' }),
    content,
  ]);
  if (UI.animate) {
    UI.animate = false;
    if (!REDUCED) {
      // Slide in only when a page opens; later redraws stay still.
      app.classList.remove('enter', 'build', 'fwd', 'back'); void app.offsetWidth; app.classList.add('enter', 'build');
      if (UI.dir) app.classList.add(UI.dir);
      clearTimeout(render.enterT); render.enterT = setTimeout(() => app.classList.remove('enter', 'fwd', 'back'), 700);
      // Charts and bars build up once when a page opens (bars grow, lines draw), then stay still.
      clearTimeout(render.buildT); render.buildT = setTimeout(() => app.classList.remove('build'), 1500);
    }
    runCountUps();
  }
  page.after && page.after();
}

// Redraw now and then so times and "2h ago" stay current,
// but never while typing, scrolling, or with a sheet open.
let lastDay = today(), lastScroll = 0;
const isTyping = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
// Pull down from the top of a page to refresh (the browser's own pull-to-refresh is off,
// because it made the page jump). Only a deliberate pull from the very top counts.
function setupPullToRefresh() {
  const sc = $('#scroll'), tip = h('div', { id: 'ptr', 'aria-hidden': 'true' }), TH = 120;
  document.body.append(tip);
  let y0 = null, dy = 0;
  const reset = () => { tip.classList.remove('on'); tip.style.transform = ''; };
  sc.addEventListener('touchstart', e => {
    y0 = sc.scrollTop <= 0 && e.touches.length === 1 && !isTyping() && !SHEET.name && !S.rest.on ? e.touches[0].clientY : null;
    dy = 0;
  }, { passive: true });
  sc.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0 || sc.scrollTop > 0) { reset(); return; }
    tip.classList.add('on');
    tip.textContent = dy > TH ? '\u21bb Release to refresh' : '\u2193 Pull to refresh';
    tip.style.transform = 'translate(-50%,' + (Math.min(dy * 0.5, 80) - 64).toFixed(0) + 'px)';
  }, { passive: true });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    if (dy > TH && sc.scrollTop <= 0) {
      tip.classList.remove('on'); tip.textContent = 'Refreshing\u2026'; tip.style.transform = 'translate(-50%,12px)';
      buzz(10); setTimeout(() => location.reload(), 150);
    } else reset();
  };
  sc.addEventListener('touchend', end); sc.addEventListener('touchcancel', () => { y0 = null; reset(); });
}

// A new version is waiting: reload into it when nothing is half-typed or open.
const UPDATE = { ready: false };
function applyUpdate() {
  if (!UPDATE.ready) return;
  if (isTyping() || SHEET.name) { setTimeout(applyUpdate, 2000); return; }
  location.reload();
}
// What Nudge does by itself (pages/auto.js). Runs when Nudge opens, comes back into view, or a new day starts,
// never while a sheet is open.
function runAuto() { try { if (typeof autoRun === 'function' && !SHEET.name) autoRun(); } catch (e) {} }
function tick() {
  if (lastDay !== today()) { lastDay = today(); UI.editMust = false; UI.ciEdit = false; runAuto(); }
  if (isTyping() || SHEET.name) return;
  if (Date.now() - lastScroll < 1500) { clearTimeout(tick.retry); tick.retry = setTimeout(tick, 1600); return; }
  render();
}

/* =====================================================================
   ADD LINK: a link ending in #add=... adds things to Nudge on this phone.
   The part after # never leaves the phone (browsers don't send it), so a
   link can carry your own items without them ever reaching GitHub.
   ===================================================================== */
const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const isHHMM = t => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t);
function decodeAdd(text) {
  const m = String(text || '').trim().match(/(?:#add=)?([A-Za-z0-9_-]+={0,2})$/);
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64 + '==='.slice((b64.length + 3) % 4)), c => c.charCodeAt(0));
    const pack = JSON.parse(new TextDecoder().decode(bytes));
    return pack && pack.v === 1 && pack.id ? pack : null;
  } catch (e) { return null; }
}
function applyAdd(pack) {
  try { const raw = localStorage.getItem(KEY); if (raw && raw !== JSON.stringify(S)) S = load(); } catch (e) {}
  S.imports = S.imports || [];
  if (S.imports.includes(pack.id)) { toast('Already added.'); return; }
  const has = (text, list) => S.items.some(i => i.text === text && (!list || i.list === list));
  let n = 0;
  if (pack.must && pack.must.text) {
    const pm = pack.must, day = isDay(pm.day) ? pm.day : today(), m = mustFor(day);
    // A call or form must keeps its details: number, hours, what to have ready, link.
    const extra = {};
    if (pm.kind === 'call' || pm.kind === 'form') extra.kind = pm.kind;
    ['phone', 'ready', 'link'].forEach(f => { if (typeof pm[f] === 'string' && pm[f].trim()) extra[f] = pm[f].trim().slice(0, 800); });
    if (isHHMM(pm.open) && isHHMM(pm.close)) { extra.open = pm.open; extra.close = pm.close; }
    if (typeof pm.weekdays === 'boolean') extra.weekdays = pm.weekdays;
    if (!m) { S.musts.push(Object.assign({ day, text: pm.text, why: pm.why || '', doneAt: null, setAt: Date.now() }, extra)); n++; }
    else if (m.text !== pm.text && !has(pm.text)) { S.items.unshift({ id: uid(), text: pm.text, value: pm.why || '', list: 'today', doneAt: null, created: Date.now() }); n++; }
  }
  (pack.items || []).forEach((it, i) => {
    if (!it.text || has(it.text)) return;
    const done = it.done ? (it.done === true ? Date.now() - (i + 1) * 60e3 : fromKey(it.done).getTime()) : null;
    const date = isDay(it.date) ? it.date : undefined;
    const item = { id: uid(), text: it.text, value: it.value || '', date, list: it.list === 'coming' || (date && date > today()) ? 'coming' : 'today', doneAt: done, undated: it.done === true || undefined, created: Date.now() };
    // Since V5.18: repeat ('daily', 'weekly', 'monthly') and time ('HH:MM', when it can be done)
    if (!done && (it.repeat === 'daily' || it.repeat === 'weekly' || it.repeat === 'monthly')) {
      item.repeat = it.repeat;
      if (it.repeat === 'monthly') item.anchor = Number((date || today()).slice(8));
    }
    if (isHHMM(it.time)) item.time = it.time;
    S.items.push(item);
    n++;
  });
  // My meds: added only if that med isn't set up yet.
  S.fuel.meds = S.fuel.meds || [];
  (pack.meds || []).forEach(md => {
    if (!md || typeof md.item !== 'string' || !md.item.trim() || S.fuel.meds.some(x => x.item === md.item)) return;
    const dose = Number(md.dose), supply = parseInt(md.supply, 10);
    S.fuel.meds.push({ id: uid(), item: md.item.trim().slice(0, 60), dose: dose > 0 ? dose : null, time: isHHMM(md.time) ? md.time : '', supply: supply > 0 ? supply : null, pickup: isDay(md.pickup) ? md.pickup : '' });
    n++;
  });
  if (pack.xp && pack.xp.carry) { S.xpCarry = (S.xpCarry || 0) + pack.xp.carry; S.xpHistory = (S.xpHistory || []).concat(pack.xp.days || []); S.xpMustsOnly = false; mustsOnlyXp(S); }
  S.imports.push(pack.id);
  commit(); toast('Added ' + n + (n === 1 ? ' thing' : ' things') + (pack.xp && pack.xp.carry ? ' and your old must XP' : '') + '.');
}
function offerAdd(pack) {
  if (!pack) { toast('That link didn\u2019t work. Copy the whole link and try again.'); return; }
  const lines = [];
  if (pack.must) {
    const pm = pack.must, day = isDay(pm.day) ? pm.day : today();
    const taken = mustFor(day) && mustFor(day).text !== pm.text;   // that day has another must: this one goes on Today
    lines.push([taken ? 'Today' : 'Must', pm.text + (pm.why ? ' \u00b7 ' + pm.why : '') + (pm.kind === 'call' ? ' \u00b7 call' + (pm.phone ? ' ' + pm.phone : '') : pm.kind === 'form' ? ' \u00b7 form' : '') + (day !== today() ? ' \u00b7 ' + dayLabel(day) : '') + (taken ? ' (that day already has a must)' : '')]);
  }
  (pack.items || []).forEach(it => lines.push([it.done ? 'Done' : it.list === 'coming' || (isDay(it.date) && it.date > today()) ? 'Coming up' : 'Today', it.text + (it.value ? ' \u00b7 ' + it.value : '') + (isDay(it.date) ? ' \u00b7 ' + dayLabel(it.date) : '')
    + (isHHMM(it.time) ? ' \u00b7 ' + hm12(it.time) : '') + (!it.done && /^(daily|weekly|monthly)$/.test(it.repeat || '') ? ' \u00b7 ' + it.repeat : '')]));
  (pack.meds || []).forEach(md => md && typeof md.item === 'string' && md.item.trim() && lines.push(['My med', shortName(md.item) + (md.dose ? ' ' + md.dose + ' mg' : '') + (isHHMM(md.time) ? ' \u00b7 ' + hm12(md.time) : '')
    + ((S.fuel.meds || []).some(x => x.item === md.item) ? ' (already set up, skipped)' : '')]));
  const mustXp = pack.xp ? (pack.xp.days || []).reduce((n, d) => { const m = /Must\s+(\d+)/i.exec(d.note || ''); return n + (m ? Number(m[1]) : 0); }, 0) : 0;
  if (mustXp > 0) lines.push(['Level', '+' + mustXp + ' XP from old musts']);
  formSheet('add', pack.title || 'Add to Nudge', () => h('div', { class: 'form' },
    h('p', { class: 'hint', text: 'This adds to what\u2019s already here. Nothing is replaced.' }),
    h('div', { class: 'card list-card' }, h('div', { class: 'list' }, lines.map(([k, t]) => logRow(k, t, '')))),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => { applyAdd(pack); closeSheet(); } }, 'Add'),
    h('button', { class: 'btn ghost wide', type: 'button', onclick: closeSheet }, 'Cancel')));
}
function checkAddLink() {
  if (!location.hash.startsWith('#add=')) return;
  reloadIfChanged();   // start from what's saved on the phone right now
  const pack = decodeAdd(location.hash);
  history.replaceState(history.state, '', location.pathname + location.search);
  offerAdd(pack);
}

function boot() {
  if (UPGRADED) save();   // keep the converted data
  runAuto();
  UI.page = (history.state && PAGES[history.state.page] && history.state.page) || 'home';
  render();
  setupPullToRefresh();
  checkAddLink();
  window.addEventListener('hashchange', checkAddLink);
  setInterval(tick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { reloadIfChanged(); runAuto(); tick(); } });
  window.addEventListener('storage', e => { if (e.key === KEY && !SHEET.name) { S = load(); render(); } });
  $('#scroll').addEventListener('scroll', () => { lastScroll = Date.now(); }, { passive: true });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); UI.installEvt = e; render(); });
  window.addEventListener('appinstalled', () => { UI.installEvt = null; render(); });
  let rz, lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { if (window.innerWidth !== lastW && !isTyping()) { lastW = window.innerWidth; refresh(); } }, 200);
  });
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // Updates: check whenever you come back to Nudge (and every half hour),
    // and switch to a new version by itself as soon as you're not typing.
    const hadVersion = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => {
      const check = () => reg && reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(check, 30 * 60e3);
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadVersion || UPDATE.ready) return;
      UPDATE.ready = true; applyUpdate();
    });
  }
  // Ask once for storage the phone won't clear; never again once it's granted.
  try { navigator.storage && navigator.storage.persisted && navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => {}); } catch (e) {}
}
