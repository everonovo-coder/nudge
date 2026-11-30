'use strict';
/* =====================================================================
   HEALTH: sleep (from Rest), meals, movement (from the old Health page)
   ===================================================================== */
const HCOL = { meal: '#d28e05', move: '#00a888' };   // checked for colour-blind contrast

// The night that ends on each day: the longest rest that finished that day.
function nights(n) {
  const t = today(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(t, -i);
    // naps under 90 minutes don't count as a night
    const r = S.rests.filter(x => dayKey(x.end) === k && x.end - x.start >= 90 * 60e3).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
    out.push({ k, start: r ? r.start : null, end: r ? r.end : null, ms: r ? r.end - r.start : 0, manual: r && r.manual });
  }
  return out;
}
// Typical bedtime in minutes after midnight (after-midnight times count past 24h).
function usualBed(ns) {
  const m = ns.filter(n => n.ms).map(n => { const d = new Date(n.start); let x = d.getHours() * 60 + d.getMinutes(); if (x < 12 * 60) x += 24 * 60; return x; });
  return m.length >= 3 ? median(m) : null;
}
const healthOn = k => S.health.entries.filter(e => dayKey(e.at) === k).sort((a, b) => a.at - b.at);

PAGES.health = {
  render() {
    const k = today();
    UI.health = UI.health || { type: 'Walk', minutes: 20, when: 'now' };
    const ns = nights(14), es = healthOn(k);
    const weekMeals = [], weekMove = [];
    for (let i = 0; i < 7; i++) { const d = healthOn(addDays(k, -i)); weekMeals.push(d.filter(e => e.kind === 'meal').length); weekMove.push(sum(d.filter(e => e.kind === 'move'), e => e.minutes || 0)); }
    return [
      pageHead('Health', shortDate(k)),
      sleepHero(ns),
      foodCard(k),
      moveCard(k),
      sec('h-today', 'Logged today', () => healthToday(k), { open: true, right: es.length ? es.length + (es.length === 1 ? ' item' : ' items') : 'nothing yet' }),
      sec('h-sleep', 'Sleep', () => sleepChart(ns), { open: true, right: 'last 14 nights' }),
      sec('h-meals', 'Meal times', mealStrip, { right: sum(weekMeals) ? sum(weekMeals) + (sum(weekMeals) === 1 ? ' meal' : ' meals') + ' this week' : '' }),
      sec('h-move', 'Movement', moveBars, { right: sum(weekMove) ? sum(weekMove) + ' min this week' : '' }),
    ];
  },
};
/* ── Sleep ────────────────────────────────────────────────── */
function sleepHero(ns) {
  const last = ns[ns.length - 1];
  const week = ns.slice(-7).filter(n => n.ms);
  const bed = usualBed(ns);
  return hud(null,
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Last night' }),
      h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => formSheet('night', 'Add last night', addNightForm) }, last.ms ? 'Fix it' : 'Add it')),
    last.ms
      ? [h('p', { class: 'big' }, countNum(Math.floor(last.ms / 36e5), 'int'), h('small', { text: 'h' }), ' ', countNum(Math.round(last.ms / 60000) % 60, 'int'), h('small', { text: 'm' })),
         h('p', { class: 'small', text: 'Bed ' + time12(last.start) + ' → up ' + time12(last.end) + (last.manual ? ' · added by hand' : '') })]
      : [h('p', { class: 'big', style: 'color:var(--muted)', text: 'Not logged' }), h('p', { class: 'small', text: 'Tap Rest when you lie down and “I’m up” when you get up.' })],
    h('div', { class: 'pills' },
      h('span', null, '7-night average ', h('b', { text: week.length ? dur(sum(week, n => n.ms) / week.length) : '–' })),
      h('span', null, 'Usual bed ', h('b', { text: bed != null ? clock12(bed) : 'after 3 nights' }))));
}
function addNightForm() {
  const bed = field({ type: 'time', 'data-keep': 'n-bed', value: '23:30', 'aria-label': 'Bedtime' });
  const up = field({ type: 'time', 'data-keep': 'n-up', value: '07:30', 'aria-label': 'Wake time' });
  return h('div', { class: 'form' },
    h('div', { class: 'frow' }, h('div', { class: 'form', style: 'gap:6px' }, h('span', { class: 'lbl', text: 'Went to bed' }), bed), h('div', { class: 'form', style: 'gap:6px' }, h('span', { class: 'lbl', text: 'Got up' }), up)),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      if (!bed.value || !up.value) return;
      const start = atOnDay(addDays(today(), -1), bed.value);
      const d = new Date(start), [uh, um] = up.value.split(':').map(Number);
      d.setHours(uh, um, 0, 0); if (d.getTime() <= start) d.setDate(d.getDate() + 1);
      const end = d.getTime();
      if (end > Date.now() + 60e3 || end - start > 20 * 3600e3) { toast('Those times don’t fit last night.'); return; }
      // replace last night if there is one, so fixing it never leaves two nights
      const old = nights(1)[0];
      if (old.ms) S.rests = S.rests.filter(r => !(r.start === old.start && r.end === old.end));
      S.rests.push({ start, end, manual: true }); commit(); closeSheet(); toast('Night added · ' + dur(end - start));
    } }, 'Save night'));
}
function sleepChart(ns) {
  const W = Math.min(560, window.innerWidth) - 32, H = 150, top = 12, L = 26, B = 22, CH = H - B - 8;
  const bw = (W - L) / ns.length, Y = hrs => 8 + CH - (Math.min(hrs, top) / top) * CH;
  const g = [];
  [0, 6, 12].forEach(v => {
    g.push(sv('line', { x1: L, x2: W, y1: Y(v), y2: Y(v), stroke: 'var(--line)', 'stroke-width': 1 }));
    g.push(sv('text', { x: 0, y: Y(v) + 4, text: v + 'h' }));
  });
  const [g0, g1] = CONFIG.sleepGoalHours;
  g.push(sv('rect', { x: L, y: Y(g1), width: W - L, height: Y(g0) - Y(g1), fill: 'var(--accent)', opacity: 0.08 }));
  g.push(sv('line', { x1: L, x2: W, y1: Y(g1), y2: Y(g1), stroke: 'var(--accent)', 'stroke-dasharray': '3 4', opacity: 0.45 }));
  g.push(sv('line', { x1: L, x2: W, y1: Y(g0), y2: Y(g0), stroke: 'var(--accent)', 'stroke-dasharray': '3 4', opacity: 0.45 }));
  const pick = UI.pick.sleep;
  ns.forEach((n, i) => {
    const x = L + i * bw + 2, w = Math.max(4, bw - 4), hrs = n.ms / 36e5;
    if (n.ms) {
      const y = Y(hrs), hgt = Y(0) - y, r = Math.min(4, w / 2, hgt);
      g.push(sv('path', { d: `M${x} ${Y(0)}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${Y(0)}Z`, fill: 'var(--accent)', opacity: pick && pick !== n.k ? 0.45 : 1 }));
    } else g.push(sv('rect', { x, y: Y(0) - 2, width: w, height: 2, fill: 'var(--line2)' }));
    g.push(sv('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle', style: n.k === today() ? 'fill:var(--fg)' : null, text: weekdayLetter(n.k) }));
    g.push(sv('rect', { x: L + i * bw, y: 0, width: bw, height: H, fill: 'transparent', style: 'cursor:pointer', onclick: () => { UI.pick.sleep = n.k; render(); } }));
  });
  const p = pick && ns.find(n => n.k === pick);
  return h('div', { class: 'blk', style: 'gap:6px' },
    sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Hours of sleep for the last 14 nights' }, g),
    h('p', { class: 'readout', text: p ? dayLabel(p.k) + ' · ' + (p.ms ? dur(p.ms) + ' · ' + time12(p.start) + ' → ' + time12(p.end) : 'not logged') : 'Tap a bar. Shaded band: ' + g0 + ' to ' + g1 + ' hours.' }));
}

