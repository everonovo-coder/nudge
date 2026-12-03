'use strict';
/* =====================================================================
   CREDIT CARD: a second card on Balance. Purchases add to what you owe;
   a payment takes it off, and can come out of your balance in the same tap.
   Saved as S.money.card (null until you set one up):
   { limit, budget, stDay, dueDay, start: { amount, setAt } | null,   (budget: your own monthly limit, or null)
     entries: [{ id, date, kind: 'buy'|'refund'|'pay', amount, note, createdAt, bal? }] }
   A payment taken from Balance is also a Money out entry there; the two point at each other
   (pay.bal is the Balance entry's id, that entry's card is the payment's id).
   ===================================================================== */
const CARD = () => M().card;
const cardEffect = e => (e.kind === 'buy' ? entryAmt(e) : -entryAmt(e));
const CARD_KINDS = { buy: 'Purchase', refund: 'Refund', pay: 'Payment' };

// A day of the month in a given month, moved back to the last day when the month is short.
function dayInMonth(y, m, day) { const last = new Date(y, m + 1, 0).getDate(); return keyOf(new Date(y, m, Math.min(day, last), 12)); }
// The latest date on that day of the month, on or before k.
function lastOnDay(k, day) {
  const d = fromKey(k); let c = dayInMonth(d.getFullYear(), d.getMonth(), day);
  if (c > k) c = dayInMonth(d.getFullYear(), d.getMonth() - 1, day);
  return c;
}
// The first date on that day of the month, after k.
function nextOnDay(k, day) {
  const d = fromKey(k); let c = dayInMonth(d.getFullYear(), d.getMonth(), day);
  if (c <= k) c = dayInMonth(d.getFullYear(), d.getMonth() + 1, day);
  return c;
}

// What you owe, what's left of the limit, and what's due from the last statement.
// Like the balance: the amount set by hand plus everything logged after that moment.
// The entries that count: those logged after what you owe was last set by hand.
const cardLive = c => c.entries.filter(e => !c.start || (e.createdAt || 0) > c.start.setAt);
function cardState() {
  const c = CARD(); if (!c) return null;
  const start = c.start, live = cardLive(c);
  const owed = cents((start ? start.amount : 0) + sum(live, cardEffect));
  const limit = c.limit > 0 ? c.limit : null;
  const st = { owed, limit, avail: limit ? cents(limit - owed) : null, used: limit ? owed / limit * 100 : null, due: null };
  if (c.stDay && c.dueDay) {
    const t = todayCal(), last = lastOnDay(t, c.stDay), after = live.filter(e => entryDay(e) > last);
    // The statement is what you owed when it closed; payments since then count against it.
    const statement = cents(owed - sum(after, cardEffect));
    const paid = sum(after.filter(e => e.kind === 'pay'), entryAmt);
    const amt = cents(Math.max(0, Math.min(statement - paid, owed)));
    const by = nextOnDay(last, c.dueDay);
    st.due = { statement, amt, by, late: amt > 0 && t > by, days: Math.round((fromKey(by) - fromKey(t)) / 864e5), next: nextOnDay(last, c.stDay) };
  }
  return st;
}

// For Over time: the first day there's anything to show, and what you owed at the end of each day
// from then to today, worked back from today's figure (so an amount set by hand was already owed).
function cardFirstDay() {
  const c = CARD(); if (!c) return null;
  const days = cardLive(c).map(entryDay); if (c.start) days.push(keyOf(new Date(c.start.setAt)));
  return days.length ? days.sort()[0] : null;
}
function cardOwedByDay(from) {
  const c = CARD(); if (!c) return null;
  const byDay = {}; cardLive(c).forEach(e => { const k = entryDay(e); (byDay[k] = byDay[k] || []).push(e); });
  const out = {};
  for (let k = todayCal(), v = cardState().owed; k >= from; k = addDays(k, -1)) {
    out[k] = cents(v);
    (byDay[k] || []).forEach(e => { v -= cardEffect(e); });
  }
  return out;
}

