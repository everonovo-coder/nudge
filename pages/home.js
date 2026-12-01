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
  return list === 'coming' ? items.slice().sort((a, b) => (a.date || '9999') .localeCompare(b.date || '9999')) : items;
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
        h('i', { style: 'width:' + pct.toFixed(1) + '%' })),
      updatedNote(),
      mustCard(k),
      planCard(k),
      h('div', { class: 'tiles4' }, [['balance', 'Balance'], ['fuel', 'Fuel'], ['health', 'Health'], ['stuck', 'Stuck']].map(([id, label]) =>
        h('button', { class: 'ptile t-' + id, type: 'button', onclick: () => go(id) },
          h('span', { class: 'pth' }, icon(id), h('span', { text: label }), h('b', { 'aria-hidden': 'true', text: '\u2192' })),
          h('span', { class: 'pts', text: tileStatus(id) })))),
      listSection('today', 'Today'),
      listSection('coming', 'Coming up'),
      doneSection(),
      installNote(),
      h('button', { class: 'link', type: 'button', style: 'align-self:center', onclick: () => go('backup') }, backupText()),
    ];
  },
};

// One live line per tile, so you see the state without opening the page.
function tileStatus(id) {
  try {
    const now = Date.now();
    if (id === 'balance') { const st = moneyState(); return st.start ? money(st.spendable) + ' to spend' : 'Set your balance'; }
    if (id === 'fuel') {
      const a = activeMeds(now).sort((x, y) => y.e.at - x.e.at)[0];
      if (a) {
        const on = a.e.at + (a.info.onset != null ? a.info.onset : 1) * 36e5;
        return shortName(a.e.item) + (now < on ? ' kicks in ~' + time12(on) : now < a.until ? ' active to ~' + time12(a.until) : ' wearing off');
      }
      const mg = cafAt(now);
      return mg >= 1 ? Math.round(mg) + ' mg caffeine now' : 'Nothing active';
    }
    if (id === 'health') { const n = lastNight(); return n.ms ? 'Slept ' + dur(n.ms) : 'Last night not logged'; }
    if (id === 'stuck') return 'Step ' + (clamp(S.notes.stuckStep || 0, 0, 6) + 1) + ' of 7';
  } catch (e) {}
  return '';
}

