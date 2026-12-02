// Nudge 5 features, on Eastern time.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const fs = require('fs');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const sheetGone = async p => { await p.waitForTimeout(300); return p.evaluate(() => document.getElementById('sheet').hidden); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 384, height: 1400 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.setFixedTime(new Date('2026-11-30T19:30:00-05:00'));
  await p.goto('http://127.0.0.1:8123/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const tiles = async () => (await p.locator('.ptile .pts').allTextContents()).join(' | ');
  ok('tiles show status when empty', (await tiles()) === '– Set your balance | 0 mg caffeine now | – Not logged | Step 1', await tiles());
  await p.evaluate(() => { const H = 3600e3, now = Date.now(); S.money.start = { amount: 500, setAt: now - H }; S.fuel.entries.push({ id: 'c', type: 'medication', item: 'Concerta (methylphenidate)', dose: 18, at: now - 2 * H }); S.rests.push({ start: now - 20 * H, end: now - 12 * H }); S.notes.stuckStep = 2; save(); render(); });
  ok('tiles show live status', /^\$500 to spend \| \d+:\d\d [ap]m Concerta wears off \| 8h last night \| Step \d$/.test(await tiles()), await tiles());
  // V5.15 finish: long values step down a size so they fit; cards and tiles have a light-catching edge
  ok('tile values size by length', await p.evaluate(() => { const c = [...document.querySelectorAll('.ptile .tv')].map(e => e.className); return c[0] === 'tv' && c[1] === 'tv long'; }), await p.evaluate(() => [...document.querySelectorAll('.ptile .tv')].map(e => e.className + ':' + e.textContent).join(' ')));
  await p.evaluate(() => { S.money.start = { amount: 123456.78, setAt: Date.now() }; save(); render(); }); await p.waitForTimeout(150);
  ok('a six-digit balance still fits its tile', await p.evaluate(() => { const v = document.querySelector('.t-balance .tv'); return v.classList.contains('xl') && v.scrollWidth <= v.clientWidth; }));
  await p.evaluate(() => { S.money.start = { amount: 500, setAt: Date.now() - 3600e3 }; save(); render(); }); await p.waitForTimeout(150);
  ok('matte: no glow, gloss or gradient edges on cards, tiles, buttons or bars', await p.evaluate(() => {
    const cs = q => getComputedStyle(document.querySelector(q));
    return ['.hud', '.ptile', '.btn.primary', '.xpbar i', '.tviz i'].every(q => cs(q).boxShadow === 'none') && cs('.btn.primary').backgroundImage === 'none' && cs('.ptile').borderTopColor !== 'rgba(0, 0, 0, 0)' && cs('.hud').borderTopColor !== 'rgba(0, 0, 0, 0)' && cs('.ttl').backgroundImage === 'none';
  }));
  ok('every page sits on the same neutral surfaces (Rest’s resting state keeps its own)', await p.evaluate(() => {
    const el = document.documentElement, was = el.dataset.tab;
    const read = () => { const cs = getComputedStyle(el); return ['--bg', '--raise', '--line', '--fg'].map(v => cs.getPropertyValue(v).trim()).join(' '); };
    const vals = ['home', 'fuel', 'health', 'balance', 'stuck', 'rest'].map(t => { el.dataset.tab = t; return read(); });
    el.dataset.tab = 'resting'; const resting = read(); el.dataset.tab = was;
    return vals.every(v => v === vals[0]) && vals[0].startsWith('#0a0c0f') && resting !== vals[0];
  }));
  ok('date and time under the title', (await p.textContent('.hdate')).includes('Monday, Nov 30') && (await p.textContent('.hdate')).includes('7:30 pm'));

  // Coming up with dates
  const addComing = async (text, date) => {
    if (!(await p.locator('[data-keep="add-coming"]').count())) await p.locator('.listsec', { hasText: 'Coming up' }).locator('button:has-text("+ Add")').click();
    await p.fill('[data-keep="add-coming"]', text); if (date) await p.fill('[data-keep="addd-coming"]', date);
    await p.locator('.listsec', { hasText: 'Coming up' }).locator('button[type=submit]').click();
  };
  await addComing('Someday thing'); await addComing('Dentist', '2026-12-02'); await addComing('Pharmacy pickup', '2026-12-01');
  const coming = await p.locator('.listsec', { hasText: 'Coming up' }).locator('.item').allTextContents();
  ok('Coming up sorts by date with friendly labels', coming[0].includes('Pharmacy pickup') && coming[0].includes('Tomorrow') && coming[1].includes('Dentist') && coming[1].includes('Wed') && coming[2].includes('Someday'), coming.join(' | '));
  // Add to calendar
  await p.locator('.item .txt', { hasText: 'Dentist' }).click();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.sheet .btn:has-text("Add to calendar")')]);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  ok('calendar file: all-day on the date, reminder at 9 am', ics.includes('DTSTART;VALUE=DATE:20261202') && ics.includes('DTEND;VALUE=DATE:20261203') && ics.includes('SUMMARY:Dentist') && ics.includes('TRIGGER:PT9H') && ics.includes('\r\n'));
  await p.goBack(); await sheetGone(p);

  // Today items, the must from a task
  for (const t of ['Laundry', 'Reply to Sam', 'Book haircut']) {
    if (!(await p.locator('[data-keep="add-today"]').count())) await p.locator('.listsec', { hasText: 'Today' }).first().locator('button:has-text("+ Add")').click();
    await p.fill('[data-keep="add-today"]', t); await p.locator('.listsec').first().locator('button[type=submit]').click();
  }
  ok('no must yet: oldest items offered as picks', (await p.locator('.must .chip').allTextContents()).join('|').startsWith('Laundry'));
  await p.locator('.must .chip', { hasText: 'Laundry' }).click();
  ok('picking one makes it the must and takes it off Today', (await p.textContent('.must .task')) === 'Laundry' && !(await p.textContent('.listsec >> nth=0')).includes('Laundry'));
  await p.locator('.item .txt', { hasText: 'Book haircut' }).click();
  await p.click('.sheet .btn:has-text("Make it the must")'); await p.waitForTimeout(400);
  await p.click('.sheet .btn:has-text("Replace it")'); await p.waitForTimeout(400);
  ok('Make it the must swaps, and the old must goes back on Today', (await p.textContent('.must .task')) === 'Book haircut' && (await p.textContent('.listsec >> nth=0')).includes('Laundry'));
  await p.click('.must .mdone'); await p.waitForTimeout(400);
  ok('after the must: the next thing from Today', (await p.textContent('.nextup')).includes('Laundry'));
  await p.click('.nextup .btn:has-text("Done")'); await p.waitForTimeout(200);
  ok('ticking it moves to the next one', (await p.textContent('.nextup')).includes('Reply to Sam'));

  // Edit sheet: a future date moves a Today item to Coming up
  await p.locator('.item .txt', { hasText: 'Reply to Sam' }).click();
  await p.fill('[data-keep="it-text"]', 'Reply to Sam about Friday'); await p.fill('[data-keep="it-date"]', '2026-12-03');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone(p);
  ok('edit: new text and a future date move it to Coming up', (await p.locator('.listsec', { hasText: 'Coming up' }).textContent()).includes('Reply to Sam about Friday'));

  // Plan tomorrow (evening)
  ok('evening: Plan tomorrow shows', (await p.locator('.plan').count()) === 1 && (await p.textContent('.plan')).includes('Plan tomorrow'));
  await p.evaluate(() => { S.items.push({ id: 'x1', text: 'Vacuum', list: 'today', doneAt: null, created: 5 }, { id: 'x2', text: 'Old idea', list: 'today', doneAt: null, created: 6 }); save(); render(); });
  await p.click('.plan');
  await p.locator('.sheet .chip', { hasText: 'Vacuum' }).click();
  ok('tapping a suggestion fills tomorrow’s must', (await p.inputValue('[data-keep="plan-must"]')) === 'Vacuum');
  await p.locator('.sheet .sortrow', { hasText: 'Old idea' }).locator('.seg button', { hasText: 'Drop' }).click();
  await p.click('.sheet .btn.primary:has-text("Save plan")'); await sheetGone(p);
  let s = await p.evaluate(() => S);
  ok('plan saved: tomorrow’s must set, dropped item gone', s.musts.some(m => m.day === '2026-12-01' && m.text === 'Vacuum') && !s.items.some(i => i.text === 'Old idea') && !s.items.some(i => i.text === 'Vacuum'));
  ok('Home shows tomorrow’s must', (await p.textContent('.plan')).includes('Tomorrow’s must') && (await p.textContent('.plan')).includes('Vacuum'));

  // Next morning
  await p.clock.setFixedTime(new Date('2026-12-01T09:00:00-05:00')); await p.reload(); await p.waitForTimeout(400);
  ok('next morning: the planned must is today’s must', (await p.textContent('.must .task')) === 'Vacuum');
  const today = await p.locator('.listsec').first().textContent();
  ok('dated item arrives on Today on its day', today.includes('Pharmacy pickup') && today.includes('Today'), today.replace(/\s+/g, ' '));
  ok('daytime with nothing planned: no plan card', (await p.locator('.plan').count()) === 0);
  ok('page fits, nothing stray', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && !/undefined|NaN|\bnull\b/.test(document.getElementById('app').textContent)));
  await p.screenshot({ path: OUT + '/feat5.png' });
  console.log(R.join('\n')); console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 5).join('\n')); process.exit(1); });
