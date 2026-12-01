'use strict';
/* =====================================================================
   FUEL: medication and caffeine (from the old Fuel page)
   Estimates only, not your dose. Timing questions go to your prescriber.
   ===================================================================== */

// Typical timing in hours, from published sources (same table as the old Fuel page).
// onset = first time with measured benefit; tmax = time to peak blood level (not onset).
const MEDINFO = {
  'Vyvanse (lisdexamfetamine)': { dur: [10, 12], onset: 1.5, tmax: 3.8, cite: 'onset 1.5 h (children, classroom study) and peak about 3.8 h in adults, Health Canada product monograph; duration 10 to 12 h, CADDRA chart' },
  'Adderall XR (mixed amphetamine salts)': { dur: [10, 12], tmax: 7, cite: 'no onset time published, monograph says “rapid improvement”; peak about 7 h, Health Canada product monograph (2025); duration 10 to 12 h, CADDRA chart' },
  'Concerta (methylphenidate)': { dur: [10, 12], onset: 1.5, tmax: 6.8, cite: 'onset 1.5 h (children) and peak about 6 to 8 h, FDA label; duration 10 to 12 h, CADDRA chart' },
  'Biphentin (methylphenidate)': { dur: [10, 12], onset: 1, tmax: 1.7, cite: 'onset within 1 h (children) and first peak 1.7 h in adults, Health Canada product monograph; duration 10 to 12 h, CADDRA chart' },
  'Foquest (methylphenidate)': { dur: [16, 16], onset: 1, cite: 'onset 1 h, duration 16+ h, INESSS review (2023)' },
  'Dexedrine (dextroamphetamine)': { dur: [4, 4], tmax: 3, cite: 'no onset time published; peak about 3 h, FDA label; duration about 4 h, CADDRA guide (2016)' },
  'Dexedrine Spansule (dextroamphetamine)': { dur: [6, 8], tmax: 8, cite: 'no onset time published; peak about 8 h, FDA label; duration 6 to 8 h, CADDRA guide (2016)' },
  'Ritalin (methylphenidate)': { dur: [3, 4], tmax: 1.9, cite: 'no onset time published; peak about 1.9 h (children), FDA label; duration 3 to 4 h, CADDRA guide (2016)' },
  'Ritalin SR (methylphenidate)': { dur: [8, 8], tmax: 4.7, cite: 'no onset time published; peak about 4.7 h (children) and duration about 8 h, FDA label' },
  'Strattera (atomoxetine)': { none: 'builds up over 1 to 4 weeks rather than wearing on and off each day, BC PAD table (2024)' },
  'Intuniv XR (guanfacine)': { none: 'builds up over 1 to 2 weeks rather than wearing on and off each day, BC PAD table (2024)' },
};
const CAF_FELT = { onset: 0.5, dur: [4, 6] };
const COL = { med: '#338ced', felt: '#00a888', curve: '#e76624' };   // checked for colour-blind contrast
const shortName = s => String(s || '').split(' (')[0];
const TYPES = [{ v: 'caffeine', l: 'Caffeine' }, { v: 'medication', l: 'Meds' }, { v: 'supplement', l: 'Supplement' }, { v: 'other', l: 'Other' }];

// Caffeine in the body: ~45 min to peak, half-life from settings.
function cafDose(mg, hr) {
  const ke = Math.LN2 / CONFIG.caffeineHalfLifeHours, ka = 4;
  return hr <= 0 ? 0 : mg * ka / (ka - ke) * (Math.exp(-ke * hr) - Math.exp(-ka * hr));
}
function cafAt(t) {
  let mg = 0;
  for (const e of S.fuel.entries) {
    if (e.type !== 'caffeine' || !e.mg || e.at > t || e.at < t - 48 * 3600e3) continue;
    mg += cafDose(e.mg, (t - e.at) / 36e5);
  }
  return Math.max(0, mg);
}
function activeMeds(t) {
  return S.fuel.entries.filter(e => {
    if (e.type !== 'medication') return false;
    const info = MEDINFO[e.item];
    if (!info || !info.dur) return false;
    const hr = (t - e.at) / 36e5;
    return hr >= 0 && hr <= info.dur[1];
  }).map(e => ({ e, info: MEDINFO[e.item], until: e.at + MEDINFO[e.item].dur[0] * 36e5, untilHi: e.at + MEDINFO[e.item].dur[1] * 36e5 }));
}
const entriesOn = k => S.fuel.entries.filter(e => dayKey(e.at) === k).sort((a, b) => a.at - b.at);
function detailOf(e) {
  if (e.type === 'caffeine') return e.mg ? Math.round(e.mg) + ' mg' : '';
  if (e.type === 'medication') return e.dose ? e.dose + ' mg' : '';
  return e.amount || '';
}
const dotOf = e => (e.type === 'caffeine' ? COL.curve : e.type === 'medication' ? COL.med : 'var(--muted)');

