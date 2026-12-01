'use strict';
/* =====================================================================
   HEALTH: sleep (from Rest) and movement. Food logging was retired on Oct 31.
   ===================================================================== */
const HCOL = { move: '#00a888' };

// A night is sleep of 90 minutes or more with part of it between midnight and 10 am, filed under
// the day you went to bed: 11 pm Monday to 7 am Tuesday is Monday night. A bedtime before noon counts
// as the night before, so 3 am to 11 am Tuesday is still Monday night. Rests under an hour apart are one
// sleep, so a night broken in two adds up. Afternoon and evening rests stay rests. A night you add or
// fix by hand always counts.
const NIGHT_MIN = 90 * 60e3, PIECE_GAP = 60 * 60e3, NIGHT_HOURS = [0, 10];
const nightOf = start => keyOf(new Date(start - 12 * 3600e3));
function inNightHours(start, end) {
  const d = new Date(start); d.setHours(0, 0, 0, 0);
  for (; d.getTime() < end; d.setDate(d.getDate() + 1)) {
    const a = new Date(d).setHours(NIGHT_HOURS[0], 0, 0, 0), b = new Date(d).setHours(NIGHT_HOURS[1], 0, 0, 0);
    if (start < b && end > a) return true;
  }
  return false;
}
// Every sleep: rests joined when the gap between them is under an hour. ms counts the time resting, not the gaps.
function sleeps() {
  const out = [];
  S.rests.filter(r => r && r.end > r.start).sort((a, b) => a.start - b.start).forEach(r => {
    const s = out[out.length - 1];
    if (s && r.start - s.end <= PIECE_GAP) {
      s.ms += Math.max(0, r.end - Math.max(r.start, s.end));
      s.end = Math.max(s.end, r.end); s.pieces.push(r); s.manual = s.manual || !!r.manual;
    } else out.push({ start: r.start, end: r.end, ms: r.end - r.start, pieces: [r], manual: !!r.manual });
  });
  return out;
}
const isNight = s => s.ms >= NIGHT_MIN && (s.manual || inNightHours(s.start, s.end));
const nightSleeps = () => sleeps().filter(isNight);
// The longest sleep filed under night k.
const nightRest = k => nightSleeps().filter(s => nightOf(s.start) === k).sort((a, b) => b.ms - a.ms)[0];
function nights(n, last = today()) {
  const all = nightSleeps(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(last, -i), r = all.filter(s => nightOf(s.start) === k).sort((a, b) => b.ms - a.ms)[0];
    out.push({ k, start: r ? r.start : null, end: r ? r.end : null, ms: r ? r.ms : 0, manual: r && r.manual, pieces: r ? r.pieces : [] });
  }
  return out;
}
// The last n nights, up to last night (or tonight, once it's logged).
function recentNights(n) { const ns = nights(n + 1); return ns[n].ms ? ns.slice(1) : ns.slice(0, n); }
// Last night: the latest night with sleep that ended in the past 24 hours (its longest sleep), whatever time you woke.
function lastNight() {
  const recent = nightSleeps().filter(x => Date.now() - x.end < 24 * 3600e3);
  if (!recent.length) return { k: null, start: null, end: null, ms: 0, pieces: [] };
  const k = recent.map(x => nightOf(x.start)).sort().pop(), r = recent.filter(x => nightOf(x.start) === k).sort((a, b) => b.ms - a.ms)[0];
  return { k, start: r.start, end: r.end, ms: r.ms, manual: r.manual, pieces: r.pieces };
}
// A night you woke up in: when you were up, so the times add up.
const awake = n => (n.pieces || []).slice(1).map((r, i) => ' · up ' + time12(n.pieces[i].end) + ' to ' + time12(r.start)).join('');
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
    const ns = recentNights(14), es = healthOn(k).filter(e => e.kind === 'move');
    const week = []; for (let i = 0; i < 7; i++) week.push(sum(healthOn(addDays(k, -i)).filter(e => e.kind === 'move'), e => e.minutes || 0));
    return [
      pageHead('Health', shortDate(k)),
      sleepHero(ns),
      sec('h-sleep', 'Sleep · 14 nights', () => sleepChart(ns), { fold: false }),
      sec('h-today', 'Movement · today', () => moveToday(k), { fold: false, right: es.length ? sum(es, e => e.minutes || 0) + ' min' : '' }),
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
      last.ms ? h('span', { class: 'tag' + (tag === 'In range' ? ' ok' : ''), text: tag }) : h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => editNight(null, addDays(today(), -1)) }, 'Add it')),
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
    h('div', { class: 'nb' }, (n.pieces && n.pieces.length ? n.pieces : [n]).map(p => h('i', { style: 'left:' + x(p.start).toFixed(1) + '%;width:' + Math.max(1, x(p.end) - x(p.start)).toFixed(1) + '%' }))),
    h('div', { class: 'nbl' }, [0, 6, 12, 18].map(hr => h('span', { text: lab(t0 + hr * 3600e3) }))));
}
// A fix you make here is kept: the night is marked as set by hand.
function fixNight(n, which, hhmm) {
  const ps = n.pieces || [], r = which === 'bed' ? ps[0] : ps[ps.length - 1];
  if (!r || !S.rests.includes(r)) return;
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
// Add a night, or change one's date and times, or delete it.
function editNight(r, k) {
  formSheet('night', r ? 'Edit night' : 'Add a night', () => {
    const hm = t => pad(new Date(t).getHours()) + ':' + pad(new Date(t).getMinutes());
    const day = field({ 'data-keep': 'n-day', type: 'date', value: r ? nightOf(r.start) : k, max: keyOf(new Date()), 'aria-label': 'Night of' });
    const bed = field({ 'data-keep': 'n-bed', type: 'time', value: r ? hm(r.start) : '23:30', 'aria-label': 'Went to bed' });
    const up = field({ 'data-keep': 'n-up', type: 'time', value: r ? hm(r.end) : '07:30', 'aria-label': 'Got up' });
    return h('div', { class: 'form' },
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Night of' }), day),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Went to bed' }), bed),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Got up' }), up),
      h('p', { class: 'small', text: 'A bedtime after midnight still counts as that night.' }),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        if (!day.value || !bed.value || !up.value) return;
        const span = nightSpan(day.value, bed.value, up.value), ms = span.end - span.start;
        if (span.end > Date.now() + 60e3) { toast('That wake time hasn’t happened yet.'); return; }
        if (ms > 20 * 3600e3) { toast('That’s over 20 hours. Check the times.'); return; }
        if (ms < NIGHT_MIN) { toast('Under 90 minutes doesn’t count as a night.'); return; }
        // One night per date: the night already on that date is replaced by this one (Undo puts it back).
        const before = S.rests.slice(), drop = new Set(r ? r.pieces : []);
        nightSleeps().filter(x => nightOf(x.start) === day.value).forEach(x => x.pieces.forEach(p => drop.add(p)));
        S.rests = S.rests.filter(x => !drop.has(x));
        S.rests.push(Object.assign(span, { manual: true }));
        commit(); closeSheet();
        toast('Night saved · ' + dur(ms), () => { S.rests = before; commit(); });
      } }, 'Save night'),
      r && h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const before = S.rests.slice(); S.rests = S.rests.filter(x => !r.pieces.includes(x)); commit(); closeSheet();
        toast('Deleted.', () => { S.rests = before; commit(); });
      } }, 'Delete'));
  });
}
// Bed and wake times on night k: a bedtime before noon is the next morning; you got up after you went to bed.
function nightSpan(k, bedHHMM, upHHMM) {
  const [bh, bm] = bedHHMM.split(':').map(Number), [uh, um] = upHHMM.split(':').map(Number);
  const d = fromKey(k); d.setHours(bh, bm, 0, 0); if (bh < 12) d.setDate(d.getDate() + 1);
  const start = d.getTime(), e = new Date(start); e.setHours(uh, um, 0, 0);
  if (e.getTime() <= start) e.setDate(e.getDate() + 1);
  return { start, end: e.getTime() };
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
  const pick = UI.pick.sleep, lastK = lastNight().k || addDays(today(), -1);
  ns.forEach((n, i) => {
    const x = L + i * bw + 2, w = Math.max(4, bw - 4), hrs = n.ms / 36e5;
    if (n.ms) {
      const y = Y(hrs), hgt = Y(0) - y, r = Math.min(4, w / 2, hgt);
      g.push(sv('path', { class: 'cb', style: '--i:' + i, d: `M${x} ${Y(0)}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${Y(0)}Z`, fill: 'var(--accent)', opacity: pick && pick !== n.k ? 0.45 : 1 }));
    } else g.push(sv('rect', { x, y: Y(0) - 2, width: w, height: 2, fill: 'var(--line2)' }));
    g.push(sv('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle', style: n.k === lastK ? 'fill:var(--fg)' : null, text: weekdayLetter(n.k) }));
    g.push(sv('rect', { x: L + i * bw, y: 0, width: bw, height: H, fill: 'transparent', style: 'cursor:pointer', onclick: () => { UI.pick.sleep = n.k; render(); } }));
  });
  const p = pick && ns.find(n => n.k === pick);
  return h('div', { class: 'blk', style: 'gap:6px' },
    sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Hours of sleep for the last 14 nights, each under the day you went to bed' }, g),
    h('p', { class: 'readout', text: p ? dayLabel(p.k) + ' night · ' + (p.ms ? dur(p.ms) + ' · ' + time12(p.start) + ' → ' + time12(p.end) + awake(p) : 'not logged') : 'Tap a bar to see or change a night. Shaded band: ' + g0 + ' to ' + g1 + ' hours.' }),
    p && h('button', { class: 'link acc', type: 'button', style: 'min-height:40px;padding:0', onclick: () => editNight(p.ms ? nightRest(p.k) : null, p.k) }, p.ms ? 'Edit this night' : 'Add this night'));
}

