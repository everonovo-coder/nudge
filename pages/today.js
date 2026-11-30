'use strict';
/* =====================================================================
   TODAY: the day at a glance, the one thing, Stuck, check-in, lists
   ===================================================================== */

PAGES.today = {
  render() {
    const k = today();
    return [
      pageHead(greeting(), shortDate(k)),
      mustCard(k),
      dayCard(k),
      checkinPanel(k),
      sec('today-list', 'Next up', () => todayList(k), { fold: false, right: countOpen('today') }),
      sec('later-list', 'Later', laterList, { right: countOpen('later') }),
      h('button', { class: 'link acc', type: 'button', onclick: () => go('today', 'history') }, 'Past days →'),
      installNote(), backupNote(),
    ];
  },
};
const countOpen = list => { const n = S.items.filter(i => i.list === list && !i.doneAt).length; return n ? n + ' open' : ''; };

/* ── The day at a glance: time left before bed, wins so far ── */
function dayCard(k) {
  const now = Date.now(), ns = nights(14), last = ns[ns.length - 1];
  const bedMin = usualBed(ns) ?? 23 * 60;
  const mid = fromKey(k); mid.setHours(0, 0, 0, 0);
  const bed = mid.getTime() + bedMin * 60e3;
  const start = last.end && dayKey(last.end) === k ? last.end : atOnDay(k, '07:00');
  const pct = clamp((now - start) / Math.max(1, bed - start), 0, 1) * 100;
  const m = mustFor(k), c = S.checkins[k] || {}, wins = [];
  if (m && m.doneAt) wins.push('The one thing');
  if (c.mood && c.sleep && c.energy) wins.push('Check-in');
  const done = S.items.filter(i => i.doneAt && dayKey(i.doneAt) === k).length;
  if (done) wins.push(done + (done === 1 ? ' task' : ' tasks'));
  if (c.meds === 'took' || S.fuel.entries.some(e => e.type === 'medication' && dayKey(e.at) === k)) wins.push('Meds');
  if (S.health.entries.some(e => e.kind === 'meal' && dayKey(e.at) === k)) wins.push('Ate');
  if (S.health.entries.some(e => e.kind === 'move' && dayKey(e.at) === k)) wins.push('Moved');
  return h('section', { class: 'card day' },
    h('div', { class: 'dayline' },
      h('b', { text: now < bed ? 'About ' + dur(bed - now) + ' until bed' : 'Past your usual bedtime' }),
      h('span', { text: 'It’s ' + time12(now) })),
    h('div', { class: 'daybar', role: 'img', 'aria-label': Math.round(pct) + '% of your day has gone' }, h('i', { style: 'width:' + pct.toFixed(1) + '%' })),
    h('div', { class: 'dayline small' }, h('span', { text: 'Up ' + time12(start) }), h('span', { text: 'Bed ~' + clock12(bedMin) })),
    wins.length ? h('div', { class: 'wins', 'aria-label': 'Done today' }, wins.map(w => h('span', { text: w })))
      : h('p', { class: 'small', text: 'What you finish today shows up here.' }));
}

/* ── The one thing ────────────────────────────────────────── */
function mustCard(k) {
  const m = mustFor(k);
  if (!m || UI.editMust) return mustForm(m, k);
  const done = !!m.doneAt;
  const glow = UI.glowMust; UI.glowMust = false;
  return hud('must' + (done ? ' done quiet' : '') + (glow ? ' glow' : ''),
    h('div', { class: 'mh' },
      h('span', { class: 'k', text: done ? 'Done at ' + time12(m.doneAt) : 'Your one thing today' }),
      done
        ? h('button', { class: 'link', type: 'button', onclick: () => { m.doneAt = null; commit(); } }, 'Undo')
        : h('button', { class: 'link', type: 'button', onclick: () => { UI.editMust = true; render(); } }, 'Edit')),
    m.why && h('p', { class: 'why', text: m.why }),
    h('p', { class: 'task', text: m.text }),
    !done && (m.step || m.when) && h('div', { class: 'meta' },
      m.step && h('span', null, h('b', { text: 'First step: ' }), m.step),
      m.when && h('span', null, h('b', { text: 'When: ' }), m.when)),
    done
      ? (CONFIG.afterDone && h('p', { class: 'after', text: CONFIG.afterDone }))
      : h('div', { class: 'row-btns', style: 'margin-top:4px' },
          h('button', { class: 'btn primary', type: 'button', onclick: e => celebrate(e, () => { m.doneAt = Date.now(); UI.glowMust = true; commit(); }) }, 'Done'),
          h('button', { class: 'btn', type: 'button', onclick: openStuck }, 'I’m stuck')));
}

