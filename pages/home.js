'use strict';
/* =====================================================================
   HOME (Nudge): the must, tiles to the other pages, Today, Coming up, Done,
   and planning tomorrow in the evening.
   STATUS: Nudge's level (opened from the level badge or the XP bar)
   ===================================================================== */

/* ── Level and XP: 10 XP each day the must is marked done ─── */
function xpNow() {
  const done = S.musts.filter(m => m.doneAt).sort((a, b) => b.doneAt - a.doneAt);
  return { xp: CONFIG.startXp + (S.xpCarry || 0) + done.length * CONFIG.xpPerMust, done };
}
function levelOf(xp) {
  const L = [0].concat(CONFIG.levels);
  let n = 1;
  for (let i = 0; i < L.length; i++) if (xp >= L[i]) n = i + 1;
  if (n === L.length) {
    const extra = Math.floor((xp - L[L.length - 1]) / 1000), lo = L[L.length - 1] + extra * 1000;
    return { n: n + extra, lo, hi: lo + 1000 };
  }
  return { n, lo: L[n - 1], hi: L[n] };
}
const weekday = k => fromKey(k).toLocaleDateString('en-US', { weekday: 'short' });
// "$50/mo" shows as a large $50 with a small /mo
function payParts(t) {
  if (!t) return null;
  const m = String(t).match(/^(.*?\S)\s*(\/\s*[A-Za-z]+)$/);
  return m ? [m[1], m[2].replace(/\s+/g, '')] : [String(t), ''];
}
// "Today", "Tomorrow", "Thu", "Dec 12"; past dates read "since Mon", never "overdue".
function dateLabel(d) {
  const t = today(), diff = Math.round((fromKey(d) - fromKey(t)) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return weekday(d);
  if (diff < 0) return 'since ' + (diff > -7 ? weekday(d) : fromKey(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
  return fromKey(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
// Coming up items whose day has come move to Today by themselves.
function rollDue() {
  const t = today(); let moved = 0;
  S.items.forEach(i => { if (i.list === 'coming' && !i.doneAt && i.date && i.date <= t) { i.list = 'today'; moved++; } });
  if (moved) save();
}
const openItems = list => {
  const items = S.items.filter(i => i.list === list && !i.doneAt);
  return list === 'coming' ? items.slice().sort((a, b) => (a.date || '9999') .localeCompare(b.date || '9999')) : sortToday(items);
};

PAGES.home = {
  theme: 'home',
  render() {
    rollDue();
    const k = today(), x = xpNow(), L = levelOf(x.xp);
    const pct = clamp((x.xp - L.lo) / (L.hi - L.lo), 0, 1) * 100;
    return [
      h('div', { class: 'htop' },
        h('div', { class: 'brandline' }, h('h1', { class: 'ttl', text: CONFIG.name }), h('button', { class: 'ver', type: 'button', 'aria-label': 'Version ' + VERSION + ', patch notes', onclick: () => go('notes') }, 'V' + VERSION)),
        h('button', { class: 'lvb', type: 'button', onclick: () => go('status') }, 'Level ', h('b', { text: String(L.n) }), ' \u203a'),
        h('span', { class: 'sp' }),
        h('button', { class: 'restpill' + (S.rest.on ? ' on' : ''), type: 'button', onclick: () => go('rest') },
          h('i'), S.rest.on ? 'Resting' : 'Rest')),
      h('p', { class: 'hdate', text: shortDate(k) + ' \u00b7 ' + time12(Date.now()) }),
      h('button', { class: 'xpbar', type: 'button', 'aria-label': 'Level ' + L.n + ', ' + x.xp + ' XP, ' + (L.hi - x.xp) + ' XP to Level ' + (L.n + 1), onclick: () => go('status') },
        xpFill(pct, L)),
      updatedNote(),
      nowCard(),
      mustCard(k),
      planCard(k),
      h('div', { class: 'tiles4' }, [['balance', 'Balance'], ['fuel', 'Fuel'], ['health', 'Health'], ['stuck', 'Stuck']].map(([id, label]) =>
        h('button', { class: 'ptile t-' + id, type: 'button', onclick: () => go(id) },
          h('span', { class: 'pth' }, icon(id), h('span', { text: label }), h('b', { 'aria-hidden': 'true', text: '\u2192' })),
          tileText(id),
          tileViz(id)))),
      listSection('today', 'Today'),
      listSection('coming', 'Coming up'),
      doneSection(),
      installNote(),
      h('div', { class: 'foot' },
        h('button', { class: 'link', type: 'button', onclick: openClaude }, 'Send to Claude'),
        h('button', { class: 'link', type: 'button', onclick: () => go('auto') }, 'Auto'),
        h('button', { class: 'link', type: 'button', onclick: () => go('backup') }, backupText())),
    ];
  },
};

// The XP bar. Right after Mark done it starts where it was and fills up to the new amount.
function xpFill(pct, L) {
  const from = UI.xpFrom; UI.xpFrom = null;
  const start = from == null || REDUCED ? pct : clamp((from - L.lo) / (L.hi - L.lo), 0, 1) * 100;
  const i = h('i', { style: 'width:' + start.toFixed(1) + '%' });
  if (start !== pct) requestAnimationFrame(() => requestAnimationFrame(() => { i.style.transition = 'width 1s cubic-bezier(.2,.7,.2,1) .2s'; i.style.width = pct.toFixed(1) + '%'; }));
  return i;
}
// Each tile leads with one value, big, and a few words under it.
function tileStatus(id) {
  try {
    const now = Date.now();
    if (id === 'balance') { const st = moneyState(); return st.start ? [money(st.spendable), 'to spend'] : ['–', 'Set your balance']; }
    if (id === 'fuel') return fuelTile(now);
    if (id === 'health') { if (S.health.moving) return [dur(Date.now() - S.health.moving.since), 'moving']; const n = lastNight(); return n.ms ? [dur(n.ms), 'last night'] : ['–', 'Not logged']; }
    if (id === 'stuck') return ['Step ' + (clamp(S.notes.stuckStep || 0, 0, STEPS.length - 1) + 1), ''];
  } catch (e) {}
  return ['', ''];
}
function tileText(id) {
  const [v, l] = tileStatus(id);
  return h('span', { class: 'pts' }, h('b', { class: 'tv' + (v.length > 9 ? ' long xl' : v.length > 6 ? ' long' : ''), text: v }), l && ' ', l && h('span', { class: 'tsub', text: l }));
}
// A small picture per tile: how far through today's dose (or caffeine against the day's limit),
// last night against the sleep goal, how much of your goals Spendable covers, and the Stuck steps.
function tileViz(id) {
  const bar = (pct, cls, extra) => h('span', { class: 'tviz' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' },
    h('i', { style: 'width:' + clamp(pct, 0, 100).toFixed(1) + '%' }), extra);
  try {
    if (id === 'fuel') {   // the picture shows what the tile's line is about
      const t = fuelTileState();
      if (t.kind === 'refill') return bar(Math.max(t.due.r.left, 0) / Math.max(Number(t.due.m.supply) || 1, 1) * 100, 'refill');
      if (t.kind === 'active') { const st = medState(t.a.e); if (st) return bar(st.pct, 'med'); }
      if (t.kind === 'late') return bar(0, 'med');
      const had = sum(entriesOn(today()).filter(e => e.type === 'caffeine'), e => e.mg || 0);
      return bar(had / CONFIG.caffeineLimit * 100, 'caf');
    }
    if (id === 'health') {
      const n = lastNight(), [g0, g1] = CONFIG.sleepGoalHours, x = hr => (hr / 12) * 100;
      return bar(n.ms / 36e5 / 12 * 100, 'sleep', h('b', { style: 'left:' + x(g0).toFixed(1) + '%;width:' + (x(g1) - x(g0)).toFixed(1) + '%' }));
    }
    if (id === 'balance') { const st = moneyState(); return bar(st.share == null ? 0 : st.share, 'goals'); }
    if (id === 'stuck') {
      const n = clamp(S.notes.stuckStep || 0, 0, STEPS.length - 1);
      return h('span', { class: 'tdots', 'aria-hidden': 'true' }, STEPS.map((x, i) => h('i', { class: i <= n ? 'on' : null, style: '--i:' + i })));
    }
  } catch (e) {}
  return null;
}

/* ── Must ─────────────────────────────────────────────────── */
// A must can be a call or a form. These details travel with it when it's carried, planned or moved.
// rolled: it already moved itself once (Auto), so it won't again.
const MUST_EXTRA = ['kind', 'phone', 'open', 'close', 'weekdays', 'ready', 'link', 'notes', 'rolled'];
const extrasOf = m => { const x = {}; MUST_EXTRA.forEach(f => { if (m && m[f] != null && m[f] !== '') x[f] = m[f]; }); return x; };
const linesOf = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const telOf = p => 'tel:' + String(p || '').replace(/[^\d+*#,]/g, '');
const linkOf = u => (/^https?:\/\//i.test(u) ? u : 'https://' + u);
const dayWord = d => (d === addDays(today(), 1) ? 'tomorrow' : fromKey(d).toLocaleDateString('en-US', { weekday: 'short' }));

// When the place you're calling is open: the rest of today, or the next day it opens.
function callWindow(m, now = Date.now()) {
  if (!m || !m.open || !m.close) return null;
  const [oh, om] = m.open.split(':').map(Number), [ch, cm] = m.close.split(':').map(Number);
  const base = new Date(now); base.setHours(12, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const d = new Date(base); d.setDate(base.getDate() + i);
    if (m.weekdays !== false && (d.getDay() === 0 || d.getDay() === 6)) continue;
    const o = new Date(d), c = new Date(d); o.setHours(oh, om, 0, 0); c.setHours(ch, cm, 0, 0);
    if (c <= o || now >= c.getTime()) continue;
    return { open: o.getTime(), close: c.getTime(), isOpen: now >= o.getTime(), day: keyOf(o), days: i };
  }
  return null;
}
function callLine(w, now = Date.now()) {
  if (w.isOpen) { const left = w.close - now; return 'Open now \u00b7 closes ' + (left <= 3600e3 ? 'in ' + Math.max(1, Math.round(left / 60e3)) + ' min' : time12(w.close)); }
  if (w.days === 0) return 'Opens ' + time12(w.open);
  return 'Closed now \u00b7 opens ' + (w.days === 1 ? 'tomorrow' : fromKey(w.day).toLocaleDateString('en-US', { weekday: 'short' })) + ' ' + time12(w.open);
}

function mustCard(k) {
  const m = mustFor(k);
  if (!m || UI.editMust) return mustForm(m, k);
  UI.mustKind = null;
  const done = !!m.doneAt, pay = payParts(m.why), now = Date.now();
  const special = m.kind === 'call' || m.kind === 'form';
  const glow = UI.glowMust; UI.glowMust = false;
  const next = done && openItems('today')[0];
  return hud('must' + (done ? ' done' : '') + (glow ? ' glow' : ''),
    h('div', { class: 'mh' },
      h('span', { class: 'k', text: 'Must \u00b7 ' + weekday(k) }),
      !done && h('span', { class: 'mlinks' },
        h('button', { class: 'link', type: 'button', onclick: () => remindMust(m) }, m.remindAt && m.remindAt > now ? 'Reminder ' + time12(m.remindAt) : 'Remind me'),
        h('button', { class: 'link', type: 'button', onclick: () => { UI.editMust = true; render(); } }, 'Edit')),
      // Marked done by mistake: this takes it back any time that day.
      done && h('span', { class: 'mlinks' },
        h('button', { class: 'link', type: 'button', onclick: () => { const at = m.doneAt; m.doneAt = null; commit(); toast('Marked not done.', () => { m.doneAt = at; commit(); }); } }, 'Not done'))),
    pay && h('p', { class: 'pay' }, pay[0], pay[1] && h('small', { text: pay[1] })),
    h('p', { class: 'task', text: m.text }),
    !done && m.kind === 'call' && callBlock(m, k, now),
    !done && m.kind === 'form' && formBlock(m),
    special && notesField(m, done),
    h('button', {
      class: 'btn wide mdone' + (special && !done ? '' : ' primary'), type: 'button', disabled: done ? true : null,
      onclick: e => celebrate(e, () => {
        UI.xpFrom = xpNow().xp; m.doneAt = Date.now(); UI.glowMust = true; commit();
        toast('Must done \u00b7 +' + CONFIG.xpPerMust + ' XP', () => { m.doneAt = null; commit(); });
      }),
    }, done ? 'Done \u00b7 +' + CONFIG.xpPerMust + ' XP' : 'Mark done'),
    // After the must: the next thing from Today, one at a time.
    next && h('div', { class: 'nextup' },
      h('span', { class: 'k', text: 'Next from Today' }),
      h('div', { class: 'frow' }, h('span', { class: 'nt', text: next.text }),
        h('button', { class: 'btn fixed', type: 'button', onclick: e => { pop(e.currentTarget); buzz(12); SOUND.tick(); next.doneAt = Date.now(); spawnNext(next); commit(); toast('Done: ' + next.text, () => { next.doneAt = null; unspawn(next); commit(); }); } }, 'Done'))));
}
// Call mode: whether they're open, one tap to call, what to have ready.
function callBlock(m, k, now) {
  const w = callWindow(m, now);
  const later = w && w.day > k;   // closed for the rest of this must's day
  return [
    w && h('p', { class: 'callst' + (w.isOpen ? ' open' : ''), text: callLine(w, now) }),
    m.phone && h('a', { class: 'btn wide callbtn' + (!w || w.isOpen ? ' primary' : ''), href: telOf(m.phone) }, 'Call ' + m.phone),
    later && h('button', { class: 'btn wide movebtn', type: 'button', onclick: () => moveMust(m, w.day) }, 'Move it to ' + dayWord(w.day)),
    readyList(m, 'Have ready'),
  ];
}
// Form mode: the link and what you need.
function formBlock(m) {
  return [
    m.link && h('a', { class: 'btn primary wide', href: linkOf(m.link), target: '_blank', rel: 'noopener' }, 'Open the form'),
    readyList(m, 'What you need'),
  ];
}
function readyList(m, label) {
  const ls = linesOf(m.ready);
  if (!ls.length) return null;
  const ticked = new Set(m.readyDone || []);
  return h('div', { class: 'ready' }, h('span', { class: 'k', text: label }),
    ls.map((t, i) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: ticked.has(i), onchange: e => {
        const s = new Set(m.readyDone || []); if (e.target.checked) s.add(i); else s.delete(i);
        m.readyDone = [...s]; save();
      } }), h('span', { text: t }))));
}
// Notes save as you type: the reference number, who you spoke to, where you left off.
function notesField(m, done) {
  if (done) return m.notes ? h('p', { class: 'mnotes', text: m.notes }) : null;
  const t = h('textarea', { class: 'field', 'data-keep': 'must-notes', rows: 2, maxlength: 600, value: m.notes || '', 'aria-label': 'Notes',
    placeholder: m.kind === 'call' ? 'Notes: reference number, who you spoke to, what\u2019s next' : 'Where you left off' });
  t.addEventListener('input', () => { m.notes = t.value; save(); });
  return t;
}
// Closed for the day: the must moves to the next day they're open, and is that day's must.
function moveMust(m, day, sure) {
  const there = mustFor(day);
  if (there && !sure) {
    confirmSheet('Move the must', dayWord(day).replace(/^t/, 'T') + ' already has a must (\u201c' + there.text + '\u201d). Use this one instead? The other goes on Today.', 'Use this one', () => moveMust(m, day, true));
    return;
  }
  if (there) {
    S.items.unshift({ id: uid(), text: there.text, value: there.why || '', list: 'today', doneAt: null, created: Date.now() });
    S.musts = S.musts.filter(x => x !== there);
  }
  S.musts = S.musts.filter(x => x !== m);
  S.musts.push(Object.assign({ day, text: m.text, why: m.why || '', doneAt: null, setAt: Date.now(), from: m.day }, extrasOf(m)));
  buzz(10); commit();
  toast('Moved to ' + dayWord(day) + '. It\u2019s the must that day.');
}
// A calendar reminder for the must, at a time you pick.
function remindMust(m) {
  const now = Date.now(), w = m.kind === 'call' && callWindow(m, now);
  let at = m.remindAt && m.remindAt > now ? m.remindAt : null;
  if (!at && w && !w.isOpen && w.days === 0) at = w.open;   // when they open
  if (!at) at = Math.ceil((now + 30 * 60e3) / (15 * 60e3)) * 15 * 60e3;
  const d0 = new Date(at), dv = pad(d0.getHours()) + ':' + pad(d0.getMinutes());
  formSheet('remind', 'Remind me', () => {
    const t = field({ 'data-keep': 'rm-time', type: 'time', value: dv, 'aria-label': 'Time' });
    return h('div', { class: 'form' },
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'At' }), t),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        if (!t.value) { t.focus(); return; }
        const when = atOnDay(m.day, t.value);
        if (when < Date.now()) { toast('That time has passed. Pick a later one.'); return; }
        m.remindAt = when; save();
        saveIcs('nudge-must.ics', icsFile(icsEvent({ id: 'must-' + m.day, title: 'Must: ' + m.text, note: mustNote(m), date: keyOf(new Date(when)), time: t.value })), m.text);
        closeSheet();
      } }, 'Add to calendar'));
  });
}
const mustNote = m => [m.why, m.phone && 'Call ' + m.phone, m.link && linkOf(m.link)].concat(linesOf(m.ready)).filter(Boolean).join('\n');

