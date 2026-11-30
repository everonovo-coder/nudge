'use strict';
/* =====================================================================
   HEALTH: sleep (from Rest) and movement. Food logging was retired on Oct 31.
   ===================================================================== */
const HCOL = { move: '#00a888' };

// The night that ends on each day: the longest rest that finished that day.
// A night is a rest of 90 minutes or more. Each one is filed under the calendar day you woke up.
const NIGHT_MIN = 90 * 60e3;
const wakeDay = t => keyOf(new Date(t));
function nights(n) {
  const t = keyOf(new Date()), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(t, -i);
    const r = S.rests.filter(x => wakeDay(x.end) === k && x.end - x.start >= NIGHT_MIN).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
    out.push({ k, start: r ? r.start : null, end: r ? r.end : null, ms: r ? r.end - r.start : 0, manual: r && r.manual });
  }
  return out;
}
// Last night: your most recent sleep that ended in the past 24 hours, whatever time you woke.
function lastNight() {
  const r = S.rests.filter(x => x.end - x.start >= NIGHT_MIN && Date.now() - x.end < 24 * 3600e3).sort((a, b) => b.end - a.end)[0];
  return r ? { k: wakeDay(r.end), start: r.start, end: r.end, ms: r.end - r.start, manual: r.manual } : { k: null, start: null, end: null, ms: 0 };
}
function usualBed(ns) {
  const m = ns.slice(-7).filter(n => n.ms).map(n => { const d = new Date(n.start); let x = d.getHours() * 60 + d.getMinutes(); if (x < 12 * 60) x += 24 * 60; return x; });
  if (m.length < 3) return null;
  const mean = sum(m) / m.length;
  return Object.assign(Number(mean), { spread: Math.round(Math.sqrt(sum(m, x => (x - mean) ** 2) / m.length) / 5) * 5 });
}
const healthOn = k => S.health.entries.filter(e => dayKey(e.at) === k).sort((a, b) => a.at - b.at);

PAGES.health = {
  theme: 'health',
  render() {
    const k = today();
    UI.health = UI.health || { type: 'Walk', minutes: 20, at: '', fix: null };
    const ns = nights(14), es = healthOn(k).filter(e => e.kind === 'move');
    const week = []; for (let i = 0; i < 7; i++) week.push(sum(healthOn(addDays(k, -i)).filter(e => e.kind === 'move'), e => e.minutes || 0));
    return [
      pageHead('Health', shortDate(k)),
      sleepHero(ns),
      sec('h-sleep', 'Sleep · 14 nights', () => sleepChart(ns), { fold: false }),
      sec('h-today', 'Today', () => moveToday(k), { fold: false, right: es.length ? sum(es, e => e.minutes || 0) + ' min moved' : '' }),
      sec('h-move', 'Movement · 7 days', moveBars, { right: sum(week) ? sum(week) + ' min' : '' }),
    ];
  },
};
/* ── Sleep ────────────────────────────────────────────────── */
function sleepHero(ns) {
  const HS = UI.health, last = lastNight();
  const week = ns.slice(-7).filter(n => n.ms);
  const bed = usualBed(ns);
  const [g0, g1] = CONFIG.sleepGoalHours, hrs = last.ms / 36e5;
  const tag = !last.ms ? null : hrs < g0 ? 'Short' : hrs > g1 ? 'Long' : 'In range';
  const timeCell = (which, t) => {
    if (HS.fix === which) {
      const inp = field({ type: 'time', value: pad(new Date(t).getHours()) + ':' + pad(new Date(t).getMinutes()), 'aria-label': which === 'bed' ? 'Bedtime' : 'Wake time', style: 'width:130px;min-height:42px;padding:6px 10px' });
      inp.addEventListener('change', () => { if (inp.value) fixNight(last, which, inp.value); HS.fix = null; commit(); });
      setTimeout(() => inp.focus(), 0);
      return inp;
    }
    return h('button', { class: 'tfix', type: 'button', 'aria-label': 'Fix ' + (which === 'bed' ? 'bedtime' : 'wake time'), onclick: () => { HS.fix = which; render(); } }, time12(t));
  };
  return hud(null,
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Last night' }),
      last.ms ? h('span', { class: 'tag' + (tag === 'In range' ? ' ok' : ''), text: tag }) : h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => formSheet('night', 'Add last night', addNightForm) }, 'Add it')),
    last.ms
      ? [h('p', { class: 'big' }, countNum(Math.floor(hrs), 'int'), h('small', { text: 'h' }), ' ', countNum(Math.round(last.ms / 60000) % 60, 'int'), h('small', { text: 'm' })),
         nightBar(last),
         h('div', { class: 'bedup' }, h('span', { class: 'k', text: 'Bed' }), timeCell('bed', last.start), h('span', { class: 'k', text: '→ Up' }), timeCell('up', last.end))]
      : [h('p', { class: 'big', style: 'color:var(--muted)', text: 'Not logged' }), h('p', { class: 'small', text: 'Rest on the Rest page logs your nights.' })],
    h('div', { class: 'pills' },
      h('span', null, '7-night average ', h('b', { text: week.length ? dur(sum(week, n => n.ms) / week.length) : '–' })),
      h('span', null, 'Usual bed ', h('b', { text: bed != null ? clock12(bed) + (bed.spread ? ' ± ' + dur(bed.spread * 60e3) : '') : 'after 3 nights' }))));
}
// Last night as a bar on an 18-hour clock: 6 pm to noon, shifted when a night falls outside it.
function nightBar(n) {
  const span = 18 * 3600e3, base = new Date(n.end); base.setHours(18, 0, 0, 0);
  if (base.getTime() >= n.end) base.setDate(base.getDate() - 1);
  let t0 = base.getTime();
  if (n.start < t0 || n.end > t0 + span) { const d = new Date(n.start - 2 * 3600e3); d.setMinutes(0, 0, 0); t0 = d.getTime(); }
  const x = t => clamp((t - t0) / span, 0, 1) * 100;
  const lab = t => { const hh = new Date(t).getHours(); return (hh % 12 || 12) + (hh < 12 ? 'a' : 'p'); };
  return h('div', { class: 'nightbar', role: 'img', 'aria-label': 'Asleep from ' + time12(n.start) + ' to ' + time12(n.end) },
    h('div', { class: 'nb' }, h('i', { style: 'left:' + x(n.start).toFixed(1) + '%;width:' + Math.max(1, x(n.end) - x(n.start)).toFixed(1) + '%' })),
    h('div', { class: 'nbl' }, [0, 6, 12, 18].map(hr => h('span', { text: lab(t0 + hr * 3600e3) }))));
}
// A fix you make here is kept: the night is marked as set by hand.
function fixNight(n, which, hhmm) {
  const r = S.rests.find(x => x.start === n.start && x.end === n.end); if (!r) return;
  const [hh, mm] = hhmm.split(':').map(Number);
  if (which === 'bed') {
    const d = new Date(r.start); d.setHours(hh, mm, 0, 0);
    if (d.getTime() >= r.end) d.setDate(d.getDate() - 1);
    if (r.end - d.getTime() > 20 * 3600e3) d.setDate(d.getDate() + 1);
    r.start = d.getTime();
  } else {
    const d = new Date(r.end); d.setHours(hh, mm, 0, 0);
    if (d.getTime() <= r.start) d.setDate(d.getDate() + 1);
    if (d.getTime() - r.start > 20 * 3600e3) d.setDate(d.getDate() - 1);
    r.end = Math.min(d.getTime(), Date.now());
  }
  r.manual = true;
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
      const old = lastNight();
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
    g.push(sv('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle', style: n.k === keyOf(new Date()) ? 'fill:var(--fg)' : null, text: weekdayLetter(n.k) }));
    g.push(sv('rect', { x: L + i * bw, y: 0, width: bw, height: H, fill: 'transparent', style: 'cursor:pointer', onclick: () => { UI.pick.sleep = n.k; render(); } }));
  });
  const p = pick && ns.find(n => n.k === pick);
  return h('div', { class: 'blk', style: 'gap:6px' },
    sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Hours of sleep for the last 14 nights' }, g),
    h('p', { class: 'readout', text: p ? dayLabel(p.k) + ' · ' + (p.ms ? dur(p.ms) + ' · ' + time12(p.start) + ' → ' + time12(p.end) : 'not logged') : 'Tap a bar. Shaded band: ' + g0 + ' to ' + g1 + ' hours.' }));
}