// Only the most recent earlier must is offered, so old ones don't follow you around.
function carryCandidate(k) {
  const prev = S.musts.filter(m => m.day < k).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return prev && !prev.doneAt && !prev.movedTo ? prev : null;
}

function mustForm(m, k) {
  const carry = !m && carryCandidate(k);
  const t = field({ 'data-keep': 'must-text', placeholder: 'What would make today count?', value: m ? m.text : '', maxlength: 140, enterkeyhint: 'next', 'aria-label': 'Your one thing' });
  const w = field({ 'data-keep': 'must-why', placeholder: 'Why it matters (optional)', value: m ? m.why || '' : '', maxlength: 90, enterkeyhint: 'done', 'aria-label': 'Why it matters' });
  t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); w.focus(); } });
  function set(e) {
    e.preventDefault();
    const text = t.value.trim();
    if (!text) { t.focus(); return; }
    if (m) { m.text = text; m.why = w.value.trim(); }
    else S.musts.push({ day: k, text, why: w.value.trim(), step: '', doneAt: null, setAt: Date.now() });
    t.value = w.value = '';
    UI.editMust = false; buzz(10); commit();
  }
  return hud('must',
    h('div', { class: 'mh' }, h('span', { class: 'k', text: m ? 'Edit your one thing' : 'Your one thing today' })),
    carry && h('button', {
      class: 'carry', type: 'button',
      onclick: () => {
        S.musts.push({ day: k, text: carry.text, why: carry.why || '', step: carry.step || '', when: '', doneAt: null, setAt: Date.now(), from: carry.day });
        carry.movedTo = k; commit();
      },
    }, h('span', { class: 'k', text: 'Carry over from ' + shortDay(carry.day).toLowerCase() }), carry.text),
    h('form', { class: 'form', onsubmit: set }, t, w,
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', type: 'submit' }, m ? 'Save' : 'Set it'),
        m && h('button', { class: 'btn ghost', type: 'button', onclick: () => { t.value = w.value = ''; UI.editMust = false; render(); } }, 'Cancel'),
        m && h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          if (!confirm('Clear today’s one thing?')) return;
          S.musts = S.musts.filter(x => x !== m); t.value = w.value = ''; UI.editMust = false; commit();
        } }, 'Clear'))));
}

/* ── Stuck: the CBT steps, a 2-minute start, too much at once ── */
const STEPS = [
  ['What’s the task?', 'A few plain words. Reply to that message. Post the listing.'],
  ['What’s my brain telling me?', '“I’ll do it with more energy.” “It has to be perfect.”'],
  ['What kind of thought is it?', 'Later will be better, it has to be perfect, or it’s too big.'],
  ['What’s a more honest version?', '“A short reply beats no reply.” “Ten dishes counts.”'],
  ['First step under two minutes?', 'Run the hot water. Open the chat. Get the number on screen.'],
  ['When exactly?', 'A time, like 7:30 pm or right after lunch. Not “soon.”'],
  ['Afterward: how did it go?', 'Compare with what you expected. Usually faster, less bad.'],
];
const TRAPS = [
  ['“Later will be better.”', 'Later feels the same, with the task hanging over it longer.'],
  ['“If I can’t do it all, why start?”', 'Partial counts.'],
  ['“It’ll take forever.”', 'Most tasks take less time than expected. Try a 10 minute timer.'],
  ['“I already failed.”', 'A missed plan is information, not a verdict.'],
  ['“I need to feel ready first.”', 'Readiness usually comes after starting.'],
];
const ST = { step: 0, mode: 'steps', end: 0, tick: null, lock: null, dump: null, free: {} };