// Only the most recent earlier must is offered, so old ones don't follow you around.
function carryCandidate(k) {
  const prev = S.musts.filter(m => m.day < k).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return prev && !prev.doneAt && !prev.movedTo ? prev : null;
}
// Make a list item the must for a day. A must already there (not done) goes back on Today.
function makeMust(it, day, sure) {
  const k = day || today(), m = mustFor(k);
  if (m && m.doneAt) { toast('Today\u2019s must is already done.'); return false; }
  if (m && !sure) {
    confirmSheet('Replace the must', 'Replace the must (\u201c' + m.text + '\u201d)? It goes back on Today.', 'Replace it', () => makeMust(it, day, true));
    return false;
  }
  if (m) {
    S.items.unshift({ id: uid(), text: m.text, value: m.why || '', list: 'today', doneAt: null, created: Date.now() });
    MUST_EXTRA.concat('readyDone', 'remindAt').forEach(f => delete m[f]);
    Object.assign(m, { text: it.text, why: it.value && /[$\d]/.test(it.value) ? it.value : '' });
  } else S.musts.push({ day: k, text: it.text, why: it.value && /[$\d]/.test(it.value) ? it.value : '', doneAt: null, setAt: Date.now() });
  spawnNext(it);   // a repeating item carries on after this one becomes the must
  S.items = S.items.filter(x => x !== it);
  UI.editMust = false; buzz(10); commit(); toTop();
  return true;
}
function mustForm(m, k) {
  const carry = !m && carryCandidate(k);
  const kind = UI.mustKind || (m && m.kind) || 'task';
  const t = field({ 'data-keep': 'must-text', placeholder: 'The must for today', value: m ? m.text : '', maxlength: 140, enterkeyhint: 'next', 'aria-label': 'Must' });
  const w = field({ 'data-keep': 'must-why', placeholder: 'Payoff (optional), e.g. $50/mo', value: m ? m.why || '' : '', maxlength: 40, enterkeyhint: 'done', 'aria-label': 'Payoff' });
  t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); w.focus(); } });
  // Call and form details
  const ph = field({ 'data-keep': 'must-phone', type: 'tel', inputmode: 'tel', placeholder: 'Phone number', value: (m && m.phone) || '', maxlength: 40, 'aria-label': 'Phone number' });
  const op = field({ 'data-keep': 'must-open', type: 'time', value: (m && m.open) || '09:00', 'aria-label': 'Opens at' });
  const cl = field({ 'data-keep': 'must-close', type: 'time', value: (m && m.close) || '17:00', 'aria-label': 'Closes at' });
  const wk = h('input', { type: 'checkbox', 'data-keep': 'must-wkd', checked: !m || m.weekdays !== false });
  const ln = field({ 'data-keep': 'must-link', type: 'text', inputmode: 'url', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: 'Link to the form', value: (m && m.link) || '', maxlength: 500, 'aria-label': 'Link to the form' });
  const rd = h('textarea', { class: 'field', 'data-keep': 'must-ready', rows: 3, maxlength: 800, value: (m && m.ready) || '',
    placeholder: kind === 'call' ? 'Have ready, or what to say. One per line.' : 'What you need. One per line.', 'aria-label': kind === 'call' ? 'Have ready' : 'What you need' });
  const clear = () => { [t, w, ph, ln, rd].forEach(el => { el.value = ''; }); UI.mustKind = null; };
  function set(e) {
    e.preventDefault();
    const text = t.value.trim();
    if (!text) { t.focus(); return; }
    const x = {};
    if (kind === 'call') Object.assign(x, { kind, phone: ph.value.trim(), open: op.value, close: cl.value, weekdays: wk.checked, ready: rd.value.trim() });
    if (kind === 'form') Object.assign(x, { kind, link: ln.value.trim(), ready: rd.value.trim() });
    const target = m || { day: k, doneAt: null, setAt: Date.now() };
    if ((target.ready || '') !== (x.ready || '')) target.readyDone = [];
    MUST_EXTRA.filter(f => f !== 'notes').forEach(f => delete target[f]);
    Object.assign(target, { text, why: w.value.trim() });
    for (const f in x) if (x[f] !== '' && x[f] != null) target[f] = x[f];
    if (!m) S.musts.push(target);
    clear(); UI.editMust = false; buzz(10); commit();
  }
  // Nothing set yet: the oldest things on your lists are one tap away.
  const picks = !m ? openItems('today').slice().sort((a, b) => (a.created || 0) - (b.created || 0)).concat(openItems('coming').filter(i => i.date)).slice(0, 3) : [];
  return hud('must',
    h('div', { class: 'mh' }, h('span', { class: 'k', text: 'Must \u00b7 ' + weekday(k) }),
      m && h('button', { class: 'link', type: 'button', onclick: () => { clear(); UI.editMust = false; render(); } }, 'Cancel')),
    carry && h('button', {
      class: 'carry', type: 'button',
      onclick: () => {
        S.musts.push(Object.assign({ day: k, text: carry.text, why: carry.why || '', doneAt: null, setAt: Date.now(), from: carry.day }, extrasOf(carry)));
        carry.movedTo = k; commit();
      },
    }, h('span', { class: 'k', text: 'Carry over from ' + shortDay(carry.day).toLowerCase() }), carry.text),
    h('form', { class: 'form', novalidate: true, onsubmit: set }, t, w,
      seg([{ v: 'task', l: 'Task' }, { v: 'call', l: 'Call' }, { v: 'form', l: 'Form' }], kind, v => { UI.mustKind = v; render(); }),
      kind === 'call' && [ph,
        h('div', { class: 'frow hours' }, h('span', { class: 'lbl fixed', text: 'Opens' }), op),
        h('div', { class: 'frow hours' }, h('span', { class: 'lbl fixed', text: 'Closes' }), cl),
        h('label', { class: 'check' }, wk, 'Weekdays only'), rd],
      kind === 'form' && [ln, rd],
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', type: 'submit' }, m ? 'Save' : 'Set'),
        m && h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          const all = S.musts, i = all.indexOf(m); all.splice(i, 1); clear(); UI.editMust = false; commit();
          toast('Must cleared.', () => { all.splice(i, 0, m); commit(); });
        } }, 'Clear'))),
    picks.length > 0 && [h('span', { class: 'k', text: 'Or pick one from your list' }),
      h('div', { class: 'chips' }, picks.map(it => chip(it.text, () => makeMust(it, k), { sub: it.date ? dateLabel(it.date) : it.value || '' })))]);
}

