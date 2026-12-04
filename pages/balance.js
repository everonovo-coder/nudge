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

// A sold game counts as money in, under the Game shelf stream. Its tag is kept on the game.
function allEntries() {
  return M().entries.concat(M().games.filter(isSold).map(g => ({ id: 'g:' + g.id, date: g.soldDate, dir: 'in', stream: SHELF, amount: g.sold, note: g.title, tag: g.tag, createdAt: g.soldAt || 0 })));
}
// Tags: one optional tag per entry (entry.tag, or game.tag for a sale). Entries without one are untagged.
// The list is the tags in settings, then the ones you've made, in the order first used.
const tagOf = e => (typeof e.tag === 'string' ? e.tag.trim() : '');
const sameTag = (a, b) => a.toLowerCase() === b.toLowerCase();
function tagList() {
  const out = [], add = t => { t = typeof t === 'string' ? t.trim() : ''; if (t && !out.some(x => sameTag(x, t))) out.push(t); };
  CONFIG.entryTags.forEach(add); M().entries.forEach(e => add(e.tag)); M().games.forEach(g => add(g.tag));
  return out;
}
// A typed tag that matches one you have, whatever its capitals, becomes that one.
const cleanTag = t => { t = String(t || '').trim().slice(0, 24); return tagList().find(x => sameTag(x, t)) || t; };
// Your order decides; level and date only break ties for goals never moved.
// High, then Medium, then Low; your order inside a level; then the earliest date.
const sortedGoals = () => [...M().goals].sort((a, b) => LEVELS.indexOf(lvl(a)) - LEVELS.indexOf(lvl(b)) || (a.prio ?? 99) - (b.prio ?? 99) || (a.due || '9').localeCompare(b.due || '9'));

function moneyState() {
  const es = allEntries(), start = M().start;
  // balance = the amount last set by hand, plus everything logged after that moment
  const after = es.filter(e => !start || (e.createdAt || 0) > start.setAt);
  const bal = (start ? start.amount : 0) + sum(after.filter(isIn), e => e.amount) - sum(after.filter(e => e.dir === 'out'), e => e.amount);
  // In and Out in the top frame count every entry, so setting the balance by hand doesn't reset them.
  const tin = sum(es.filter(isIn), e => e.amount), tout = sum(es.filter(e => e.dir === 'out'), e => e.amount);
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
  theme: 'balance',
  render() {
    UI.bal = UI.bal || { dir: 'in', stream: '' };
    const st = moneyState();
    const es = st.es.length, streams = streamList().length, hst = moneyHistory(st);
    return [
      pageHead('Balance', CONFIG.currency),
      balanceHero(st),
      cardHero(st),
      CARD() && sec('b-card', 'Card activity', cardBlock, { right: CARD().entries.length ? CARD().entries.length + (CARD().entries.length === 1 ? ' entry' : ' entries') : '' }),
      sec('b-goals', 'Goals', () => goalsBlock(st), { fold: false }),
      sec('b-trend', 'Over time', () => trendBlock(st, hst), { open: true, right: hst ? 'by ' + (hst.monthly ? 'month' : 'week') : '' }),
      sec('b-tags', 'By tag', () => tagsBlock(st), { open: true }),
      sec('b-streams', 'Revenue streams', () => streamsBlock(st), { right: st.yearly ? '~' + money(Math.round(st.yearly / 12)) + '/mo' : streams ? streams + (streams === 1 ? ' stream' : ' streams') : '' }),
      sec('b-entries', 'Entries', () => entriesBlock(st), { right: es ? es + (es === 1 ? ' entry' : ' entries') : '' }),
      h('button', { class: 'sec', type: 'button', onclick: () => go('shelf') },
        h('span', { class: 'sl', text: 'Game shelf' }), h('span', { class: 'ln' }), h('span', { class: 'sr', text: 'sale ' + (M().shelfPaused ? 'paused' : 'on') }), h('span', { class: 'pm go', 'aria-hidden': 'true' })),
    ];
  },
};
/* ── Hero ─────────────────────────────────────────────────── */

