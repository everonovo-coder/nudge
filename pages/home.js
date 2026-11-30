'use strict';
/* =====================================================================
   HOME (Nudge): the must, tiles to the other pages, Today, Coming up, Done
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

PAGES.home = {
  theme: 'home',
  render() {
    const k = today(), x = xpNow(), L = levelOf(x.xp);
    const pct = clamp((x.xp - L.lo) / (L.hi - L.lo), 0, 1) * 100;
    return [
      h('div', { class: 'htop' },
        h('div', { class: 'brandline' }, h('h1', { class: 'ttl', text: CONFIG.name }), h('span', { class: 'ver', text: 'V' + VERSION })),
        h('button', { class: 'lvb', type: 'button', onclick: () => go('status') }, 'Level ', h('b', { text: String(L.n) }), ' ›'),
        h('span', { class: 'sp' }),
        h('button', { class: 'restpill' + (S.rest.on ? ' on' : ''), type: 'button', onclick: () => go('rest') },
          h('i'), S.rest.on ? 'Resting' : 'Rest')),
      h('button', { class: 'xpbar', type: 'button', 'aria-label': 'Level ' + L.n + ', ' + x.xp + ' XP, ' + (L.hi - x.xp) + ' XP to Level ' + (L.n + 1), onclick: () => go('status') },
        h('i', { style: 'width:' + pct.toFixed(1) + '%' })),
      mustCard(k),
      h('div', { class: 'tiles4' }, [['balance', 'Balance'], ['fuel', 'Fuel'], ['health', 'Health'], ['stuck', 'Stuck']].map(([id, label]) =>
        h('button', { class: 'ptile t-' + id, type: 'button', onclick: () => go(id) }, h('span', { text: label }), h('b', { 'aria-hidden': 'true', text: '→' })))),
      listSection('today', 'Today'),
      listSection('coming', 'Coming up'),
      doneSection(),
      installNote(),
      h('button', { class: 'link', type: 'button', style: 'align-self:center', onclick: () => go('backup') }, backupText()),
    ];
  },
};

/* ── Must ─────────────────────────────────────────────────── */
function mustCard(k) {
  const m = mustFor(k);
  if (!m || UI.editMust) return mustForm(m, k);
  const done = !!m.doneAt, pay = payParts(m.why);
  const glow = UI.glowMust; UI.glowMust = false;
  return hud('must' + (done ? ' done' : '') + (glow ? ' glow' : ''),
    h('div', { class: 'mh' },
      h('span', { class: 'k', text: 'Must · ' + weekday(k) }),
      !done && h('button', { class: 'link', type: 'button', onclick: () => { UI.editMust = true; render(); } }, 'Edit')),
    pay && h('p', { class: 'pay' }, pay[0], pay[1] && h('small', { text: pay[1] })),
    h('p', { class: 'task', text: m.text }),
    h('button', {
      class: 'btn primary wide mdone', type: 'button', disabled: done ? true : null,
      onclick: e => celebrate(e, () => {
        m.doneAt = Date.now(); UI.glowMust = true; commit();
        toast('Must done · +' + CONFIG.xpPerMust + ' XP', () => { m.doneAt = null; commit(); });
      }),
    }, done ? 'Done · +' + CONFIG.xpPerMust + ' XP' : 'Mark done'));
}
// Only the most recent earlier must is offered, so old ones don't follow you around.
function carryCandidate(k) {
  const prev = S.musts.filter(m => m.day < k).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return prev && !prev.doneAt && !prev.movedTo ? prev : null;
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
  return hud('must',
    h('div', { class: 'mh' }, h('span', { class: 'k', text: 'Must · ' + weekday(k) })),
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
        m && h('button', { class: 'btn ghost', type: 'button', onclick: () => { t.value = w.value = ''; UI.editMust = false; render(); } }, 'Cancel'),
        m && h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          if (!confirm('Clear today’s must?')) return;
          S.musts = S.musts.filter(x => x !== m); t.value = w.value = ''; UI.editMust = false; commit();
        } }, 'Clear'))));
}