function openStuck() { ST.step = 0; ST.mode = 'steps'; openSheet('stuck', stuckView, stopStuckTimer); }
function cbtAnswers() {
  const m = mustFor(today());
  if (!m) return ST.free;
  m.cbt = m.cbt || {};
  if (m.cbt[0] == null) m.cbt[0] = m.text;
  if (m.cbt[4] == null && m.step) m.cbt[4] = m.step;
  if (m.cbt[5] == null && m.when) m.cbt[5] = m.when;
  return m.cbt;
}
function keepAnswer(i, v) {
  const m = mustFor(today()), a = cbtAnswers();
  a[i] = v;
  if (m) { if (i === 4) m.step = v; if (i === 5) m.when = v; if (i === 6) m.after = v; }
  save();
}
function startStuckTimer() {
  ST.end = Date.now() + CONFIG.stuckMinutes * 60e3; ST.mode = 'timer';
  try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => { ST.lock = l; }).catch(() => {}); } catch (e) {}
  clearInterval(ST.tick); ST.tick = setInterval(updateStuckTimer, 250);
  buzz(15); renderSheet();
}
function stopStuckTimer() {
  clearInterval(ST.tick); ST.tick = null;
  try { ST.lock && ST.lock.release(); } catch (e) {}
  ST.lock = null;
}
function updateStuckTimer() {
  const left = ST.end - Date.now(), el = $('#timer');
  if (left <= 0) { stopStuckTimer(); ST.mode = 'finished'; buzz([200, 120, 200]); SOUND.chime(); renderSheet(); return; }
  if (el) { const s = Math.ceil(left / 1000); el.textContent = Math.floor(s / 60) + ':' + pad(s % 60); }
}