// Colour of the cover line: red under 25% (or below zero), amber under 50%.
const coverClass = st => (st.spendable < 0 || (st.share != null && st.share < 25) ? 'low' : st.share != null && st.share < 50 ? 'tight' : 'ok');
function balanceHero(st) {
  return hud(null,
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Balance' }),
      h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => formSheet('adjust', 'Adjust balance', adjustForm) }, 'Adjust balance')),
    h('p', { class: 'big' }, countNum(st.bal, 'money')),
    st.share != null || st.spendable < 0 ? h('p', { class: 'cov ' + coverClass(st), text: st.spendable < 0 ? 'Below zero' : Math.min(st.share, 999) + '% of goals' }) : null,
    h('div', { class: 'pills' },
      h('span', null, 'In ', h('b', { style: 'color:var(--accent)', text: '+' + money(st.tin) })),
      h('span', null, 'Out ', h('b', { class: 'out', text: '−' + money(st.tout).replace('−', '') })),
      st.yearly > 0 && h('span', null, 'Expected ', h('b', { text: '+' + money(Math.round(st.yearly / 12)) + '/mo' }))),
    h('div', { class: 'savline' },
      h('button', { class: 'link acc', type: 'button', style: 'min-height:36px;padding:0', onclick: () => formSheet('savings', 'Savings', () => savingsPanel(moneyState())) }, 'Savings ' + money(st.savings)),
      h('span', { text: '·' }),
      h('span', { text: 'Spendable ' + money(st.spendable) })),
    h('div', { class: 'row-btns hlog' },
      h('button', { class: 'btn', type: 'button', onclick: () => openLog('in') }, '+ Money in'),
      h('button', { class: 'btn', type: 'button', onclick: () => openLog('out') }, '− Money out')));
}
// Log money opens in a sheet from the top frame, with In or Out already picked.
function openLog(dir) {
  Object.assign(UI.bal, { dir, stream: '', tag: '', newTag: false });
  formSheet('log', 'Log money', logMoneyForm);
}
function adjustForm() {
  const inp = field({ 'data-keep': 'b-set', type: 'number', inputmode: 'decimal', step: 'any', placeholder: 'What your account shows now ($)', 'aria-label': 'Current balance' });
  return h('div', { class: 'form' },
    h('p', { class: 'hint', text: 'Everything you log after this adds to it or takes from it.' }),
    inp,
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const v = amount(inp.value); if (!isFinite(v)) { inp.focus(); return; }
      const prev = M().start; M().start = { amount: v, setAt: Date.now() }; inp.value = ''; commit(); closeSheet();
      toast('Balance set to ' + money(v), () => { M().start = prev; commit(); });
    } }, 'Set balance'));
}
function savingsPanel(st) {
  const amt = field({ 'data-keep': 'b-sav', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: 'Amount ($)', 'aria-label': 'Amount to move' });
  const tgt = field({ 'data-keep': 'b-tgt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: 'Savings target ($)', 'aria-label': 'Savings target' });
  const move = dir => {
    const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
    if (dir === 'unsave' && v > st.savings) { toast('Savings only has ' + money(st.savings) + '.'); return; }
    M().entries.push({ id: uid(), date: todayCal(), dir, stream: '', amount: v, note: dir === 'save' ? 'To savings' : 'From savings', createdAt: Date.now() });
    amt.value = ''; commit(); closeSheet(); toast((dir === 'save' ? 'Moved ' : 'Took out ') + money(v));
  };
  const target = M().savTarget;
  return h('div', { class: 'form' },
    h('p', { class: 'big' }, money(st.savings)),
    target ? [h('div', { class: 'bar' }, h('i', { style: 'width:' + clamp(st.savings / target * 100, 0, 100) + '%' })),
      h('p', { class: 'small', text: st.savings >= target ? 'Target of ' + money(target) + ' reached' : money(st.savings) + ' of ' + money(target) + ' target' })] : null,
    amt,
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => move('save') }, 'Put in savings'),
      h('button', { class: 'btn', type: 'button', onclick: () => move('unsave') }, 'Take out')),
    h('div', { class: 'frow' }, tgt, h('button', { class: 'btn fixed', type: 'button', onclick: () => {
      const v = amount(tgt.value); M().savTarget = v > 0 ? v : null; tgt.value = ''; commit();
    } }, 'Set target')));
}
/* ── Goals: the spendable balance fills goal 1 first, then the next ── */
// Goals fill from Spendable only, top goal first.
function goalsBlock(st) {
  const gs = sortedGoals(); let rem = Math.max(st.spendable, 0);
  const rows = gs.map(g => { const target = tax(g), funded = Math.min(rem, target); rem -= funded; return { g, target, funded }; });
  const total = sum(rows, r => r.target), toGo = sum(rows, r => r.target - r.funded);
  const cards = rows.map(({ g, target, funded }) => {
    const done = target > 0 && funded >= target;
    const meta = [g.cat, g.due && 'by ' + fmtDate(g.due)].filter(Boolean).join(' · ');
    return h('div', { class: 'goal tap', role: 'button', tabindex: '0', 'aria-label': 'Edit ' + g.name, onclick: () => formSheet('goal', 'Edit goal', () => goalForm(g)) },
      h('div', { class: 'gt' }, h('span', { class: 'gn', text: g.name }),
        h('span', { class: 'gf' }, done ? h('span', { style: 'color:var(--accent)', text: '✓ Covered' }) : [h('b', { text: money(funded) }), ' of ' + money(target)])),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (target > 0 ? (funded / target) * 100 : 0) + '%' })),
      h('div', { class: 'gm' },
        h('span', { class: 'lvl', title: lvl(g) + ' priority', 'aria-label': lvl(g) + ' priority' }, [0, 1, 2].map(n => h('i', { class: n < 3 - LEVELS.indexOf(lvl(g)) ? 'on' : null }))),
        meta && h('span', { text: meta })));
  });
  return h('div', { class: 'blk' },
    rows.length > 0 && [
      h('div', { class: 'segbar', role: 'img', 'aria-label': money(total - toGo) + ' of ' + money(total) + ' covered' },
        rows.map(r => h('span', { style: 'flex:' + Math.max(r.target, 1) }, h('i', { style: 'width:' + (r.target > 0 ? (r.funded / r.target) * 100 : 0) + '%' })))),
      toGo > 0 && h('p', { class: 'small', text: money(toGo) + ' to go' })],
    rows.length ? h('div', { class: 'card' }, cards) : empty('No goals yet.'),
    h('button', { class: 'btn wide', type: 'button', onclick: () => formSheet('goal', 'Add a goal', () => goalForm(null)) }, '+ Add a goal'));
}
function goalForm(g) {
  const key = g ? 'ge-' : 'g-';
  const cats = [...new Set([...CONFIG.goalCategories, ...M().goals.map(x => x.cat).filter(Boolean)])];
  const name = field({ 'data-keep': key + 'name', placeholder: 'What for', value: g ? g.name : '', maxlength: 60, 'aria-label': 'Goal' });
  const price = field({ 'data-keep': key + 'price', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: '$', value: g ? g.target : '', 'aria-label': 'Price before tax' });
  const taxed = h('input', { type: 'checkbox', 'data-keep': key + 'tax', checked: g ? g.taxed !== false : true });
  const level = selectField({ 'data-keep': key + 'lvl', 'aria-label': 'Priority' }, LEVELS, g ? lvl(g) : 'Medium');
  const cat = selectField({ 'data-keep': key + 'cat', 'aria-label': 'Category' }, [{ v: '', l: 'No category' }].concat(cats, [{ v: '__new', l: 'Custom…' }]), g ? g.cat || '' : '');
  const custom = field({ 'data-keep': key + 'custom', placeholder: 'Category name', maxlength: 24 });
  // follow what the dropdown shows, including after a redraw restores it
  custom.hidden = true;
  queueMicrotask(() => { custom.hidden = cat.value !== '__new'; });
  cat.addEventListener('change', () => { custom.hidden = cat.value !== '__new'; if (!custom.hidden) custom.focus(); });
  const due = field({ 'data-keep': key + 'due', type: 'date', value: g ? g.due || '' : '', 'aria-label': 'By when (optional)' });
  if (!(g && g.due)) due.placeholder = 'optional';
  const saveIt = () => {
    const v = amount(price.value);
    if (!name.value.trim()) { name.focus(); return; }
    if (!(v >= 0)) { price.focus(); return; }
    const data = { name: name.value.trim(), target: v, taxed: taxed.checked, level: level.value, cat: cat.value === '__new' ? custom.value.trim() : cat.value, due: due.value || '' };
    if (g) Object.assign(g, data); else M().goals.push(Object.assign({ id: uid(), prio: M().goals.length }, data));
    [name, price, custom, due].forEach(x => { x.value = ''; x.dataset.fresh = '1'; });
    commit(); closeSheet();
  };
  return h('div', { class: 'form' },
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Goal' }), name),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Price' }), price, h('label', { class: 'check fixed' }, taxed, '+ ' + CONFIG.salesTax + '% tax')),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Priority' }), level),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Category' }), cat), custom,
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'By when' }), due),
    g && h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Order' }),
      h('button', { class: 'mini', type: 'button', onclick: () => moveGoal(g, -1) }, '\u2191 Up'),
      h('button', { class: 'mini', type: 'button', onclick: () => moveGoal(g, 1) }, '\u2193 Down')),
    h('button', { class: 'btn primary wide', type: 'button', onclick: saveIt }, g ? 'Save' : 'Add goal'),
    g && h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
      const all = M().goals, n = all.indexOf(g); if (n < 0) return;
      all.splice(n, 1); commit(); closeSheet();
      toast('Deleted.', () => { all.splice(n, 0, g); commit(); });
    } }, 'Delete'));
}
// Move a goal up or down among the goals of the same priority.
function moveGoal(g, d) {
  const same = sortedGoals().filter(x => lvl(x) === lvl(g)), j = same.indexOf(g), k = j + d;
  if (k < 0 || k >= same.length) { toast(d < 0 ? 'Already first in its priority.' : 'Already last in its priority.'); return; }
  [same[j], same[k]] = [same[k], same[j]]; same.forEach((x, n) => { x.prio = n; }); commit();
}