// The next day the card has to be paid. With a statement day, it's the due date of the statement
// a purchase made today goes on; without one, the next due day after today.
function cardNextDue(c) {
  if (!c.dueDay) return null;
  const t = todayCal();
  return c.stDay ? nextOnDay(nextOnDay(lastOnDay(t, c.stDay), c.stDay), c.dueDay) : nextOnDay(t, c.dueDay);
}
// Pay you expect after today and on or before a date: each revenue stream with an expected amount
// and a Next pay date, repeated by how often it comes. Pay due today isn't counted until you log it.
const PER_STEP = { week: [0, 7], month: [1, 0], quarter: [3, 0], year: [12, 0] };
function expectedPay(until) {
  const t = todayCal(), out = [];
  M().streams.forEach(s => {
    const ex = s.expected; if (!ex || !(ex.amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(ex.next || '')) return;
    const [mo, dd] = PER_STEP[ex.per] || PER_STEP.month, d0 = fromKey(ex.next), day = d0.getDate();
    for (let n = 0; n < 400; n++) {
      const k = mo ? dayInMonth(d0.getFullYear(), d0.getMonth() + n * mo, day) : addDays(ex.next, n * dd);
      if (k > until) break;
      if (k > t) out.push({ name: s.name, date: k, amount: ex.amount });
    }
  });
  return out;
}

// Safe to spend on the card: the lower of what's left of your monthly limit (if you set one)
// and what your balance could still pay off after what you already owe. Never below zero.
// The month is your statement period once there's a statement day, the calendar month until then.
function cardSafe() {
  const c = CARD(); if (!c) return null;
  const owed = cardState().owed, payable = cents(moneyState().spendable - owed), t = todayCal();
  let budget = null;
  if (c.budget > 0) {
    const last = c.stDay ? lastOnDay(t, c.stDay) : null;
    const from = last ? addDays(last, 1) : t.slice(0, 8) + '01';
    const spent = cents(Math.max(0, sum(c.entries.filter(e => e.kind !== 'pay' && entryDay(e) >= from), cardEffect)));
    budget = { amount: c.budget, spent, left: cents(c.budget - spent), until: last ? nextOnDay(last, c.stDay) : null };
  }
  // Pay expected before the bill is due counts as money you'll have to pay it with.
  const by = cardNextDue(c), pays = by ? expectedPay(by) : [], pay = cents(sum(pays, x => x.amount));
  const room = cents(payable + pay);
  return { safe: cents(Math.max(0, budget ? Math.min(budget.left, room) : room)), payable, budget, pay, by };
}

/* ── The card on Balance ─────────────────────────────────── */
function cardHero(bst) {
  const cs = cardState();
  if (!cs) return hud('quiet',
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Credit card' })),
    h('p', { class: 'small', text: 'Log what you buy on credit, see what’s due, and pay it from your balance.' }),
    h('button', { class: 'btn wide', type: 'button', onclick: () => formSheet('card', 'Set up your card', cardSettingsForm) }, 'Set up a card'));
  const { owed, limit, avail, used, due } = cs;
  const useCls = used == null ? 'ok' : used >= 90 ? 'low' : used >= 30 ? 'tight' : 'ok';
  let dueLine = null;
  if (due) {
    if (due.late) dueLine = h('p', { class: 'cov low', text: money(due.amt) + ' was due ' + fmtDate(due.by) });
    else if (due.amt > 0) dueLine = h('p', { class: 'cov ' + (due.days <= 3 ? 'low' : 'tight'), text: money(due.amt) + ' due ' + (due.days === 0 ? 'today' : due.days === 1 ? 'tomorrow' : 'by ' + fmtDate(due.by)) });
    else dueLine = h('p', { class: 'cov ok', text: due.statement > 0 ? 'Statement paid' : 'Nothing due' });
  }
  const sf = cardSafe(), bg = sf.budget;
  return hud('quiet cc',
    h('div', { class: 'qhead' }, h('span', { class: 'k', text: 'Credit card' }),
      h('button', { class: 'link acc', type: 'button', style: 'min-height:32px;padding:0', onclick: () => formSheet('card', 'Card settings', cardSettingsForm) }, 'Card settings')),
    h('p', { class: 'big' }, countNum(owed, 'money'), h('small', { text: 'owed' })),
    dueLine,
    h('p', { class: 'cov safe ' + (sf.safe > 0 ? 'ok' : 'low'), text: sf.safe > 0 ? 'Safe to spend ' + money(sf.safe) : 'Nothing safe to spend right now' }),
    bg && h('p', { class: 'small', text: 'Monthly limit: ' + (bg.left < 0 ? money(-bg.left) + ' over ' + money(bg.amount) : money(bg.left) + ' of ' + money(bg.amount) + ' left') + (bg.until ? ' until ' + fmtDate(bg.until) : '') }),
    h('p', { class: 'small', text: sf.payable >= 0 ? 'Your balance could pay off ' + money(sf.payable) + ' more' : 'Your balance is ' + money(-sf.payable) + ' short of what you owe' }),
    sf.pay > 0 && h('p', { class: 'small', text: 'Pay expected by ' + fmtDate(sf.by) + ': +' + money(sf.pay) }),
    limit && [h('div', { class: 'bar', role: 'img', 'aria-label': Math.round(used) + '% of the limit used' }, h('i', { style: 'width:' + clamp(used, 0, 100) + '%' + (useCls === 'ok' ? '' : ';background:' + (useCls === 'low' ? 'var(--warn)' : 'var(--out)')) })),
      h('p', { class: 'small', text: (avail < 0 ? money(-avail) + ' over the ' : money(avail) + ' left of ') + money(limit) + ' limit' })],
    due && h('p', { class: 'small', text: 'Next statement ' + fmtDate(due.next) }),
    h('div', { class: 'row-btns hlog' },
      h('button', { class: 'btn', type: 'button', onclick: () => openCardLog('buy') }, '+ Purchase'),
      h('button', { class: 'btn', type: 'button', onclick: openPay }, 'Pay')));
}

// Set up the card, or change it: limit, statement day, due day, and what you owe now.
function cardSettingsForm() {
  const c = CARD();
  const limit = field({ 'data-keep': 'c-limit', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: c && c.limit ? c.limit : '', placeholder: '$', 'aria-label': 'Credit limit' });
  const bud = field({ 'data-keep': 'c-bud', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: c && c.budget ? c.budget : '', placeholder: 'optional', 'aria-label': 'Your own monthly limit' });
  const st = field({ 'data-keep': 'c-st', type: 'number', inputmode: 'numeric', min: 1, max: 31, value: c && c.stDay ? c.stDay : '', placeholder: 'day', 'aria-label': 'Statement day of the month' });
  const dd = field({ 'data-keep': 'c-due', type: 'number', inputmode: 'numeric', min: 1, max: 31, value: c && c.dueDay ? c.dueDay : '', placeholder: 'day', 'aria-label': 'Payment due day of the month' });
  const owed = field({ 'data-keep': 'c-owed', type: 'number', inputmode: 'decimal', step: 'any', placeholder: c ? 'leave empty to keep ' + money(cardState().owed) : '$0', 'aria-label': 'What you owe now' });
  const day = x => { const n = parseInt(x.value, 10); return n >= 1 && n <= 31 ? n : null; };
  const saveIt = () => {
    const l = amount(limit.value), o = amount(owed.value), bv = amount(bud.value);
    if (st.value && !day(st)) { st.focus(); return; }
    if (dd.value && !day(dd)) { dd.focus(); return; }
    const was = c ? JSON.parse(JSON.stringify(c)) : null;
    const next = c || { limit: null, stDay: null, dueDay: null, start: null, entries: [] };
    Object.assign(next, { limit: l > 0 ? l : null, budget: bv > 0 ? bv : null, stDay: day(st), dueDay: day(dd) });
    if (isFinite(o)) next.start = { amount: o, setAt: Date.now() };
    M().card = next;
    [limit, bud, st, dd, owed].forEach(x => { x.value = ''; x.dataset.fresh = '1'; });
    commit(); closeSheet();
    toast(c ? 'Card saved.' : 'Card set up.', () => { if (was) Object.assign(M().card, was); else M().card = null; commit(); });
  };
  return h('div', { class: 'form' },
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Limit' }), limit),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Monthly limit' }), bud),
    h('p', { class: 'small', text: 'Your own cap on card spending. Safe to spend never goes over it, or over what your balance could pay off.' }),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Statement day' }), st),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Due day' }), dd),
    h('p', { class: 'small', text: 'Both days of the month are on your statement.' }),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Owed now' }), owed),
    h('button', { class: 'btn primary wide', type: 'button', onclick: saveIt }, c ? 'Save' : 'Set up'),
    c && h('button', { class: 'btn ghost wide', type: 'button', onclick: () => confirmSheet('Remove the card?', 'This removes the card and its activity. Payments already taken from your balance stay there.', 'Remove card', () => {
      const was = M().card; M().card = null; commit(); toast('Card removed.', () => { M().card = was; commit(); });
    }, true) }, 'Remove card'));
}