/* ── Today: meals and movement ────────────────────────────── */
function addHealth(e, label) {
  const entry = Object.assign({ id: uid(), at: Date.now() }, e);
  S.health.entries.push(entry); commit(); buzz(15);
  toast(label + ' · ' + time12(entry.at), () => { S.health.entries = S.health.entries.filter(x => x !== entry); commit(); });
}
function foodCard(k) {
  const meals = S.health.entries.filter(e => e.kind === 'meal').sort((a, b) => a.at - b.at);
  const last = meals[meals.length - 1];
  const since = last ? Date.now() - last.at : null;
  const hr = new Date().getHours();
  const long = since != null ? since > 4 * 3600e3 && hr >= 8 && hr < 23 : hr >= 11 && hr < 23;
  const size = (v, l) => h('button', { class: 'qbtn wd', type: 'button', onclick: e => {
    pop(e.currentTarget);
    const p = document.querySelector('[data-keep="h-protein"]'), had = !!(p && p.checked);
    if (p) p.checked = false;
    addHealth({ kind: 'meal', size: v, protein: had }, l + (had ? ' + protein' : ''));
  } }, l);
  return hud(long ? 'warn' : null,
    h('span', { class: 'k', text: 'Since you last ate' }),
    h('p', { class: 'big', text: since == null ? '–' : since < 60e3 ? 'Just now' : dur(since) }),
    long && h('p', { class: 'alert', text: since != null ? 'It’s been over 4 hours.' : 'Nothing logged yet today.' }),
    h('div', { class: 'scale5', style: 'grid-template-columns:repeat(3,1fr)' }, size('Snack', 'Snack'), size('Small', 'Small meal'), size('Full', 'Full meal')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-keep': 'h-protein' }), 'It had protein'));
}
function moveCard(k) {
  const mins = sum(healthOn(k).filter(e => e.kind === 'move'), e => e.minutes || 0);
  return h('section', { class: 'card' },
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Move' }), h('span', { class: 'small', text: mins ? mins + ' min today' : '' })),
    h('div', { class: 'chips' }, CONFIG.quickMoves.map(q => chip(q.type, e => { pop(e.currentTarget); addHealth({ kind: 'move', move: q.type, minutes: q.minutes }, q.type + ' ' + q.minutes + ' min'); }, { dot: HCOL.move, sub: q.minutes + ' min' })),
      chip('Other…', () => formSheet('move', 'Log movement', moveForm))));
}
function moveForm() {
  const HS = UI.health;
  const exact = field({ 'data-keep': 'h-min', type: 'number', inputmode: 'numeric', min: 1, placeholder: 'Or type minutes', 'aria-label': 'Exact minutes' });
  return h('div', { class: 'form' },
    h('span', { class: 'lbl', text: 'What' }),
    seg(CONFIG.moveTypes, HS.type, v => { HS.type = v; refresh(); }, 'wrap'),
    h('span', { class: 'lbl', text: 'How long (minutes)' }),
    seg([10, 20, 30, 45, 60], HS.minutes, v => { HS.minutes = v; refresh(); }, 'nums'),
    exact,
    seg([{ v: 'now', l: 'Just now' }, { v: 'earlier', l: 'Earlier' }], HS.when, v => { HS.when = v; refresh(); }),
    HS.when === 'earlier' && field({ 'data-keep': 'h-time', type: 'time', value: nowHHMM(), 'aria-label': 'Time' }),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const ex = parseInt(exact.value, 10), minutes = ex > 0 ? ex : HS.minutes;
      const tEl = document.querySelector('[data-keep="h-time"]');
      const at = HS.when === 'earlier' && tEl && tEl.value ? pickedTime(tEl.value) : Date.now();
      exact.value = ''; HS.when = 'now';
      addHealth({ kind: 'move', move: HS.type, minutes, at }, HS.type + ' ' + minutes + ' min');
      closeSheet();
    } }, 'Log it'));
}
function healthToday(k) {
  const es = healthOn(k);
  return es.length
    ? h('div', { class: 'card list-card' }, h('div', { class: 'list' }, es.slice().reverse().map(e => logRow(time12(e.at),
        e.kind === 'meal' ? ({ Snack: 'Snack', Small: 'Small meal', Full: 'Full meal' }[e.size] || 'Meal') : e.move, e.kind === 'meal' ? (e.protein ? 'protein' : '') : e.minutes + ' min',
        () => { S.health.entries = S.health.entries.filter(x => x !== e); commit(); toast('Removed.', () => { S.health.entries.push(e); commit(); }); },
        e.kind === 'meal' ? HCOL.meal : HCOL.move))))
    : empty('Nothing yet.');
}
/* ── Meals · 7 days: when you ate, one row per day ────────── */
function mealStrip() {
  const W = Math.min(560, window.innerWidth) - 32, t = today(), L = 40, RH = 22, rows = 7, H = rows * RH + 24;
  const x0 = 6 * 60, x1 = 26 * 60, X = m => L + ((clamp(m, x0, x1) - x0) / (x1 - x0)) * (W - L - 6);
  const g = [];
  [6, 12, 18, 24].forEach(hh => {
    const x = X(hh * 60);
    g.push(sv('line', { x1: x, x2: x, y1: 0, y2: rows * RH, stroke: 'var(--line)', 'stroke-width': 1 }));
    g.push(sv('text', { x, y: H - 6, 'text-anchor': 'middle', text: hh === 12 ? '12p' : hh === 24 ? '12a' : (hh % 12) + (hh < 12 ? 'a' : 'p') }));
  });
  let any = false;
  for (let i = 0; i < rows; i++) {
    const k = addDays(t, -(rows - 1 - i)), y = i * RH + RH / 2;
    g.push(sv('text', { x: 0, y: y + 4, style: k === t ? 'fill:var(--fg)' : null, text: shortDay(k) === 'Today' ? 'Today' : fromKey(k).toLocaleDateString('en-US', { weekday: 'short' }) }));
    healthOn(k).filter(e => e.kind === 'meal').forEach(e => {
      any = true;
      const m = (e.at - dayStartTs(k)) / 60000 + CONFIG.dayStartsAt * 60;
      g.push(sv('circle', { cx: X(m), cy: y, r: { Snack: 4, Small: 6, Full: 8 }[e.size] || 5, fill: HCOL.meal, stroke: 'var(--bg)', 'stroke-width': 2 }, sv('title', { text: dayLabel(k) + ' ' + time12(e.at) + ' ' + e.size })));
    });
  }
  if (!any) return empty('Meals you log show here by time of day.');
  return h('div', { class: 'blk', style: 'gap:6px' },
    sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Meal times for the last 7 days' }, g),
    h('div', { class: 'legend' }, ['Snack', 'Small', 'Full'].map((s, i) => h('span', null, h('i', { style: `background:${HCOL.meal};border-radius:50%;width:${6 + i * 3}px;height:${6 + i * 3}px` }), s))));
}