/* ── Over time: spendable against all goals, then money in and out ── */
// Reads the entries only; nothing new is saved.
// An entry's calendar day. A date ahead of today counts as today.
function entryDay(e) {
  const t = todayCal(), k = /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : keyOf(new Date(e.createdAt || Date.now()));
  return k > t ? t : k;
}
const entryAmt = e => Number(e.amount) || 0;
// What an entry does to Spendable: money in and money taken out of savings add to it.
const spendDelta = e => (e.dir === 'out' || e.dir === 'save' ? -entryAmt(e) : entryAmt(e));
const cents = x => Math.round(x * 100) / 100;
const weekStart = k => addDays(k, -((fromKey(k).getDay() + 6) % 7));   // Monday
function addMonths(k, n) { const d = fromKey(k.slice(0, 8) + '01'); d.setMonth(d.getMonth() + n); return keyOf(d); }
const shortMD = k => fromKey(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const monthName = (k, len) => fromKey(k).toLocaleDateString('en-US', { month: len || 'short' });

// Weeks (at least 3, from the first week with anything in it), or months once there's more than 16 weeks to show (the last 12 at most).
// Spendable at the end of each day is worked back from today's figure through the entries,
// so a hand adjustment of the balance shows as money that was already there.
function moneyHistory(st) {
  const t = todayCal(), byDay = {};
  st.es.forEach(e => { const k = entryDay(e); (byDay[k] = byDay[k] || []).push(e); });
  const firsts = Object.keys(byDay);
  if (st.start) firsts.push(keyOf(new Date(st.start.setAt)));
  const cardFrom = cardFirstDay(); if (cardFrom) firsts.push(cardFrom > t ? t : cardFrom);
  if (!firsts.length) return null;
  const first = firsts.sort()[0];
  const monthly = (fromKey(t) - fromKey(first)) / 864e5 > 16 * 7;
  const buckets = [];
  if (monthly) {
    const oldest = addMonths(t, -11), from = first.slice(0, 8) + '01' > oldest ? first.slice(0, 8) + '01' : oldest;
    for (let k = from; k <= t; k = addMonths(k, 1)) buckets.push({ from: k, to: addMonths(k, 1) });
  } else {
    const last = weekStart(t), min = addDays(last, -14), w = weekStart(first);
    for (let k = w < min ? w : min; k <= t; k = addDays(k, 7)) buckets.push({ from: k, to: addDays(k, 7) });
  }
  const from = buckets[0].from, lineFrom = first > from ? first : from;
  const endOf = {};
  for (let k = t, v = st.spendable; k >= lineFrom; k = addDays(k, -1)) {
    endOf[k] = cents(v);
    (byDay[k] || []).forEach(e => { v -= spendDelta(e); });
  }
  // What you owed on the card at the end of each day, when there's a card with anything on it.
  let owedOf = CARD() ? cardOwedByDay(lineFrom) : null;
  if (owedOf && !Object.values(owedOf).some(v => v !== 0)) owedOf = null;
  buckets.forEach(b => {
    const es = st.es.filter(e => { const k = entryDay(e); return k >= b.from && k < b.to; });
    const lastDay = addDays(b.to, -1) < t ? addDays(b.to, -1) : t;
    Object.assign(b, { tin: cents(sum(es.filter(isIn), entryAmt)), tout: cents(sum(es.filter(e => e.dir === 'out'), entryAmt)), lastDay, end: lastDay in endOf ? endOf[lastDay] : null, owed: owedOf && lastDay in owedOf ? owedOf[lastDay] : null, now: b.from <= t && t < b.to });
  });
  return { buckets, monthly, from, lineFrom, endOf, owedOf, t };
}

// A clean axis: the smallest step of 1, 2, 2.5 or 5 times a power of ten that covers lo to hi in at most n steps.
function niceScale(lo, hi, n) {
  const p = 10 ** Math.floor(Math.log10(Math.max(hi - lo, 40) / n));
  const s = [1, 2, 2.5, 5, 10, 20].map(m => m * p).find(x => Math.ceil(hi / x) - Math.floor(lo / x) <= n);
  return { s, top: Math.ceil(hi / s) * s, bot: Math.floor(lo / s) * s };
}
// A column with a 4px rounded end, square where it meets the zero line.
function colPath(x, w, y0, y1) {
  const up = y1 < y0, r = Math.min(4, w / 2, Math.abs(y0 - y1));
  return up ? `M${x} ${y0}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + w - r}Q${x + w} ${y1} ${x + w} ${y1 + r}V${y0}Z`
            : `M${x} ${y0}V${y1 - r}Q${x} ${y1} ${x + r} ${y1}H${x + w - r}Q${x + w} ${y1} ${x + w} ${y1 - r}V${y0}Z`;
}

function trendBlock(st, hst) {
  if (!hst) return empty('Log money or set your balance, and your history shows here.');
  const { buckets, monthly, from, lineFrom, endOf, owedOf, t } = hst;
  const goals = cents(sum(M().goals, tax));
  const picked = buckets.find(b => b.from === UI.pick.money) || null;
  const cur = picked || buckets[buckets.length - 1];

  // Spendable panel: one axis from the lowest value (or zero) to the highest, with all goals on it.
  const vals = Object.values(endOf).concat(goals > 0 ? [goals] : [], owedOf ? Object.values(owedOf) : [], 0);
  const A = niceScale(Math.min(...vals), Math.max(...vals, 1), 5), topA = A.top, botA = A.bot;
  const ticksA = []; for (let v = botA; v <= topA + 1e-9; v += A.s) ticksA.push(v);
  // Money in and out panel: in above the zero line, out below it, on one scale.
  const inMax = Math.max(0, ...buckets.map(b => b.tin)), outMax = Math.max(0, ...buckets.map(b => b.tout));
  // With nothing in or out in these weeks, that panel is left out.
  const flows = inMax + outMax > 0, B = niceScale(-outMax, inMax, 6), topB = B.top, botB = -B.bot;
  const ticksB = flows ? [topB, 0, -botB].filter((v, i, a) => a.indexOf(v) === i) : [];

  const labA = v => money(v), labB = v => (v < 0 ? '−' : '') + money(Math.abs(v));
  const L = 8 + 7 * Math.max(...ticksA.map(v => labA(v).length), ...ticksB.map(v => labB(v).length));
  const W = Math.min(560, window.innerWidth) - 32, PW = W - L;
  // Two charts on one time scale: spendable (HA tall), then in and out with the period labels (HB tall).
  const HA = 134, yA = v => 128 - ((v - botA) / (topA - botA)) * 118;
  const B0 = 8, B1 = flows ? 96 : 0, HB = B1 + 22, yB = v => B0 + ((topB - v) / (topB + botB)) * (B1 - B0);
  const nDays = Math.round((fromKey(buckets[buckets.length - 1].to) - fromKey(from)) / 864e5);
  const xd = k => L + (Math.round((fromKey(k) - fromKey(from)) / 864e5) / nDays) * PW;   // left edge of day k
  const xEnd = k => xd(addDays(k, 1));
  const grid = (ys, lab, y) => ys.map(v => [
    sv('line', { x1: L, x2: W, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--line2)' : 'var(--line)', 'stroke-width': 1 }),
    sv('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', text: lab(v) })]);
  // The picked period shows as a soft band in both; tapping a period picks it, tapping it again goes back to the latest.
  const band = hgt => picked && sv('rect', { x: xd(picked.from), y: 0, width: xd(picked.to) - xd(picked.from), height: hgt, fill: 'var(--accent-soft)' });
  const taps = hgt => buckets.map(b => sv('rect', { x: xd(b.from), y: 0, width: xd(b.to) - xd(b.from), height: hgt, fill: 'transparent', style: 'cursor:pointer',
    onclick: () => { UI.pick.money = picked === b ? null : b.from; render(); } }));

  // Spendable: a step line through each day's end, a soft wash down to zero, and all goals as a dashed line.
  let d = 'M' + xd(lineFrom) + ' ' + yA(endOf[lineFrom]);
  for (let k = lineFrom; k <= t; k = addDays(k, 1)) d += 'V' + yA(endOf[k]) + 'H' + xEnd(k);
  // What you owe on the card: a second step line in light grey, no wash. Amber is only for money out.
  let dOwed = null;
  if (owedOf) { dOwed = 'M' + xd(lineFrom) + ' ' + yA(owedOf[lineFrom]); for (let k = lineFrom; k <= t; k = addDays(k, 1)) dOwed += 'V' + yA(owedOf[k]) + 'H' + xEnd(k); }
  const gA = [band(HA), grid(ticksA, labA, yA),
    goals > 0 && sv('line', { x1: L, x2: W, y1: yA(goals), y2: yA(goals), stroke: 'var(--fg2)', 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: 0.7 }),
    sv('path', { class: 'wash', d: d + 'V' + yA(0) + 'H' + xd(lineFrom) + 'Z', fill: 'var(--accent)', opacity: 0.1 }),
    sv('path', { class: 'draw', pathLength: 1, d, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    dOwed && sv('path', { class: 'draw owed', pathLength: 1, d: dOwed, fill: 'none', stroke: 'var(--fg2)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    dOwed && cur.owed != null && sv('circle', { cx: xEnd(cur.lastDay), cy: yA(cur.owed), r: 4.5, fill: 'var(--fg2)', stroke: 'var(--bg)', 'stroke-width': 2 }),
    cur.end != null && sv('circle', { cx: xEnd(cur.lastDay), cy: yA(cur.end), r: 4.5, fill: 'var(--accent)', stroke: 'var(--bg)', 'stroke-width': 2 }),
    taps(HA)];
  // In and out: a column up for money in and one down for money out in each period, then the period labels,
  // spaced so they never touch (the latest is always labelled).
  const every = Math.ceil(buckets.length * (monthly ? 32 : 44) / PW);
  const gB = [band(B1), grid(ticksB, labB, yB),
    flows && buckets.map((b, i) => {
      const x0 = xd(b.from), x1 = xd(b.to), w = Math.min(22, (x1 - x0) * 0.56), x = (x0 + x1 - w) / 2, dim = picked && picked !== b ? 0.45 : 1;
      return [b.tin > 0 && sv('path', { class: 'cb', style: '--i:' + i, d: colPath(x, w, yB(0) - 1, Math.min(yB(b.tin), yB(0) - 3)), fill: 'var(--accent)', opacity: dim }),
        b.tout > 0 && sv('path', { class: 'cb down', style: '--i:' + i, d: colPath(x, w, yB(0) + 1, Math.max(yB(-b.tout), yB(0) + 3)), fill: 'var(--out)', opacity: dim })];
    }),
    buckets.map((b, i) => {
      if ((buckets.length - 1 - i) % every) return null;
      const cx = (xd(b.from) + xd(b.to)) / 2, end = cx + (monthly ? 14 : 22) > W;
      return sv('text', { x: end ? W : cx, y: HB - 4, 'text-anchor': end ? 'end' : 'middle', style: b === picked ? 'fill:var(--fg)' : null, text: monthly ? monthName(b.from) : shortMD(b.from) });
    }),
    taps(HB)];

  const what = monthly ? 'month' : 'week';
  const head = cur.now ? 'This ' + what : monthly ? monthName(cur.from, 'long') + (cur.from.slice(0, 4) !== t.slice(0, 4) ? ' ' + cur.from.slice(0, 4) : '') : 'Week of ' + shortMD(cur.from);
  // A label and its number never split across lines.
  const pair = (label, value) => h('span', { style: 'white-space:nowrap' }, label + ' ', h('b', { text: value }));
  const chart = (g, hgt, label) => sv('svg', { class: 'chart', viewBox: `0 0 ${W} ${hgt}`, width: W, height: hgt, role: 'img', 'aria-label': label }, g);
  return h('div', { class: 'blk', style: 'gap:8px' },
    h('div', { class: 'legend' },
      h('span', null, h('i', { class: 'lk' }), 'Spendable'),
      owedOf && h('span', null, h('i', { class: 'lk', style: 'background:var(--fg2)' }), 'Owed on card'),
      goals > 0 && h('span', null, h('i', { class: 'lk dash' }), 'All goals ' + money(goals))),
    chart(gA, HA, 'Spendable each day since ' + shortMD(lineFrom) + (owedOf ? ', and what you owed on the card' : '') + (goals > 0 ? ', against all goals of ' + money(goals) : '') + '.'),
    flows && h('div', { class: 'legend', style: 'margin-top:6px' },
      h('span', null, h('i', { style: 'background:var(--accent)' }), 'In'),
      h('span', null, h('i', { style: 'background:var(--out)' }), 'Out')),
    chart(gB, HB, flows ? 'Money in and out by ' + what + '.' : 'Periods shown: ' + buckets.length + ' ' + what + 's.'),
    h('div', { class: 'tread' },
      h('span', { class: 'k', text: head }),
      h('p', { class: 'readout' },
        pair('In', (cur.tin ? '+' : '') + money(cur.tin)), ' · ',
        pair('Out', (cur.tout ? '−' : '') + money(cur.tout)),
        cur.end != null && [' · ', pair('Spendable', money(cur.end))]),
      cur.owed != null && h('p', { class: 'readout' }, pair('Owed on card', money(cur.owed)))),
    null);
}

/* ── By tag: where money went, or came from, in a period ─────── */
// Ranked bars, largest first, one colour: amber for spent, green for earned. Untagged comes last.
function tagsBlock(st) {
  const B = UI.bal; B.tagDir = B.tagDir || 'out'; B.tagSpan = B.tagSpan || '30';
  const out = B.tagDir === 'out', from = B.tagSpan === 'all' ? '' : addDays(todayCal(), B.tagSpan === '365' ? -364 : -29);
  const es = st.es.filter(e => (out ? e.dir === 'out' : isIn(e)) && entryDay(e) >= from);
  const list = tagList(), by = {};
  es.forEach(e => { const t0 = tagOf(e), t = t0 && (list.find(x => sameTag(x, t0)) || t0); by[t] = (by[t] || 0) + entryAmt(e); });
  const total = cents(sum(es, entryAmt));
  const rows = Object.keys(by).map(t => ({ t, v: cents(by[t]) })).sort((a, b) => (a.t === '') - (b.t === '') || b.v - a.v || a.t.localeCompare(b.t));
  const pct = v => { const p = v / total * 100; return p < 1 ? 'under 1%' : Math.round(p) + '%'; };
  const span = B.tagSpan === 'all' ? 'in all' : B.tagSpan === '365' ? 'in the last 12 months' : 'in the last 30 days';
  return h('div', { class: 'blk', style: 'gap:10px' },
    seg([{ v: 'out', l: 'Spent' }, { v: 'in', l: 'Earned' }], B.tagDir, v => { B.tagDir = v; render(); }, 'sm'),
    seg([{ v: '30', l: '30 days' }, { v: '365', l: '12 months' }, { v: 'all', l: 'All' }], B.tagSpan, v => { B.tagSpan = v; render(); }, 'sm'),
    !es.length ? empty(out ? 'Nothing spent ' + span + '.' : 'Nothing earned ' + span + '.')
      : rows.length === 1 && rows[0].t === '' ? empty('No tags yet. Tap an entry to give it one, or pick one when you log money.')
      : [h('p', { class: 'tagtot' }, h('b', { text: money(total) }), out ? ' spent' : ' earned'),
        h('div', { class: 'card' }, rows.map(r => h('div', { class: 'goal' },
          h('div', { class: 'gt' }, h('span', { class: 'gn', style: r.t ? null : 'color:var(--muted);font-weight:500', text: r.t || 'No tag' }),
            h('span', { class: 'gf' }, h('b', { text: money(r.v) }), ' · ' + pct(r.v))),
          h('div', { class: 'bar', role: 'img', 'aria-label': (r.t || 'No tag') + ': ' + pct(r.v) }, h('i', { style: 'width:' + (r.v / total * 100).toFixed(1) + '%' + (out ? ';background:var(--out)' : '') + (r.t ? '' : ';opacity:.5') })))))]);
}

/* ── Log money ────────────────────────────────────────────── */
function logMoneyForm() {
  const B = UI.bal, names = streamList().filter(x => !x.auto).map(x => x.name);
  const amt = field({ 'data-keep': 'm-amt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: '$', 'aria-label': 'Amount' });
  const stream = selectField({ 'data-keep': 'm-stream', 'aria-label': 'Stream' },
    [{ v: '', l: 'No stream' }].concat(names, [{ v: '__new', l: 'New stream…' }]), B.stream);
  const newName = field({ 'data-keep': 'm-newstream', placeholder: 'New stream name', maxlength: 40 });
  newName.hidden = B.stream !== '__new';
  stream.addEventListener('change', () => { B.stream = stream.value; newName.hidden = stream.value !== '__new'; if (!newName.hidden) newName.focus(); });
  const note = field({ 'data-keep': 'm-note', placeholder: B.dir === 'in' ? 'optional' : 'What for? (optional)', maxlength: 80, 'aria-label': 'Note' });
  const date = field({ 'data-keep': 'm-date', type: 'date', value: todayCal(), 'aria-label': 'Date' });
  const tags = tagPicker(B, 'm-', refresh);
  return h('div', { class: 'form' },
    seg([{ v: 'in', l: 'In' }, { v: 'out', l: 'Out' }], B.dir, v => { B.dir = v; refresh(); }),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Amount' }), amt),
    B.dir === 'in' && [h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Stream' }), stream), newName], tags.el,
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Note' }), note),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Date' }), date),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
      // only money in belongs to a stream
      const isNew = B.dir === 'in' && stream.value === '__new';
      const s = B.dir !== 'in' ? '' : isNew ? newName.value.trim() : stream.value;
      if (isNew && s && !M().streams.some(x => x.name === s)) M().streams.push({ id: uid(), name: s, expected: null, note: '' });
      const e = { id: uid(), date: date.value || todayCal(), dir: B.dir, stream: s || '', amount: v, note: note.value.trim(), createdAt: Date.now() };
      const tag = tags.read(); if (tag) e.tag = tag;
      M().entries.push(e);
      amt.value = note.value = newName.value = ''; B.stream = ''; B.tag = ''; B.newTag = false; tags.clear();
      closeSheet(); celebrateMoney(e);
    } }, 'Add'));
}
// Tag chips: one tap picks a tag, a second tap clears it. New tag… opens a box for a name.
// st holds what's picked (st.tag, st.newTag); redraw is render or renderSheet.
function tagPicker(st, key, redraw) {
  const box = field({ 'data-keep': key + 'newtag', placeholder: 'New tag name', maxlength: 24, 'aria-label': 'New tag name' });
  box.hidden = !st.newTag;
  const on = t => !st.newTag && st.tag && sameTag(st.tag, t);
  return {
    el: h('div', { class: 'form', style: 'gap:8px' },
      h('span', { class: 'lbl', text: 'Tag (optional)' }),
      h('div', { class: 'chips tagchips' },
        tagList().map(t => chip(t, e => { pop(e.currentTarget); st.tag = on(t) ? '' : t; st.newTag = false; redraw(); }, { cls: on(t) ? 'on' : null, aria: on(t) ? t + ', picked. Tap to clear' : 'Tag ' + t })),
        chip('New tag…', () => { st.newTag = !st.newTag; st.tag = ''; redraw(); if (st.newTag) setTimeout(() => { const b = document.querySelector('[data-keep="' + key + 'newtag"]'); if (b) b.focus(); }, 0); }, { cls: 'edit' + (st.newTag ? ' on' : '') })),
      box),
    read: () => (st.newTag ? cleanTag(box.value) : st.tag || ''),
    clear: () => { box.value = ''; box.dataset.fresh = '1'; },
  };
}

function celebrateMoney(e) {
  commit(); buzz(15); if (e.dir === 'in') SOUND.tick();
  toast((e.dir === 'in' ? '+' : '−') + money(e.amount).replace('−', '') + (e.stream ? ' · ' + e.stream : ''), () => { M().entries = M().entries.filter(x => x !== e); commit(); });
}

/* ── Streams and entries ──────────────────────────────────── */
function streamsBlock(st) {
  const list = streamList(), allIn = sum(st.es.filter(isIn), e => e.amount);
  const rows = list.map(s => {
    const es = st.es.filter(e => isIn(e) && e.stream === s.name), total = sum(es, e => e.amount), ex = s.expected && s.expected.amount > 0 ? s.expected : null;
    // This stream's share of all money in, as a bar and a percentage.
    const share = allIn > 0 && total > 0 ? total / allIn * 100 : 0, pct = share < 1 ? 'under 1%' : Math.round(share) + '%';
    const under = es.length ? es.length + (es.length === 1 ? ' entry' : ' entries') + (share ? ' · ' + pct + ' of money in' : '') : ex ? money(ex.amount) + ' a ' + (ex.per || 'month') : 'Nothing yet';
    // Tap a stream to rename it or change what you expect from it; the Game shelf opens the shelf.
    return h('div', { class: 'goal tap', role: 'button', tabindex: '0', 'aria-label': (s.auto ? 'Open ' : 'Edit ') + s.name, onclick: () => (s.auto ? go('shelf') : editStream(s)) },
      h('div', { class: 'gt' }, h('span', { class: 'gn' }, s.name, ex && !es.length && h('span', { class: 'tag', style: 'margin-left:8px', text: 'expected' })), h('span', { class: 'gf', text: '+' + money(total) })),
      share > 0 && h('div', { class: 'bar', role: 'img', 'aria-label': pct + ' of money in' }, h('i', { style: 'width:' + share.toFixed(1) + '%' })),
      h('div', { class: 'gm' }, h('span', { text: under }), ex && ex.when && h('span', { text: ex.when }), s.note && h('span', { text: s.note })));
  });
  return h('div', { class: 'blk' },
    rows.length ? h('div', { class: 'card' }, rows) : empty('No streams yet.'),
    h('button', { class: 'btn wide', type: 'button', onclick: () => editStream(null) }, '+ Add a stream'));
}
// Add a stream, or change one: its name (its entries follow the new name), what you expect and when.
function editStream(s) {
  formSheet('stream', s ? 'Edit stream' : 'Add a stream', () => {
    const ex = s && s.expected;
    const name = field({ 'data-keep': 's-name', value: s ? s.name : '', placeholder: 'e.g. Pension, Shifts', maxlength: 40, 'aria-label': 'Stream name' });
    const exp = field({ 'data-keep': 's-exp', type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: ex ? ex.amount : '', placeholder: 'optional', 'aria-label': 'Expected amount' });
    const per = selectField({ 'data-keep': 's-per', 'aria-label': 'How often' }, ['week', 'month', 'quarter', 'year'].map(p => ({ v: p, l: 'a ' + p })), (ex && ex.per) || 'month');
    const next = field({ 'data-keep': 's-next', type: 'date', value: (ex && ex.next) || '', 'aria-label': 'Next pay date (optional)' });
    const when = field({ 'data-keep': 's-when', value: (ex && ex.when) || '', placeholder: 'e.g. around the 20th', maxlength: 60, 'aria-label': 'When' });
    return h('div', { class: 'form' },
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Name' }), name),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Expected $' }), exp, per),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Next pay' }), next),
      h('p', { class: 'small', text: 'With an amount and a date, pay due before your credit card bill counts toward Safe to spend.' }),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'When' }), when),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const n = name.value.trim(); if (!n) { name.focus(); return; }
        if (n === SHELF || M().streams.some(x => x !== s && x.name === n)) { toast('There’s already a stream with that name.'); return; }
        const v = amount(exp.value), expected = v > 0 ? { amount: v, per: per.value, when: when.value.trim(), next: next.value || '' } : null;
        if (!s) { M().streams.push({ id: uid(), name: n, expected, note: '' }); commit(); closeSheet(); toast('Stream added.'); return; }
        const was = { name: s.name, expected: s.expected }, moved = M().entries.filter(e => e.stream === s.name);
        moved.forEach(e => { e.stream = n; });
        Object.assign(s, { name: n, expected });
        commit(); closeSheet();
        toast('Saved.', () => { moved.forEach(e => { e.stream = was.name; }); Object.assign(s, was); commit(); });
      } }, s ? 'Save' : 'Add stream'),
      s && h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const all = M().streams, i = all.indexOf(s); if (i < 0) return;
        all.splice(i, 1); commit(); closeSheet();
        toast('Deleted. Its entries stay.', () => { all.splice(i, 0, s); commit(); });
      } }, 'Delete'));
  });
}
// Edit an entry: amount, date, in or out, stream, tag and note. A game sale changes the game;
// a savings move keeps its direction. Save and Delete both have Undo.
function editEntry(e) {
  UI.ent = { dir: e.dir, tag: tagOf(e), newTag: false, stream: e.stream || '' };
  formSheet('entry', 'Edit entry', () => entryForm(e));
}
function entryForm(e) {
  const U = UI.ent, sale = e.id.startsWith('g:'), move = e.dir === 'save' || e.dir === 'unsave', paid = !!e.card;
  const game = sale ? M().games.find(g => g.id === e.id.slice(2)) : null;
  const amt = field({ 'data-keep': 'e-amt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: e.amount, placeholder: '$', 'aria-label': 'Amount' });
  const date = field({ 'data-keep': 'e-date', type: 'date', value: e.date || todayCal(), 'aria-label': 'Date' });
  const note = field({ 'data-keep': 'e-note', value: e.note || '', placeholder: U.dir === 'in' ? 'optional' : 'What for? (optional)', maxlength: 80, 'aria-label': 'Note' });
  const names = streamList().filter(x => !x.auto).map(x => x.name);
  if (U.stream && U.stream !== '__new' && !names.includes(U.stream)) names.push(U.stream);
  const stream = selectField({ 'data-keep': 'e-stream', 'aria-label': 'Stream' }, [{ v: '', l: 'No stream' }].concat(names, [{ v: '__new', l: 'New stream…' }]), U.stream);
  const newName = field({ 'data-keep': 'e-newstream', placeholder: 'New stream name', maxlength: 40 });
  newName.hidden = U.stream !== '__new';
  stream.addEventListener('change', () => { U.stream = stream.value; newName.hidden = stream.value !== '__new'; if (!newName.hidden) newName.focus(); });
  const tags = tagPicker(U, 'e-', renderSheet);
  const save = () => {
    const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
    const tag = tags.read(), day = date.value || e.date || todayCal();
    if (sale) {
      if (!game) return;
      const was = { sold: game.sold, soldDate: game.soldDate, tag: game.tag };
      Object.assign(game, { sold: v, soldDate: day }); if (tag) game.tag = tag; else delete game.tag;
      commit(); closeSheet(); toast('Sale saved.', () => { Object.assign(game, was); if (was.tag === undefined) delete game.tag; commit(); });
      return;
    }
    const was = Object.assign({}, e);
    const isNew = U.dir === 'in' && stream.value === '__new', name = isNew ? newName.value.trim() : stream.value;
    if (isNew && !name) { newName.focus(); return; }
    Object.assign(e, { amount: v, date: day, note: note.value.trim() });
    if (!move && !paid) {
      e.dir = U.dir; e.stream = U.dir === 'in' ? name : '';
      if (tag) e.tag = tag; else delete e.tag;
    }
    if (moneyState().savings < 0) { Object.keys(e).forEach(k => delete e[k]); Object.assign(e, was); toast('That would take savings below zero.'); return; }
    if (isNew && name && !M().streams.some(x => x.name === name)) M().streams.push({ id: uid(), name, expected: null, note: '' });
    const unlink = paid ? cardLinkFromBalance(e) : null;
    commit(); closeSheet();
    toast('Entry saved.', () => { Object.keys(e).forEach(k => delete e[k]); Object.assign(e, was); if (unlink) unlink(); commit(); });
  };
  return h('div', { class: 'form' },
    !sale && !move && !paid && seg([{ v: 'in', l: 'In' }, { v: 'out', l: 'Out' }], U.dir, v => { U.dir = v; renderSheet(); }),
    move && h('p', { class: 'small', text: e.dir === 'save' ? 'Moved to savings' : 'Taken out of savings' }),
    paid && h('p', { class: 'small', text: 'Paid to your credit card. A change here changes it there too.' }),
    sale && h('p', { class: 'small', text: 'Sold on the Game shelf: ' + (game ? game.title : '') }),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Amount' }), amt),
    !sale && !move && U.dir === 'in' && [h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Stream' }), stream), newName],
    !move && tags.el,
    !sale && h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Note' }), note),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Date' }), date),
    h('button', { class: 'btn primary wide', type: 'button', onclick: save }, 'Save'),
    h('button', { class: 'btn ghost wide', type: 'button', onclick: () => { closeSheet(); removeEntry(e); } }, sale ? 'Undo the sale' : 'Delete'));
}
function removeEntry(e) {
  if (e.id.startsWith('g:')) {
    const g = M().games.find(x => x.id === e.id.slice(2)); if (g) { const was = { sold: g.sold, soldAt: g.soldAt, soldDate: g.soldDate }; Object.assign(g, { sold: null, soldAt: null, soldDate: null }); commit(); toast('Sale removed.', () => { Object.assign(g, was); commit(); }); }
    return;
  }
  const all = M().entries, n = all.indexOf(e); if (n < 0) return;
  all.splice(n, 1);
  const unlink = e.card ? cardLinkFromBalance(e, true) : null;
  commit();
  toast(unlink ? 'Deleted, from the card too.' : 'Deleted.', () => { all.splice(n, 0, e); if (unlink) unlink(); commit(); });
}