/* ── Purchase, refund, pay ───────────────────────────────── */
function openCardLog(kind) {
  UI.card = { kind };
  formSheet('cardlog', 'Card', cardLogForm);
}
function cardLogForm() {
  const U = UI.card, safeNow = cardSafe().safe;
  const amt = field({ 'data-keep': 'cl-amt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, placeholder: '$', 'aria-label': 'Amount' });
  const note = field({ 'data-keep': 'cl-note', placeholder: U.kind === 'buy' ? 'What for? (optional)' : 'optional', maxlength: 80, 'aria-label': 'Note' });
  const date = field({ 'data-keep': 'cl-date', type: 'date', value: todayCal(), 'aria-label': 'Date' });
  return h('div', { class: 'form' },
    seg([{ v: 'buy', l: 'Purchase' }, { v: 'refund', l: 'Refund' }], U.kind, v => { U.kind = v; renderSheet(); }),
    U.kind === 'buy' && h('p', { class: 'small', text: safeNow > 0 ? 'Safe to spend ' + money(safeNow) : 'Nothing safe to spend right now' }),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Amount' }), amt),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Note' }), note),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Date' }), date),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
      const e = { id: uid(), date: date.value || todayCal(), kind: U.kind, amount: v, note: note.value.trim(), createdAt: Date.now() };
      CARD().entries.push(e);
      amt.value = note.value = ''; closeSheet(); commit(); buzz(15);
      const cs = cardState(), over = cs.avail != null && cs.avail < 0 && e.kind === 'buy', past = e.kind === 'buy' && v > safeNow;
      toast((e.kind === 'buy' ? 'On the card: ' : 'Refund: ') + money(v) + (over ? ' · over the limit by ' + money(-cs.avail) : past ? ' · ' + money(cents(v - safeNow)) + ' more than was safe to spend' : ''), () => { removeCardEntry(e, true); });
    } }, U.kind === 'buy' ? 'Add purchase' : 'Add refund'));
}

