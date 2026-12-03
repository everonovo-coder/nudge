'use strict';
/* =====================================================================
   MEDS: your meds (one tap to log, refill countdown, calendar reminders),
   how each day's dose worked, and the med guide.
   The guide is plain-language basics from Health Canada product
   monographs and CADDRA. Your leaflet, pharmacist and prescriber have
   the final word for your exact med and dose.
   ===================================================================== */

const EFFECTS = ['Appetite down', 'Slept badly', 'Jittery', 'Crash as it wore off', 'Headache', 'Heart racing', 'Irritable', 'Low mood', 'Stomach upset'];
const RATINGS = [{ v: 'well', l: 'Worked well' }, { v: 'okay', l: 'Okay' }, { v: 'not', l: 'Not much' }];

const myMeds = () => S.fuel.meds || (S.fuel.meds = []);
const medName = m => shortName(m.item) + (m.dose ? ' ' + m.dose + ' mg' : '');
const hm12 = hhmm => { const [a, b] = hhmm.split(':').map(Number); return clock12(a * 60 + b); };
function takenToday(med, k = today()) {
  return S.fuel.entries.filter(e => e.type === 'medication' && e.item === med.item && dayKey(e.at) === k).sort((a, b) => b.at - a.at)[0] || null;
}
// How many days ahead a refill warns: set on Auto, or settings.js.
function warnDays() { const d = S.auto && Number(S.auto.refillDays); return d > 0 ? d : CONFIG.refillWarnDays; }
// Doses logged since the pickup beyond what you usually take in a day use the fill up sooner.
// Only ever brings the run-out date earlier, never later, so a missed log can't make a warning late.
function extraDays(med) {
  const per = {};
  S.fuel.entries.forEach(e => {
    if (e.type !== 'medication' || e.item !== med.item) return;
    const d = dayKey(e.at); if (d >= med.pickup) per[d] = (per[d] || 0) + 1;
  });
  const counts = Object.values(per);
  if (!counts.length) return 0;
  const usual = Math.max(1, Math.round(median(counts)));
  return Math.ceil(sum(counts, c => Math.max(0, c - usual)) / usual);
}
// Days left from the last pickup and how many days each fill lasts.
function refillOf(med) {
  if (!med.supply || !med.pickup) return null;
  const runOut = addDays(med.pickup, Number(med.supply) - extraDays(med));
  const left = Math.round((fromKey(runOut) - fromKey(today())) / 864e5);
  return { runOut, left, soon: left <= warnDays() };
}
function refillShort(r) {
  if (r.left < 0) return 'ran out';
  if (r.left === 0) return 'out today';
  return r.left === 1 ? '1 day' : r.left + ' days';
}
function refillText(r) {
  if (r.left < 0) return 'Ran out ' + dayLabel(r.runOut);
  if (r.left === 0) return 'Runs out today';
  return (r.left === 1 ? '1 day' : r.left + ' days') + ' left · runs out ' + dayLabel(r.runOut) + (r.soon ? ' · time to refill' : '');
}