PAGES.fuel = {
  theme: 'fuel',
  render() {
    const k = today();
    UI.fuel = UI.fuel || { type: 'caffeine', drink: '', med: '', at: '', editUsual: false, day: 0, range: 14 };
    const n = entriesOn(k).length, hasMeds = myMeds().length > 0;
    const mine = sec('fuel-meds', 'My meds', myMedsBlock, { fold: false });
    return [
      pageHead('Fuel', shortDate(k)),
      rightNow(k),
      rateCard(k),
      hasMeds && mine,
      sec('fuel-log', 'Log', logBlock, { fold: false }),
      sec('fuel-today', 'Today', () => fuelTodayList(k), { fold: false, right: n ? n + (n === 1 ? ' entry' : ' entries') : '' }),
      !hasMeds && mine,
      timelineBlock(),
      sec('fuel-7', 'Last 7 days', fuelWeek),
      sec('fuel-doc', 'For your doctor', doctorBlock),
    ];
  },
};
/* ── Hero: caffeine now and how far through each dose ───────────────────────── */
// Right now: the in-body gauge beside today's total, a curve of the day, then any active meds.
function rightNow(k) {
  const now = Date.now(), mg = cafAt(now), curve = cafCurve(k, now, mg);
  const meds = S.fuel.entries.filter(e => e.type === 'medication' && now - e.at < 24 * 3600e3 && now >= e.at).filter(e => {
    const i = MEDINFO[e.item]; return i && i.dur && now <= e.at + i.dur[1] * 36e5;
  }).sort((a, b) => a.at - b.at);
  return hud(null,
    h('span', { class: 'k', text: 'Right now' }),
    h('div', { class: 'nowrow' }, gauge(mg), dayTotal(k)),
    curve,
    (curve || !meds.length) && h('div', { class: 'nowfoot' },
      meds.length ? h('span') : h('p', { class: 'nomeds', text: 'No meds active' }),
      curve && moreButton()),
    meds.length > 0 && h('div', { class: 'medsnow' }, meds.map(medRow)));
}
// All the caffeine logged today against the daily limit (Health Canada's adult maximum). Red at the limit.
function dayTotal(k) {
  const lim = CONFIG.caffeineLimit, had = Math.round(entriesOn(k).reduce((n, e) => n + (e.type === 'caffeine' && e.mg ? e.mg : 0), 0));
  return h('div', { class: 'daytot' + (had >= lim ? ' over' : ''), role: 'img', 'aria-label': had + ' of ' + lim + ' mg caffeine today' },
    h('span', { class: 'k', text: 'Today' }),
    h('div', { class: 'dtn' }, h('b', { text: String(had) }), h('small', { text: '/ ' + lim + ' mg' })),
    h('div', { class: 'bar' }, h('i', { style: 'width:' + (clamp(had / lim, 0, 1) * 100).toFixed(1) + '%' })));
}
// Caffeine in the body across the day: solid up to now, dashed after. The dashed level line is
// where a cup stops being felt; the moon is bedtime. "+1 drink" shows what one more now would do.
function cafCurve(k, now, mgNow) {
  const F = UI.fuel, bed = bedTs(now);
  const drinks = entriesOn(k).filter(e => e.type === 'caffeine' && e.mg);
  if (!drinks.length && mgNow < 1) return null;
  const hr = 36e5, floorHr = t => { const d = new Date(t); d.setMinutes(0, 0, 0); return d.getTime(); };
  const start = Math.max(dayStartTs(k), floorHr(Math.min(drinks.length ? drinks[0].at - hr : now, now - 3 * hr)));
  const end = Math.max(bed + hr, now + 2 * hr);
  const ref = S.fuel.usuals.find(u => u.type === 'caffeine' && u.mg) || CONFIG.drinks[0] || { mg: 96 };
  const more = t => cafAt(t) + cafDose(ref.mg, (t - now) / hr);
  const felt = CONFIG.feltBelow;
  const pts = [];
  let peak = 0;
  for (let t = start; t < end + 1; t += 10 * 60e3) { const v = cafAt(t), g = F.more && t > now ? more(t) : v; pts.push([t, v, g]); peak = Math.max(peak, v, g); }
  const W = Math.max(240, Math.min(560, window.innerWidth) - 68), TOP = 16, BOT = 84, H = 104;
  const max = Math.max(150, Math.ceil(peak * 1.15 / 50) * 50);
  const X = t => ((clamp(t, start, end) - start) / (end - start)) * W, Y = v => BOT - (clamp(v, 0, max) / max) * (BOT - TOP);
  const path = list => list.map(([t, v], i) => (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  const past = pts.filter(p => p[0] <= now).concat([[now, mgNow]]), future = [[now, mgNow]].concat(pts.filter(p => p[0] > now));
  const g = [];
  // hour labels every 3 hours, leaving room for the moon
  for (let t = floorHr(start) + hr; t < end; t += hr) {
    const hh = new Date(t).getHours();
    if (hh % 3 || Math.abs(X(t) - X(bed)) < 22 || X(t) < 10 || X(t) > W - 10) continue;
    g.push(sv('text', { x: X(t).toFixed(1), y: H - 2, 'text-anchor': 'middle', text: (hh % 12 || 12) + (hh < 12 ? 'a' : 'p') }));
  }
  g.push(sv('line', { x1: 0, x2: W, y1: BOT, y2: BOT, stroke: 'var(--line2)', 'stroke-width': 1 }));
  // the felt line
  g.push(sv('line', { class: 'felt', x1: 0, x2: W, y1: Y(felt).toFixed(1), y2: Y(felt).toFixed(1), stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '2 4', opacity: 0.7 }));
  g.push(sv('text', { x: 0, y: (Y(felt) - 4).toFixed(1), class: 'cs', text: 'felt' }));
  // area and line
  g.push(sv('path', { d: path(past) + `L${X(now).toFixed(1)} ${BOT}L${X(start).toFixed(1)} ${BOT}Z`, fill: COL.curve, opacity: 0.2 }));
  g.push(sv('path', { d: path(future) + `L${W} ${BOT}L${X(now).toFixed(1)} ${BOT}Z`, fill: COL.curve, opacity: 0.07 }));
  g.push(sv('path', { class: 'past', d: path(past), fill: 'none', stroke: COL.curve, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  g.push(sv('path', { class: 'ahead', d: path(future), fill: 'none', stroke: COL.curve, 'stroke-width': 2, 'stroke-dasharray': '4 4', opacity: 0.8 }));
  if (F.more) g.push(sv('path', { class: 'ghost', d: path(future.map(([t, , gv], i) => [t, i ? gv : mgNow])), fill: 'none', stroke: 'var(--fg2)', 'stroke-width': 1.5, 'stroke-dasharray': '1 3', 'stroke-linecap': 'round' }));
  // felt until: where the curve drops under the felt line
  let under = null;
  if (mgNow >= felt) for (let t = now; t < now + 30 * hr; t += 5 * 60e3) if (cafAt(t) < felt) { under = t; break; }
  if (under && under < end) {
    const x = X(under);
    g.push(sv('circle', { class: 'under', cx: x.toFixed(1), cy: Y(felt).toFixed(1), r: 3.5, fill: 'var(--raise)', stroke: COL.curve, 'stroke-width': 2 }));
    g.push(sv('text', { x: clamp(x, 18, W - 18).toFixed(1), y: (Y(felt) + 15).toFixed(1), 'text-anchor': 'middle', class: 'cv', text: time12(under).replace(' ', '').replace(/m$/, '') }));
  }
  // bedtime: the moon on the axis, and what's left
  if (bed > start && bed < end) {
    const x = X(bed), left = cafAt(bed);
    g.push(sv('line', { x1: x.toFixed(1), x2: x.toFixed(1), y1: TOP, y2: BOT, stroke: 'var(--line2)', 'stroke-width': 1 }));
    g.push(sv('text', { x: x.toFixed(1), y: H - 2, 'text-anchor': 'middle', class: 'moon', text: '☾' }));
    g.push(sv('circle', { class: 'bed', cx: x.toFixed(1), cy: Y(left).toFixed(1), r: 3.5, fill: COL.curve }));
    const bedTxt = Math.round(left) + (F.more ? ' → ' + Math.round(more(bed)) : '');
    g.push(sv('text', { x: x.toFixed(1), y: (Math.min(Y(left), F.more ? Y(more(bed)) : 99) - 8).toFixed(1), 'text-anchor': x > W - 30 ? 'end' : 'middle', class: 'cv bedv', text: bedTxt }));
    if (F.more) g.push(sv('circle', { cx: x.toFixed(1), cy: Y(more(bed)).toFixed(1), r: 3, fill: 'var(--fg2)' }));
  }
  // now
  g.push(sv('circle', { class: 'nowdot', cx: X(now).toFixed(1), cy: Y(mgNow).toFixed(1), r: 4.5, fill: COL.curve, stroke: 'var(--raise)', 'stroke-width': 2 }));
  const aria = 'Caffeine through the day.' + (under ? ' Felt until about ' + time12(under) + '.' : '') + (bed > start && bed < end ? ' About ' + Math.round(cafAt(bed)) + ' mg at bedtime, ' + time12(bed) + (F.more ? ', or ' + Math.round(more(bed)) + ' mg with one more ' + Math.round(ref.mg) + ' mg drink now' : '') + '.' : '');
  return sv('svg', { class: 'cafsvg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': aria }, g);
}
// One tap shows (or hides) one more of your usual drink on the curve.
function moreButton() {
  const F = UI.fuel, ref = S.fuel.usuals.find(u => u.type === 'caffeine' && u.mg) || CONFIG.drinks[0] || { mg: 96 };
  return h('button', { class: 'mini more' + (F.more ? ' on' : ''), type: 'button', 'aria-pressed': F.more ? 'true' : 'false', 'aria-label': 'Show what one more ' + Math.round(ref.mg) + ' mg drink now would do', onclick: () => { F.more = !F.more; render(); } }, '+1 drink');
}
// Caffeine in the body now, 0 to gaugeMax mg. The daily limit is about intake, not what's in the body,
// so it sits beside the gauge as "Had today", not on it.
function gauge(mg) {
  const C = 70, R = 56, W = 9, a0 = Math.PI * 0.75, span = Math.PI * 1.5, max = CONFIG.gaugeMax;
  const pt = (a, r) => [C + Math.cos(a) * r, C + Math.sin(a) * r];
  const arc = (from, to) => { const [x0, y0] = pt(from, R), [x1, y1] = pt(to, R); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 ${to - from > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const f = clamp(mg / max, 0, 1);
  return sv('svg', { class: 'gauge', viewBox: '0 0 140 132', role: 'img', 'aria-label': Math.round(mg) + ' mg caffeine in your body now, on a 0 to ' + max + ' mg scale' },
    sv('path', { d: arc(a0, a0 + span), fill: 'none', stroke: 'var(--line2)', 'stroke-width': W, 'stroke-linecap': 'round' }),
    f > 0.004 && sv('path', { d: arc(a0, a0 + span * f), fill: 'none', stroke: mg < CONFIG.feltBelow ? 'var(--warn)' : '#8fb8a6', 'stroke-width': W, 'stroke-linecap': 'round' }),
    sv('text', { x: C, y: C + 6, 'text-anchor': 'middle', class: 'gn', 'data-count': String(Math.round(mg)), 'data-fmt': 'mg', text: String(Math.round(mg)) }),
    sv('text', { x: C, y: C + 26, 'text-anchor': 'middle', class: 'gu', text: 'mg now' }),
    sv('text', { x: pt(a0, R)[0], y: 128, 'text-anchor': 'middle', class: 'gs', text: '0' }),
    sv('text', { x: pt(a0 + span, R)[0], y: 128, 'text-anchor': 'middle', class: 'gs', text: String(max) }));
}
// One active dose: its state in plain words and a wearing-off meter.
function medRow(e) {
  const info = MEDINFO[e.item], now = Date.now();
  const name = shortName(e.item) + (e.dose ? ' ' + e.dose + ' mg' : '');
  const on = e.at + (info.onset != null ? info.onset : 1) * 36e5, lo = e.at + info.dur[0] * 36e5, hi = e.at + info.dur[1] * 36e5;
  const status = now < on ? 'kicks in ~' + time12(on) : now < lo ? 'active · to ~' + time12(lo) : 'wearing off';
  const pct = clamp((now - e.at) / (hi - e.at), 0, 1) * 100;
  // The heads-up: when it wears off, and a warning in the last hour before it starts to.
  const span = lo === hi ? time12(lo) : time12(lo) + ' to ' + time12(hi);
  const wear = now < lo - 3600e3 ? 'Wears off ~' + span : now < lo ? 'Starts wearing off in ' + Math.max(1, Math.round((lo - now) / 60e3)) + ' min' : 'Wearing off, done by ~' + time12(hi);
  return h('div', { class: 'medrow' },
    h('div', { class: 'mt' }, h('span', { text: name }), h('span', { text: status + ' · taken ' + time12(e.at) })),
    h('div', { class: 'bar' }, h('i', { style: 'width:' + pct.toFixed(1) + '%;background:' + COL.med })),
    h('p', { class: 'wo' + (now >= lo - 3600e3 ? ' soon' : ''), text: wear }));
}
/* ── Log form and one-tap usuals ─────────────────────────── */
function logEntry(e, quiet) {
  const entry = Object.assign({ id: uid() }, e);
  S.fuel.entries.push(entry);
  commit();
  buzz(15);
  if (!quiet) toast(shortName(entry.item) + ' · ' + time12(entry.at), () => { S.fuel.entries = S.fuel.entries.filter(x => x !== entry); commit(); });
}
// The time entries are logged at: now, unless you set one with the picker.
function logTime() { const F = UI.fuel; return F.at ? pickedTime(F.at) : Date.now(); }
function logBlock() {
  const F = UI.fuel, usuals = S.fuel.usuals;
  const chipFor = (u, isUsual) => chip(shortName(u.item), e => {
    if (isUsual && F.editUsual) { editUsual(u); return; }
    pop(e.currentTarget);
    logEntry({ type: u.type, item: u.item, mg: u.mg || null, dose: u.dose || null, amount: u.amount || '', at: logTime() });
  }, { dot: dotOf(u), sub: detailOf(u), cls: isUsual ? (F.editUsual ? 'edit' : 'acc') : null, aria: (isUsual && F.editUsual ? 'Change ' : 'Log ') + u.item });
  // recent: the last 8 different things logged that aren't already a usual
  const seen = new Set(usuals.map(u => u.type + '|' + u.item + '|' + detailOf(u))), recent = [];
  S.fuel.entries.slice().sort((a, b) => b.at - a.at).forEach(e => {
    const key = e.type + '|' + e.item + '|' + detailOf(e);
    if (!seen.has(key) && recent.length < 8) { seen.add(key); recent.push(e); }
  });
  // The time everything here is logged at. It shows now unless you change it.
  const at = field({ 'data-keep': 'f-at', 'data-fresh': '1', type: 'time', value: F.at || nowHHMM(), 'aria-label': 'Time to log at' });
  at.addEventListener('change', () => { F.at = at.value; render(); });
  const atRow = h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'At' }), at,
    F.at && h('button', { class: 'link acc fixed', type: 'button', onclick: () => { F.at = ''; render(); } }, 'Back to now'));
  const chips = usuals.length + recent.length > 0;
  return h('div', { class: 'blk' },
    atRow,
    usuals.length > 0 && [
      h('div', { class: 'qhead' }, h('span', { class: 'k', text: F.editUsual ? 'Tap one to change it' : 'My usual · tap to log' }),
        h('button', { class: 'link', type: 'button', style: 'min-height:32px;padding:0', onclick: () => { F.editUsual = !F.editUsual; render(); } }, F.editUsual ? 'Done' : 'Edit')),
      h('div', { class: 'chips' }, usuals.map(u => chipFor(u, true)))],
    recent.length > 0 && [h('span', { class: 'k', text: 'Recent · tap to log' }), h('div', { class: 'chips' }, recent.map(e => chipFor(e, false)))],
    // With nothing to tap yet, the form is right here; after that it folds into "Something else".
    chips ? sec('fuel-else', 'Something else', fuelForm) : h('div', { class: 'card' }, fuelForm()));
}
function fuelForm() {
  const F = UI.fuel;
  const parts = [seg(TYPES, F.type, v => { F.type = v; render(); })];
  let what;
  if (F.type === 'caffeine') {
    const sel = selectField({ 'data-keep': 'f-drink', 'aria-label': 'Drink' },
      [{ v: '', l: 'Choose a drink' }].concat(CONFIG.drinks.map(d => ({ v: d.name, l: d.name + ' · ' + d.mg + ' mg' })), [{ v: '__other', l: 'Other' }]), F.drink);
    const mg = field({ 'data-keep': 'f-mg', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Caffeine (mg)', 'aria-label': 'Caffeine in mg' });
    sel.addEventListener('change', () => {
      F.drink = sel.value;
      const d = CONFIG.drinks.find(x => x.name === sel.value);
      if (d) mg.value = d.mg;
      if (sel.value === '__other') render();
    });
    what = [sel, F.drink === '__other' && field({ 'data-keep': 'f-name', placeholder: 'What drink', maxlength: 60 }), mg];
  } else if (F.type === 'medication') {
    const sel = selectField({ 'data-keep': 'f-med', 'aria-label': 'Medication' },
      [{ v: '', l: 'Choose one' }].concat(Object.keys(MEDINFO), [{ v: '__other', l: 'Other' }]), F.med);
    sel.addEventListener('change', () => { F.med = sel.value; if (sel.value === '__other') render(); });
    what = [sel, F.med === '__other' && field({ 'data-keep': 'f-name', placeholder: 'Medication name', maxlength: 60 }),
      field({ 'data-keep': 'f-dose', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Dose in mg (optional)', 'aria-label': 'Dose in mg' })];
  } else {
    what = [field({ 'data-keep': 'f-name', placeholder: F.type === 'supplement' ? 'e.g. magnesium, vitamin D' : 'e.g. water, nicotine', maxlength: 60, 'aria-label': 'Item' }),
      field({ 'data-keep': 'f-amount', placeholder: 'Amount (optional)', maxlength: 40, 'aria-label': 'Amount' })];
  }
  parts.push(...what);
  parts.push(h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-keep': 'f-usual' }), 'Save as a one-tap usual'));
  parts.push(h('button', { class: 'btn primary wide', type: 'button', onclick: submitFuel }, 'Log it'));
  return h('div', { class: 'form' }, parts);
}
function submitFuel() {
  const F = UI.fuel, val = k => { const el = document.querySelector('[data-keep="' + k + '"]'); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  const clear = (...ks) => ks.forEach(k => { const el = document.querySelector('[data-keep="' + k + '"]'); if (el) { if (el.type === 'checkbox') el.checked = false; else el.value = ''; } });
  const at = logTime();
  let e;
  if (F.type === 'caffeine') {
    const item = F.drink === '__other' ? val('f-name') : F.drink;
    if (!item) { toast('Pick a drink first.'); return; }
    const mg = parseFloat(val('f-mg'));
    e = { type: 'caffeine', item, mg: isFinite(mg) && mg >= 0 ? mg : ((CONFIG.drinks.find(d => d.name === item) || {}).mg || null), at };
  } else if (F.type === 'medication') {
    const item = F.med === '__other' ? val('f-name') : F.med;
    if (!item) { toast('Pick a medication first.'); return; }
    const dose = parseFloat(val('f-dose'));
    e = { type: 'medication', item, dose: isFinite(dose) && dose > 0 ? dose : null, at };
  } else {
    const item = val('f-name');
    if (!item) { toast('Say what it was first.'); return; }
    e = { type: F.type, item, amount: val('f-amount'), at };
  }
  if (val('f-usual') && !S.fuel.usuals.some(u => u.type === e.type && u.item === e.item)) {
    S.fuel.usuals.push({ id: uid(), type: e.type, item: e.item, mg: e.mg || null, dose: e.dose || null, amount: e.amount || '' });
  }
  clear('f-mg', 'f-name', 'f-dose', 'f-amount', 'f-usual');
  F.drink = ''; F.med = '';
  // the form stays open after you use it, until you close it yourself
  if (!('fuel-else' in FOLD)) setOpen('fuel-else', true);
  logEntry(e);
}

// Today's entries. Tap one to change it or delete it.
function fuelTodayList(k) {
  const list = entriesOn(k).slice().reverse();
  if (!list.length) return empty('Nothing yet.');
  return h('div', { class: 'card list-card' }, h('div', { class: 'list' }, list.map(e =>
    h('div', { class: 'tl tap', role: 'button', tabindex: '0', 'aria-label': 'Change ' + shortName(e.item) + ', ' + time12(e.at), onclick: () => editFuel(e) },
      h('span', { class: 't', text: time12(e.at) }),
      h('span', { class: 'w' }, h('i', { class: 'dot', style: 'background:' + dotOf(e) }), shortName(e.item)),
      h('span', { class: 'd', text: detailOf(e) })))));
}
const numOrNull = v => { const n = parseFloat(v); return isFinite(n) && n >= 0 ? n : null; };
const sameUsual = e => S.fuel.usuals.find(u => u.type === e.type && u.item === e.item);
// The fields that say what something is and how much: the name (or med), then mg, dose or amount.
function whatFields(x, key) {
  const name = x.type === 'medication'
    ? selectField({ 'data-keep': key + '-item', 'aria-label': 'Medication' }, (MEDINFO[x.item] ? [] : [x.item]).concat(Object.keys(MEDINFO)), x.item)
    : field({ 'data-keep': key + '-item', value: x.item, maxlength: 60, 'aria-label': 'What it was' });
  const amt = x.type === 'caffeine' ? field({ 'data-keep': key + '-mg', type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: x.mg != null ? x.mg : '', 'aria-label': 'Caffeine in mg' })
    : x.type === 'medication' ? field({ 'data-keep': key + '-mg', type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: x.dose != null ? x.dose : '', placeholder: 'optional', 'aria-label': 'Dose in mg' })
    : field({ 'data-keep': key + '-amt', value: x.amount || '', maxlength: 40, placeholder: 'optional', 'aria-label': 'Amount' });
  const rows = [h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: x.type === 'medication' ? 'Med' : 'What' }), name),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: x.type === 'caffeine' ? 'Caffeine mg' : x.type === 'medication' ? 'Dose mg' : 'Amount' }), amt)];
  // reads the fields back into { item, mg, dose, amount }, or null with a toast if something is missing
  const read = () => {
    const item = name.value.trim();
    if (!item) { toast('Say what it was first.'); return null; }
    if (x.type === 'caffeine') { const mg = numOrNull(amt.value); if (mg == null) { toast('Set the mg first.'); return null; } return { item, mg }; }
    if (x.type === 'medication') { const d = numOrNull(amt.value); return { item, dose: d > 0 ? d : null }; }
    return { item, amount: amt.value.trim() };
  };
  return { rows, read };
}
// Tap a logged drink, dose or other entry to change what it was, how much and when, or delete it.
function editFuel(e) {
  formSheet('fuel-edit', 'Change entry', () => {
    const w = whatFields(e, 'fe'), u = sameUsual(e);
    const at = field({ 'data-keep': 'fe-time', type: 'time', value: pad(new Date(e.at).getHours()) + ':' + pad(new Date(e.at).getMinutes()), 'aria-label': 'Time' });
    const also = u && e.type !== 'other' && e.type !== 'supplement' ? h('input', { type: 'checkbox', 'data-keep': 'fe-usual' }) : null;
    return h('div', { class: 'form fe' },
      w.rows,
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Time' }), at),
      also && h('label', { class: 'check' }, also, 'Change my usual too'),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const v = w.read(); if (!v) return;
        const was = Object.assign({}, e), uWas = u && Object.assign({}, u);
        Object.assign(e, v);
        if (at.value) { e.at = atOnDay(dayKey(e.at), at.value); if (e.at > Date.now() + 5 * 60e3) e.at -= 864e5; }
        if (also && also.checked) Object.assign(u, v);
        commit(); closeSheet();
        toast('Saved.', () => { for (const k in e) delete e[k]; Object.assign(e, was); if (uWas) Object.assign(u, uWas); commit(); });
      } }, 'Save'),
      h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const i = S.fuel.entries.indexOf(e); S.fuel.entries.splice(i, 1); commit(); closeSheet();
        toast('Deleted.', () => { S.fuel.entries.splice(i, 0, e); commit(); });
      } }, 'Delete'));
  });
}
// In Edit mode, tap a usual to change its name or amount, or remove it.
function editUsual(u) {
  formSheet('fuel-usual', 'Change usual', () => {
    const w = whatFields(u, 'fu');
    return h('div', { class: 'form fe' },
      w.rows,
      h('p', { class: 'small', text: 'Changes what one tap logs from now on. Past entries stay as they were.' }),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const v = w.read(); if (!v) return;
        const was = Object.assign({}, u);
        Object.assign(u, v); commit(); closeSheet();
        toast('Saved.', () => { Object.assign(u, was); commit(); });
      } }, 'Save'),
      h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const i = S.fuel.usuals.indexOf(u); S.fuel.usuals.splice(i, 1); commit(); closeSheet();
        toast('Removed.', () => { S.fuel.usuals.splice(i, 0, u); commit(); });
      } }, 'Remove'));
  });
}
/* ── Timeline ─────────────────────────────────────────────── */
function timelineBlock() {
  const F = UI.fuel, k = addDays(today(), F.day);
  return sec('fuel-tl', 'Timeline', () => h('div', { class: 'blk' },
    h('div', { class: 'row-btns', style: 'gap:8px' },
      h('button', { class: 'mini', type: 'button', onclick: () => { F.day--; UI.pick.fuel = null; render(); } }, 'Prev'),
      h('button', { class: 'mini', type: 'button', onclick: () => { F.day = 0; UI.pick.fuel = null; render(); } }, 'Today'),
      h('button', { class: 'mini', type: 'button', disabled: F.day >= 0 ? true : null, style: F.day >= 0 ? 'opacity:.4' : null, onclick: () => { if (F.day < 0) { F.day++; UI.pick.fuel = null; render(); } } }, 'Next')),
    timeline(k),
    h('p', { class: 'small', text: 'Estimates, not your dose.' }),
    sourcesBlock()), { open: true, right: F.day === 0 ? 'today' : dayLabel(k) });
}
function timeline(k) {
  const W = Math.min(560, window.innerWidth) - 32;
  const start = dayStartTs(k), end = start + 864e5, now = Date.now();
  const X = t => ((clamp(t, start, end) - start) / (end - start)) * W;
  const meds = entriesOn(k).filter(e => e.type === 'medication');
  const drinks = S.fuel.entries.filter(e => e.type === 'caffeine' && e.at >= start - 6 * 3600e3 && e.at < end).sort((a, b) => a.at - b.at);
  if (!meds.length && !drinks.length) return empty('Nothing logged on this day.');

  // caffeine curve
  const pts = [];
  let peak = 0;
  for (let t = start; t <= end; t += 10 * 60e3) { const v = cafAt(t); pts.push([t, v]); peak = Math.max(peak, v); }
  const top = Math.max(150, Math.ceil(peak * 1.15 / 50) * 50), CH = 70, CY = 14;
  const Y = v => CY + CH - (v / top) * CH;
  const line = pts.map(([t, v], i) => (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  const area = line + `L${W} ${CY + CH}L0 ${CY + CH}Z`;

  // lanes: one per med dose, one for caffeine felt
  const LANE = 34, L0 = CY + CH + 26;
  const lanes = meds.map(e => ({ kind: 'med', e })).concat(drinks.length ? [{ kind: 'caf' }] : []);
  const H = L0 + lanes.length * LANE + 22;
  const g = [];
  // grid + hour labels
  for (let hr = 0; hr <= 24; hr++) {
    const t = start + hr * 36e5, hh = new Date(t).getHours();
    if (hh % 3) continue;
    const x = X(t);
    g.push(sv('line', { x1: x, x2: x, y1: CY, y2: H - 18, stroke: 'var(--line)', 'stroke-width': 1 }));
    if (x > 8 && x < W - 8) g.push(sv('text', { x, y: H - 4, 'text-anchor': 'middle', text: (hh % 12 || 12) + (hh < 12 ? 'a' : 'p') }));
  }
  g.push(sv('line', { x1: 0, x2: W, y1: CY + CH, y2: CY + CH, stroke: 'var(--line2)', 'stroke-width': 1 }));
  g.push(sv('text', { x: 0, y: CY - 3, text: top + ' mg' }));
  g.push(sv('path', { d: area, fill: COL.curve, opacity: 0.16 }));
  g.push(sv('path', { d: line, fill: 'none', stroke: COL.curve, 'stroke-width': 2, 'stroke-linejoin': 'round' }));

  const defs = sv('defs', null,
    sv('linearGradient', { id: 'fadeMed', x1: 0, x2: 1 }, sv('stop', { offset: 0, 'stop-color': COL.med, 'stop-opacity': 0.9 }), sv('stop', { offset: 1, 'stop-color': COL.med, 'stop-opacity': 0 })),
    sv('linearGradient', { id: 'fadeCaf', x1: 0, x2: 1 }, sv('stop', { offset: 0, 'stop-color': COL.felt, 'stop-opacity': 0.9 }), sv('stop', { offset: 1, 'stop-color': COL.felt, 'stop-opacity': 0 })));

  lanes.forEach((ln, i) => {
    const y = L0 + i * LANE, by = y + 6, bh = 12;
    if (ln.kind === 'med') {
      const e = ln.e, info = MEDINFO[e.item] || {}, x0 = X(e.at);
      g.push(sv('text', { x: clamp(x0, 0, W - 120), y: y, class: 'lbl-in', text: shortName(e.item) + ' ' + time12(e.at) }));
      if (info.dur) {
        const on = e.at + (info.onset != null ? info.onset : 1) * 36e5, lo = e.at + info.dur[0] * 36e5, hi = e.at + info.dur[1] * 36e5;
        g.push(sv('rect', { x: x0, y: by, width: Math.max(1, X(on) - x0), height: bh, rx: 3, fill: 'none', stroke: COL.med, 'stroke-dasharray': info.onset != null ? null : '3 3', opacity: 0.7 }));
        g.push(sv('rect', { x: X(on), y: by, width: Math.max(2, X(lo) - X(on)), height: bh, rx: 3, fill: COL.med }));
        if (hi > lo) g.push(sv('rect', { x: X(lo), y: by, width: Math.max(2, X(hi) - X(lo)), height: bh, fill: 'url(#fadeMed)' }));
        if (info.tmax) { const xp = X(e.at + info.tmax * 36e5); g.push(sv('line', { x1: xp, x2: xp, y1: by - 3, y2: by + bh + 3, stroke: 'var(--fg)', 'stroke-width': 2 })); }
      } else {
        g.push(sv('circle', { cx: x0, cy: by + bh / 2, r: 5, fill: COL.med }));
        g.push(sv('text', { x: clamp(x0 + 10, 0, W - 150), y: by + bh - 1, text: info.none ? 'builds up over weeks' : 'no timing data' }));
      }
    } else {
      g.push(sv('text', { x: 0, y: y, class: 'lbl-in', text: 'Caffeine felt' }));
      drinks.forEach(e => {
        const on = e.at + CAF_FELT.onset * 36e5, lo = e.at + CAF_FELT.dur[0] * 36e5, hi = e.at + CAF_FELT.dur[1] * 36e5;
        g.push(sv('circle', { cx: X(e.at), cy: by + bh / 2, r: 3, fill: COL.felt }));
        g.push(sv('rect', { x: X(on), y: by, width: Math.max(2, X(lo) - X(on)), height: bh, rx: 3, fill: COL.felt, opacity: 0.85 }));
        g.push(sv('rect', { x: X(lo), y: by, width: Math.max(2, X(hi) - X(lo)), height: bh, fill: 'url(#fadeCaf)' }));
      });
    }
  });

  if (now > start && now < end) {
    const x = X(now);
    g.push(sv('line', { x1: x, x2: x, y1: CY - 4, y2: H - 18, stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
    g.push(sv('text', { x: clamp(x, 14, W - 14), y: CY - 3, 'text-anchor': 'middle', style: 'fill:var(--accent)', text: 'now' }));
  }
  const pickT = UI.pick.fuel;
  if (pickT && pickT >= start && pickT <= end) {
    const x = X(pickT);
    g.push(sv('line', { x1: x, x2: x, y1: CY, y2: H - 18, stroke: 'var(--fg)', 'stroke-width': 1 }));
    g.push(sv('circle', { cx: x, cy: Y(cafAt(pickT)), r: 4, fill: COL.curve, stroke: 'var(--bg)', 'stroke-width': 2 }));
  }
  const svg = sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Caffeine and medication timeline for ' + dayLabel(k) }, defs, g);
  svg.addEventListener('click', ev => {
    const r = svg.getBoundingClientRect();
    UI.pick.fuel = start + ((ev.clientX - r.left) / r.width) * (end - start); render();
  });
  let readout = 'Tap the chart to see a time.';
  if (pickT && pickT >= start && pickT <= end) {
    const act = activeMeds(pickT).filter(a => pickT >= a.e.at + (a.info.onset != null ? a.info.onset : 1) * 36e5 && pickT <= a.until);
    readout = time12(pickT) + ' · ~' + Math.round(cafAt(pickT)) + ' mg caffeine' + (act.length ? ' · ' + act.map(a => shortName(a.e.item)).join(', ') + ' typically active' : '');
  }
  return h('div', { class: 'blk', style: 'gap:6px' },
    svg,
    h('p', { class: 'readout', text: readout }),
    h('div', { class: 'legend' },
      h('span', null, h('i', { style: 'background:' + COL.med }), 'Meds, typical'),
      h('span', null, h('i', { style: 'background:' + COL.felt }), 'Caffeine felt'),
      h('span', null, h('i', { style: 'height:3px;background:' + COL.curve }), 'Caffeine in body'),
      h('span', null, h('i', { style: 'width:2px;background:var(--fg)' }), 'Peak level')));
}
function sourcesBlock() {
  return h('details', { class: 'sources' },
    h('summary', null, 'Sources and details'),
    h('p', null, 'The caffeine curve uses the mg you log, an average ' + CONFIG.caffeineHalfLifeHours + '-hour half-life and about 45 minutes to peak. Real half-life varies a lot between people. Caffeine is typically felt from about 30 minutes to 4 to 6 hours after a drink. Medication bands are typical figures from product information, not scaled to your dose; yours may differ. Peak blood level is not the same as when it kicks in. Where no start time is published, the first hour is a dashed placeholder. Questions about timing or doses go to your prescriber.'),
    h('ul', null, Object.entries(MEDINFO).map(([n, i]) => h('li', null, h('b', { style: 'color:var(--fg2);font-weight:500', text: shortName(n) + ': ' }), i.cite || i.none))));
}

/* ── Last 7 days and the doctor summary ──────────────────── */
function fuelWeek() {
  const t = today(), rows = [], ns = nights(7);
  for (let i = 0; i < 7; i++) {
    const k = addDays(t, -i), es = entriesOn(k), night = ns.find(n => n.k === k);
    if (!es.length && !(night && night.ms)) continue;
    const caf = es.filter(e => e.type === 'caffeine'), meds = es.filter(e => e.type === 'medication'), other = es.filter(e => e.type !== 'caffeine' && e.type !== 'medication');
    const parts = [];
    if (night && night.ms) parts.push('Slept ' + dur(night.ms));
    if (caf.length) parts.push('Caffeine ' + Math.round(sum(caf, e => e.mg || 0)) + ' mg (' + caf.length + ')');
    meds.forEach(e => parts.push(shortName(e.item) + ' ' + time12(e.at)));
    if (other.length) parts.push(other.map(e => shortName(e.item)).join(', '));
    rows.push(logRow(i === 0 ? 'Today' : shortDay(k), parts.join(' · '), ''));
  }
  return rows.length ? h('div', { class: 'card list-card' }, h('div', { class: 'list' }, rows)) : empty('Past days show here.');
}
function doctorBlock() {
  const F = UI.fuel, text = doctorSummary(F.range);
  const file = () => new File([text], 'nudge-summary-' + keyOf(new Date()) + '.txt', { type: 'text/plain' });
  const canShare = !!(navigator.canShare && window.File && navigator.canShare({ files: [file()] }));
  return h('div', { class: 'blk' },
    seg([{ v: 14, l: 'Last 14 days' }, { v: 30, l: '30 days' }], F.range, v => { F.range = v; render(); }),
    h('div', { class: 'sumtext', text: text }),
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch (e) { toast('Couldn’t copy. Use Save instead.'); }
      } }, 'Copy'),
      h('button', { class: 'btn', type: 'button', onclick: () => {
        const url = URL.createObjectURL(file()), a = h('a', { href: url, download: file().name });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); toast('Saved to Downloads.');
      } }, 'Save'),
      canShare && h('button', { class: 'btn', type: 'button', onclick: () => navigator.share({ files: [file()], title: 'Nudge summary' }).catch(() => {}) }, 'Share…')),
    h('p', { class: 'small', text: 'Medication questions go to them.' }));
}
function doctorSummary(days) {
  const t = today(), first = addDays(t, -(days - 1)), keys = [];
  for (let i = days - 1; i >= 0; i--) keys.push(addDays(t, -i));
  const inRange = e => { const k = dayKey(e.at); return k >= first && k <= t; };
  const L = [];
  const yr = fromKey(t).getFullYear();
  L.push('Nudge summary: ' + fromKey(first).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' to ' + fromKey(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + yr + ' (' + days + ' days)');
  L.push('');
  // medication
  const meds = S.fuel.entries.filter(e => e.type === 'medication' && inRange(e));
  L.push('Medication (as logged)');
  if (!meds.length) L.push('- None logged.');
  const byMed = {};
  meds.forEach(e => (byMed[e.item] = byMed[e.item] || []).push(e));
  Object.entries(byMed).forEach(([name, es]) => {
    const dayCount = new Set(es.map(e => dayKey(e.at))).size;
    const mins = es.map(e => (e.at - dayStartTs(dayKey(e.at))) / 60000 + CONFIG.dayStartsAt * 60);
    const doses = [...new Set(es.map(e => e.dose).filter(Boolean))];
    L.push('- ' + shortName(name) + ': on ' + dayCount + ' of ' + days + ' days. Usually around ' + clock12(median(mins)) + ' (' + clock12(Math.min(...mins)) + ' to ' + clock12(Math.max(...mins)) + ').' + (doses.length ? ' Dose ' + doses.join(', ') + ' mg.' : ''));
    // How it worked, from the one-tap check a few hours after each dose.
    const rated = es.filter(e => e.rating);
    if (rated.length) {
      const c = r => rated.filter(e => e.rating === r).length, fx = {};
      rated.forEach(e => (e.effects || []).forEach(x => { fx[x] = (fx[x] || 0) + 1; }));
      L.push('  How it worked (' + rated.length + (rated.length === 1 ? ' day' : ' days') + ' rated): well ' + c('well') + ', okay ' + c('okay') + ', not much ' + c('not') + '.');
      L.push('  Noticed: ' + (Object.keys(fx).length ? Object.entries(fx).sort((a, b) => b[1] - a[1]).map(([x, n]) => x.toLowerCase() + ' (' + n + ')').join(', ') : 'nothing') + '.');
    }
  });
  L.push('');
  // caffeine
  L.push('Caffeine');
  const cafDays = keys.map(k => ({ k, mg: sum(S.fuel.entries.filter(e => e.type === 'caffeine' && dayKey(e.at) === k), e => e.mg || 0), last: S.fuel.entries.filter(e => e.type === 'caffeine' && dayKey(e.at) === k).reduce((a, e) => Math.max(a, e.at), 0) })).filter(d => d.mg > 0);
  if (!cafDays.length) L.push('- None logged.');
  else {
    const hi = cafDays.reduce((a, d) => (d.mg > a.mg ? d : a));
    L.push('- ' + cafDays.length + ' days with caffeine, average ' + Math.round(sum(cafDays, d => d.mg) / cafDays.length) + ' mg on those days, highest ' + Math.round(hi.mg) + ' mg (' + dayLabel(hi.k) + ').');
    L.push('- Last caffeine of the day usually around ' + clock12(median(cafDays.map(d => (d.last - dayStartTs(d.k)) / 60000 + CONFIG.dayStartsAt * 60))) + '.');
  }
  L.push('');
  // sleep
  L.push('Sleep (from the Rest button)');
  const ns = recentNights(days).filter(n => n.ms);
  if (!ns.length) L.push('- No nights logged.');
  else {
    const bed = usualBed(ns);
    L.push('- ' + ns.length + ' nights logged, average ' + dur(sum(ns, n => n.ms) / ns.length) + (bed != null ? ', usual bedtime ' + clock12(bed) : '') + '.');
  }
  L.push('');
  L.push('From a self-tracking app. Times are as logged; nothing here is a measured level.');
  return L.join('\n');
}