function stuckView() {
  const a = cbtAnswers(), i = ST.step, mins = CONFIG.stuckMinutes;
  let main;
  if (ST.mode === 'timer') {
    main = [
      h('span', { class: 'k', text: 'Just start' }),
      h('p', { class: 'timer', id: 'timer', text: mins + ':00' }),
      h('p', { class: 'tcap', text: a[4] || 'Just this step. Stop any time.' }),
      h('div', { class: 'row-btns', style: 'justify-content:center' }, h('button', { class: 'btn', type: 'button', onclick: () => { stopStuckTimer(); ST.mode = 'steps'; renderSheet(); } }, 'Stop')),
    ];
    setTimeout(updateStuckTimer, 0);
  } else if (ST.mode === 'finished') {
    main = [
      h('p', { class: 'q', text: mins + ' minutes done.' }),
      h('p', { class: 'hint', text: 'Keep going if it’s moving. Stopping is fine too.' }),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', type: 'button', onclick: startStuckTimer }, 'Another ' + mins + ' min'),
        h('button', { class: 'btn', type: 'button', onclick: () => { ST.mode = 'steps'; ST.step = 6; renderSheet(); } }, 'How did it go?')),
    ];
  } else {
    const box = h('textarea', { class: 'field', 'data-keep': 'cbt-' + i, 'data-fresh': '1', rows: 2, maxlength: 300, 'aria-label': STEPS[i][0], placeholder: 'Your words' });
    box.value = a[i] || '';
    const keep = () => keepAnswer(i, box.value.trim());
    main = [
      h('div', { class: 'steps' }, STEPS.map((_, n) => h('i', { class: n <= i ? 'on' : null }))),
      h('span', { class: 'k', text: 'Step ' + (i + 1) + ' of ' + STEPS.length }),
      h('p', { class: 'q', text: STEPS[i][0] }),
      h('p', { class: 'hint', text: STEPS[i][1] }),
      box,
      h('div', { class: 'row-btns' },
        i > 0 && h('button', { class: 'btn', type: 'button', onclick: () => { keep(); ST.step--; renderSheet(); } }, 'Back'),
        i < STEPS.length - 1
          ? h('button', { class: 'btn primary', type: 'button', onclick: () => { keep(); ST.step++; renderSheet(); } }, 'Next')
          : h('button', { class: 'btn primary', type: 'button', onclick: () => { keep(); closeSheet(); toast('Saved with today’s must.'); } }, 'Done'),
        i === 4 && h('button', { class: 'btn', type: 'button', onclick: () => { keep(); startStuckTimer(); } }, 'Start ' + mins + ' min')),
    ];
  }

  return h('div', { class: 'sheet t-stuck', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Stuck' },
    h('div', { class: 'shh' }, h('h2', { text: 'Stuck? Make it smaller.' }), h('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: closeSheet }, '×')),
    hud(null, main),
    sec('st-all', 'All steps', () => h('div', { class: 'list' }, STEPS.map((s, n) => h('button', {
      class: 'tl', type: 'button', style: 'background:none;border-left:0;border-right:0;border-bottom:0;text-align:left;width:100%',
      onclick: () => { ST.mode = 'steps'; ST.step = n; renderSheet(); },
    }, h('span', { class: 't', style: 'min-width:24px', text: String(n + 1) }), h('span', { class: 'w', text: a[n] ? s[0] + '  —  ' + a[n] : s[0] }))))),
    sec('st-pattern', 'My pattern', () => {
      const t = h('textarea', { class: 'field', 'data-keep': 'pattern', rows: 4, maxlength: 1200, placeholder: 'What usually happens when you get stuck, in your words. Saved on this phone only.' });
      t.value = S.notes.pattern || '';
      t.addEventListener('change', () => { S.notes.pattern = t.value.trim(); save(); toast('Saved.'); });
      return t;
    }),
    sec('st-much', 'Too much at once', tooMuch),
    sec('st-traps', 'Thought traps', () => h('div', null, TRAPS.map(([q, r]) => h('div', { class: 'trap' }, h('b', { text: q }), r)))),
    h('p', { class: 'small', text: 'CBT-based self-help, not therapy.' }));
}

function tooMuch() {
  if (!ST.dump) {
    const t = h('textarea', { class: 'field', 'data-keep': 'dump', rows: 5, placeholder: 'One messy list, no order. One thing per line.' });
    return h('div', { class: 'form' },
      h('p', { class: 'hint', text: '1 · Brain-dump everything. 2 · Sort into four piles. 3 · Pick at most 3 for today; everything else is officially “not now.”' }),
      t,
      h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const lines = t.value.split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 40);
        if (!lines.length) { t.focus(); return; }
        t.value = ''; ST.dump = lines.map(text => ({ text, pile: null })); renderSheet();
      } }, 'Sort it')));
  }
  const nToday = ST.dump.filter(d => d.pile === 'today').length;
  return h('div', { class: 'form' },
    h('p', { class: 'hint', text: 'Today: ' + nToday + ' of 3. Drop is allowed.' }),
    h('div', null, ST.dump.map(d => h('div', { class: 'sortrow' },
      h('span', { style: 'color:var(--fg)', text: d.text }),
      seg([{ v: 'today', l: 'Today' }, { v: 'week', l: 'Week' }, { v: 'later', l: 'Later' }, { v: 'drop', l: 'Drop' }], d.pile, v => {
        if (v === 'today' && d.pile !== 'today' && nToday >= 3) { toast('Three is the limit for today.'); return; }
        d.pile = v; renderSheet();
      })))),
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        let n = 0;
        ST.dump.forEach(d => {
          if (!d.pile || d.pile === 'drop') return;
          S.items.push({ id: uid(), text: d.text.slice(0, 140), list: d.pile === 'today' ? 'today' : 'later', week: d.pile === 'week', doneAt: null, created: Date.now() }); n++;
        });
        ST.dump = null; save(); renderSheet(); toast(n + ' added to your lists.');
      } }, 'Put on my lists'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { ST.dump = null; renderSheet(); } }, 'Start over')));
}