/* ── My meds, in Fuel's Right now ───────────────────────── */
function medCard(med, rate) {
  const t = takenToday(med), r = refillOf(med), st = t && medState(t);
  const take = e => { pop(e.currentTarget); logEntry({ type: 'medication', item: med.item, dose: med.dose || null, at: logTime() }); };
  return h('div', { class: 'mymed' },
    h('div', { class: 'mmh' }, h('span', { class: 'mmn', text: medName(med) }),
      h('button', { class: 'link', type: 'button', onclick: () => editMed(med) }, 'Edit')),
    // not taken yet: the usual time beside the button, or the button across the card when there's no usual time
    !t && (med.time
      ? h('div', { class: 'frow' },
          h('span', { class: 'mmt', text: 'usually ' + hm12(med.time) }),
          h('button', { class: 'btn primary fixed tookit', type: 'button', onclick: take }, 'Took it'))
      : h('button', { class: 'btn primary wide tookit', type: 'button', onclick: take }, 'Took it')),
    // taken: a bar from the time you took it to when it wears off, with the state at the end
    t && h('div', { class: 'dose' },
      st && h('div', { class: 'bar' }, h('i', { style: 'width:' + st.pct.toFixed(1) + '%;background:' + COL.med })),
      h('div', { class: 'ends' },
        h('span', { class: 'mmat', text: time12(t.at) }),
        h('span', { class: 'mmt ok' + (st && st.soon ? ' soon' : ''), text: st ? st.text : '' })),
      h('button', { class: 'link more', type: 'button', onclick: take }, '+ Another dose')),
    // refill: days left as a bar
    r && h('div', { class: 'refill' + (r.soon ? ' warn' : '') },
      h('span', { class: 'k', text: 'Refill' }),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (clamp(r.left / Math.max(Number(med.supply) || 1, 1), 0, 1) * 100).toFixed(1) + '%' })),
      h('span', { class: 'mmr' + (r.soon ? ' warn' : ''), text: refillShort(r) }),
      h('button', { class: 'link acc fixed', type: 'button', onclick: () => pickedUp(med) }, 'Picked up')),
    t && rate === t && rateRow(t));
}
function pickedUp(med) {
  const prev = med.pickup;
  med.pickup = keyOf(new Date()); commit();
  toast('Refill countdown restarted.', () => { med.pickup = prev; commit(); });
}
function editMed(med) {
  const E = UI.medEdit = { item: med ? med.item : '' };
  const known = Object.keys(MEDINFO);
  formSheet('med', med ? 'Edit my med' : 'Add my med', () => {
    const isOther = E.item === '__other' || (E.item && !known.includes(E.item));
    const sel = selectField({ 'data-keep': 'mm-item', 'aria-label': 'Medication' },
      [{ v: '', l: 'Choose one' }].concat(known, [{ v: '__other', l: 'Other' }]), isOther ? '__other' : E.item);
    sel.addEventListener('change', () => { E.item = sel.value; refresh(); });
    const other = isOther ? field({ 'data-keep': 'mm-name', placeholder: 'Medication name', maxlength: 60, value: med && !known.includes(med.item) ? med.item : '', 'aria-label': 'Medication name' }) : null;
    const dose = field({ 'data-keep': 'mm-dose', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'optional', value: med && med.dose ? med.dose : '', 'aria-label': 'Dose in mg' });
    const tm = field({ 'data-keep': 'mm-time', type: 'time', value: (med && med.time) || '', 'aria-label': 'Usual time' });
    const sup = field({ 'data-keep': 'mm-supply', type: 'number', inputmode: 'numeric', min: 1, step: 1, placeholder: '30', value: med && med.supply ? med.supply : '', 'aria-label': 'Days each fill lasts' });
    const pk = field({ 'data-keep': 'mm-pickup', type: 'date', value: (med && med.pickup) || keyOf(new Date()), max: keyOf(new Date()), 'aria-label': 'Last picked up' });
    const keep = () => {
      const item = sel.value === '__other' ? (other ? other.value.trim() : '') : sel.value;
      if (!item) { toast('Pick your med first.'); return null; }
      const n = parseFloat(dose.value), s = parseInt(sup.value, 10);
      const m = med || { id: uid() };
      Object.assign(m, { item, dose: isFinite(n) && n > 0 ? n : null, time: tm.value || '', supply: isFinite(s) && s > 0 ? s : null, pickup: pk.value || '' });
      if (!med) { myMeds().push(m); med = m; }
      return m;
    };
    return h('div', { class: 'form' },
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Med' }), sel), other,
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Dose mg' }), dose),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Usual time' }), tm),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Fill lasts' }), sup, h('span', { class: 'lbl fixed', text: 'days' })),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Picked up' }), pk),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => { if (keep()) { commit(); closeSheet(); toast('Saved.'); } } }, 'Save'),
      h('span', { class: 'k', style: 'margin-top:6px', text: 'Reminders in your calendar' }),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn', type: 'button', onclick: () => { const m = keep(); if (!m) return; if (!m.time) { toast('Set the usual time first.'); return; } commit(); doseReminder(m); } }, 'Daily dose'),
        h('button', { class: 'btn', type: 'button', onclick: () => { const m = keep(); if (!m) return; if (!refillOf(m)) { toast('Set how many days each fill lasts first.'); return; } commit(); refillReminder(m); } }, 'Refill')),
      med && myMeds().includes(med) && h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const all = myMeds(), i = all.indexOf(med); all.splice(i, 1); commit(); closeSheet();
        toast('Deleted. Your logs stay.', () => { all.splice(i, 0, med); commit(); });
      } }, 'Delete'));
  });
}
// A repeating daily event at your usual time.
function doseReminder(m) {
  saveIcs('nudge-dose.ics', icsFile(icsEvent({ id: 'med-' + m.id, title: 'Take ' + medName(m), note: 'Then tap Took it on Fuel in Nudge.', date: keyOf(new Date()), time: m.time, mins: 5, daily: true })), 'Take ' + medName(m));
}
// An all-day event a week (refillWarnDays) before you run out.
function refillReminder(m) {
  const r = refillOf(m), now = keyOf(new Date());
  let d = addDays(r.runOut, -warnDays()); if (d < now) d = now;
  saveIcs('nudge-refill.ics', icsFile(icsEvent({ id: 'refill-' + m.id + '-' + r.runOut, title: 'Refill ' + shortName(m.item), note: 'Runs out around ' + dayLabel(r.runOut) + '. Call the pharmacy, or book the renewal if the prescription is used up.', date: d })), 'Refill ' + shortName(m.item));
}