/* ── Must ─────────────────────────────────────────────────── */
function mustCard(k) {
  const m = mustFor(k);
  if (!m || UI.editMust) return mustForm(m, k);
  const done = !!m.doneAt, pay = payParts(m.why);
  const glow = UI.glowMust; UI.glowMust = false;
  const next = done && openItems('today')[0];
  return hud('must' + (done ? ' done' : '') + (glow ? ' glow' : ''),
    h('div', { class: 'mh' },
      h('span', { class: 'k', text: 'Must \u00b7 ' + weekday(k) }),
      !done && h('button', { class: 'link', type: 'button', onclick: () => { UI.editMust = true; render(); } }, 'Edit')),
    pay && h('p', { class: 'pay' }, pay[0], pay[1] && h('small', { text: pay[1] })),
    h('p', { class: 'task', text: m.text }),
    h('button', {
      class: 'btn primary wide mdone', type: 'button', disabled: done ? true : null,
      onclick: e => celebrate(e, () => {
        m.doneAt = Date.now(); UI.glowMust = true; commit();
        toast('Must done \u00b7 +' + CONFIG.xpPerMust + ' XP', () => { m.doneAt = null; commit(); });
      }),
    }, done ? 'Done \u00b7 +' + CONFIG.xpPerMust + ' XP' : 'Mark done'),
    // After the must: the next thing from Today, one at a time.
    next && h('div', { class: 'nextup' },
      h('span', { class: 'k', text: 'Next from Today' }),
      h('div', { class: 'frow' }, h('span', { class: 'nt', text: next.text }),
        h('button', { class: 'btn fixed', type: 'button', onclick: e => { pop(e.currentTarget); buzz(12); SOUND.tick(); next.doneAt = Date.now(); commit(); toast('Done: ' + next.text, () => { next.doneAt = null; commit(); }); } }, 'Done'))));
}
// Only the most recent earlier must is offered, so old ones don't follow you around.
function carryCandidate(k) {
  const prev = S.musts.filter(m => m.day < k).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return prev && !prev.doneAt && !prev.movedTo ? prev : null;
}
// Make a list item the must for a day. A must already there (not done) goes back on Today.
function makeMust(it, day) {
  const k = day || today(), m = mustFor(k);
  if (m && m.doneAt) { toast('Today\u2019s must is already done.'); return false; }
  if (m) {
    if (!confirm('Replace the must (\u201c' + m.text + '\u201d)? It goes back on Today.')) return false;
    S.items.unshift({ id: uid(), text: m.text, value: m.why || '', list: 'today', doneAt: null, created: Date.now() });
    Object.assign(m, { text: it.text, why: it.value && /[$\d]/.test(it.value) ? it.value : '' });
  } else S.musts.push({ day: k, text: it.text, why: it.value && /[$\d]/.test(it.value) ? it.value : '', doneAt: null, setAt: Date.now() });
  S.items = S.items.filter(x => x !== it);
  UI.editMust = false; buzz(10); commit(); toTop();
  return true;
}
function mustForm(m, k) {
  const carry = !m && carryCandidate(k);
  const t = field({ 'data-keep': 'must-text', placeholder: 'The must for today', value: m ? m.text : '', maxlength: 140, enterkeyhint: 'next', 'aria-label': 'Must' });
  const w = field({ 'data-keep': 'must-why', placeholder: 'Payoff (optional), e.g. $50/mo', value: m ? m.why || '' : '', maxlength: 40, enterkeyhint: 'done', 'aria-label': 'Payoff' });
  t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); w.focus(); } });
  function set(e) {
    e.preventDefault();
    const text = t.value.trim();
    if (!text) { t.focus(); return; }
    if (m) { m.text = text; m.why = w.value.trim(); }
    else S.musts.push({ day: k, text, why: w.value.trim(), doneAt: null, setAt: Date.now() });
    t.value = w.value = '';
    UI.editMust = false; buzz(10); commit();
  }
  // Nothing set yet: the oldest things on your lists are one tap away.
  const picks = !m ? openItems('today').slice().sort((a, b) => (a.created || 0) - (b.created || 0)).concat(openItems('coming').filter(i => i.date)).slice(0, 3) : [];
  return hud('must',
    h('div', { class: 'mh' }, h('span', { class: 'k', text: 'Must \u00b7 ' + weekday(k) }),
      m && h('button', { class: 'link', type: 'button', onclick: () => { t.value = w.value = ''; UI.editMust = false; render(); } }, 'Cancel')),
    carry && h('button', {
      class: 'carry', type: 'button',
      onclick: () => {
        S.musts.push({ day: k, text: carry.text, why: carry.why || '', doneAt: null, setAt: Date.now(), from: carry.day });
        carry.movedTo = k; commit();
      },
    }, h('span', { class: 'k', text: 'Carry over from ' + shortDay(carry.day).toLowerCase() }), carry.text),
    h('form', { class: 'form', onsubmit: set }, t, w,
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn primary', type: 'submit' }, m ? 'Save' : 'Set'),
        m && h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          if (!confirm('Clear today\u2019s must?')) return;
          S.musts = S.musts.filter(x => x !== m); t.value = w.value = ''; UI.editMust = false; commit();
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
          if (m && !m.doneAt && m.text === mt) m.movedTo = t2;
          const fromItem = left.find(i => i.text === mt);
          if (fromItem) S.items = S.items.filter(x => x !== fromItem);
        }
        left.forEach(it => {
          const pile = P.piles[it.id] || 'keep';
          if (pile === 'later') it.list = 'coming';
          if (pile === 'drop') S.items = S.items.filter(x => x !== it);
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
function itemRow(it) {
  const label = it.date ? dateLabel(it.date) : it.value;
  return h('div', null,
    h('div', { class: 'item' + (it.doneAt ? ' done' : '') },
      h('button', { class: 'ck' + (it.doneAt ? ' on' : ''), type: 'button', 'aria-label': it.doneAt ? 'Mark not done' : 'Mark done',
        onclick: e => { if (!it.doneAt) { pop(e.currentTarget); buzz(12); SOUND.tick(); } it.doneAt = it.doneAt ? null : Date.now(); commit(); } }, h('span')),
      h('button', { class: 'txt', type: 'button', onclick: () => openItem(it) }, it.text),
      label && h('span', { class: 'val' + (it.date && it.date < today() ? ' past' : ''), text: label })));
}
// Tap an item: edit it, date it, make it the must, add it to your calendar.
function openItem(it) {
  const ui = UI.item = { list: it.list };
  formSheet('item', 'Edit', () => {
    const t = field({ 'data-keep': 'it-text', value: it.text, maxlength: 140, 'aria-label': 'What' });
    const v = field({ 'data-keep': 'it-val', value: it.value || '', placeholder: 'Short note (optional)', maxlength: 24, 'aria-label': 'Short note' });
    const d = field({ 'data-keep': 'it-date', type: 'date', value: it.date || '', 'aria-label': 'Date (optional)' });
    const keep = () => {
      if (t.value.trim()) it.text = t.value.trim().slice(0, 140);
      it.value = v.value.trim().slice(0, 24);
      it.date = d.value || undefined;
      it.list = it.date && it.date > today() ? 'coming' : ui.list;
    };
    return h('div', { class: 'form' },
      t, h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'When' }), d), v,
      seg([{ v: 'today', l: 'Today' }, { v: 'coming', l: 'Coming up' }], ui.list, x => { ui.list = x; refresh(); }),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => { keep(); commit(); closeSheet(); } }, 'Save'),
      h('div', { class: 'row-btns' },
        !it.doneAt && h('button', { class: 'btn', type: 'button', onclick: () => { keep(); closeSheet(); setTimeout(() => makeMust(it), 50); } }, 'Make it the must'),
        h('button', { class: 'btn', type: 'button', disabled: d.value || it.date ? null : true, onclick: () => { keep(); save(); addToCalendar(it); } }, 'Add to calendar')),
      h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const i = S.items.indexOf(it); S.items.splice(i, 1); commit(); closeSheet();
        toast('Deleted.', () => { S.items.splice(i, 0, it); commit(); });
      } }, 'Delete'));
  });
}
// An all-day calendar event with a reminder in the morning. Your calendar app does the reminding.
function addToCalendar(it) {
  if (!it.date) { toast('Pick a date first.'); return; }
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const d0 = it.date.replace(/-/g, ''), d1 = addDays(it.date, 1).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nudge//local//EN', 'BEGIN:VEVENT',
    'UID:' + it.id + '@nudge', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d0, 'DTEND;VALUE=DATE:' + d1,
    'SUMMARY:' + esc(it.text), it.value ? 'DESCRIPTION:' + esc(it.value) : null,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(it.text), 'TRIGGER:PT' + CONFIG.reminderHour + 'H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n') + '\r\n';
  const name = 'nudge-' + it.date + '.ics', file = new File([ics], name, { type: 'text/calendar' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: it.text }).catch(() => {}); return; }
  const url = URL.createObjectURL(file), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Saved. Open it to add it to your calendar.');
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
      h('button', { class: 'ck on', type: 'button', 'aria-label': 'Mark not done', onclick: () => { it.doneAt = null; commit(); } }, h('span')),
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
        h('p', { class: 'small', text: (x.xp - L.lo) + ' / ' + (L.hi - L.lo) + ' XP toward Level ' + (L.n + 1) }),
        h('p', { class: 'small', text: (L.hi - x.xp) + ' XP to Level ' + (L.n + 1) + ' \u00b7 ' + x.done.length + (x.done.length === 1 ? ' must' : ' musts') + ' done' })),
      h('section', { class: 'card list-card' }, h('div', { class: 'list' },
        logRow('Days', 'Days with Nudge', String(days)),
        logRow('Pages', 'Pages', '6'))),
      sec('st-xp', 'Where the XP came from', () => h('div', { class: 'blk' },
        h('p', { class: 'note', text: CONFIG.xpPerMust + ' XP each day you tap Mark done on the must, once a day. You started with ' + CONFIG.startXp + ' XP. XP only goes up.' }),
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