/* ── Today: movement ─────────────────────────────────────────────────────────────────── */
function addHealth(e, label) {
  const entry = Object.assign({ id: uid(), at: Date.now() }, e);
  S.health.entries.push(entry); commit(); buzz(15);
  toast(label + ' · ' + time12(entry.at), () => { S.health.entries = S.health.entries.filter(x => x !== entry); commit(); });
}

function moveToday(k) {
  const es = healthOn(k).filter(e => e.kind === 'move');
  return h('div', { class: 'blk' },
    h('div', { class: 'chips' }, CONFIG.quickMoves.map(q => chip(q.type, e => { pop(e.currentTarget); addHealth({ kind: 'move', move: q.type, minutes: q.minutes }, q.type + ' ' + q.minutes + ' min'); }, { dot: HCOL.move, sub: String(q.minutes) }))),
    sec('h-more', 'More', moveForm),
    es.length
      ? h('div', { class: 'card list-card' }, h('div', { class: 'list' }, es.slice().reverse().map(e => logRow(time12(e.at), e.move, e.minutes + ' min',
          () => { S.health.entries = S.health.entries.filter(x => x !== e); commit(); toast('Removed.', () => { S.health.entries.push(e); commit(); }); }, HCOL.move))))
      : empty('Nothing yet.'));
}
function moveForm() {
  const HS = UI.health;
  const exact = field({ 'data-keep': 'h-min', type: 'number', inputmode: 'numeric', min: 1, placeholder: 'Or exact minutes', 'aria-label': 'Exact minutes' });
  const at = field({ 'data-keep': 'h-time', type: 'time', value: nowHHMM(), 'aria-label': 'Time' });
  return h('div', { class: 'form' },
    h('span', { class: 'lbl', text: 'Type' }),
    seg(CONFIG.moveTypes, HS.type, v => { HS.type = v; render(); }, 'wrap'),
    h('span', { class: 'lbl', text: 'Minutes' }),
    seg([10, 20, 30, 45, 60], HS.minutes, v => { HS.minutes = v; render(); }, 'nums'),
    exact,
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Time' }), at),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const ex = parseInt(exact.value, 10), minutes = ex > 0 ? ex : HS.minutes;
      const t = at.value ? pickedTime(at.value) : Date.now();
      exact.value = '';
      addHealth({ kind: 'move', move: HS.type, minutes, at: t }, HS.type + ' ' + minutes + ' min');
    } }, 'Log it'));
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