/* ── Check-in: one question at a time ─────────────────────── */
const MEDS_WORD = { took: 'Took', missed: 'Missed', none: 'None' };
const CIQ = [
  { f: 'mood', q: 'How’s your mood?', lo: 'Rough', hi: 'Great' },
  { f: 'sleep', q: 'How did you sleep?', lo: 'Badly', hi: 'Great' },
  { f: 'energy', q: 'How’s your energy?', lo: 'Empty', hi: 'Full' },
  { f: 'meds', q: 'Meds today?' },
];
function checkinPanel(k) {
  const c = S.checkins[k] || {};
  const open = CIQ.findIndex(q => !c[q.f]);
  const step = UI.ciEdit ? (UI.ciStep || 0) : open;
  const logUsualMed = () => {
    const usual = S.fuel.usuals.find(u => u.type === 'medication');
    if (!usual || S.fuel.entries.some(e => e.type === 'medication' && dayKey(e.at) === k)) return;
    const e = { id: uid(), at: Date.now(), type: 'medication', item: usual.item, dose: usual.dose };
    S.fuel.entries.push(e);
    setTimeout(() => toast(usual.item.split(' (')[0] + ' logged in Fuel', () => { S.fuel.entries = S.fuel.entries.filter(x => x !== e); commit(); }), 0);
  };
  const pick = (f, v) => {
    S.checkins[k] = Object.assign({}, S.checkins[k], { [f]: v, at: Date.now() });
    if (f === 'meds' && v === 'took') logUsualMed();
    buzz(8);
    if (UI.ciEdit) { UI.ciStep = step + 1; if (UI.ciStep >= CIQ.length) UI.ciEdit = false; }
    commit();
  };
  let body;
  if (step === -1) {
    body = [
      h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Check-in done' }),
        h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => { UI.ciEdit = true; UI.ciStep = 0; render(); } }, 'Change')),
      h('div', { class: 'pills' },
        h('span', null, 'Mood ', h('b', { text: String(c.mood) })), h('span', null, 'Sleep ', h('b', { text: String(c.sleep) })),
        h('span', null, 'Energy ', h('b', { text: String(c.energy) })), h('span', null, 'Meds ', h('b', { text: (MEDS_WORD[c.meds] || '–').toLowerCase() }))),
      c.note && h('p', { class: 'small', text: '“' + c.note + '”' }),
      h('button', { class: 'link', type: 'button', style: 'min-height:32px;padding:0', onclick: () => {
        const t = prompt('A note for today', c.note || '');
        if (t !== null) { S.checkins[k] = Object.assign({}, S.checkins[k], { note: t.trim().slice(0, 200) }); commit(); }
      } }, c.note ? 'Edit note' : 'Add a note'),
    ];
  } else {
    const q = CIQ[step];
    body = [
      h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Check-in · ' + (step + 1) + ' of ' + CIQ.length }),
        h('div', { class: 'qdots', 'aria-hidden': 'true' }, CIQ.map((_, n) => h('i', { class: n <= step ? 'on' : null })))),
      h('p', { class: 'q', text: q.q }),
      q.f === 'meds'
        ? h('div', { class: 'scale5', style: 'grid-template-columns:repeat(3,1fr)' }, [['took', 'Took'], ['missed', 'Missed'], ['none', 'None today']].map(([v, l]) =>
            h('button', { class: 'qbtn wd' + (c.meds === v ? ' on' : ''), type: 'button', onclick: e => { pop(e.currentTarget); pick('meds', v); } }, l)))
        : [h('div', { class: 'scale5' }, [1, 2, 3, 4, 5].map(v => h('button', { class: 'qbtn' + (c[q.f] === v ? ' on' : ''), type: 'button', 'aria-label': q.f + ' ' + v, onclick: e => { pop(e.currentTarget); pick(q.f, v); } }, String(v)))),
           h('div', { class: 'ends' }, h('span', { text: '1 · ' + q.lo }), h('span', { text: q.hi + ' · 5' }))],
      (step > 0 || UI.ciEdit) && h('div', { class: 'row-btns', style: 'justify-content:space-between' },
        step > 0 ? h('button', { class: 'link', type: 'button', onclick: () => { UI.ciEdit = true; UI.ciStep = step - 1; render(); } }, '← Back') : h('span'),
        UI.ciEdit && h('button', { class: 'link', type: 'button', onclick: () => { UI.ciEdit = false; render(); } }, 'Close')),
    ];
  }
  return h('div', { class: 't-checkin blk' },
    hud(step === -1 ? 'quiet' : null, body),
    sec('ci-14', 'Last 14 days', ciStrip, { right: ciSummary() }));
}
function ciSummary() {
  const v = []; for (let i = 0; i < 7; i++) { const c = S.checkins[addDays(today(), -i)]; if (c && c.mood) v.push(c.mood); }
  return v.length ? 'mood avg ' + (sum(v) / v.length).toFixed(1) : '';
}