/* ── Movement: tap Start when you start, Done when you stop. Or a quick reset with a countdown. ── */
// While a move is timing, S.health.moving = { since, reset? }. Done logs { kind: 'move', move, minutes, at: start, end, reset? }.
function addHealth(e, label) {
  const entry = Object.assign({ id: uid(), at: Date.now() }, e);
  S.health.entries.push(entry); commit(); buzz(15);
  toast(label + ' · ' + time12(entry.at), () => { S.health.entries = S.health.entries.filter(x => x !== entry); commit(); });
}
function startMove(reset) { S.health.moving = Object.assign({ since: Date.now() }, reset ? { reset } : {}); buzz(15); commit(); }
function stopMove() {
  const mv = S.health.moving, end = Date.now(), r = mv.reset;
  let minutes = Math.round((end - mv.since) / 60000);
  S.health.moving = null;
  if (r) minutes = Math.max(1, minutes);   // a reset you did counts, however short
  if (minutes < 1) { buzz(15); commit(); toast('Under a minute, so it wasn’t logged.'); return; }
  const e = { id: uid(), kind: 'move', move: r ? r.type : 'Move', minutes: Math.min(minutes, 600), at: mv.since, end };
  if (r) { e.reset = r.text; UI.health.resetPick = null; } else UI.health.ask = e.id;
  S.health.entries.push(e); buzz(15); commit();
  if (r) toast('Reset done · ' + r.text);
  // Left on by mistake: open it so the minutes can be fixed.
  if (minutes > 180) { editMove(e); toast('That’s over 3 hours. Fix the minutes if you forgot to tap Done.'); }
}
// Late at night only the gentle resets are offered.
function resetList() {
  const hr = new Date().getHours(), late = hr >= 22 || hr < CONFIG.dayStartsAt;
  const all = (CONFIG.resets || []).filter(r => r && r.text), gentle = all.filter(r => r.gentle);
  return late && gentle.length ? gentle : all;
}
function resetNow() {
  const list = resetList(); if (!list.length) return null;
  const HS = UI.health;
  if (HS.resetPick == null || HS.resetPick >= list.length) HS.resetPick = Math.floor(Math.random() * list.length);
  return list[HS.resetPick];
}
const clockLeft = ms => { const x = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(x / 60) + ':' + pad(x % 60); };
// The countdown on a running reset updates every second; at zero it buzzes once.
setInterval(() => {
  const el = document.querySelector('[data-ends]'); if (!el) return;
  const left = Number(el.dataset.ends) - Date.now();
  el.textContent = clockLeft(left);
  if (el.nextSibling) el.nextSibling.textContent = left > 0 ? ' left' : ' Time’s up. Tap Done.';
  if (left <= 0 && UI.health && UI.health.buzzed !== el.dataset.ends) { UI.health.buzzed = el.dataset.ends; buzz([60, 80, 60]); }
}, 1000);
function moveToday(k) {
  const m = S.health.moving, es = healthOn(k).filter(e => e.kind === 'move');
  const ask = UI.health.ask && es.find(e => e.id === UI.health.ask);
  const cancel = h('button', { class: 'link', type: 'button', style: 'min-height:36px;padding:0;align-self:center', onclick: () => { S.health.moving = null; commit(); toast('Stopped. Nothing logged.', () => { S.health.moving = m; commit(); }); } }, 'Cancel, don’t log it');
  let box;
  if (m && m.reset) {
    const ends = m.since + m.reset.minutes * 60e3, left = ends - Date.now();
    box = h('div', { class: 'card movecard on' },
      h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Quick reset' }), h('span', { class: 'tag ok', text: m.reset.minutes + ' min' })),
      h('p', { class: 'resettext', text: m.reset.text }),
      h('p', { class: 'countdown' }, h('span', { 'data-ends': String(ends), text: clockLeft(left) }), h('small', { text: left > 0 ? ' left' : ' Time’s up. Tap Done.' })),
      h('button', { class: 'btn primary wide', type: 'button', onclick: e => { pop(e.currentTarget); stopMove(); } }, 'Done'),
      cancel);
  } else if (m) {
    box = h('div', { class: 'card movecard on' },
      h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Moving' }), h('span', { class: 'tag ok', text: 'Since ' + time12(m.since) })),
      h('p', { class: 'big' }, String(Math.floor((Date.now() - m.since) / 60000)), h('small', { text: 'min' })),
      h('button', { class: 'btn primary wide', type: 'button', onclick: e => { pop(e.currentTarget); stopMove(); } }, 'Done'),
      cancel);
  } else if (ask) {
    box = h('div', { class: 'card movecard' },
      h('p', { class: 'readout', text: ask.minutes + ' min logged. What was it?' }),
      h('div', { class: 'chips' }, CONFIG.moveTypes.map(t => chip(t, () => { ask.move = t; UI.health.ask = null; commit(); }, { dot: HCOL.move }))),
      h('button', { class: 'link', type: 'button', style: 'min-height:36px;padding:0', onclick: () => { UI.health.ask = null; render(); } }, 'Skip'));
  } else {
    const r = resetNow(), n = es.filter(e => e.reset).length;
    box = [
      h('div', { class: 'card movecard' },
        h('button', { class: 'btn primary wide', type: 'button', onclick: e => { pop(e.currentTarget); startMove(); } }, 'Start moving'),
        h('p', { class: 'small', style: 'text-align:center', text: 'Tap when you head out or start, then Done when you stop. It times itself.' })),
      r && h('div', { class: 'card movecard reset' },
        h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Stuck? Quick reset' }), n ? h('span', { class: 'tag', text: n + ' today' }) : null),
        h('p', { class: 'resettext' }, r.text, h('small', { text: ' · ' + r.minutes + ' min' })),
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn', type: 'button', onclick: e => { pop(e.currentTarget); startMove({ text: r.text, minutes: r.minutes, type: r.type || 'Other' }); } }, 'Go'),
          resetList().length > 1 && h('button', { class: 'btn ghost', type: 'button', onclick: () => { UI.health.resetPick = (UI.health.resetPick + 1) % resetList().length; render(); } }, 'Another'))),
      h('button', { class: 'link acc', type: 'button', style: 'min-height:36px;padding:0;align-self:center', onclick: logMoveSheet }, 'Already moved? Log it'),
    ];
  }
  return h('div', { class: 'blk' }, box, es.length ? moveList(es) : null);
}
// A day's moves, newest first. Tap one to change it or delete it.
function moveList(es) {
  return h('div', { class: 'card list-card' }, h('div', { class: 'list' }, es.slice().reverse().map(e =>
    h('div', { class: 'tl tap', role: 'button', tabindex: '0', 'aria-label': 'Edit ' + e.move + ', ' + e.minutes + ' min', onclick: () => editMove(e) },
      h('span', { class: 't', text: time12(e.at) }),
      h('span', { class: 'w' }, h('i', { class: 'dot', style: 'background:' + HCOL.move }), e.reset ? e.reset : e.move),
      h('span', { class: 'd', text: e.minutes + ' min' })))));
}
// For a move you forgot to start: quick picks, or type, minutes and time.
function logMoveSheet() {
  formSheet('move', 'Log a move', () => h('div', { class: 'form' },
    h('div', { class: 'chips' }, CONFIG.quickMoves.map(q => chip(q.type, () => { closeSheet(); addHealth({ kind: 'move', move: q.type, minutes: q.minutes }, q.type + ' ' + q.minutes + ' min'); }, { dot: HCOL.move, sub: String(q.minutes) }))),
    moveForm()));
}
function moveForm() {
  const HS = UI.health;
  const exact = field({ 'data-keep': 'h-min', type: 'number', inputmode: 'numeric', min: 1, placeholder: 'Or exact minutes', 'aria-label': 'Exact minutes' });
  const at = field({ 'data-keep': 'h-time', type: 'time', value: nowHHMM(), 'aria-label': 'Time' });
  return h('div', { class: 'form' },
    h('span', { class: 'lbl', text: 'Type' }),
    seg(CONFIG.moveTypes, HS.type, v => { HS.type = v; refresh(); }, 'wrap'),
    h('span', { class: 'lbl', text: 'Minutes' }),
    seg([10, 20, 30, 45, 60], HS.minutes, v => { HS.minutes = v; refresh(); }, 'nums'),
    exact,
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Started' }), at),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const ex = parseInt(exact.value, 10), minutes = ex > 0 ? Math.min(ex, 600) : HS.minutes;
      const t = at.value ? pickedTime(at.value) : Date.now();
      closeSheet();
      addHealth({ kind: 'move', move: HS.type, minutes, at: t }, HS.type + ' ' + minutes + ' min');
    } }, 'Log it'));
}
// Tap a move to change its type, minutes or start time, or delete it.
function editMove(e) {
  const E = UI.moveEdit = { type: e.move };
  formSheet('move-edit', 'Edit move', () => {
    const mins = field({ 'data-keep': 'me-min', type: 'number', inputmode: 'numeric', min: 1, max: 600, value: e.minutes, 'aria-label': 'Minutes' });
    const at = field({ 'data-keep': 'me-time', type: 'time', value: pad(new Date(e.at).getHours()) + ':' + pad(new Date(e.at).getMinutes()), 'aria-label': 'Started' });
    return h('div', { class: 'form' },
      h('span', { class: 'lbl', text: 'Type' }),
      seg(CONFIG.moveTypes.includes(E.type) ? CONFIG.moveTypes : CONFIG.moveTypes.concat(E.type), E.type, v => { E.type = v; refresh(); }, 'wrap'),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Minutes' }), mins),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Started' }), at),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const n = parseInt(mins.value, 10);
        if (!(n > 0)) { toast('Set the minutes first.'); return; }
        const was = Object.assign({}, e);
        e.move = E.type; e.minutes = Math.min(n, 600);
        if (at.value) { const d = new Date(e.at), [hh, mm] = at.value.split(':').map(Number); d.setHours(hh, mm, 0, 0); e.at = d.getTime(); }
        if (e.end) e.end = e.at + e.minutes * 60e3;
        if (UI.health.ask === e.id) UI.health.ask = null;
        commit(); closeSheet(); toast('Saved.', () => { Object.assign(e, was); commit(); });
      } }, 'Save'),
      h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const i = S.health.entries.indexOf(e); S.health.entries.splice(i, 1); commit(); closeSheet();
        toast('Deleted.', () => { S.health.entries.splice(i, 0, e); commit(); });
      } }, 'Delete'));
  });
}

