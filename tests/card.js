// V5.17: the credit card on Balance. Purchases, refunds, what's due from the last statement,
// and payments taken from the balance in the same tap. Made-up data only.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();
const C = (date, kind, amount, note = '') => ({ id: 'c' + date + kind + amount, date, kind, amount, note, createdAt: ET(date + 'T12:00') });
const MONEY = { start: { amount: 300, setAt: ET('2026-11-01T09:00') }, savTarget: null, entries: [], streams: [], goals: [], games: [], shelfPaused: true };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (money, width = 384) => {
    const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.setFixedTime(new Date('2026-12-02T10:00:00-05:00'));
    await p.goto(BASE); await p.evaluate(() => localStorage.clear());
    await p.evaluate(m => { localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: 1, musts: [], items: [], rests: [], money: m, seenVersion: VERSION })); }, money);
    await p.reload(); await p.waitForTimeout(200);
    await p.evaluate(() => go('balance')); await p.waitForTimeout(1200);   // let the big numbers finish counting
    return p;
  };
  const hero = p => p.locator('section.hud', { has: p.locator('.k', { hasText: 'Credit card' }) });
  const text = async p => (await hero(p).textContent()).replace(/\s+/g, ' ');
  const sheetBtn = (p, t) => p.locator('#sheet button', { hasText: t }).first();
  const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')).money);
  const stray = p => p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, words: /\bfalse\b|undefined|NaN|\bnull\b|\[object|Infinity/.test(document.getElementById('app').textContent + (document.getElementById('sheet').textContent || '')) }));

  // Dates: a short month moves the day back; the next one is always after.
  let p = await open(MONEY);
  const D = await p.evaluate(() => [lastOnDay('2026-12-02', 31), nextOnDay('2026-11-30', 31), nextOnDay('2026-01-31', 31), lastOnDay('2026-12-05', 5), nextOnDay('2026-12-05', 5), nextOnDay('2026-11-10', 3)]);
  ok('statement and due days fit short months', JSON.stringify(D) === JSON.stringify(['2026-11-30', '2026-12-31', '2026-02-28', '2026-12-05', '2027-01-05', '2026-12-03']), JSON.stringify(D));

  // Older data has no card: it offers to set one up and changes nothing until you do.
  const before = await p.evaluate(() => localStorage.getItem('nudge-local-v1'));
  ok('no card yet: a Set up a card button', (await hero(p).locator('button', { hasText: 'Set up a card' }).count()) === 1);
  ok('no card yet: no Card activity section', (await p.locator('.sec .sl', { hasText: 'Card activity' }).count()) === 0);
  ok('looking changes no saved data', (await p.evaluate(() => localStorage.getItem('nudge-local-v1'))) === before);

  // Set it up, then put a purchase on it.
  await hero(p).locator('button', { hasText: 'Set up a card' }).click(); await p.waitForTimeout(150);
  await p.fill('[data-keep="c-limit"]', '800'); await p.fill('[data-keep="c-st"]', '5'); await p.fill('[data-keep="c-due"]', '28');
  await sheetBtn(p, 'Set up').click(); await p.waitForTimeout(200);
  let m = await saved(p);
  ok('setting up saves the limit and days, owing nothing', m.card && m.card.limit === 800 && m.card.stDay === 5 && m.card.dueDay === 28 && m.card.entries.length === 0 && m.card.start === null, JSON.stringify(m.card));
  await hero(p).locator('button', { hasText: '+ Purchase' }).click(); await p.waitForTimeout(150);
  await p.fill('[data-keep="cl-amt"]', '35'); await p.fill('[data-keep="cl-note"]', 'Made-up game');
  await sheetBtn(p, 'Add purchase').click(); await p.waitForTimeout(250);
  let t = await text(p);
  ok('a purchase: $35 owed, $765 left of $800', t.includes('$35owed') && t.includes('$765 left of $800 limit'), t);
  ok('bought after the last statement: nothing due yet, next statement Dec 5', t.includes('Nothing due') && t.includes('Next statement Dec 5'), t);
  ok('no monthly limit: safe to spend is what the balance could pay off', t.includes('Safe to spend $265') && t.includes('Your balance could pay off $265 more') && !t.includes('Monthly limit'), t);
  ok('the balance itself is unchanged by a purchase', (await p.evaluate(() => moneyState().bal)) === 300);
  await p.locator('button.sec', { hasText: 'Card activity' }).click(); await p.waitForTimeout(150);
  ok('Card activity sits right under the card, above Goals', (await p.locator('section.blk > .sec .sl').allTextContents()).slice(0, 2).join() === 'Card activity,Goals');
  ok('the card is the plainer one, with a smaller number', await p.evaluate(() => { const [bal, card] = [...document.querySelectorAll('#app section.hud')]; return card.classList.contains('quiet') && parseFloat(getComputedStyle(card.querySelector('.big')).fontSize) < parseFloat(getComputedStyle(bal.querySelector('.big')).fontSize); }));
  ok('Card activity lists it', (await p.locator('section.blk', { has: p.locator('.sl', { hasText: 'Card activity' }) }).textContent()).includes('Made-up game'));
  // A refund takes it back off.
  await hero(p).locator('button', { hasText: '+ Purchase' }).click(); await p.waitForTimeout(150);
  await p.locator('#sheet .seg button', { hasText: 'Refund' }).click(); await p.waitForTimeout(100);
  await p.fill('[data-keep="cl-amt"]', '35'); await sheetBtn(p, 'Add refund').click(); await p.waitForTimeout(250);
  ok('a refund brings it back to $0 owed', (await text(p)).includes('$0owed'), await text(p));
  let s = await stray(p); ok('384 px: nothing scrolls sideways, no stray words', !s.over && !s.words, JSON.stringify(s));
  await p.context().close();

  // A statement with money due tomorrow: $50 bought before it closed on Nov 10, $20 after.
  const CARD = { limit: 500, stDay: 10, dueDay: 3, start: null, entries: [C('2026-11-03', 'buy', 50, 'Boots'), C('2026-11-20', 'buy', 20, 'Lunch')] };
  p = await open(Object.assign({}, MONEY, { card: CARD }));
  t = await text(p);
  ok('statement amount due tomorrow', t.includes('$70owed') && t.includes('$50 due tomorrow') && t.includes('$430 left of $500'), t);
  ok('due soon is marked', (await hero(p).locator('p.cov.low').count()) === 1);
  // Pay what's due, from the balance.
  await hero(p).locator('button', { hasText: 'Pay' }).click(); await p.waitForTimeout(150);
  ok('Pay fills in what’s due and shows the balance', (await p.inputValue('[data-keep="cp-amt"]')) === '50' && (await p.locator('#sheet').textContent()).includes('Take it from my balance ($300)'));
  await sheetBtn(p, 'Pay').click(); await p.waitForTimeout(250);
  t = await text(p);
  m = await saved(p);
  const pay = m.card.entries.find(e => e.kind === 'pay'), out = m.entries.find(e => e.card);
  ok('paying: the card owes $20 and the statement is paid', t.includes('$20owed') && t.includes('Statement paid'), t);
  ok('paying from the balance: a Money out entry on Balance, linked both ways', pay && out && out.dir === 'out' && out.amount === 50 && out.note === 'Credit card payment' && pay.bal === out.id && out.card === pay.id);
  ok('the balance drops by the payment', (await p.evaluate(() => moneyState().bal)) === 250);
  // Change the payment on Balance: the card follows.
  await p.locator('button.sec', { has: p.locator('.sl', { hasText: /^Entries$/ }) }).click(); await p.locator('button.sec', { hasText: 'Card activity' }).click(); await p.waitForTimeout(150);
  await p.locator('.tl.tap', { hasText: 'Credit card payment' }).click(); await p.waitForTimeout(150);
  ok('a card payment on Balance can’t be switched to money in', (await p.locator('#sheet .seg').count()) === 0 && (await p.locator('#sheet').textContent()).includes('Paid to your credit card'));
  await p.fill('[data-keep="e-amt"]', '40'); await sheetBtn(p, 'Save').click(); await p.waitForTimeout(250);
  m = await saved(p);
  ok('changing it on Balance changes the card payment', m.card.entries.find(e => e.kind === 'pay').amount === 40 && (await text(p)).includes('$30owed') && (await text(p)).includes('$10 due tomorrow'), await text(p));
  // Delete it on Balance: gone from the card too; Undo brings both back.
  await p.locator('.tl.tap', { hasText: 'Credit card payment' }).click(); await p.waitForTimeout(150);
  await sheetBtn(p, 'Delete').click(); await p.waitForTimeout(250);
  m = await saved(p);
  ok('deleting it on Balance removes it from the card', !m.entries.some(e => e.card) && !m.card.entries.some(e => e.kind === 'pay') && (await text(p)).includes('$70owed'));
  await p.locator('#toast button', { hasText: 'Undo' }).click(); await p.waitForTimeout(250);
  m = await saved(p);
  ok('Undo brings both back', m.entries.some(e => e.card) && m.card.entries.some(e => e.kind === 'pay') && (await text(p)).includes('$30owed'));
  // Delete it from the card: off the balance too.
  await p.locator('.tl.tap', { hasText: 'Payment' }).first().click(); await p.waitForTimeout(150);
  await sheetBtn(p, 'Delete').click(); await p.waitForTimeout(250);
  m = await saved(p);
  ok('deleting it on the card removes it from Balance', !m.entries.some(e => e.card) && !m.card.entries.some(e => e.kind === 'pay') && (await p.evaluate(() => moneyState().bal)) === 300);
  await p.screenshot({ path: OUT + '/balance-card.png', fullPage: true });
  await p.context().close();

  // Over time: what you owed on the card each day, as a second line on the spendable chart.
  p = await open(Object.assign({}, MONEY, { card: JSON.parse(JSON.stringify(CARD)) }));
  const ot = p.locator('section.blk', { has: p.locator('.sec .sl', { hasText: 'Over time' }) });
  const O = await p.evaluate(() => { const x = moneyHistory(moneyState()); return { o: x.owedOf, b: x.buckets.map(b => [b.from, b.owed]) }; });
  ok('owed each day: nothing, then $50 from Nov 3, then $70 from Nov 20', O.o['2026-11-02'] === 0 && O.o['2026-11-03'] === 50 && O.o['2026-11-19'] === 50 && O.o['2026-11-20'] === 70 && O.o['2026-12-02'] === 70, JSON.stringify(O.b));
  ok('a second line and a legend entry for it, grey so it isn’t read as money out', (await ot.locator('svg.chart path.owed[stroke="var(--fg2)"]').count()) === 1 && (await ot.locator('svg.chart [fill="var(--out)"]:not(.cb)').count()) === 0 && (await ot.locator('.legend').first().textContent()).includes('Owed on card'));
  let ro = (await ot.locator('.tread > *').allTextContents()).join(' ');
  ok('readout shows what’s owed on the card', ro.endsWith('Owed on card $70'), ro);
  await ot.locator('svg.chart').first().locator('rect[style*="cursor"]').nth(1).click(); await p.waitForTimeout(200);
  ro = (await ot.locator('.tread > *').allTextContents()).join(' ');
  ok('owed on its own line, each label kept with its number', (await ot.locator('.tread p.readout').count()) === 2 && (await ot.locator('.tread p.readout span[style*=nowrap]').count()) === 4);
  ok('tap a week: owed at its end', ro.startsWith('Week of Nov 2') && ro.endsWith('Owed on card $50'), ro);
  s = await stray(p); ok('Over time with a card: nothing sideways, no stray words', !s.over && !s.words, JSON.stringify(s));
  await p.screenshot({ path: OUT + '/balance-card-over-time.png', fullPage: true });
  await p.context().close();
  // A card with nothing ever owed draws no extra line.
  p = await open(Object.assign({}, MONEY, { card: { limit: 500, stDay: null, dueDay: 30, start: null, entries: [] } }));
  ok('nothing owed: no card line', (await p.locator('svg.chart path.owed').count()) === 0 && !(await p.locator('.legend').first().textContent()).includes('Owed'));
  await p.context().close();

  // Safe to spend with your own monthly limit: the lower of what's left of it and what the balance could pay off.
  const BUD = (extra, bal) => Object.assign({}, MONEY, { start: { amount: bal, setAt: ET('2026-11-01T09:00') }, card: Object.assign({ limit: 1000, budget: 100, stDay: null, dueDay: 30, start: null, entries: [C('2026-11-28', 'buy', 20, 'Lunch'), C('2026-12-01', 'buy', 30, 'Shoes')] }, extra) });
  p = await open(BUD({}, 300));
  t = await text(p);
  ok('calendar month: only this month’s purchases count against the limit', t.includes('Safe to spend $70') && t.includes('Monthly limit: $70 of $100 left') && t.includes('Your balance could pay off $250 more'), t);
  await hero(p).locator('button', { hasText: '+ Purchase' }).click(); await p.waitForTimeout(150);
  ok('the purchase sheet shows what’s safe to spend', (await p.locator('#sheet').textContent()).includes('Safe to spend $70'));
  await p.fill('[data-keep="cl-amt"]', '90'); await sheetBtn(p, 'Add purchase').click(); await p.waitForTimeout(200);
  ok('a purchase over it says by how much, and still goes on the card', (await p.locator('#toast').textContent()).includes('$20 more than was safe to spend') && (await saved(p)).card.entries.length === 3);
  t = await text(p);
  ok('over the monthly limit: nothing safe to spend', t.includes('Nothing safe to spend right now') && t.includes('Monthly limit: $20 over $100'), t);
  await p.context().close();
  p = await open(BUD({ stDay: 10 }, 300));
  t = await text(p);
  ok('with a statement day, the month is the statement period', t.includes('Safe to spend $50') && t.includes('Monthly limit: $50 of $100 left until Dec 10'), t);
  await p.context().close();
  p = await open(BUD({}, 60));
  t = await text(p);
  ok('a low balance holds it down below the monthly limit', t.includes('Safe to spend $10') && t.includes('Your balance could pay off $10 more'), t);
  await p.context().close();
  p = await open(BUD({}, 40));
  t = await text(p);
  ok('owing more than the balance: nothing safe, and by how much it’s short', t.includes('Nothing safe to spend right now') && t.includes('Your balance is $10 short of what you owe'), t);
  // Set and clear the monthly limit in Card settings.
  await hero(p).locator('button', { hasText: 'Card settings' }).click(); await p.waitForTimeout(150);
  ok('settings show the monthly limit', (await p.inputValue('[data-keep="c-bud"]')) === '100');
  await p.fill('[data-keep="c-bud"]', ''); await sheetBtn(p, 'Save').click(); await p.waitForTimeout(250);
  ok('emptying it removes the monthly limit', (await saved(p)).card.budget === null && !(await text(p)).includes('Monthly limit'));
  s = await stray(p); ok('safe to spend at 384 px: nothing sideways, no stray words', !s.over && !s.words, JSON.stringify(s));
  await p.context().close();
  p = await open(BUD({}, 300), 360);
  s = await stray(p); ok('safe to spend at 360 px: nothing sideways, no stray words', !s.over && !s.words, JSON.stringify(s));
  await p.context().close();

  // Pay you expect before the bill is due counts toward safe to spend. Today is Wed Dec 2; the bill is due Dec 30.
  const PAY = (expected, extra = {}) => Object.assign({}, MONEY, { start: { amount: 19, setAt: ET('2026-11-01T09:00') },
    streams: [{ id: 's1', name: 'Job', expected, note: '' }],
    card: Object.assign({ limit: 1000, budget: null, stDay: null, dueDay: 30, start: null, entries: [C('2026-12-02', 'buy', 20, 'A made-up game')] }, extra) });
  p = await open(PAY({ amount: 150, per: 'month', when: '', next: '2026-12-15' }));
  t = await text(p);
  ok('monthly pay on Dec 15, before the Dec 30 bill: counted', t.includes('Safe to spend $149') && t.includes('Your balance is $1 short of what you owe') && t.includes('Pay expected by Dec 30: +$150'), t);
  await p.context().close();
  p = await open(PAY({ amount: 50, per: 'week', when: '', next: '2026-11-21' }));
  t = await text(p);
  ok('weekly pay from a past date rolls forward: Dec 5, 12, 19, 26', t.includes('Pay expected by Dec 30: +$200') && t.includes('Safe to spend $199'), t);
  await p.context().close();
  p = await open(PAY({ amount: 150, per: 'month', when: '', next: '2026-12-02' }));
  t = await text(p);
  ok('pay due today isn’t counted until you log it, and the next one is after the bill', t.includes('Nothing safe to spend right now') && !t.includes('Pay expected'), t);
  await p.context().close();
  p = await open(PAY({ amount: 150, per: 'month', when: '', next: '2026-12-15' }, { budget: 60 }));
  t = await text(p);
  ok('your monthly limit still caps it', t.includes('Safe to spend $40'), t);
  await p.context().close();
  p = await open(PAY({ amount: 150, per: 'month', when: 'around the 15th' }, {}));
  t = await text(p);
  ok('an expected amount with no date isn’t counted', t.includes('Nothing safe to spend right now') && !t.includes('Pay expected'), t);
  await p.context().close();
  p = await open(PAY({ amount: 150, per: 'month', when: '', next: '2026-12-15' }, { stDay: 20, dueDay: 12 }));
  t = await text(p);
  ok('with a statement day, pay counts up to the due date of the bill a purchase today goes on (Jan 12)', t.includes('Pay expected by Jan 12: +$150'), t);
  // Set the next pay date on a stream.
  await p.locator('button.sec', { hasText: 'Revenue streams' }).click(); await p.waitForTimeout(150);
  await p.locator('.goal.tap', { hasText: 'Job' }).click(); await p.waitForTimeout(150);
  ok('the stream form shows the next pay date', (await p.inputValue('[data-keep="s-next"]')) === '2026-12-15');
  await p.fill('[data-keep="s-next"]', '2027-01-15'); await sheetBtn(p, 'Save').click(); await p.waitForTimeout(250);
  t = await text(p);
  ok('changing it moves what counts (Jan 15 is after Jan 12)', (await saved(p)).streams[0].expected.next === '2027-01-15' && !t.includes('Pay expected'), t);
  s = await stray(p); ok('expected pay: nothing sideways, no stray words', !s.over && !s.words, JSON.stringify(s));
  await p.context().close();

  // Paid from somewhere else: nothing on Balance.
  p = await open(Object.assign({}, MONEY, { card: JSON.parse(JSON.stringify(CARD)) }));
  await hero(p).locator('button', { hasText: 'Pay' }).click(); await p.waitForTimeout(150);
  await p.locator('#sheet .chip', { hasText: 'Everything' }).click();
  await p.locator('#sheet input[type=checkbox]').uncheck();
  await sheetBtn(p, 'Pay').click(); await p.waitForTimeout(250);
  m = await saved(p);
  ok('Everything pays it all; unticked, the balance is left alone', m.entries.length === 0 && m.card.entries.find(e => e.kind === 'pay').amount === 70 && (await text(p)).includes('$0owed'), await text(p));
  await p.context().close();

  // Late, over the limit, and owing set by hand; 360 px.
  p = await open(Object.assign({}, MONEY, { card: { limit: 100, stDay: 5, dueDay: 28, start: { amount: 90, setAt: ET('2026-10-20T09:00') }, entries: [C('2026-10-28', 'buy', 30)] } }), 360);
  t = await text(p);
  ok('unpaid after the due date: shown as was due', t.includes('$120owed') && t.includes('$120 was due Nov 28') && t.includes('$20 over the $100 limit'), t);
  s = await stray(p); ok('360 px: nothing scrolls sideways, no stray words', !s.over && !s.words, JSON.stringify(s));
  // Card settings: owed set by hand; removing the card has Undo.
  await hero(p).locator('button', { hasText: 'Card settings' }).click(); await p.waitForTimeout(150);
  await p.fill('[data-keep="c-owed"]', '15'); await sheetBtn(p, 'Save').click(); await p.waitForTimeout(250);
  ok('setting what you owe by hand', (await text(p)).includes('$15owed'), await text(p));
  await hero(p).locator('button', { hasText: 'Card settings' }).click(); await p.waitForTimeout(150);
  await sheetBtn(p, 'Remove card').click(); await p.waitForTimeout(150);
  await sheetBtn(p, 'Remove card').click(); await p.waitForTimeout(250);
  ok('removing the card', (await saved(p)).card === null && (await hero(p).locator('button', { hasText: 'Set up a card' }).count()) === 1);
  await p.locator('#toast button', { hasText: 'Undo' }).click(); await p.waitForTimeout(250);
  ok('Undo brings the card back', (await saved(p)).card && (await text(p)).includes('$15owed'));
  await p.context().close();

  console.log(R.join('\n'));
  console.log('\n' + R.filter(r => r.startsWith('PASS')).length + ' passed, ' + R.filter(r => r.startsWith('FAIL')).length + ' failed');
  console.log('errors: ' + (errs.join(' | ') || 'none'));
  await b.close();
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
