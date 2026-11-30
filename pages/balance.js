'use strict';
/* =====================================================================
   BALANCE: money, savings, goals, streams, game shelf (from the old Balance page)
   Your figures are stored on the phone only, never in these files.
   ===================================================================== */
const SHELF = 'Game shelf sale';
const LEVELS = ['High', 'Medium', 'Low'];
const PER_YEAR = { week: 52, month: 12, quarter: 4, year: 1 };
const M = () => S.money;
const tax = g => (g.taxed !== false ? Math.round(g.target * (100 + CONFIG.salesTax)) / 100 : g.target);
const lvl = g => (LEVELS.includes(g.level) ? g.level : 'Medium');
const fmtDate = d => fromKey(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const todayCal = () => keyOf(new Date());
const isIn = e => e.dir !== 'out' && e.dir !== 'save' && e.dir !== 'unsave';
const isSold = g => typeof g.sold === 'number';
const amount = v => { const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; };

// A sold game counts as money in, under the Game shelf stream.
function allEntries() {
  return M().entries.concat(M().games.filter(isSold).map(g => ({ id: 'g:' + g.id, date: g.soldDate, dir: 'in', stream: SHELF, amount: g.sold, note: g.title, createdAt: g.soldAt || 0 })));
}
// Your order decides; level and date only break ties for goals never moved.
const sortedGoals = () => [...M().goals].sort((a, b) => (a.prio ?? 99) - (b.prio ?? 99) || LEVELS.indexOf(lvl(a)) - LEVELS.indexOf(lvl(b)) || (a.due || '9').localeCompare(b.due || '9'));

function moneyState() {
  const es = allEntries(), start = M().start;
  // balance = the amount last set by hand, plus everything logged after that moment
  const after = es.filter(e => !start || (e.createdAt || 0) > start.setAt);
  const tin = sum(after.filter(isIn), e => e.amount), tout = sum(after.filter(e => e.dir === 'out'), e => e.amount);
  const bal = (start ? start.amount : 0) + tin - tout;
  const savings = Math.round(sum(es, e => (e.dir === 'save' ? e.amount : e.dir === 'unsave' ? -e.amount : 0)) * 100) / 100;
  const spendable = bal - savings;
  const allGoals = sum(M().goals, tax);
  const share = allGoals > 0 ? Math.floor((spendable / allGoals) * 100) : null;
  const streams = streamList();
  const exps = streams.filter(s => s.expected && s.expected.amount > 0 && !es.some(e => isIn(e) && e.stream === s.name));
  const yearly = sum(exps, s => s.expected.amount * (PER_YEAR[s.expected.per] || 12));
  return { es, bal, tin, tout, savings, spendable, share, yearly, start };
}
function streamList() {
  const list = M().streams.slice();
  if (M().games.length && !list.some(s => s.name === SHELF)) list.push({ id: 'shelf', name: SHELF, auto: true });
  return list;
}

PAGES.balance = {
  render() {
    UI.bal = UI.bal || { adjust: false, sav: false, dir: 'in', stream: '', editGoal: null, cat: '' };
    const st = moneyState();
    const paused = M().shelfPaused;
    return [
      pageHead('Balance', CONFIG.currency),
      balanceHero(st),
      UI.bal.adjust && adjustForm(st),
      UI.bal.sav && savingsPanel(st),
      sec('b-goals', 'Goals', () => goalsBlock(st), { open: true, right: M().goals.length ? pad(M().goals.length) : '' }),
      sec('b-log', 'Log money', logMoneyForm),
      sec('b-streams', 'Revenue streams', () => streamsBlock(st), { right: st.yearly ? '~' + money(st.yearly) + '/yr expected' : '' }),
      sec('b-entries', 'Entries', () => entriesBlock(st)),
      h('button', { class: 'sec', type: 'button', onclick: () => go('balance', 'shelf') },
        h('span', { class: 'sl', text: 'Game shelf · sale ' + (paused ? 'paused' : 'on') }), h('span', { class: 'ln' }), h('span', { class: 'pm', text: '→' })),
    ];
  },
};

/* ── Hero ─────────────────────────────────────────────────── */
function ringSvg(pct) {
  const r = 22, c = 2 * Math.PI * r, p = pct == null ? 0 : clamp(pct, 0, 100) / 100;
  return sv('svg', { class: 'ring', viewBox: '0 0 56 56', role: 'img', 'aria-label': pct == null ? 'No goals yet' : pct + '% of all goals covered' },
    sv('circle', { cx: 28, cy: 28, r, fill: 'none', stroke: 'var(--line2)', 'stroke-width': 5 }),
    p > 0 && sv('circle', { cx: 28, cy: 28, r, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': `${(c * p).toFixed(1)} ${c.toFixed(1)}`, transform: 'rotate(-90 28 28)' }),
    sv('text', { x: 28, y: 32, 'text-anchor': 'middle', text: pct == null ? '–' : Math.min(pct, 999) + '%' }));
}
function balanceHero(st) {
  const why = st.spendable < 0 ? 'Below zero' : st.share == null ? 'No goals yet' : Math.min(st.share, 999) + '% of all goals';
  return hud(null,
    h('div', { class: 'frow', style: 'align-items:flex-start' },
      h('div', { class: 'hcell' }, h('span', { class: 'k', text: 'Balance' }),
        h('span', { class: 'v big', style: 'font-size:32px;font-family:var(--mono)' }, countNum(st.bal, 'money')),
        h('span', { class: 'small', text: st.start ? 'Set to ' + money(st.start.amount) + ' on ' + new Date(st.start.setAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Not set' })),
      h('div', { class: 'fixed', style: 'display:flex;flex-direction:column;align-items:center;gap:2px' }, ringSvg(st.share), h('span', { class: 'small', style: 'font-size:11px', text: why }))),
    h('div', { class: 'hsplit' },
      h('div', null, h('span', { class: 'k', text: 'In' }), h('span', { class: 'num', style: 'color:var(--accent);font-family:var(--mono)', text: '+' + money(st.tin) })),
      h('div', null, h('span', { class: 'k', text: 'Out' }), h('span', { class: 'num out', style: 'font-family:var(--mono)', text: '−' + money(st.tout).replace('−', '') })),
      st.yearly > 0 && h('div', null, h('span', { class: 'k', text: 'Expected' }), h('span', { class: 'num', style: 'font-family:var(--mono);color:var(--fg2)', text: '+' + money(Math.round(st.yearly / 12 * 100) / 100) + '/mo' }))),
    h('div', { class: 'row-btns', style: 'justify-content:space-between' },
      h('button', { class: 'link acc', type: 'button', onclick: () => { UI.bal.adjust = !UI.bal.adjust; UI.bal.sav = false; render(); } }, 'Adjust balance'),
      h('button', { class: 'link', type: 'button', style: 'color:var(--fg2)', onclick: () => { UI.bal.sav = !UI.bal.sav; UI.bal.adjust = false; render(); } },
        'Savings ' + money(st.savings) + ' · Spendable ' + money(st.spendable))));
}
function adjustForm(st) {
  const inp = field({ 'data-keep': 'b-set', type: 'number', inputmode: 'decimal', step: 'any', placeholder: 'Current balance $', 'aria-label': 'Current balance' });
  return h('div', { class: 'card', style: 'padding:14px 16px' }, h('div', { class: 'form' },
    h('p', { class: 'small', text: 'Type what your account shows now. Everything you log after this adds to it or takes from it.' }),
    h('div', { class: 'frow' }, inp, h('button', { class: 'btn primary fixed', type: 'button', onclick: () => {
      const v = amount(inp.value); if (!isFinite(v)) { inp.focus(); return; }
      const prev = M().start; M().start = { amount: v, setAt: Date.now() }; inp.value = ''; UI.bal.adjust = false; commit();
      toast('Balance set to ' + money(v), () => { M().start = prev; commit(); });
    } }, 'Set'))));
}
function savingsPanel(st) {
  const amt = field({ 'data-keep': 'b-sav', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: 'To move $', 'aria-label': 'Amount to move' });
  const tgt = field({ 'data-keep': 'b-tgt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: 'Savings target $', 'aria-label': 'Savings target' });
  const move = dir => {
    const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
    if (dir === 'unsave' && v > st.savings) { toast('Savings only has ' + money(st.savings) + '.'); return; }
    M().entries.push({ id: uid(), date: todayCal(), dir, stream: '', amount: v, note: dir === 'save' ? 'To savings' : 'From savings', createdAt: Date.now() });
    amt.value = ''; commit(); toast((dir === 'save' ? 'Moved ' : 'Took out ') + money(v));
  };
  const target = M().savTarget;
  return h('div', { class: 'card', style: 'padding:14px 16px' }, h('div', { class: 'form' },
    h('span', { class: 'k', text: 'Savings' }),
    target ? [h('div', { class: 'bar' }, h('i', { style: 'width:' + clamp(st.savings / target * 100, 0, 100) + '%' })),
      h('p', { class: 'small', text: st.savings >= target ? 'Savings target of ' + money(target) + ' reached' : money(st.savings) + ' of ' + money(target) + ' savings target' })] : null,
    amt,
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => move('save') }, 'Move to savings'),
      h('button', { class: 'btn', type: 'button', onclick: () => move('unsave') }, 'Take out')),
    h('div', { class: 'frow' }, tgt, h('button', { class: 'btn fixed', type: 'button', onclick: () => {
      const v = amount(tgt.value); M().savTarget = v > 0 ? v : null; tgt.value = ''; commit();
    } }, 'Set target'))));
}

/* ── Goals: the spendable balance fills goal 1 first, then the next ── */
function goalsBlock(st) {
  const gs = sortedGoals(); let rem = Math.max(st.spendable, 0);
  const rows = gs.map((g, i) => {
    if (UI.bal.editGoal === g.id) return goalForm(g);
    const target = tax(g), funded = Math.min(rem, target); rem -= funded;
    const done = target > 0 && funded >= target;
    const days = g.due ? Math.round((fromKey(g.due) - fromKey(todayCal())) / 864e5) : null;
    const when = g.due ? fmtDate(g.due) + ' · ' + (days > 0 ? days + ' days left' : days === 0 ? 'today' : Math.abs(days) + ' days ago') : '';
    const move = d => {
      const order = sortedGoals(); const j = order.indexOf(g), k = j + d;
      if (k < 0 || k >= order.length) return;
      [order[j], order[k]] = [order[k], order[j]]; order.forEach((x, n) => { x.prio = n; }); commit();
    };
    return h('div', { class: 'goal' },
      h('div', { class: 'gt' }, h('span', { class: 'gn', text: g.name }),
        h('span', { class: 'gf' }, done ? [h('span', { style: 'color:var(--accent)', text: '✓ ' }), money(target)] : [h('b', { text: money(funded) }), ' / ' + money(target)])),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (target > 0 ? (funded / target) * 100 : 0) + '%' })),
      h('div', { class: 'gm' },
        h('span', { class: 'lvl', title: lvl(g) + ' priority', 'aria-label': lvl(g) + ' priority' }, [0, 1, 2].map(n => h('i', { class: n < 3 - LEVELS.indexOf(lvl(g)) ? 'on' : null }))),
        g.cat && h('span', { class: 'tag', text: g.cat }),
        h('button', { class: 'link', type: 'button', style: 'min-height:32px;padding:0;letter-spacing:.06em;text-transform:none;font-family:var(--sans);font-size:13px', onclick: () => { g.taxed = g.taxed === false; commit(); } },
          g.taxed !== false ? money(g.target) + ' + tax' : 'no tax'),
        when && h('span', { text: when })),
      h('div', { class: 'row-btns', style: 'gap:6px' },
        h('button', { class: 'mini', type: 'button', 'aria-label': 'Move up', disabled: i === 0 ? true : null, onclick: () => move(-1) }, '↑'),
        h('button', { class: 'mini', type: 'button', 'aria-label': 'Move down', disabled: i === gs.length - 1 ? true : null, onclick: () => move(1) }, '↓'),
        h('button', { class: 'mini', type: 'button', onclick: () => { UI.bal.editGoal = g.id; render(); } }, 'Edit'),
        h('button', { class: 'mini', type: 'button', onclick: () => {
          const all = M().goals, n = all.indexOf(g); all.splice(n, 1); commit();
          toast('Goal removed.', () => { all.splice(n, 0, g); commit(); });
        } }, 'Remove')));
  });
  return h('div', { class: 'blk' },
    rows.length ? h('div', null, rows) : empty('No goals yet.'),
    sec('b-addgoal', 'Add a goal', () => goalForm(null)));
}
function goalForm(g) {
  const key = g ? 'ge-' : 'g-';
  const cats = [...new Set([...CONFIG.goalCategories, ...M().goals.map(x => x.cat).filter(Boolean)])];
  const name = field({ 'data-keep': key + 'name', placeholder: 'What for', value: g ? g.name : '', maxlength: 60, 'aria-label': 'Goal' });
  const price = field({ 'data-keep': key + 'price', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: 'Price $', value: g ? g.target : '', 'aria-label': 'Price before tax' });
  const taxed = h('input', { type: 'checkbox', 'data-keep': key + 'tax', checked: g ? g.taxed !== false : true });
  const level = selectField({ 'data-keep': key + 'lvl', 'aria-label': 'Priority' }, LEVELS.map(l => ({ v: l, l: l + ' priority' })), g ? lvl(g) : 'Medium');
  const cat = selectField({ 'data-keep': key + 'cat', 'aria-label': 'Category' }, [{ v: '', l: 'No category' }].concat(cats, [{ v: '__new', l: 'Custom…' }]), g ? g.cat || '' : '');
  const custom = field({ 'data-keep': key + 'custom', placeholder: 'Category name', maxlength: 24 });
  custom.hidden = true;
  cat.addEventListener('change', () => { custom.hidden = cat.value !== '__new'; if (!custom.hidden) custom.focus(); });
  const due = field({ 'data-keep': key + 'due', type: 'date', value: g ? g.due || '' : '', 'aria-label': 'By when (optional)' });
  const saveIt = () => {
    const v = amount(price.value);
    if (!name.value.trim()) { name.focus(); return; }
    if (!(v >= 0)) { price.focus(); return; }
    const data = { name: name.value.trim(), target: v, taxed: taxed.checked, level: level.value, cat: cat.value === '__new' ? custom.value.trim() : cat.value, due: due.value || '' };
    if (g) Object.assign(g, data); else M().goals.push(Object.assign({ id: uid(), prio: M().goals.length }, data));
    [name, price, custom, due].forEach(x => { x.value = ''; x.dataset.fresh = '1'; });
    UI.bal.editGoal = null; commit();
  };
  return h('div', { class: 'card', style: 'padding:14px 16px;margin:6px 0' }, h('div', { class: 'form' },
    name, h('div', { class: 'frow' }, price, h('label', { class: 'check fixed' }, taxed, '+ ' + CONFIG.salesTax + '% tax')),
    h('div', { class: 'frow' }, level, cat), custom,
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'By' }), due),
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', type: 'button', onclick: saveIt }, g ? 'Save' : 'Add goal'),
      g && h('button', { class: 'btn ghost', type: 'button', onclick: () => { UI.bal.editGoal = null; render(); } }, 'Cancel'))));
}