/* ── How did it work today ───────────────────────────────── */
// A few hours after a dose, one tap, inside that dose's card on Fuel. It feeds the doctor summary,
// and can be changed later from the dose's Edit entry sheet.
function rateTarget(k) {
  const now = Date.now();
  const todays = S.fuel.entries.filter(e => e.type === 'medication' && dayKey(e.at) === k);
  if (todays.some(e => e.rated)) return null;
  return todays.filter(x => now - x.at >= 3 * 3600e3).sort((a, b) => b.at - a.at)[0] || null;
}
function rateRow(e, named) {
  const fx = e.effects || [];
  return h('div', { class: 'rate' },
    h('span', { class: 'k', text: named ? 'How did ' + shortName(e.item) + ' work today?' : 'How did it work today?' }),
    seg(RATINGS, e.rating || null, v => { e.rating = v; commit(); }, 'sm'),
    e.rating && [
      h('span', { class: 'k', text: 'Noticed' }),
      h('div', { class: 'chips' }, EFFECTS.map(x => chip(x, () => {
        e.effects = fx.includes(x) ? fx.filter(y => y !== x) : fx.concat(x); commit();
      }, { cls: fx.includes(x) ? 'acc' : null, aria: (fx.includes(x) ? 'Unmark ' : 'Mark ') + x })))],
    h('div', { class: 'row-btns' },
      e.rating
        ? h('button', { class: 'btn primary', type: 'button', onclick: () => { e.rated = true; commit(); toast('Saved for your doctor summary.'); } }, 'Done')
        : h('button', { class: 'link', type: 'button', style: 'min-height:36px;padding:0', onclick: () => { e.rated = true; commit(); } }, 'Skip today')));
}

/* ── Caffeine at bedtime ─────────────────────────────────── */
// Your usual bedtime from the Rest button, or settings until there's enough sleep logged.
function bedTs(now = Date.now()) {
  let mins = null;
  try { mins = usualBed(recentNights(14)); } catch (e) {}
  if (mins == null) { const [a, b] = CONFIG.bedtime.split(':').map(Number); mins = a * 60 + b; if (mins < 12 * 60) mins += 24 * 60; }
  const d = fromKey(dayKey(now)); d.setHours(0, 0, 0, 0);
  return d.getTime() + Number(mins) * 60e3;
}
/* ── The Fuel tile on Home ───────────────────────────────── */
// The med that runs out soonest, when one is within the refill warning.
function refillDue() {
  return myMeds().map(m => ({ m, r: refillOf(m) })).filter(x => x.r && x.r.soon).sort((a, b) => a.r.left - b.r.left)[0] || null;
}
// What the Fuel tile on Home is about right now. Its line and its picture both follow this.
function fuelTileState(now = Date.now()) {
  const due = refillDue();
  if (due) return { kind: 'refill', due };
  const a = activeMeds(now).sort((x, y) => y.e.at - x.e.at)[0];
  if (a) return { kind: 'active', a };
  // With the dose reminder on, Home's Now card already says this, with Took it.
  const late = S.auto && S.auto.dose === false && myMeds().find(m => m.time && !takenToday(m) && now > atOnDay(today(), m.time) + 3600e3);
  if (late) return { kind: 'late', late };
  return { kind: 'caffeine' };
}
// The Fuel tile on Home: [big value, a few words].
function fuelTile(now = Date.now()) {
  const t = fuelTileState(now), due = t.due;
  if (due) return [due.r.left > 0 ? due.r.left + (due.r.left === 1 ? ' day' : ' days') : 'Out', shortName(due.m.item) + ' refill'];
  const a = t.a;
  if (a) {
    const n = shortName(a.e.item), on = a.e.at + (a.info.onset != null ? a.info.onset : 1) * 36e5;
    if (now < on) return [time12(on), n + ' kicks in'];
    if (now < a.until) return [time12(a.until), n + ' wears off'];
    return ['Fading', n];
  }
  if (t.late) return ['Not taken', shortName(t.late.item)];
  return [Math.round(cafAt(now)) + ' mg', 'caffeine now'];
}