function ciStrip() {
  const t = today(), days = [];
  for (let i = 13; i >= 0; i--) days.push(addDays(t, -i));
  const shade = v => v ? `background:color-mix(in srgb,var(--accent) ${18 + v * 16}%,var(--line))` : '';
  const ink = v => (v >= 3 ? 'color:var(--accent-ink)' : 'color:var(--fg)');
  const picked = UI.pick.ci;
  const cellFor = (k, f) => {
    const c = S.checkins[k] || {}, v = c[f];
    let style = shade(f === 'meds' ? null : v) + ';' + (f === 'meds' ? '' : ink(v)), text = f === 'meds' ? '' : (v || '');
    if (f === 'meds') {
      if (c.meds === 'took') { style = 'background:var(--accent);color:var(--accent-ink)'; text = '✓'; }
      else if (c.meds === 'missed') { style = 'background:transparent;border:1px solid var(--accent);color:var(--fg)'; text = '×'; }
      else if (c.meds === 'none') { text = '–'; style = 'color:var(--muted)'; }
    }
    return h('button', { class: 'c' + (k === t ? ' today' : ''), type: 'button', style: style + ';border:0;padding:0', 'aria-label': dayLabel(k) + ' ' + f + ' ' + (v || 'not set'), onclick: () => { UI.pick.ci = k; render(); } }, text);
  };
  const rows = [['Mood', 'mood'], ['Sleep', 'sleep'], ['Energy', 'energy'], ['Meds', 'meds']];
  const pc = picked && S.checkins[picked];
  return h('div', { class: 'blk' },
    h('div', { class: 'strip' },
      rows.map(([l, f]) => [h('span', { class: 'rl', text: l }), days.map(k => cellFor(k, f))]),
      h('span'), days.map(k => h('span', { class: 'dl', text: weekdayLetter(k) }))),
    h('p', { class: 'readout', text: picked ? dayLabel(picked) + ' · ' + (pc ? ['mood ' + (pc.mood || '–'), 'sleep ' + (pc.sleep || '–'), 'energy ' + (pc.energy || '–'), 'meds ' + (MEDS_WORD[pc.meds] || '–').toLowerCase()].join(', ') : 'no check-in') : 'Tap a square for that day. 1 rough, 5 great.' }),
    h('div', { class: 'legend' },
      h('span', null, h('i', { style: 'background:color-mix(in srgb,var(--accent) 34%,var(--line))' }), '1'),
      h('span', null, h('i', { style: 'background:color-mix(in srgb,var(--accent) 98%,var(--line))' }), '5'),
      h('span', null, h('i', { style: 'background:var(--accent)' }), '✓ took meds'),
      h('span', null, h('i', { style: 'border:1px solid var(--accent)' }), '× missed')));
}