/* ── Today, Coming up, Done ───────────────────────────────── */
function listSection(list, label) {
  const items = S.items.filter(i => i.list === list && !i.doneAt);
  const adding = UI.adding === list;
  return h('section', { class: 'card listsec' },
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: label }),
      h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => { UI.adding = adding ? null : list; UI.openItem = null; render(); } }, adding ? 'Cancel' : '+ Add')),
    items.length > 0 && h('div', { class: 'list' }, items.map(itemRow)),
    !items.length && !adding && h('p', { class: 'empty', text: list === 'today' ? 'Nothing else today.' : 'Nothing coming up.' }),
    adding && addForm(list));
}
function addForm(list) {
  const t = field({ 'data-keep': 'add-' + list, placeholder: list === 'today' ? 'What' : 'What’s coming', maxlength: 140, enterkeyhint: 'next', 'aria-label': 'Item' });
  const v = field({ 'data-keep': 'addv-' + list, placeholder: list === 'today' ? 'Short note (optional)' : 'When (optional), e.g. Wed', maxlength: 24, enterkeyhint: 'done', 'aria-label': 'Short note' });
  t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); v.focus(); } });
  return h('form', { class: 'form', onsubmit: e => {
    e.preventDefault();
    const text = t.value.trim(); if (!text) { t.focus(); return; }
    S.items.push({ id: uid(), text, value: v.value.trim(), list, doneAt: null, created: Date.now() });
    t.value = v.value = ''; commit();
    const again = document.querySelector('[data-keep="add-' + list + '"]'); if (again) again.focus({ preventScroll: true });
  } }, t, v, h('button', { class: 'btn primary', type: 'submit' }, 'Add'));
}
function itemRow(it) {
  const open = UI.openItem === it.id;
  return h('div', null,
    h('div', { class: 'item' + (it.doneAt ? ' done' : '') },
      h('button', { class: 'ck' + (it.doneAt ? ' on' : ''), type: 'button', 'aria-label': it.doneAt ? 'Mark not done' : 'Mark done',
        onclick: e => { if (!it.doneAt) { pop(e.currentTarget); buzz(12); SOUND.tick(); } it.doneAt = it.doneAt ? null : Date.now(); UI.openItem = null; commit(); } }, h('span')),
      h('button', { class: 'txt', type: 'button', 'aria-expanded': String(open), onclick: () => { UI.openItem = open ? null : it.id; render(); } }, it.text),
      it.value && h('span', { class: 'val', text: it.value })),
    open && h('div', { class: 'acts' },
      !it.doneAt && h('button', { type: 'button', onclick: () => { it.list = it.list === 'today' ? 'coming' : 'today'; UI.openItem = null; commit(); } },
        it.list === 'today' ? 'Move to Coming up' : 'Move to Today'),
      h('button', { type: 'button', onclick: () => {
        const t = prompt('Edit', it.text); if (t === null) return;
        const v = prompt('Short note or when (optional)', it.value || '');
        if (t.trim()) it.text = t.trim().slice(0, 140);
        if (v !== null) it.value = v.trim().slice(0, 24);
        commit();
      } }, 'Edit'),
      h('button', { type: 'button', onclick: () => {
        const i = S.items.indexOf(it); S.items.splice(i, 1); UI.openItem = null; commit();
        toast('Deleted.', () => { S.items.splice(i, 0, it); commit(); });
      } }, 'Delete')));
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
  if (hasData && days >= CONFIG.backupEveryDays) return S.lastBackup ? 'Backup · last one ' + days + ' days ago' : 'Backup · none yet';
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
      pageHead('Status', 'Nudge’s level'),
      hud(null,
        h('span', { class: 'k', text: 'Level' }),
        h('p', { class: 'big' }, countNum(L.n, 'int'), h('small', { text: x.xp + ' XP' })),
        h('div', { class: 'bar' }, h('i', { style: 'width:' + pct.toFixed(1) + '%' })),
        h('p', { class: 'small', text: (x.xp - L.lo) + ' / ' + (L.hi - L.lo) + ' XP toward Level ' + (L.n + 1) }),
        h('p', { class: 'small', text: (L.hi - x.xp) + ' XP to Level ' + (L.n + 1) + ' · ' + x.done.length + (x.done.length === 1 ? ' must' : ' musts') + ' done' })),
      h('section', { class: 'card list-card' }, h('div', { class: 'list' },
        logRow('Days', 'Days with Nudge', String(days)),
        logRow('Pages', 'Pages', '6'))),
      sec('st-xp', 'Where the XP came from', () => h('div', { class: 'blk' },
        h('p', { class: 'note', text: CONFIG.xpPerMust + ' XP each day you tap Mark done on the must, once a day. You started with ' + CONFIG.startXp + ' XP. XP only goes up.' }),
        S.xpCarry > 0 && h('div', { class: 'card list-card' }, h('div', { class: 'list' },
          logRow('Before', 'Carried over from your old Nudge', '+' + S.xpCarry),
          (S.xpHistory || []).map(d => logRow(d.label, d.note, '+' + d.xp)))),
        x.done.length > 0 && h('div', { class: 'card list-card' }, h('div', { class: 'list' },
          x.done.slice(0, 30).map(m => logRow(shortDay(m.day), m.text, '+' + CONFIG.xpPerMust))))), { right: x.xp + ' XP' }),
      sec('st-curve', 'The curve', () => h('div', { class: 'card list-card' }, h('div', { class: 'list' },
        curve.map((v, i) => logRow('Level ' + (i + 1), i === 0 ? 'Start' : v + ' XP', L.n === i + 1 ? 'you' : '')),
        logRow('Level 11+', '+1000 XP a level', L.n > curve.length ? 'you' : '')))),
    ];
  },
};