// Newest first, 60 at a time. Tap an entry to change it or delete it.
function entriesBlock(st) {
  const all = st.es.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  if (!all.length) return empty('No entries yet.');
  const n = UI.bal.shown || 60, list = all.slice(0, n);
  return h('div', { class: 'blk' },
    h('div', { class: 'card list-card' }, h('div', { class: 'list' }, list.map(e => {
      const sign = e.dir === 'out' ? '−' : e.dir === 'in' ? '+' : '';
      const label = e.dir === 'save' ? 'To savings' : e.dir === 'unsave' ? 'From savings' : [e.stream, e.note].filter(Boolean).join(' · ') || (e.dir === 'in' ? 'Money in' : 'Money out');
      const tg = tagOf(e);
      return h('div', { class: 'tl tap', role: 'button', tabindex: '0', 'aria-label': 'Edit ' + label, onclick: () => editEntry(e) },
        h('span', { class: 't', text: e.date ? fmtDate(e.date) : '' }),
        h('span', { class: 'w eb' }, h('span', { text: label }), tg && h('span', { class: 'tag', text: tg })),
        h('span', { class: 'd' + (e.dir === 'out' ? ' out' : ''), style: e.dir === 'in' ? 'color:var(--accent)' : null, text: sign + money(e.amount).replace('−', '') }));
    }))),
    all.length > n && h('button', { class: 'btn wide', type: 'button', onclick: () => { UI.bal.shown = n + 60; render(); } }, 'Show ' + Math.min(60, all.length - n) + ' more'));
}