function openPay() { UI.card = { fromBal: true }; formSheet('cardpay', 'Pay the card', payForm); }
function payForm() {
  const U = UI.card, cs = cardState(), bal = moneyState().bal;
  const suggest = cs.due && cs.due.amt > 0 ? cs.due.amt : cs.owed > 0 ? cs.owed : '';
  const amt = field({ 'data-keep': 'cp-amt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: suggest, placeholder: '$', 'aria-label': 'Amount' });
  const date = field({ 'data-keep': 'cp-date', type: 'date', value: todayCal(), 'aria-label': 'Date' });
  const fill = v => { amt.value = v; };
  const fromBal = h('input', { type: 'checkbox', checked: U.fromBal, onchange: e => { U.fromBal = e.target.checked; } });
  return h('div', { class: 'form' },
    h('div', { class: 'chips' },
      cs.due && cs.due.amt > 0 && chip('Due', () => fill(cs.due.amt), { sub: money(cs.due.amt) }),
      cs.owed > 0 && chip('Everything', () => fill(cs.owed), { sub: money(cs.owed) })),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Amount' }), amt),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Date' }), date),
    h('label', { class: 'check' }, fromBal, 'Take it from my balance (' + money(bal) + ')'),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
      const day = date.value || todayCal(), now = Date.now();
      const p = { id: uid(), date: day, kind: 'pay', amount: v, note: '', createdAt: now };
      if (U.fromBal) {
        const b = { id: uid(), date: day, dir: 'out', stream: '', amount: v, note: 'Credit card payment', card: p.id, createdAt: now };
        p.bal = b.id; M().entries.push(b);
      }
      CARD().entries.push(p);
      amt.value = ''; amt.dataset.fresh = '1'; closeSheet(); commit(); buzz(15); SOUND.tick();
      const left = cardState().owed;
      toast('Paid ' + money(v) + (U.fromBal ? ' from your balance' : '') + (left > 0 ? ' · ' + money(left) + ' left' : ' · all paid'), () => { removeCardEntry(p, true); });
    } }, 'Pay'));
}