/* ── Movement · 7 days: minutes per day ───────────────────── */
function moveBars() {
  const W = Math.min(560, window.innerWidth) - 32, H = 120, t = today(), B = 20, days = [];
  for (let i = 6; i >= 0; i--) { const k = addDays(t, -i); days.push({ k, m: sum(healthOn(k).filter(e => e.kind === 'move'), e => e.minutes || 0) }); }
  if (!days.some(d => d.m)) return empty('Movement you log shows here.');
  const top = Math.max(30, Math.ceil(Math.max(...days.map(d => d.m)) / 30) * 30), CH = H - B - 16, Y = v => 14 + CH - (v / top) * CH, bw = W / 7;
  const pick = UI.pick.move, g = [];
  g.push(sv('line', { x1: 0, x2: W, y1: Y(0), y2: Y(0), stroke: 'var(--line2)' }));
  g.push(sv('text', { x: 0, y: 10, text: top + ' min' }));
  g.push(sv('line', { x1: 0, x2: W, y1: Y(top), y2: Y(top), stroke: 'var(--line)' }));
  days.forEach((d, i) => {
    const x = i * bw + bw * 0.22, w = bw * 0.56;
    if (d.m) {
      const y = Y(d.m), r = Math.min(4, w / 2, Y(0) - y);
      g.push(sv('path', { d: `M${x} ${Y(0)}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${Y(0)}Z`, fill: HCOL.move, opacity: pick && pick !== d.k ? 0.45 : 1 }));
      if (d.k === t || d.k === pick) g.push(sv('text', { x: x + w / 2, y: y - 4, 'text-anchor': 'middle', style: 'fill:var(--fg)', text: String(d.m) }));
    }
    g.push(sv('text', { x: x + w / 2, y: H - 4, 'text-anchor': 'middle', style: d.k === t ? 'fill:var(--fg)' : null, text: weekdayLetter(d.k) }));
    g.push(sv('rect', { x: i * bw, y: 0, width: bw, height: H, fill: 'transparent', onclick: () => { UI.pick.move = d.k; render(); } }));
  });
  const p = pick && days.find(d => d.k === pick);
  return h('div', { class: 'blk', style: 'gap:6px' },
    sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Minutes of movement for the last 7 days' }, g),
    h('p', { class: 'readout', text: p ? dayLabel(p.k) + ' · ' + p.m + ' min' : 'Tap a day.' }));
}
