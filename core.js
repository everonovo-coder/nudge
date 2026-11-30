'use strict';
/* =====================================================================
   NUDGE CORE: saving, helpers, shared pieces, tabs, Rest, effects.
   Each page lives in pages/*.js and adds itself to PAGES.
   ===================================================================== */
const VERSION = '2.0';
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
    fuel: { entries: [], usuals: [] },
    health: { entries: [] },
    money: { start: null, savTarget: null, entries: [], streams: [], goals: [], games: [], shelfPaused: true },
    notes: { pattern: '' },
    lastBackup: null,
  };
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
  const base = fresh();
  for (const k in base) if (s[k] === undefined) s[k] = base[k];
  for (const k of ['fuel', 'health', 'money', 'notes', 'rest']) s[k] = Object.assign({}, base[k], s[k]);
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
const UI = { tab: 'today', sub: null, openItem: null, showLater: false, editMust: false, ciEdit: false, installEvt: null, animate: true, pick: {} };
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
    back && h('button', { class: 'back', type: 'button', onclick: goBack }, '← ' + back),
    h('div', { class: 'phead' },
      h('div', { class: 'pt' }, h('h1', { class: 'ttl', text: title }), sub && h('span', { class: 'dt', text: sub })),
      h('button', { class: 'restbtn', type: 'button', onclick: restOn }, icon('moon'), 'Rest')),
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
function restOn() { if (SHEET.name) hideSheet(true); S.rest = { on: true, since: Date.now() }; buzz(15); commit(); }
function restOff(mistake) {
  const r = S.rest, end = Date.now();
  S.rest = { on: false, since: null };
  if (!mistake && r.since) {
    if (end - r.since >= CONFIG.minRestMinutes * 60e3) { S.rests.push({ start: r.since, end }); commit(); toast('Rest logged · ' + dur(end - r.since)); return; }
    commit(); toast('Under ' + CONFIG.minRestMinutes + ' minutes, so it wasn’t logged.'); return;
  }
  commit();
}
function renderRest() {
  const r = $('#rest');
  r.textContent = '';
  r.hidden = !S.rest.on;
  document.body.classList.toggle('resting', !!S.rest.on);
  if (!S.rest.on) return;
  const since = S.rest.since;
  const sameDay = new Date(since).toDateString() === new Date().toDateString();
  const sinceText = (sameDay ? '' : new Date(since).toLocaleDateString('en-US', { weekday: 'short' }) + ' ') + time12(since);
  const long = Date.now() - since > 16 * 3600e3;
  r.append(...[
    h('div', { class: 'orb', 'aria-hidden': 'true' }),
    h('span', { class: 'k', text: 'Resting' }),
    h('p', { class: 'since', text: 'since ' + sinceText }),
    h('p', { class: 'for', text: dur(Date.now() - since) }),
    long && h('p', { class: 'warn', text: 'Rest has been on since ' + dayLabel(dayKey(since)) + ', ' + time12(since) + '. If you forgot to turn it off, tap I’m up.' }),
    h('button', { class: 'up', type: 'button', onclick: () => restOff(false) }, 'I’m up'),
    h('button', { class: 'link', type: 'button', onclick: () => restOff(true) }, 'Tapped Rest by mistake'),
  ].filter(Boolean));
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
   TABS, PAGES AND DRAWING
   ===================================================================== */
const TABS = [['today', 'Today'], ['fuel', 'Fuel'], ['health', 'Health'], ['balance', 'Money'], ['more', 'More']];
const THEME_BG = { today: '#0b1118', fuel: '#140c07', health: '#130a0d', balance: '#08120d', more: '#0b1118' };
// Simple line icons (24 x 24)
const ICONS = {
  today: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  fuel: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3',
  health: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  balance: 'M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7l11-3v3M16 13h1',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
};
const icon = name => sv('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'more' ? 3 : 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, sv('path', { d: ICONS[name] }));

// The tab bar is built once. Redraws only move the highlight, so it never flickers.
function nav() {
  const n = $('#tabs');
  if (!n.firstChild) {
    n.append(h('div', { class: 'in' }, TABS.map(([id, label]) =>
      h('button', { type: 'button', 'data-t': id, onclick: () => go(id) }, icon(id), h('span', { text: label })))));
  }
  n.querySelectorAll('button[data-t]').forEach(b => {
    const on = b.dataset.t === UI.tab;
    if (on !== b.hasAttribute('aria-current')) on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
}
function go(tab, sub) {
  if (UI.sub && !sub && history.state && history.state.sub) { UI.pendingGo = tab; history.back(); return; }
  UI.tab = tab; UI.sub = sub || null; UI.openItem = null; UI.editMust = false; UI.ciEdit = false; UI.animate = true;
  if (sub) history.pushState({ sub }, '');
  render(); toTop();
}
function goBack() { if (history.state && history.state.sub) history.back(); else { UI.sub = null; UI.animate = true; render(); toTop(); } }
window.addEventListener('popstate', () => {
  if (SHEET.name) { hideSheet(); return; }
  if (UI.pendingGo) { const t = UI.pendingGo; UI.pendingGo = null; UI.sub = null; go(t); return; }
  if (UI.sub) { UI.sub = null; UI.animate = true; render(); toTop(); }
});

function render() {
  const app = $('#app');
  const page = PAGES[UI.sub || UI.tab];
  const theme = page.theme || UI.tab;
  render.count = (render.count || 0) + 1;
  if (document.documentElement.dataset.tab !== theme) {
    document.documentElement.dataset.tab = theme;
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = THEME_BG[theme] || '#0b1118';
  }
  swapKeep(app, [
    !CAN_SAVE && h('p', { class: 'warnbar', text: 'This browser is blocking storage, so nothing you enter here will be kept. Open Nudge from its web address or home-screen icon instead.' }),
    page.render(),
  ]);
  nav(); renderRest();
  if (UI.animate) {
    UI.animate = false;
    if (!REDUCED) {
      // Slide in only when a page opens; later redraws stay still.
      app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
      clearTimeout(render.enterT); render.enterT = setTimeout(() => app.classList.remove('enter'), 700);
    }
    runCountUps();
  }
  page.after && page.after();
}

// Redraw now and then so times and "2h ago" stay current,
// but never while typing, scrolling, or with a sheet open.
let lastDay = today(), lastScroll = 0;
const isTyping = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
function tick() {
  if (lastDay !== today()) { lastDay = today(); UI.editMust = false; UI.ciEdit = false; }
  if (isTyping() || SHEET.name) return;
  if (Date.now() - lastScroll < 1500) { clearTimeout(tick.retry); tick.retry = setTimeout(tick, 1600); return; }
  render();
}

function boot() {
  if (UPGRADED) save();   // keep the converted data
  render();
  setInterval(tick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { reloadIfChanged(); tick(); } });
  window.addEventListener('storage', e => { if (e.key === KEY && !SHEET.name) { S = load(); render(); } });
  $('#scroll').addEventListener('scroll', () => { lastScroll = Date.now(); }, { passive: true });
  document.addEventListener('focusin', e => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/^(checkbox|radio|file|time|date|range|color)$/.test(e.target.type)) document.body.classList.add('kb'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isTyping()) document.body.classList.remove('kb'); }, 50));
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); UI.installEvt = e; render(); });
  window.addEventListener('appinstalled', () => { UI.installEvt = null; render(); });
  let rz, lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { if (window.innerWidth !== lastW && !isTyping()) { lastW = window.innerWidth; refresh(); } }, 200);
  });
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Ask once for storage the phone won't clear; never again once it's granted.
  try { navigator.storage && navigator.storage.persisted && navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => {}); } catch (e) {}
}