/* ── Plan tomorrow (evenings) ─────────────────────────────── */
function planCard(k) {
  const t2 = addDays(k, 1), tm = mustFor(t2), hr = new Date().getHours();
  if (tm) {
    return h('button', { class: 'card plan set', type: 'button', onclick: openPlan },
      h('span', { class: 'k', text: 'Tomorrow\u2019s must' }), h('span', { class: 'pt', text: tm.text }), h('span', { class: 'pe', text: 'Change \u203a' }));
  }
  if (hr < CONFIG.planFrom && hr >= CONFIG.dayStartsAt) return null;
  return h('button', { class: 'card plan', type: 'button', onclick: openPlan },
    h('span', { class: 'pt', text: 'Plan tomorrow' }),
    h('span', { class: 'k', text: 'Set tomorrow\u2019s must and sort what\u2019s left. Two minutes.' }));
}
function openPlan() {
  const k = today(), t2 = addDays(k, 1);
  const P = UI.plan = { piles: {}, must: null };
  const tm = mustFor(t2), m = mustFor(k);
  formSheet('plan', 'Plan tomorrow', () => {
    const left = openItems('today');
    const text = field({ 'data-keep': 'plan-must', placeholder: 'Tomorrow\u2019s must', value: tm ? tm.text : '', maxlength: 140, 'aria-label': 'Tomorrow\u2019s must' });
    const why = field({ 'data-keep': 'plan-why', placeholder: 'Payoff (optional)', value: tm ? tm.why || '' : '', maxlength: 40, 'aria-label': 'Payoff' });
    const offers = [];
    if (m && !m.doneAt) offers.push({ text: m.text, why: m.why || '', fromMust: true });
    left.slice(0, 4).forEach(it => offers.push({ text: it.text, why: '', item: it }));
    return h('div', { class: 'form' },
      h('span', { class: 'k', text: weekday(t2) + '\u2019s must' }),
      text, why,
      offers.length > 0 && h('div', { class: 'chips' }, offers.map(o => chip(o.fromMust ? 'Carry: ' + o.text : o.text, () => {
        text.value = o.text; why.value = o.why; P.must = o; refresh();
      }, { cls: P.must === o || (text.value === o.text) ? 'acc' : null }))),
      left.length > 0 && [
        h('span', { class: 'k', style: 'margin-top:8px', text: 'What\u2019s left on Today' }),
        h('div', null, left.map(it => h('div', { class: 'sortrow' },
          h('span', { style: 'color:var(--fg)', text: it.text }),
          seg([{ v: 'keep', l: 'Tomorrow' }, { v: 'later', l: 'Later' }, { v: 'drop', l: 'Drop' }], P.piles[it.id] || 'keep', v => { P.piles[it.id] = v; refresh(); }))))],
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const mt = text.value.trim();
        if (mt) {
          const cur = mustFor(t2);
          if (cur) Object.assign(cur, { text: mt, why: why.value.trim() });
          else S.musts.push({ day: t2, text: mt, why: why.value.trim(), doneAt: null, setAt: Date.now() });
          if (m && !m.doneAt && m.text === mt) { m.movedTo = t2; Object.assign(mustFor(t2), extrasOf(m)); }
          const fromItem = left.find(i => i.text === mt);
          if (fromItem) { spawnNext(fromItem); S.items = S.items.filter(x => x !== fromItem); }
        }
        left.forEach(it => {
          const pile = P.piles[it.id] || 'keep';
          if (pile === 'later') it.list = 'coming';
          if (pile === 'drop') { spawnNext(it); S.items = S.items.filter(x => x !== it); }   // a repeating one skips to its next date
        });
        text.value = why.value = '';
        commit(); closeSheet(); toast(mt ? 'Tomorrow is planned.' : 'Saved.');
      } }, 'Save plan'));
  });
}