/* ── Log money ────────────────────────────────────────────── */
function logMoneyForm() {
  const B = UI.bal, names = streamList().filter(s => !s.auto).map(s => s.name);
  const date = field({ 'data-keep': 'm-date', type: 'date', value: todayCal(), 'aria-label': 'Date' });
  const stream = selectField({ 'data-keep': 'm-stream', 'aria-label': 'Stream' },
    [{ v: '', l: B.dir === 'in' ? 'Which stream' : 'No stream' }].concat(names, [{ v: '__new', l: 'New stream…' }]), B.stream);
  const newName = field({ 'data-keep': 'm-newstream', placeholder: 'New stream name', maxlength: 40 });
  newName.hidden = B.stream !== '__new';
  stream.addEventListener('change', () => { B.stream = stream.value; newName.hidden = stream.value !== '__new'; if (!newName.hidden) newName.focus(); });
  const amt = field({ 'data-keep': 'm-amt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: '$', 'aria-label': 'Amount' });
  const note = field({ 'data-keep': 'm-note', placeholder: 'Note (optional)', maxlength: 80 });
  return h('div', { class: 'form' },
    seg([{ v: 'in', l: 'In' }, { v: 'out', l: 'Out' }], B.dir, v => { B.dir = v; render(); }),
    h('div', { class: 'frow' }, date, amt), stream, newName, note,
    h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
      const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
      let s = stream.value === '__new' ? newName.value.trim() : stream.value;
      if (stream.value === '__new' && s && !M().streams.some(x => x.name === s)) M().streams.push({ id: uid(), name: s, expected: null, note: '' });
      const e = { id: uid(), date: date.value || todayCal(), dir: B.dir, stream: s || '', amount: v, note: note.value.trim(), createdAt: Date.now() };
      M().entries.push(e);
      amt.value = note.value = newName.value = ''; B.stream = '';
      celebrateMoney(e);
    } }, 'Add')));
}
function celebrateMoney(e) {
  commit(); buzz(15); if (e.dir === 'in') SOUND.tick();
  toast((e.dir === 'in' ? '+' : '−') + money(e.amount).replace('−', '') + (e.stream ? ' · ' + e.stream : ''), () => { M().entries = M().entries.filter(x => x !== e); commit(); });
}