/* ── Game shelf ───────────────────────────────────────────── */
PAGES.shelf = {
  theme: 'balance',
  render() {
    UI.shelf = UI.shelf || { filter: 'all', sort: 'title', plat: CONFIG.gamePlatforms[0] || '', plan: 'Sell' };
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
          h('span', { class: 'small', text: nOf(rows.length, 'game') + ' · $' + sum(rows, g => g.val || 0) }))),
      h('div', { class: 'chips' }, ['all', 'Sell', 'Keep', 'Sold'].concat(plats.filter(p => games.some(g => g.plat === p))).map(f =>
        chip(f === 'all' ? 'All' : f, () => { F.filter = f; render(); }, { cls: F.filter === f ? 'on' : null }))),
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
  return [
    h('tr', null,
      h('td', null, h('button', { type: 'button', 'aria-label': 'Edit ' + g.title, style: 'border:0;background:none;padding:0;text-align:left;color:inherit;font:inherit', onclick: () => editGame(g) }, g.title), h('span', { class: 'pl', text: g.plat || '' })),
      h('td', { class: 'v', text: '$' + (g.val || 0) }),
      h('td', null, isSold(g) ? h('span', { class: 'small', text: 'Sold' }) : h('button', { class: 'pill ' + (g.act === 'Keep' ? 'Keep' : 'Sell'), type: 'button', onclick: () => { g.act = g.act === 'Keep' ? 'Sell' : 'Keep'; commit(); } }, g.act === 'Keep' ? 'Keep' : 'Sell')),
      h('td', { style: 'text-align:right' }, sold)),
  ];
}
// Tap a game's title: change its title, value or platform, or delete it.
function editGame(g) {
  formSheet('game', 'Edit game', () => {
    const plats = [...new Set([...CONFIG.gamePlatforms, ...M().games.map(x => x.plat).filter(Boolean)])];
    const title = field({ 'data-keep': 'ge-title', value: g.title, maxlength: 80, 'aria-label': 'Title' });
    const val = field({ 'data-keep': 'ge-val', type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: g.val || 0, 'aria-label': 'Value' });
    const plat = selectField({ 'data-keep': 'ge-plat', 'aria-label': 'Platform' }, [{ v: '', l: 'None' }].concat(plats), g.plat || '');
    return h('div', { class: 'form' },
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Title' }), title),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Value $' }), val),
      h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Platform' }), plat),
      h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
        const t = title.value.trim(); if (!t) { title.focus(); return; }
        const v = amount(val.value), was = { title: g.title, val: g.val, plat: g.plat };
        Object.assign(g, { title: t, val: isFinite(v) && v >= 0 ? v : g.val, plat: plat.value });
        commit(); closeSheet(); toast('Saved.', () => { Object.assign(g, was); commit(); });
      } }, 'Save'),
      h('button', { class: 'btn ghost wide', type: 'button', onclick: () => {
        const all = M().games, n = all.indexOf(g); if (n < 0) return;
        all.splice(n, 1); commit(); closeSheet();
        toast('Deleted.', () => { all.splice(n, 0, g); commit(); });
      } }, 'Delete'));
  });
}
function addGameForm(plats) {
  const F = UI.shelf;
  const title = field({ 'data-keep': 'gm-title', placeholder: 'Title', maxlength: 80 });
  const val = field({ 'data-keep': 'gm-val', type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: 'Value $' });
  const plat = selectField({ 'data-keep': 'gm-plat', 'aria-label': 'Platform' }, plats.concat([{ v: '__new', l: 'Other…' }]), F.plat);
  const other = field({ 'data-keep': 'gm-other', placeholder: 'Platform name', maxlength: 20 });
  other.hidden = F.plat !== '__new';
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