/* ── Today, Coming up, Done ───────────────────────────────── */
function listSection(list, label) {
  const items = openItems(list);
  const adding = UI.adding === list;
  return h('section', { class: 'card listsec' },
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: label + (items.length ? ' \u00b7 ' + items.length : '') }),
      h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => { UI.adding = adding ? null : list; render(); } }, adding ? 'Cancel' : '+ Add')),
    items.length > 0 && h('div', { class: 'list' }, items.map(itemRow)),
    !items.length && !adding && h('p', { class: 'empty', text: list === 'today' ? 'Nothing else today.' : 'Nothing coming up.' }),
    adding && addForm(list));
}
function addForm(list) {
  const t = field({ 'data-keep': 'add-' + list, placeholder: list === 'today' ? 'What' : 'What\u2019s coming', maxlength: 140, enterkeyhint: 'next', 'aria-label': 'Item' });
  const v = field({ 'data-keep': 'addv-' + list, placeholder: 'Short note (optional)', maxlength: 24, enterkeyhint: 'done', 'aria-label': 'Short note' });
  const d = list === 'coming' && field({ 'data-keep': 'addd-coming', type: 'date', min: today(), 'aria-label': 'Date (optional)' });
  t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); v.focus(); } });
  return h('form', { class: 'form', onsubmit: e => {
    e.preventDefault();
    const text = t.value.trim(); if (!text) { t.focus(); return; }
    S.items.push({ id: uid(), text, value: v.value.trim(), date: d && d.value ? d.value : undefined, list, doneAt: null, created: Date.now() });
    t.value = v.value = ''; if (d) d.value = '';
    commit();
    const again = document.querySelector('[data-keep="add-' + list + '"]'); if (again) again.focus({ preventScroll: true });
  } }, t, d && h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'When' }), d), v, h('button', { class: 'btn primary', type: 'submit' }, 'Add'));
}
// The label: its time on Today (waiting, or come), else its date, else its note. A repeating item has a small loop mark.
function itemRow(it) {
  const ts = it.list === 'today' && !it.doneAt ? itemTs(it) : null;
  const label = ts != null ? time12(ts) : it.date ? dateLabel(it.date) : it.value;
  const cls = ts != null ? (ts <= Date.now() ? ' due' : ' wait') : it.date && it.date < today() ? ' past' : '';
  return h('div', null,
    h('div', { class: 'item' + (it.doneAt ? ' done' : '') },
      h('button', { class: 'ck' + (it.doneAt ? ' on' : ''), type: 'button', 'aria-label': it.doneAt ? 'Mark not done' : 'Mark done',
        onclick: e => { if (it.doneAt) { it.doneAt = null; unspawn(it); commit(); } else tickAway(e.currentTarget, () => { it.doneAt = Date.now(); spawnNext(it); }); } }, h('span')),
      h('button', { class: 'txt', type: 'button', onclick: () => openItem(it) }, it.text),
      isRepeat(it.repeat) && h('span', { class: 'rp', role: 'img', 'aria-label': repeatLabel(it) }, repIcon()),
      label && h('span', { class: 'val' + cls, text: label })));
}
// Tap an item: edit it, date it, make it the must, add it to your calendar.
function openItem(it) {
  const ui = UI.item = { list: it.list, repeat: isRepeat(it.repeat) ? it.repeat : '' };
  formSheet('item', 'Edit item', () => {
    const t = field({ 'data-keep': 'it-text', value: it.text, maxlength: 140, 'aria-label': 'What' });
    const v = field({ 'data-keep': 'it-val', value: it.value || '', placeholder: 'optional', maxlength: 24, 'aria-label': 'Short note' });
    const d = field({ 'data-keep': 'it-date', type: 'date', value: it.date || '', 'aria-label': 'Date (optional)' });
    const tm = field({ 'data-keep': 'it-time', type: 'time', value: it.time || '', 'aria-label': 'At (optional)' });
    const keep = () => {
      if (t.value.trim()) it.text = t.value.trim().slice(0, 140);
      it.value = v.value.trim().slice(0, 24);
      const was = it.date;
      it.date = d.value || undefined;
      it.list = it.date && it.date > today() ? 'coming' : ui.list;
      if (isHHMM(tm.value)) it.time = tm.value; else delete it.time;
      if (ui.repeat) {
        it.repeat = ui.repeat;
        // monthly keeps its day of the month (the 31st stays the 31st after a short month) until you change the date
        if (ui.repeat === 'monthly' && (!it.anchor || it.date !== was)) it.anchor = dayOfMonth(it.date || today());
        if (ui.repeat !== 'monthly') delete it.anchor;
      } else { delete it.repeat; delete it.anchor; }
    };
    return h('div', { class: 'form' },
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'What' }), t),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'When' }), d),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'At' }), tm),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Note' }), v),
      seg([{ v: 'today', l: 'Today' }, { v: 'coming', l: 'Coming up' }], ui.list, x => { ui.list = x; refresh(); }),
      seg(REPEATS, ui.repeat, x => { ui.repeat = x; refresh(); }, 'rep'),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => { keep(); commit(); closeSheet(); } }, 'Save'),
      h('div', { class: 'row-btns' },
        !it.doneAt && h('button', { class: 'btn', type: 'button', onclick: () => { keep(); closeSheet(); setTimeout(() => makeMust(it), 120); } }, 'Make it the must'),
        h('button', { class: 'btn', type: 'button', disabled: d.value || it.date ? null : true, onclick: () => { keep(); save(); addToCalendar(it); } }, 'Add to calendar')),
      h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const i = S.items.indexOf(it); S.items.splice(i, 1); commit(); closeSheet();
        toast('Deleted.', () => { S.items.splice(i, 0, it); commit(); });
      } }, 'Delete'));
  });
}
/* ── Calendar files: your calendar app does the reminding, even with Nudge closed ── */
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
// Long lines are folded the way calendar files expect.
const icsFold = l => { const c = Array.from(l), out = []; for (let i = 0; i < c.length; i += 60) out.push(c.slice(i, i + 60).join('')); return out.join('\r\n '); };
// One event on a calendar date: all day (reminder at reminderHour), or at a time (reminder right then).
// Times are local, so a daily reminder stays at the same clock time when the clocks change.
function icsEvent({ id, title, note, date, time, mins = 15, daily = false }) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  let span, trig;
  if (time) {
    const [hh, mm] = time.split(':').map(Number), s = fromKey(date); s.setHours(hh, mm, 0, 0);
    const e = new Date(s.getTime() + mins * 60e3), f = d => keyOf(d).replace(/-/g, '') + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
    span = ['DTSTART:' + f(s), 'DTEND:' + f(e)]; trig = 'TRIGGER:PT0S';
  } else {
    span = ['DTSTART;VALUE=DATE:' + date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDays(date, 1).replace(/-/g, '')]; trig = 'TRIGGER:PT' + CONFIG.reminderHour + 'H';
  }
  return ['BEGIN:VEVENT', 'UID:' + id + '@nudge', 'DTSTAMP:' + stamp, ...span, daily && 'RRULE:FREQ=DAILY',
    'SUMMARY:' + icsEsc(title), note && 'DESCRIPTION:' + icsEsc(note),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), trig, 'END:VALARM', 'END:VEVENT'].filter(Boolean);
}
const icsFile = ev => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nudge//local//EN', ...ev, 'END:VCALENDAR'].map(icsFold).join('\r\n') + '\r\n';
function saveIcs(name, ics, title) {
  const file = new File([ics], name, { type: 'text/calendar' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title }).catch(() => {}); return; }
  const url = URL.createObjectURL(file), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Saved. Open it to add it to your calendar.');
}
// An item with a date: an all-day event with a reminder in the morning.
function addToCalendar(it) {
  if (!it.date) { toast('Pick a date first.'); return; }
  saveIcs('nudge-' + it.date + '.ics', icsFile(icsEvent({ id: it.id, title: it.text, note: it.value, date: it.date })), it.text);
}
// Done: what you finished in the last 7 days, and always at least your 5 most recent.
function doneSection() {
  const since = Date.now() - 7 * 864e5;
  const all = S.items.filter(i => i.doneAt).sort((a, b) => b.doneAt - a.doneAt);
  const items = all.filter((i, n) => i.doneAt > since || n < 5);
  if (!items.length) return null;
  return h('section', { class: 'card listsec muted' },
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Done' })),
    h('div', { class: 'list' }, items.map(it => h('div', { class: 'item done' },
      h('button', { class: 'ck on', type: 'button', 'aria-label': 'Mark not done', onclick: () => { it.doneAt = null; unspawn(it); commit(); } }, h('span')),
      h('span', { class: 'txt' }, it.text),
      h('span', { class: 'val', text: it.undated ? '' : shortDay(dayKey(it.doneAt)) })))));
}