// Remove a card entry, and the Balance entry it took money from. Quiet when undoing a new entry.
function removeCardEntry(e, quiet) {
  const c = CARD(); if (!c) return;
  const i = c.entries.indexOf(e); if (i < 0) return;
  c.entries.splice(i, 1);
  const all = M().entries, j = e.bal ? all.findIndex(x => x.id === e.bal) : -1, b = j >= 0 ? all.splice(j, 1)[0] : null;
  commit();
  if (!quiet) toast('Deleted.' + (b ? ' The payment is off your balance too.' : ''), () => { c.entries.splice(i, 0, e); if (b) all.splice(j, 0, b); commit(); });
}
// A Balance entry that paid the card was deleted or changed there: keep the card in step.
function cardLinkFromBalance(b, gone) {
  const c = CARD(), p = c && c.entries.find(x => x.id === b.card); if (!p) return null;
  if (gone) { const i = c.entries.indexOf(p); c.entries.splice(i, 1); return () => c.entries.splice(i, 0, p); }
  const was = { amount: p.amount, date: p.date };
  Object.assign(p, { amount: b.amount, date: b.date });
  return () => Object.assign(p, was);
}

/* ── Card activity ───────────────────────────────────────── */
function cardBlock() {
  const c = CARD(), all = c.entries.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  if (!all.length) return empty('Nothing on the card yet.');
  const n = UI.cardShown || 30, list = all.slice(0, n);
  return h('div', { class: 'blk' },
    h('div', { class: 'card list-card' }, h('div', { class: 'list' }, list.map(e => {
      const label = e.note || CARD_KINDS[e.kind] || 'Entry', buy = e.kind === 'buy';
      return h('div', { class: 'tl tap', role: 'button', tabindex: '0', 'aria-label': 'Edit ' + label, onclick: () => formSheet('cardedit', 'Edit ' + (CARD_KINDS[e.kind] || 'entry').toLowerCase(), () => cardEditForm(e)) },
        h('span', { class: 't', text: e.date ? fmtDate(e.date) : '' }),
        h('span', { class: 'w eb' }, h('span', { text: label }), e.note && h('span', { class: 'tag', text: CARD_KINDS[e.kind] || '' })),
        h('span', { class: 'd' + (buy ? ' out' : ''), style: buy ? null : 'color:var(--accent)', text: (buy ? '+' : '−') + money(e.amount).replace('−', '') }));
    }))),
    all.length > n && h('button', { class: 'btn wide', type: 'button', onclick: () => { UI.cardShown = n + 30; render(); } }, 'Show ' + Math.min(30, all.length - n) + ' more'));
}
function cardEditForm(e) {
  const amt = field({ 'data-keep': 'ce-amt', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: e.amount, placeholder: '$', 'aria-label': 'Amount' });
  const note = field({ 'data-keep': 'ce-note', value: e.note || '', placeholder: 'optional', maxlength: 80, 'aria-label': 'Note' });
  const date = field({ 'data-keep': 'ce-date', type: 'date', value: e.date || todayCal(), 'aria-label': 'Date' });
  const b = e.bal ? M().entries.find(x => x.id === e.bal) : null;
  return h('div', { class: 'form' },
    b && h('p', { class: 'small', text: 'Taken from your balance. A change here changes it there too.' }),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Amount' }), amt),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Note' }), note),
    h('div', { class: 'frow' }, h('span', { class: 'lbl fixed', text: 'Date' }), date),
    h('button', { class: 'btn primary wide', type: 'button', onclick: () => {
      const v = amount(amt.value); if (!(v > 0)) { amt.focus(); return; }
      const was = { amount: e.amount, note: e.note, date: e.date }, bwas = b && { amount: b.amount, date: b.date };
      Object.assign(e, { amount: v, note: note.value.trim(), date: date.value || e.date || todayCal() });
      if (b) Object.assign(b, { amount: e.amount, date: e.date });
      commit(); closeSheet();
      toast('Saved.', () => { Object.assign(e, was); if (b) Object.assign(b, bwas); commit(); });
    } }, 'Save'),
    h('button', { class: 'btn ghost wide', type: 'button', onclick: () => { closeSheet(); removeCardEntry(e); } }, 'Delete'));
}