/* ── Streams and entries ──────────────────────────────────── */
function streamsBlock(st) {
  const list = streamList();
  const rows = list.map(s => {
    const es = st.es.filter(e => isIn(e) && e.stream === s.name), total = sum(es, e => e.amount), ex = s.expected && s.expected.amount > 0 ? s.expected : null;
    const under = es.length ? es.length + (es.length === 1 ? ' entry' : ' entries') : ex ? money(ex.amount) + ' a ' + (ex.per || 'month') : 'Nothing yet';
    return h('div', { class: 'goal' },
      h('div', { class: 'gt' }, h('span', { class: 'gn' }, s.name, ex && !es.length && h('span', { class: 'tag', style: 'margin-left:8px', text: 'expected' })), h('span', { class: 'gf', text: '+' + money(total) })),
      h('div', { class: 'gm' }, h('span', { text: under }), ex && ex.when && h('span', { text: ex.when }), s.note && h('span', { text: s.note }),
        s.name === SHELF && h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => go('balance', 'shelf') }, 'View shelf'),
        !s.auto && h('button', { class: 'link', type: 'button', style: 'min-height:32px;padding:0', onclick: () => {
          if (!confirm('Remove the stream “' + s.name + '”? Its entries stay.')) return;
          M().streams = M().streams.filter(x => x !== s); commit();
        } }, 'Remove')));
  });
  const name = field({ 'data-keep': 's-name', placeholder: 'Stream name', maxlength: 40 });
  const exp = field({ 'data-keep': 's-exp', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Expected $ (optional)' });
  const per = selectField({ 'data-keep': 's-per', 'aria-label': 'How often' }, ['week', 'month', 'quarter', 'year'].map(p => ({ v: p, l: 'a ' + p })), 'month');
  const when = field({ 'data-keep': 's-when', placeholder: 'When (optional), e.g. around the 20th', maxlength: 60 });
  return h('div', { class: 'blk' },
    rows.length ? h('div', null, rows) : empty('No streams yet.'),
    sec('b-addstream', 'Add a stream', () => h('div', { class: 'form' }, name, h('div', { class: 'frow' }, exp, per), when,
      h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const n = name.value.trim(); if (!n) { name.focus(); return; }
        if (M().streams.some(x => x.name === n)) { toast('There’s already a stream with that name.'); return; }
        const v = amount(exp.value);
        M().streams.push({ id: uid(), name: n, expected: v > 0 ? { amount: v, per: per.value, when: when.value.trim() } : null, note: '' });
        name.value = exp.value = when.value = ''; commit();
      } }, 'Add stream')))));
}
function entriesBlock(st) {
  const list = st.es.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 60);
  if (!list.length) return empty('No entries yet.');
  return h('div', { class: 'card' }, h('div', { class: 'list' }, list.map(e => {
    const sign = e.dir === 'out' ? '−' : e.dir === 'in' ? '+' : '';
    const label = e.dir === 'save' ? 'To savings' : e.dir === 'unsave' ? 'From savings' : [e.stream, e.note].filter(Boolean).join(' · ') || (e.dir === 'in' ? 'Money in' : 'Money out');
    return h('div', { class: 'tl' },
      h('span', { class: 't', text: e.date ? fmtDate(e.date) : '' }),
      h('span', { class: 'w', text: label }),
      h('span', { class: 'd' + (e.dir === 'out' ? ' out' : ''), style: e.dir === 'in' ? 'color:var(--accent)' : null, text: sign + money(e.amount).replace('−', '') }),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Remove', onclick: () => {
        if (e.id.startsWith('g:')) {
          const g = M().games.find(x => x.id === e.id.slice(2)); if (g) { const was = { sold: g.sold, soldAt: g.soldAt, soldDate: g.soldDate }; Object.assign(g, { sold: null, soldAt: null, soldDate: null }); commit(); toast('Sale removed.', () => { Object.assign(g, was); commit(); }); }
          return;
        }
        const all = M().entries, n = all.indexOf(e); all.splice(n, 1); commit();
        toast('Entry removed.', () => { all.splice(n, 0, e); commit(); });
      } }, '×'));
  })));
}