/* ── Next up and Later ────────────────────────────────────── */
function todayList(k) {
  const open = S.items.filter(i => i.list === 'today' && !i.doneAt);
  const done = S.items.filter(i => i.doneAt && dayKey(i.doneAt) === k);
  const shown = UI.showAllToday ? open : open.slice(0, 3);
  const rows = shown.map(itemRow).concat(UI.showDone ? done.map(itemRow) : []);
  return h('div', { class: 'blk' },
    rows.length ? h('div', { class: 'card list-card' }, h('div', { class: 'list' }, rows)) : empty(done.length ? 'All clear for now.' : 'Nothing else needed today.'),
    (open.length > 3 || done.length) && h('div', { class: 'row-btns', style: 'justify-content:space-between' },
      open.length > 3 ? h('button', { class: 'link acc', type: 'button', onclick: () => { UI.showAllToday = !UI.showAllToday; render(); } }, UI.showAllToday ? 'Show fewer' : 'Show ' + (open.length - 3) + ' more') : h('span'),
      done.length ? h('button', { class: 'link', type: 'button', onclick: () => { UI.showDone = !UI.showDone; render(); } }, (UI.showDone ? 'Hide ' : '') + '✓ ' + done.length + ' done today') : null),
    addRow('today', 'Add a task for today'));
}
function laterList() {
  const items = S.items.filter(i => i.list === 'later' && !i.doneAt).sort((a, b) => (b.week ? 1 : 0) - (a.week ? 1 : 0));
  return h('div', { class: 'blk' },
    items.length ? h('div', { class: 'card list-card' }, h('div', { class: 'list' }, items.map(itemRow))) : empty('Park things here so they’re out of today.'),
    addRow('later', 'Add to later'));
}
function itemRow(it) {
  const open = UI.openItem === it.id;
  const m = mustFor(today());
  return h('div', null,
    h('div', { class: 'item' + (it.doneAt ? ' done' : '') },
      h('button', { class: 'ck' + (it.doneAt ? ' on' : ''), type: 'button', 'aria-label': it.doneAt ? 'Mark not done' : 'Mark done',
        onclick: e => { if (!it.doneAt) { pop(e.currentTarget); buzz(12); SOUND.tick(); } it.doneAt = it.doneAt ? null : Date.now(); UI.openItem = null; commit(); } }, h('span')),
      h('button', { class: 'txt', type: 'button', 'aria-expanded': String(open), onclick: () => { UI.openItem = open ? null : it.id; render(); } },
        it.text, it.week && !it.doneAt && h('small', { text: 'this week' }))),
    open && h('div', { class: 'acts' },
      !it.doneAt && h('button', { type: 'button', onclick: () => { it.list = it.list === 'today' ? 'later' : 'today'; it.week = false; UI.openItem = null; commit(); } },
        it.list === 'today' ? 'Move to later' : 'Move to today'),
      !it.doneAt && !(m && m.doneAt) && h('button', { type: 'button', onclick: () => makeMust(it) }, 'Make it the must'),
      h('button', { type: 'button', onclick: () => {
        const t = prompt('Edit', it.text);
        if (t && t.trim()) { it.text = t.trim().slice(0, 140); commit(); }
      } }, 'Edit'),
      h('button', { type: 'button', onclick: () => {
        const i = S.items.indexOf(it); S.items.splice(i, 1); UI.openItem = null; commit();
        toast('Deleted.', () => { S.items.splice(i, 0, it); commit(); });
      } }, 'Delete')));
}
function makeMust(it) {
  const k = today(), m = mustFor(k);
  if (m && !confirm('Replace today’s must (“' + m.text + '”)? It goes back on the Today list.')) return;
  if (m) {
    S.items.push({ id: uid(), text: m.text, list: 'today', doneAt: null, created: Date.now() });
    Object.assign(m, { text: it.text, why: '', step: '', when: '', cbt: null });
  } else {
    S.musts.push({ day: k, text: it.text, why: '', step: '', doneAt: null, setAt: Date.now() });
  }
  S.items = S.items.filter(x => x !== it);
  UI.openItem = null; commit(); window.scrollTo(0, 0);
}
function addRow(list, ph) {
  const key = 'add-' + list;
  const inp = field({ 'data-keep': key, placeholder: ph, maxlength: 140, enterkeyhint: 'done', 'aria-label': ph });
  return h('form', { class: 'add', onsubmit: e => {
    e.preventDefault();
    const t = inp.value.trim(); if (!t) return;
    inp.value = '';
    S.items.push({ id: uid(), text: t, list, doneAt: null, created: Date.now() });
    commit();
    const again = document.querySelector('[data-keep="' + key + '"]'); if (again) again.focus({ preventScroll: true });
  } }, inp, h('button', { class: 'btn', type: 'submit', 'aria-label': 'Add' }, '+'));
}

