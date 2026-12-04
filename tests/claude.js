// V5.4: Send to Claude and richer add links.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const link = pack => BASE + '#add=' + Buffer.from(JSON.stringify(pack)).toString('base64url');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 1000 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<p>project</p>' }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const txt = async sel => (await p.locator(sel).first().textContent()) || '';
  await p.clock.setFixedTime(new Date('2026-11-30T15:00:00-05:00'));
  await p.goto(BASE); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const H = 3600e3, now = Date.now();
    S.musts.push({ day: today(), text: 'Call the clinic', why: '$50/mo', doneAt: null, setAt: now, kind: 'call', phone: '1-800-555-0123', open: '09:00', close: '17:00', weekdays: true, notes: 'Ref 4471\nCall back Thu' });
    S.musts.push({ day: addDays(today(), 1), text: 'Send the form', why: '', doneAt: null, setAt: now });
    S.items.push({ id: 'a', text: 'Laundry', value: '', list: 'today', doneAt: null, created: now });
    S.items.push({ id: 'b', text: 'Dentist', value: '', date: '2026-12-02', list: 'coming', doneAt: null, created: now });
    S.items.push({ id: 'c', text: 'Groceries', value: '', list: 'today', doneAt: now - H, created: now - 2 * H });
    S.rests.push({ start: now - 16 * H, end: now - 8 * H });
    S.fuel.meds.push({ id: 'm1', item: 'Concerta (methylphenidate)', dose: 30, time: '08:00', supply: 30, pickup: '2026-11-10' });
    S.fuel.entries.push({ id: 'v', type: 'medication', item: 'Concerta (methylphenidate)', dose: 30, at: now - 7 * H, rating: 'well', effects: ['Appetite down'], rated: true });
    S.fuel.entries.push({ id: 'k', type: 'caffeine', item: 'Coffee', mg: 96, at: now - 5 * H });
    S.money.start = { amount: 500, setAt: now - H };
    S.notes.stuckStep = 2; save(); render();
  });
  await p.click('.foot button:has-text("Send to Claude")'); await p.waitForTimeout(300);
  const up = await txt('.sheet .sumtext');
  const want = ['Nudge update · Mon Nov 30, 3:00 pm (V5.20.1)',
    'Must today: Call the clinic ($50/mo) · call 1-800-555-0123, open 9:00 am to 5:00 pm on weekdays · notes: Ref 4471 / Call back Thu — not done yet',
    'Tomorrow’s must: Send the form', 'Today (1): Laundry', 'Coming up (1): Dentist (Wed Dec 2)', 'Done, last 7 days (1): Groceries',
    'Rest: off', 'Last night: 8h, 11:00 pm to 7:00 am',
    'Meds today: Concerta 30 mg at 8:00 am, worked well, noticed appetite down',
    'My med: Concerta 30 mg, usually 8:00 am, refill: 10 days left (runs out Thu Dec 10)',
    'Caffeine today: 96 mg from 1 drink, last at 10:00 am', 'Stuck: step 3 of 7', 'Level 1 · 15 XP'];
  const missing = want.filter(w => !up.includes(w));
  ok('update has the must, lists, sleep, meds, caffeine', missing.length === 0, missing.join(' || ') + '\n' + up);
  ok('no money in the update', !/\$500|balance|spend|Balance/i.test(up.replace('$50/mo', '')));
  await p.click('.sheet .row-btns button:has-text("Copy")'); await p.waitForTimeout(200);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  ok('Copy puts the update on the clipboard', clip === up);
  ok('no project link yet: Copy is the main button, link fold open', (await p.getAttribute('.sheet .row-btns button:has-text("Copy")', 'class')).includes('primary') && await p.locator('[data-keep="proj-url"]').count() === 1 && await p.locator('.sheet a.btn').count() === 0);
  await p.fill('[data-keep="proj-url"]', 'https://example.com/x'); await p.click('.sheet button:has-text("Save link")'); await p.waitForTimeout(150);
  ok('only claude.ai links are saved', (await txt('#toast')).includes('claude.ai link') && await p.evaluate(() => !S.notes.projectUrl));
  await p.fill('[data-keep="proj-url"]', 'https://claude.ai/code/project/test-project'); await p.click('.sheet button:has-text("Save link")'); await p.waitForTimeout(300);
  ok('saved: one-tap button opens the project', (await p.getAttribute('.sheet a.btn.primary', 'href')) === 'https://claude.ai/code/project/test-project' && (await txt('.sheet a.btn.primary')) === 'Copy and open my project' && (await txt('.sheet .sec .sl')) === 'Project link' && (await txt('.sheet .sec .sr')) === 'saved');
  await p.evaluate(() => navigator.clipboard.writeText('old'));
  const [pop] = await Promise.all([ctx.waitForEvent('page'), p.click('.sheet a.btn.primary')]);
  await p.waitForTimeout(300);
  ok('one tap copies and opens the project', pop.url() === 'https://claude.ai/code/project/test-project' && (await p.evaluate(() => navigator.clipboard.readText())) === up);
  await pop.close();
  ok('sheet fits 360 px', await p.evaluate(() => { const s = document.querySelector('.sheet'); return s.scrollWidth <= s.clientWidth + 1; }));
  await p.screenshot({ path: OUT + '/claude-sheet.png' });
  await p.goBack(); await p.waitForTimeout(300);

  // Add link from the project: a call must for tomorrow... (tomorrow already has one → goes on Today), so use Dec 2
  const pack = { v: 1, id: 'proj-2026-11-30-a', title: 'From your project',
    must: { day: '2026-12-02', text: 'Call the pharmacy', why: '', kind: 'call', phone: '555-0199', open: '10:00', close: '18:00', weekdays: false, ready: 'Health card\nRx number' },
    items: [{ text: 'Book the renewal', list: 'coming', date: '2026-12-03' }, { text: 'Pay phone bill', date: '2026-11-30' }],
    meds: [{ item: 'Concerta (methylphenidate)', dose: 40 }, { item: 'Intuniv XR (guanfacine)', dose: 1, time: '21:00', supply: 30, pickup: '2026-11-20' }] };
  await p.goto('about:blank'); await p.goto(link(pack)); await p.waitForTimeout(500);
  const rows = await p.locator('.sheet .tl').allTextContents();
  ok('preview lists the call must, dated items and the new med', rows.some(r => r.includes('Call the pharmacy · call 555-0199 · Wed Dec 2')) && rows.some(r => r.startsWith('Coming up') && r.includes('Book the renewal · Thu Dec 3')) && rows.some(r => r.startsWith('Today') && r.includes('Pay phone bill')) && rows.some(r => r.includes('Intuniv XR 1 mg · 9:00 pm')) && rows.some(r => r.includes('Concerta 40 mg (already set up, skipped)')), rows.join(' | '));
  await p.click('.sheet .btn:has-text("Add")'); await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ m: mustFor('2026-12-02'), items: S.items.map(i => [i.text, i.list, i.date || '']), meds: S.fuel.meds.map(m => [m.item, m.dose, m.time, m.supply, m.pickup]) }));
  ok('call must arrives with number, hours and checklist', st.m && st.m.kind === 'call' && st.m.phone === '555-0199' && st.m.open === '10:00' && st.m.close === '18:00' && st.m.weekdays === false && st.m.ready === 'Health card\nRx number', JSON.stringify(st.m));
  ok('dated item goes to Coming up, today-dated to Today', JSON.stringify(st.items).includes('["Book the renewal","coming","2026-12-03"]') && JSON.stringify(st.items).includes('["Pay phone bill","today","2026-11-30"]'), JSON.stringify(st.items));
  ok('new med added, existing Concerta left as it was', st.meds.length === 2 && st.meds[0][1] === 30 && JSON.stringify(st.meds[1]) === '["Intuniv XR (guanfacine)",1,"21:00",30,"2026-11-20"]', JSON.stringify(st.meds));
  await p.goto('about:blank'); await p.goto(link(pack)); await p.waitForTimeout(500);
  await p.click('.sheet .btn:has-text("Add")'); await p.waitForTimeout(300);
  ok('same link twice: Already added', (await txt('#toast')).includes('Already added'));
  // junk in a pack is ignored, not saved
  const junk = { v: 1, id: 'junk-1', must: { day: 'tomorrow', text: 'Something', kind: 'fax', open: '9am', close: 5 }, meds: [{ item: '' }, { dose: 5 }] };
  await p.goto('about:blank'); await p.goto(link(junk)); await p.waitForTimeout(500);
  await p.click('.sheet .btn:has-text("Add")'); await p.waitForTimeout(300);
  const j = await p.evaluate(() => ({ m: S.musts.find(x => x.text === 'Something') || S.items.find(x => x.text === 'Something'), meds: S.fuel.meds.length }));
  ok('bad fields are dropped: no kind, no hours, no empty meds', j.m && !j.m.kind && !j.m.open && j.meds === 2, JSON.stringify(j));

  const clash = { v: 1, id: 'clash-1', must: { day: '2026-12-01', text: 'Another must' } };
  await p.goto('about:blank'); await p.goto(link(clash)); await p.waitForTimeout(500);
  ok('preview says when a must will go on Today instead', (await p.locator('.sheet .tl').allTextContents()).join('|').includes('TodayAnother must · Tue Dec 1 (that day already has a must)'), (await p.locator('.sheet .tl').allTextContents()).join('|'));
  await p.click('.sheet .btn:has-text("Add")'); await p.waitForTimeout(300);
  ok('and it does', await p.evaluate(() => mustFor('2026-12-01').text === 'Send the form' && S.items.some(i => i.text === 'Another must' && i.list === 'today')));
  // Backup page
  await p.goto(BASE); await p.waitForTimeout(300);
  await p.evaluate(() => go('backup')); await p.waitForTimeout(300);
  ok('Backup page has the project section with Send to Claude', (await txt('#app')).includes('Your ADHD project') && await p.locator('#app button:has-text("Send to Claude")').count() === 1);
  ok('Home fits 360 px', await p.evaluate(() => { go('home'); return document.getElementById('app').scrollWidth <= innerWidth; }));
  ok('no page errors', errs.length === 0, errs.join(' / '));
  console.log(R.join('\n')); console.log(R.filter(r => r.startsWith('PASS')).length + '/' + R.length);
  await b.close();
})();
