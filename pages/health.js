'use strict';
/* =====================================================================
   HEALTH: sleep (from Rest), meals, movement (from the old Health page)
   ===================================================================== */
const HCOL = { meal: '#d28e05', move: '#00a888' };   // checked for colour-blind contrast
const SIZES = ['Snack', 'Small', 'Full'];

// The night that ends on each day: the longest rest that finished that day.
function nights(n) {
  const t = today(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(t, -i);
    const r = S.rests.filter(x => dayKey(x.end) === k).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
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
    UI.health = UI.health || { more: false, type: 'Walk', minutes: 20, when: 'now', addNight: false };
    const ns = nights(14);
    return [
      pageHead('Health', longDate(k)),
      sleepHero(ns),
      UI.health.addNight && addNightForm(),
      sec('h-sleep', 'Sleep · 14 nights', () => sleepChart(ns), { fold: false }),
      sec('h-today', 'Today', () => healthToday(k), { fold: false }),
      sec('h-meals', 'Meals · 7 days', mealStrip),
      sec('h-move', 'Movement · 7 days', moveBars),
    ];
  },
};

/* ── Sleep ────────────────────────────────────────────────── */
function sleepHero(ns) {
  const last = ns[ns.length - 1];
  const week = ns.slice(-7).filter(n => n.ms);
  const bed = usualBed(ns);
  return hud(null,
    h('div', { class: 'frow', style: 'justify-content:space-between;align-items:flex-start' },
      h('div', { class: 'hcell' }, h('span', { class: 'k', text: 'Last night' }),
        h('span', { class: 'v big' }, last.ms ? [countNum(Math.floor(last.ms / 36e5), 'int'), 'h ', countNum(Math.round(last.ms / 60000) % 60, 'int'), 'm'] : '—')),
      h('button', { class: 'pill fixed', type: 'button', onclick: () => { UI.health.addNight = !UI.health.addNight; render(); } },
        last.ms ? (last.manual ? 'Added by hand' : 'From Rest') : 'Not logged · add')),
    h('div', { class: 'hcell' }, h('span', { class: 'k', text: 'Bed → up' }),
      h('span', { class: 'v', text: last.ms ? time12(last.start) + ' → ' + time12(last.end) : '–' })),
    h('div', { class: 'hgrid' },
      h('div', { class: 'hcell' }, h('span', { class: 'k', text: '7-night avg' }), h('span', { class: 'v', text: week.length ? dur(sum(week, n => n.ms) / week.length) : '–' })),
      h('div', { class: 'hcell' }, h('span', { class: 'k', text: 'Usual bed' }), h('span', { class: 'v', text: bed != null ? clock12(bed) : 'After 3 nights' }))));
}
function addNightForm() {
  const bed = field({ type: 'time', 'data-keep': 'n-bed', value: '23:30', 'aria-label': 'Bedtime' });
  const up = field({ type: 'time', 'data-keep': 'n-up', value: '07:30', 'aria-label': 'Wake time' });
  return h('div', { class: 'card', style: 'padding:14px 16px' },
    h('div', { class: 'form' },
      h('span', { class: 'k', text: 'Add last night by hand' }),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', style: 'width:44px', text: 'Bed' }), bed, h('span', { class: 'lbl fixed', style: 'width:30px;text-align:right', text: 'Up' }), up),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          if (!bed.value || !up.value) return;
          const start = atOnDay(addDays(today(), -1), bed.value);
          const d = new Date(start), [uh, um] = up.value.split(':').map(Number);
          d.setHours(uh, um, 0, 0); if (d.getTime() <= start) d.setDate(d.getDate() + 1);
          const end = d.getTime();
          if (end > Date.now() + 60e3 || end - start > 20 * 3600e3) { toast('Those times don’t fit last night.'); return; }
          S.rests.push({ start, end, manual: true }); UI.health.addNight = false; commit(); toast('Night added · ' + dur(end - start));
        } }, 'Add night'),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => { UI.health.addNight = false; render(); } }, 'Cancel'))));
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
function healthToday(k) {
  const HS = UI.health, es = healthOn(k);
  const meals = S.health.entries.filter(e => e.kind === 'meal').sort((a, b) => a.at - b.at);
  const lastMeal = meals[meals.length - 1];
  const todayMeals = meals.filter(e => dayKey(e.at) === k);
  let gap = 0;
  for (let i = 1; i < todayMeals.length; i++) gap = Math.max(gap, todayMeals[i].at - todayMeals[i - 1].at);
  if (lastMeal && dayKey(lastMeal.at) === k) gap = Math.max(gap, Date.now() - lastMeal.at);

  const protein = h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-keep': 'h-protein' }), 'Had protein');
  const quickMeal = size => chip(size, e => {
    pop(e.currentTarget);
    const p = document.querySelector('[data-keep="h-protein"]'), had = !!(p && p.checked);
    if (p) p.checked = false;
    addHealth({ kind: 'meal', size, protein: had }, size + (had ? ' + protein' : ''));
  }, { dot: HCOL.meal });

  let more = null;
  if (HS.more) {
    const exact = field({ 'data-keep': 'h-min', type: 'number', inputmode: 'numeric', min: 1, placeholder: 'Or exact minutes', 'aria-label': 'Exact minutes' });
    more = h('div', { class: 'card', style: 'padding:14px 16px' }, h('div', { class: 'form' },
      h('span', { class: 'lbl', text: 'Type' }),
      seg(CONFIG.moveTypes, HS.type, v => { HS.type = v; render(); }, 'wrap'),
      h('span', { class: 'lbl', text: 'Minutes' }),
      seg([10, 20, 30, 45, 60], HS.minutes, v => { HS.minutes = v; render(); }, 'nums'),
      exact,
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'At' }),
        seg([{ v: 'now', l: 'Now' }, { v: 'earlier', l: 'Earlier' }], HS.when, v => { HS.when = v; render(); }),
        HS.when === 'earlier' && field({ 'data-keep': 'h-time', type: 'time', value: nowHHMM(), 'aria-label': 'Time' })),
      h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const ex = parseInt(exact.value, 10), minutes = ex > 0 ? ex : HS.minutes;
        const tEl = document.querySelector('[data-keep="h-time"]');
        const at = HS.when === 'earlier' && tEl && tEl.value ? pickedTime(tEl.value) : Date.now();
        exact.value = ''; HS.more = false; HS.when = 'now';
        addHealth({ kind: 'move', move: HS.type, minutes, at }, HS.type + ' ' + minutes + ' min');
      } }, 'Log it'))));
  }

  return h('div', { class: 'blk' },
    h('div', { class: 'hgrid' },
      h('div', { class: 'hcell' }, h('span', { class: 'k', text: 'Since last meal' }), h('span', { class: 'v', text: lastMeal ? dur(Date.now() - lastMeal.at) : '–' })),
      h('div', { class: 'hcell' }, h('span', { class: 'k', text: 'Longest gap' }), h('span', { class: 'v', text: gap ? dur(gap) : '–' }))),
    h('div', { class: 'frow', style: 'flex-wrap:wrap' }, h('span', { class: 'lbl fixed', style: 'width:52px', text: 'Meal' }), h('div', { class: 'chips' }, SIZES.map(quickMeal))),
    protein,
    h('div', { class: 'frow', style: 'align-items:flex-start' }, h('span', { class: 'lbl fixed', style: 'width:52px;padding-top:14px', text: 'Move' }),
      h('div', { class: 'chips' }, CONFIG.quickMoves.map(q => chip(q.type, e => { pop(e.currentTarget); addHealth({ kind: 'move', move: q.type, minutes: q.minutes }, q.type + ' ' + q.minutes + ' min'); }, { dot: HCOL.move, sub: String(q.minutes) })))),
    h('button', { class: 'link acc', type: 'button', onclick: () => { HS.more = !HS.more; render(); } }, HS.more ? '− Less' : '+ More'),
    more,
    es.length
      ? h('div', { class: 'card' }, h('div', { class: 'list' }, es.slice().reverse().map(e => logRow(time12(e.at),
          e.kind === 'meal' ? 'Meal · ' + e.size.toLowerCase() : e.move, e.kind === 'meal' ? (e.protein ? 'protein' : '') : e.minutes + ' min',
          () => { S.health.entries = S.health.entries.filter(x => x !== e); commit(); toast('Removed.', () => { S.health.entries.push(e); commit(); }); },
          e.kind === 'meal' ? HCOL.meal : HCOL.move))))
      : empty('Nothing yet.'));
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