/* ── Movement · 7 days: minutes per day, drawn like Sleep. Tap a day to see and change its moves. ── */
function moveBars() {
  const W = Math.min(560, window.innerWidth) - 32, H = 130, t = today(), B = 22, L = 34, days = [];
  for (let i = 6; i >= 0; i--) { const k = addDays(t, -i); days.push({ k, m: sum(healthOn(k).filter(e => e.kind === 'move'), e => e.minutes || 0) }); }
  if (!days.some(d => d.m)) return empty('Movement you log shows here.');
  const top = Math.max(30, Math.ceil(Math.max(...days.map(d => d.m)) / 30) * 30), CH = H - B - 8, Y = v => 8 + CH - (v / top) * CH, bw = (W - L) / 7;
  const pick = UI.pick.move, g = [];
  [0, top / 2, top].forEach(v => {
    g.push(sv('line', { x1: L, x2: W, y1: Y(v), y2: Y(v), stroke: v ? 'var(--line)' : 'var(--line2)', 'stroke-width': 1 }));
    g.push(sv('text', { x: 0, y: Y(v) + 4, text: v + 'm' }));
  });
  days.forEach((d, i) => {
    const x = L + i * bw + bw * 0.2, w = bw * 0.6;
    if (d.m) {
      const y = Y(d.m), r = Math.min(4, w / 2, Y(0) - y);
      g.push(sv('path', { class: 'cb', style: '--i:' + i, d: `M${x} ${Y(0)}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${Y(0)}Z`, fill: HCOL.move, opacity: pick && pick !== d.k ? 0.45 : 1 }));
    } else g.push(sv('rect', { x, y: Y(0) - 2, width: w, height: 2, fill: 'var(--line2)' }));
    g.push(sv('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle', style: d.k === t || d.k === pick ? 'fill:var(--fg)' : null, text: weekdayLetter(d.k) }));
    g.push(sv('rect', { x: L + i * bw, y: 0, width: bw, height: H, fill: 'transparent', style: 'cursor:pointer', onclick: () => { UI.pick.move = pick === d.k ? null : d.k; render(); } }));
  });
  const p = pick && days.find(d => d.k === pick), es = p ? healthOn(p.k).filter(e => e.kind === 'move') : [];
  return h('div', { class: 'blk', style: 'gap:6px' },
    sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Minutes of movement for the last 7 days' }, g),
    h('p', { class: 'readout', text: p ? dayLabel(p.k) + ' · ' + (p.m ? p.m + ' min' : 'nothing logged') : 'Tap a day to see or change its moves.' }),
    es.length > 0 && moveList(es));
}