function backupText() {
  const since = S.lastBackup || S.created;
  const days = Math.floor((Date.now() - since) / 864e5);
  const hasData = S.musts.length || S.items.length || S.fuel.entries.length || S.rests.length || S.money.entries.length;
  if (hasData && days >= CONFIG.backupEveryDays) return S.lastBackup ? 'Backup \u00b7 last one ' + days + ' days ago' : 'Backup \u00b7 none yet';
  return 'Backup';
}
function installNote() {
  if (!UI.installEvt) return null;
  return h('button', { class: 'link acc', type: 'button', style: 'align-self:center', onclick: install }, 'Add Nudge to your home screen');
}

/* ── Status: Nudge's level ────────────────────────────────── */
PAGES.status = {
  theme: 'home',
  render() {
    const x = xpNow(), L = levelOf(x.xp), pct = clamp((x.xp - L.lo) / (L.hi - L.lo), 0, 1) * 100;
    const days = Math.max(1, Math.round((fromKey(today()) - fromKey(dayKey(S.created))) / 864e5) + 1);
    const curve = [0].concat(CONFIG.levels);
    return [
      pageHead('Status', 'Nudge\u2019s level'),
      hud(null,
        h('span', { class: 'k', text: 'Level' }),
        h('p', { class: 'big' }, countNum(L.n, 'int'), h('small', { text: x.xp + ' XP' })),
        h('div', { class: 'bar' }, h('i', { style: 'width:' + pct.toFixed(1) + '%' })),
        h('p', { class: 'small', text: (x.xp - L.lo) + ' / ' + (L.hi - L.lo) + ' XP toward Level ' + (L.n + 1) + ' \u00b7 ' + x.done.length + (x.done.length === 1 ? ' must' : ' musts') + ' done' })),
      h('section', { class: 'card list-card' }, h('div', { class: 'list' },
        logRow('Since', dayLabel(dayKey(S.created)), nOf(days, 'day')))),
      sec('st-xp', 'Where the XP came from', () => h('div', { class: 'blk' },
        S.xpCarry > 0 && h('div', { class: 'card list-card' }, h('div', { class: 'list' },
          logRow('Before', 'Musts done in your old Nudge', '+' + S.xpCarry),
          (S.xpHistory || []).map(d => logRow(d.label, d.note, '+' + d.xp)))),
        x.done.length > 0 && h('div', { class: 'card list-card' }, h('div', { class: 'list' },
          x.done.slice(0, 30).map(m => logRow(shortDay(m.day), m.text, '+' + CONFIG.xpPerMust))))), { right: x.xp + ' XP' }),
      sec('st-curve', 'The curve', () => h('div', { class: 'card list-card' }, h('div', { class: 'list' },
        curve.map((v, i) => logRow('Level ' + (i + 1), i === 0 ? 'Start' : v + ' XP', L.n === i + 1 ? 'you' : '')),
        logRow('Level 11+', '+1000 XP a level', L.n > curve.length ? 'you' : '')))),
    ];
  },
};