/* ── Game shelf ───────────────────────────────────────────── */
PAGES.shelf = {
  theme: 'balance',
  render() {
    UI.shelf = UI.shelf || { filter: 'all', sort: 'title', open: null, plat: CONFIG.gamePlatforms[0] || '', plan: 'Sell' };
    const games = M().games, r5 = x => Math.round(x / 5) * 5;
    const earned = sum(games.filter(isSold), g => g.sold);
    const left = games.filter(g => g.act === 'Sell' && !isSold(g)), lt = sum(left, g => g.val || 0);
    const plats = [...new Set([...CONFIG.gamePlatforms, ...games.map(g => g.plat).filter(Boolean)])];
    const F = UI.shelf;
    const rows = games.filter(g => F.filter === 'all' || (F.filter === 'Sold' ? isSold(g) : F.filter === 'Sell' || F.filter === 'Keep' ? g.act === F.filter && !isSold(g) : g.plat === F.filter))
      .sort((a, b) => (F.sort === 'value' ? (b.val || 0) - (a.val || 0) : 0) || a.title.localeCompare(b.title));
    return [
      pageHead('Game shelf', 'rough estimates', 'Balance'),
      hud(null,
        h('div', { class: 'hgrid' },
          h('div', { class: 'hcell' }, h('span', { class: 'v big num' }, countNum(earned, 'money')), h('span', { class: 'k', text: 'earned so far' })),
          h('div', { class: 'hcell' }, h('span', { class: 'v big num' }, countNum(left.length, 'int')), h('span', { class: 'k', text: 'still in the sell pile' })),
          h('div', { class: 'hcell' }, h('span', { class: 'v num', text: '~' + money(lt) }), h('span', { class: 'k', text: 'left, sold one by one' })),
          h('div', { class: 'hcell' }, h('span', { class: 'v num', text: lt ? '$' + r5(lt * 0.47) + '–' + r5(lt * 0.63) : '$0' }), h('span', { class: 'k', text: 'left, as one bundle' }))),
        h('div', { class: 'row-btns', style: 'justify-content:space-between' },
          h('button', { class: 'pill' + (M().shelfPaused ? '' : ' Sell'), type: 'button', onclick: () => { M().shelfPaused = !M().shelfPaused; commit(); } }, M().shelfPaused ? 'Sale paused' : 'Sale on'),
          h('span', { class: 'small', text: rows.length + ' games · $' + sum(rows, g => g.val || 0) }))),
      h('div', { class: 'chips' }, ['all', 'Sell', 'Keep', 'Sold'].concat(plats.filter(p => games.some(g => g.plat === p))).map(f =>
        chip(f === 'all' ? 'All' : f, () => { F.filter = f; render(); }, { cls: F.filter === f ? 'acc' : null }))),
      h('div', { class: 'frow' }, h('span', { class: 'lbl', text: 'Sort' }), seg([{ v: 'title', l: 'Title' }, { v: 'value', l: 'Value' }], F.sort, v => { F.sort = v; render(); })),
      rows.length ? h('table', { class: 'games' }, h('tbody', null, rows.map(gameRow))) : empty(games.length ? 'No games match this filter.' : 'Add your games below.'),
      sec('g-add', 'Add a game', () => addGameForm(plats), { open: true }),
    ];
  },
};
function gameRow(g) {
  const sold = h('input', { class: 'sold', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Sold $', value: isSold(g) ? g.sold : '', 'aria-label': 'Sold for, ' + g.title });
  sold.addEventListener('change', () => {
    const v = amount(sold.value);
    if (isFinite(v) && v >= 0) { const had = isSold(g); Object.assign(g, { sold: v, soldAt: had && g.soldAt ? g.soldAt : Date.now(), soldDate: had && g.soldDate ? g.soldDate : todayCal() }); buzz(15); SOUND.tick(); toast(g.title + ' sold · ' + money(v)); }
    else Object.assign(g, { sold: null, soldAt: null, soldDate: null });
    commit();
  });
  const open = UI.shelf.open === g.id;
  return [
    h('tr', null,
      h('td', null, h('button', { type: 'button', style: 'border:0;background:none;padding:0;text-align:left;color:inherit;font:inherit', onclick: () => { UI.shelf.open = open ? null : g.id; render(); } }, g.title), h('span', { class: 'pl', text: g.plat || '' })),
      h('td', { class: 'v', text: '$' + (g.val || 0) }),
      h('td', null, isSold(g) ? h('span', { class: 'small', text: 'Sold' }) : h('button', { class: 'pill ' + (g.act === 'Keep' ? 'Keep' : 'Sell'), type: 'button', onclick: () => { g.act = g.act === 'Keep' ? 'Sell' : 'Keep'; commit(); } }, g.act === 'Keep' ? 'Keep' : 'Sell')),
      h('td', { style: 'text-align:right' }, sold)),
    open && h('tr', null, h('td', { colspan: 4, style: 'border-top:0;padding-top:0' }, h('div', { class: 'row-btns' },
      h('button', { class: 'mini', type: 'button', onclick: () => { const v = prompt('Value of ' + g.title + ' ($)', g.val || ''); const n = amount(v); if (isFinite(n) && n >= 0) { g.val = n; commit(); } } }, 'Change value'),
      h('button', { class: 'mini', type: 'button', onclick: () => { const t = prompt('Title', g.title); if (t && t.trim()) { g.title = t.trim(); commit(); } } }, 'Rename'),
      h('button', { class: 'mini', type: 'button', onclick: () => {
        const all = M().games, n = all.indexOf(g); all.splice(n, 1); UI.shelf.open = null; commit();
        toast('Removed ' + g.title + '.', () => { all.splice(n, 0, g); commit(); });
      } }, 'Delete')))),
  ];
}
function addGameForm(plats) {
  const F = UI.shelf;
  const title = field({ 'data-keep': 'gm-title', placeholder: 'Title', maxlength: 80 });
  const val = field({ 'data-keep': 'gm-val', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Value $' });
  const plat = selectField({ 'data-keep': 'gm-plat', 'aria-label': 'Platform' }, plats.concat([{ v: '__new', l: 'Other…' }]), F.plat);
  const other = field({ 'data-keep': 'gm-other', placeholder: 'Platform name', maxlength: 20 });
  other.hidden = true;
  plat.addEventListener('change', () => { F.plat = plat.value; other.hidden = plat.value !== '__new'; });
  return h('div', { class: 'form' }, title, h('div', { class: 'frow' }, plat, val), other,
    seg([{ v: 'Sell', l: 'Sell' }, { v: 'Keep', l: 'Keep' }], F.plan, v => { F.plan = v; render(); }),
    h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
      const t = title.value.trim(); if (!t) { title.focus(); return; }
      const v = amount(val.value);
      M().games.push({ id: uid(), title: t, plat: plat.value === '__new' ? other.value.trim() : plat.value, val: isFinite(v) ? v : 0, act: F.plan, sold: null, soldAt: null, soldDate: null });
      title.value = val.value = ''; commit();
      const again = document.querySelector('[data-keep="gm-title"]'); if (again) again.focus({ preventScroll: true });
    } }, 'Add game')));
}