/* ── Med guide ───────────────────────────────────────────── */
const GUIDE_CLASS = {
  mph: {
    label: 'Stimulant · methylphenidate',
    how: 'Boosts dopamine and noradrenaline signalling in the brain. It works the day you take it and wears off the same day.',
    effects: 'Less appetite, trouble falling asleep, headache, stomach ache, feeling jittery or irritable, a faster heartbeat. Some people dip (rebound) as it wears off.',
    changes: ['Caffeine adds to the jittery, heart-racing side.', 'Alcohol: the labels advise against it.', 'Taken late in the day, it can keep you up.'],
    missed: 'Don’t take two to catch up. A dose taken late in the day can keep you up, so if it’s already afternoon, skipping until tomorrow is the usual advice. Your leaflet or pharmacist can confirm for your med.',
  },
  amph: {
    label: 'Stimulant · amphetamine',
    how: 'Releases dopamine and noradrenaline in the brain. It works the day you take it and wears off the same day.',
    effects: 'Less appetite, dry mouth, trouble falling asleep, headache, stomach ache, feeling jittery or irritable, a faster heartbeat, weight loss. Some people dip (rebound) as it wears off.',
    changes: ['Caffeine adds to the jittery, heart-racing side.', 'Antacids and baking soda can make it stronger and last longer. A lot of vitamin C or acidic juice can lower it.', 'Alcohol: the labels advise against it.', 'Taken late in the day, it can keep you up.'],
    missed: 'Don’t take two to catch up. A dose taken late in the day can keep you up, so if it’s already afternoon, skipping until tomorrow is the usual advice. Your leaflet or pharmacist can confirm for your med.',
  },
  atx: {
    label: 'Non-stimulant · atomoxetine',
    how: 'Raises noradrenaline steadily. It doesn’t switch on and off each day: it builds up over weeks and then works around the clock.',
    effects: 'Nausea or upset stomach, less appetite, tiredness, dizziness, dry mouth. Tell your prescriber about any change in mood, especially in the first weeks.',
    changes: ['Taking it with food can help with nausea.', 'Some antidepressants (fluoxetine, paroxetine) raise its level. Your pharmacist checks for this.'],
    missed: 'Take it when you remember, but don’t go over your total daily dose in 24 hours.',
  },
  gxr: {
    label: 'Non-stimulant · guanfacine',
    how: 'Acts on receptors in the front of the brain that help with focus and impulse control. It builds up over weeks; it can be used alone or alongside a stimulant.',
    effects: 'Sleepiness, tiredness, dizziness, low blood pressure or a slow heartbeat, headache, dry mouth, stomach ache.',
    changes: ['Don’t take it with a high-fat meal; that raises the level.', 'Alcohol adds to the sleepiness and dizziness.', 'Don’t stop suddenly: blood pressure can jump back up. Your prescriber tapers it.'],
    missed: 'Take the next dose at the usual time. If you miss two or more in a row, ask your prescriber before restarting; they may restart you at a lower dose.',
  },
};
const GUIDE = {
  'Vyvanse (lisdexamfetamine)': { cls: 'amph', take: 'Once in the morning. Swallow it, or open the capsule and stir it into yogurt, water or orange juice, then have all of it right away. Also comes as a chewable tablet.',
    note: 'It’s inactive until your body converts it in the blood, which makes it harder to misuse. Acidic drinks matter less for it than for other amphetamines.' },
  'Adderall XR (mixed amphetamine salts)': { cls: 'amph', take: 'Once in the morning. Swallow it whole, or open it and sprinkle the beads on applesauce; swallow without chewing.' },
  'Concerta (methylphenidate)': { cls: 'mph', take: 'Once in the morning. Swallow it whole with water; don’t chew, split or crush it.',
    note: 'The empty tablet shell can show up in your stool. That’s normal.' },
  'Biphentin (methylphenidate)': { cls: 'mph', take: 'Once in the morning. Swallow it, or open it and sprinkle on a spoonful of applesauce, yogurt or ice cream; don’t chew the beads.' },
  'Foquest (methylphenidate)': { cls: 'mph', take: 'Once in the morning. Swallow it, or open it and sprinkle on applesauce or yogurt.',
    note: 'The longest-lasting methylphenidate in Canada, so a late dose is more likely to affect sleep.' },
  'Dexedrine (dextroamphetamine)': { cls: 'amph', take: 'Short-acting tablet, usually 2 or 3 times a day: the first when you wake up, then every 4 to 6 hours. Keep the last one well before bedtime.' },
  'Dexedrine Spansule (dextroamphetamine)': { cls: 'amph', take: 'Once a day, in the morning.' },
  'Ritalin (methylphenidate)': { cls: 'mph', take: 'Short-acting, usually 2 or 3 times a day, often 30 to 45 minutes before meals. Keep the last one well before bedtime.' },
  'Ritalin SR (methylphenidate)': { cls: 'mph', take: 'Swallow it whole; don’t chew or crush it.' },
  'Strattera (atomoxetine)': { cls: 'atx', take: 'Once a day, or split between morning and evening, at the same times each day. Swallow the capsule whole; don’t open it (the powder irritates eyes).' },
  'Intuniv XR (guanfacine)': { cls: 'gxr', take: 'Once a day at the same time, morning or evening. Swallow it whole; don’t crush, chew or break it.' },
};
const hrs = x => (x === 1 ? '1 hour' : x + ' hours');
function timingText(info) {
  if (!info) return '';
  if (info.none) return info.none.split(',')[0].replace(/^./, c => c.toUpperCase()) + '.';
  const d = info.dur[0] === info.dur[1] ? 'about ' + hrs(info.dur[0]) : info.dur[0] + ' to ' + hrs(info.dur[1]);
  return (info.onset != null ? 'Kicks in after about ' + hrs(info.onset) + '. ' : '') + 'Lasts ' + d + '.';
}
function guideCard(name, open) {
  const g = GUIDE[name], c = g && GUIDE_CLASS[g.cls];
  if (!c) return null;
  const sub = (t, body) => [h('h3', { text: t }), body];
  return h('section', { class: 'card gcard' },
    h('details', { open: open ? true : null },
      h('summary', null, h('b', { text: shortName(name) }), h('span', { text: c.label + ' · ' + timingText(MEDINFO[name]) })),
      h('div', { class: 'gb' },
        sub('How it works', h('p', { text: c.how })),
        sub('How to take it', h('p', { text: g.take })),
        sub('Common side effects', h('p', { text: c.effects })),
        sub('What changes it', h('ul', null, c.changes.map(t => h('li', { text: t })))),
        sub('Missed a dose', h('p', { text: c.missed })),
        g.note && sub('Good to know', h('p', { text: g.note })))));
}
PAGES.medguide = {
  theme: 'fuel',
  render() {
    const mine = [...new Set(myMeds().map(m => m.item))].filter(n => GUIDE[n]);
    const rest = Object.keys(GUIDE).filter(n => !mine.includes(n));
    const group = cls => rest.filter(n => cls.includes(GUIDE[n].cls)).map(n => guideCard(n, false));
    return [
      pageHead('Med guide', 'ADHD meds sold in Canada', 'Fuel'),
      h('section', { class: 'card' },
        h('span', { class: 'k', text: 'Day to day' }),
        h('ul', { class: 'notes' },
          h('li', { text: 'Eat before your morning dose. Stimulants often take your appetite until they wear off.' }),
          h('li', { text: 'Plan a real meal for when it wears off; that’s when hunger comes back.' }),
          h('li', { text: 'Same time every day. A daily reminder in your calendar helps (tap Edit on your med on Fuel).' }),
          h('li', { text: 'Caffeine stacks with stimulants: more jitters, a faster heart. Fuel shows both on one timeline.' }),
          h('li', { text: 'Rate how it worked a few times a week. The doctor summary on Fuel turns that into notes for your appointment.' }),
          h('li', { text: 'Changing the dose, the timing or the med is a decision for your prescriber.' }))),
      mine.length > 0 && sec('g-mine', mine.length > 1 ? 'Your meds' : 'Your med', () => mine.map(n => guideCard(n, true)), { fold: false }),
      sec('g-stim', 'Stimulants', () => group(['amph', 'mph']), { fold: false }),
      sec('g-non', 'Non-stimulants', () => group(['atx', 'gxr']), { fold: false }),
      h('section', { class: 'card ghelp' },
        h('span', { class: 'k', text: 'Get help right away' }),
        h('p', { text: 'Call 911 for chest pain, fainting, a very fast or pounding heartbeat at rest, trouble breathing, or seeing or hearing things that aren’t there.' }),
        h('span', { class: 'k', text: 'Tell your prescriber soon' }),
        h('p', { text: 'Mood changes, appetite low enough that you’re losing weight, sleep that stays bad, or side effects that don’t settle after a couple of weeks.' })),
      h('p', { class: 'small', text: 'Plain-language basics from Health Canada product monographs and CADDRA’s guidelines. Timing sources are under Sources on Fuel’s timeline. Your box’s leaflet and your pharmacist have the final word for your exact med and dose.' }),
    ];
  },
};