function backupNote() {
  const since = S.lastBackup || S.created;
  const days = Math.floor((Date.now() - since) / 864e5);
  const hasData = S.musts.length || S.items.length || S.fuel.entries.length || S.rests.length || S.money.entries.length;
  if (!hasData || days < CONFIG.backupEveryDays) return null;
  return h('button', { class: 'link', type: 'button', style: 'align-self:center', onclick: () => go('more') },
    S.lastBackup ? 'Last backup ' + days + ' days ago · back up' : 'No backup yet · back up');
}
function installNote() {
  if (!UI.installEvt) return null;
  return h('button', { class: 'link acc', type: 'button', style: 'align-self:center', onclick: install }, 'Add Nudge to your home screen');
}

/* ── Past days ────────────────────────────────────────────── */
PAGES.history = {
  theme: 'today',
  render() {
    const t = today(), rows = [];
    for (let i = 0; i < CONFIG.historyDays; i++) {
      const k = addDays(t, -i), d = dayData(k);
      if (!d.any) continue;
      const meta = [];
      if (d.rest) meta.push('Rest ' + dur(d.rest));
      if (d.ci) ['mood', 'sleep', 'energy'].forEach(f => d.ci[f] && meta.push(f[0].toUpperCase() + f.slice(1) + ' ' + d.ci[f]));
      if (d.meds.length) meta.push('Meds ' + d.meds.join(', '));
      else if (d.ci && d.ci.meds === 'missed') meta.push('Meds missed');
      if (d.mg) meta.push('Caffeine ' + Math.round(d.mg) + ' mg');
      if (d.meals) meta.push('Meals ' + d.meals);
      if (d.move) meta.push('Moved ' + d.move + ' min');
      if (d.done) meta.push('Done ' + d.done);
      rows.push(h('div', { class: 'goal' },
        h('span', { class: 'k', text: i === 0 ? 'Today' : dayLabel(k) }),
        d.must && h('p', { style: 'color:var(--fg)' },
          h('span', { style: 'display:inline-block;width:20px;font-family:var(--mono);color:' + (d.must.doneAt ? 'var(--accent)' : 'var(--muted)'), text: d.must.doneAt ? '✓' : d.must.movedTo ? '→' : '·' }), d.must.text),
        meta.length && h('p', { class: 'small', style: 'font-family:var(--mono)', text: meta.join(' · ') }),
        d.ci && d.ci.note && h('p', { class: 'small', text: '“' + d.ci.note + '”' }),
        d.must && d.must.after && h('p', { class: 'small', text: 'Afterward: ' + d.must.after })));
    }
    return [pageHead('Past days', 'last ' + CONFIG.historyDays + ' days', 'Today'), rows.length ? h('div', null, rows) : empty('Days you use Nudge will show up here.')];
  },
};
function dayData(k) {
  const must = mustFor(k);
  const rest = sum(S.rests.filter(r => dayKey(r.end) === k), r => r.end - r.start);
  const ci = S.checkins[k];
  const done = S.items.filter(i => i.doneAt && dayKey(i.doneAt) === k).length;
  const fe = S.fuel.entries.filter(e => dayKey(e.at) === k);
  const meds = fe.filter(e => e.type === 'medication').map(e => (e.item || 'meds').split(' (')[0] + ' ' + time12(e.at));
  const mg = sum(fe.filter(e => e.type === 'caffeine'), e => e.mg || 0);
  const he = S.health.entries.filter(e => dayKey(e.at) === k);
  const meals = he.filter(e => e.kind === 'meal').length, move = sum(he.filter(e => e.kind === 'move'), e => e.minutes || 0);
  return { must, rest, ci, done, meds, mg, meals, move, any: !!(must || rest || ci || done || fe.length || he.length) };
}
