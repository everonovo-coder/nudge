// V5.3: must reminders, call and form mode, meds. Eastern time. Mon Nov 30 2026 is a Monday.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const fs = require('fs');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const at = s => new Date(s + '-05:00');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 1400 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', acceptDownloads: true, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const T = async s => { await p.clock.setFixedTime(at(s)); await p.evaluate(() => { render(); if (SHEET.name) renderSheet(); }); await p.waitForTimeout(150); };
  const ics = async click => { const [dl] = await Promise.all([p.waitForEvent('download'), click()]); return fs.readFileSync(await dl.path(), 'utf8'); };
  const txt = async sel => (await p.locator(sel).first().textContent()) || '';
  await p.clock.setFixedTime(at('2026-11-30T10:00:00'));
  await p.goto('http://127.0.0.1:8123/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);

  /* ── Call must ── */
  await p.fill('[data-keep="must-text"]', 'Call the clinic');
  await p.fill('[data-keep="must-why"]', '$50/mo');
  await p.click('.must .seg button:has-text("Call")');
  ok('Call shows phone, hours and have-ready fields', await p.locator('[data-keep="must-phone"]').count() === 1 && await p.inputValue('[data-keep="must-open"]') === '09:00' && await p.inputValue('[data-keep="must-close"]') === '17:00' && await p.locator('[data-keep="must-wkd"]').isChecked());
  ok('text typed before switching to Call is kept', await p.inputValue('[data-keep="must-text"]') === 'Call the clinic');
  await p.fill('[data-keep="must-phone"]', '1-800-555-0123');
  await p.fill('[data-keep="must-ready"]', 'Health card\nReferral letter\n\nAsk about the wait list');
  await p.click('.must button[type=submit]'); await p.waitForTimeout(200);
  ok('status: open now, closes 5 pm', (await txt('.must .callst')) === 'Open now · closes 5:00 pm' && await p.locator('.must .callst.open').count() === 1, await txt('.must .callst'));
  ok('call button is the main action, dials the number', (await p.getAttribute('.must a.callbtn', 'href')) === 'tel:18005550123' && (await p.getAttribute('.must a.callbtn', 'class')).includes('primary') && (await txt('.must a.callbtn')) === 'Call 1-800-555-0123');
  ok('Mark done is secondary for a call', !(await p.getAttribute('.must .mdone', 'class')).includes('primary'));
  ok('have-ready list, blank lines dropped', (await p.locator('.must .ready .check').allTextContents()).join('|') === 'Health card|Referral letter|Ask about the wait list');
  await p.locator('.must .ready .check').nth(1).click();
  ok('ticking an item is saved', await p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('nudge-local-v1')).musts[0].readyDone) === '[1]'));
  await p.fill('[data-keep="must-notes"]', 'Ref 4471, spoke to Dana');
  ok('notes save as you type', await p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')).musts[0].notes === 'Ref 4471, spoke to Dana'));
  await T('2026-11-30T16:30:00');
  ok('last hour: closes in 30 min', (await txt('.must .callst')) === 'Open now · closes in 30 min', await txt('.must .callst'));
  await T('2026-11-30T08:00:00');
  ok('before opening: Opens 9 am, call not primary', (await txt('.must .callst')) === 'Opens 9:00 am' && !(await p.getAttribute('.must a.callbtn', 'class')).includes('primary') && await p.locator('.must .movebtn').count() === 0);

  // Remind me
  await T('2026-11-30T10:00:00');
  await p.click('.must .mlinks button:has-text("Remind me")');
  ok('reminder time defaults to the next quarter hour after 30 min', await p.inputValue('[data-keep="rm-time"]') === '10:30');
  await p.fill('[data-keep="rm-time"]', '15:00');
  const mi = await ics(() => p.click('.sheet .btn:has-text("Add to calendar")'));
  ok('must reminder: timed event at 3 pm with an alarm', mi.includes('DTSTART:20261130T150000') && mi.includes('DTEND:20261130T151500') && mi.includes('TRIGGER:PT0S') && mi.includes('SUMMARY:Must: Call the clinic') && mi.includes('Call 1-800-555-0123') && !mi.includes('RRULE') && mi.includes('\r\n'), mi);
  await p.waitForTimeout(300);
  ok('header shows the reminder time', (await txt('.must .mlinks')).includes('Reminder 3:00 pm'));
  await p.click('.must .mlinks button:has-text("Reminder")'); await p.fill('[data-keep="rm-time"]', '09:00');
  await p.click('.sheet .btn:has-text("Add to calendar")'); await p.waitForTimeout(200);
  ok('a time that has passed is refused', (await txt('#toast')).includes('passed') && !(await p.evaluate(() => document.getElementById('sheet').hidden)));
  await p.goBack(); await p.waitForTimeout(300);

  // Closed for the day: move to the next open day
  await T('2026-11-30T18:00:00');
  ok('after close: opens tomorrow 9 am', (await txt('.must .callst')) === 'Closed now · opens tomorrow 9:00 am', await txt('.must .callst'));
  ok('offers to move it to tomorrow', (await txt('.must .movebtn')) === 'Move it to tomorrow');
  await p.click('.must .movebtn'); await p.waitForTimeout(300);
  const moved = await p.evaluate(() => S.musts.map(m => ({ day: m.day, text: m.text, phone: m.phone, notes: m.notes, ready: m.ready })));
  ok('moved: only on Dec 1, with phone, notes and list', moved.length === 1 && moved[0].day === '2026-12-01' && moved[0].phone === '1-800-555-0123' && moved[0].notes === 'Ref 4471, spoke to Dana' && moved[0].ready.includes('Health card'), JSON.stringify(moved));
  ok('today is free for another must; tomorrow shows it', await p.locator('[data-keep="must-text"]').count() === 1 && (await txt('.plan')).includes('Call the clinic'));
  await T('2026-12-01T09:30:00');
  ok('next day it is the must, open now', (await txt('.must .task')) === 'Call the clinic' && (await txt('.must .callst')).startsWith('Open now'));
  // Friday evening → Monday
  await p.evaluate(() => { S.musts = [{ day: '2026-12-04', text: 'Call clinic', why: '', doneAt: null, setAt: Date.now(), kind: 'call', phone: '555', open: '09:00', close: '16:00', weekdays: true }]; save(); });
  await T('2026-12-04T17:00:00');
  ok('Friday after close: opens Mon, move to Mon', (await txt('.must .callst')) === 'Closed now · opens Mon 9:00 am' && (await txt('.must .movebtn')) === 'Move it to Mon', await txt('.must .callst'));
  await T('2026-12-05T11:00:00');
  ok('Saturday: carry-over offered with the call details', (await txt('.must .carry')).includes('Call clinic'));
  await p.click('.must .carry'); await p.waitForTimeout(200);
  ok('carried must keeps phone and hours', (await txt('.must .callst')) === 'Closed now · opens Mon 9:00 am' && await p.locator('.must a.callbtn').count() === 1);

  // Making a list item the must clears the call details
  await p.evaluate(() => { S.items.push({ id: 'x1', text: 'Laundry', value: '', list: 'today', doneAt: null, created: Date.now() }); save(); render(); });
  await p.locator('.item .txt', { hasText: 'Laundry' }).click();
  await p.click('.sheet .btn:has-text("Make it the must")'); await p.waitForTimeout(400);
  await p.click('.sheet .btn:has-text("Replace it")'); await p.waitForTimeout(400);
  ok('replaced must has no call details left', (await txt('.must .task')) === 'Laundry' && await p.locator('.must .callst, .must a.callbtn, .must textarea').count() === 0 && (await p.getAttribute('.must .mdone', 'class')).includes('primary'));

  // Form must
  await p.click('.must .mlinks button:has-text("Edit")');
  await p.click('.must .seg button:has-text("Form")');
  await p.fill('[data-keep="must-link"]', 'example.org/apply');
  await p.fill('[data-keep="must-ready"]', 'Lease\nPay stubs');
  await p.click('.must button[type=submit]'); await p.waitForTimeout(200);
  ok('form must: open button with a full link, What you need', (await p.getAttribute('.must a.btn.primary', 'href')) === 'https://example.org/apply' && (await txt('.must .ready .k')) === 'What you need' && (await p.getAttribute('[data-keep="must-notes"]', 'placeholder')) === 'Where you left off');
  await p.click('.must .mlinks button:has-text("Edit")'); await p.click('.must .seg button:has-text("Task")'); await p.click('.must button[type=submit]'); await p.waitForTimeout(200);
  ok('back to a plain task removes the form details', await p.evaluate(() => { const m = mustFor(today()); return !m.kind && !m.link && !m.ready; }));

  // Plan tomorrow carries the call details
  await p.evaluate(() => { S.musts = [{ day: '2026-12-05', text: 'Call pharmacy', why: '', doneAt: null, setAt: Date.now(), kind: 'call', phone: '555-0199', open: '10:00', close: '18:00', weekdays: false }]; save(); render(); });
  await T('2026-12-05T20:00:00');
  await p.click('.plan'); await p.locator('.sheet .chip', { hasText: 'Carry: Call pharmacy' }).click(); await p.click('.sheet .btn:has-text("Save plan")'); await p.waitForTimeout(300);
  ok('plan tomorrow keeps phone and hours', await p.evaluate(() => { const m = mustFor('2026-12-06'); return m && m.phone === '555-0199' && m.weekdays === false && m.open === '10:00'; }));

  /* ── Meds ── */
  await p.evaluate(() => { localStorage.clear(); });
  await p.clock.setFixedTime(at('2026-11-30T10:00:00')); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(300);
  const secs = await p.locator('#app .sec .sl').allTextContents();
  ok('no meds yet: Add my med is in Right now, no separate section', !secs.includes('My meds') && await p.locator('.hud .addmed .btn', { hasText: 'Add my med' }).count() === 1, secs.join(','));
  await p.click('button:has-text("Add my med")');
  await p.selectOption('[data-keep="mm-item"]', 'Concerta (methylphenidate)');
  await p.fill('[data-keep="mm-dose"]', '30'); await p.fill('[data-keep="mm-time"]', '08:00');
  await p.fill('[data-keep="mm-supply"]', '30'); await p.fill('[data-keep="mm-pickup"]', '2026-11-10');
  const dose = await ics(() => p.click('.sheet .btn:has-text("Daily dose")'));
  ok('daily dose reminder repeats at 8 am', dose.includes('RRULE:FREQ=DAILY') && dose.includes('DTSTART:20261130T080000') && dose.includes('SUMMARY:Take Concerta 30 mg') && dose.includes('TRIGGER:PT0S'), dose);
  const refill = await ics(() => p.click('.sheet .btn:has-text("Refill")'));
  ok('refill reminder a week before running out (Dec 10)', refill.includes('DTSTART;VALUE=DATE:20261203') && refill.includes('SUMMARY:Refill Concerta') && refill.includes('TRIGGER:PT9H'), refill);
  await p.click('.sheet .btn:has-text("Save")'); await p.waitForTimeout(300);
  const secs2 = await p.locator('#app .sec .sl').allTextContents();
  ok('with a med set, My meds leads Right now (no separate section)', !secs2.includes('My meds') && await p.locator('.hud .mymeds.hero .mymed').count() === 1, secs2.join(','));
  ok('row: name, not logged, usual time, refill countdown', (await txt('.mymed .mmn')) === 'Concerta 30 mg' && (await txt('.mymed .mmt')) === 'usually 8:00 am' && (await txt('.mymed .mmr')) === '10 days' && await p.locator('.mymed .refill .bar').count() === 1 && await p.locator('.mymed .mmr.warn').count() === 0, await txt('.mymed .mmr'));
  await p.evaluate(() => go('home')); await p.waitForTimeout(200);
  // V5.18: Home's Now card has the dose with Took it, so the Fuel tile doesn't say it again
  ok('Home: Now card has the dose not logged yet; the tile doesn\u2019t repeat it', (await txt('.nowcard .nr.dose .nt')) === 'Concerta 30 mgusually 8:00 am' && await p.locator('.nowcard .nr.dose .btn', { hasText: 'Took it' }).count() === 1
    && !(await p.locator('.t-fuel .pts').textContent()).includes('Not taken'), await txt('.nowcard'));
  await p.evaluate(() => { S.auto.dose = false; render(); });
  ok('dose reminder off: no Now card, the tile says Not taken (2 h past usual time)', await p.locator('.nowcard').count() === 0 && (await p.locator('.t-fuel .pts').textContent()) === 'Not taken Concerta', await p.locator('.t-fuel .pts').textContent());
  await p.evaluate(() => { S.auto.dose = true; save(); render(); });
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(200);
  await p.click('.mymed .tookit'); await p.waitForTimeout(300);
  ok('Took it logs the dose', (await txt('.mymed .mmat')) === '10:00 am' && await p.evaluate(() => S.fuel.entries.filter(e => e.type === 'medication' && e.item.startsWith('Concerta') && e.dose === 30).length === 1) && (await txt('.mymed .link.more')) === '+ Another dose');
  ok('no rating right after the dose', await p.locator('.rate').count() === 0);
  // wear-off
  ok('state: kicks in ~11:30 am, with a meter', (await txt('.mymed .mmt')) === 'kicks in ~11:30 am' && await p.locator('.mymed .dose .bar').count() === 1, await txt('.mymed .mmt'));
  await T('2026-11-30T13:00:00');
  ok('state: active to ~8 pm', (await txt('.mymed .mmt')) === 'active to ~8:00 pm', await txt('.mymed .mmt'));
  await T('2026-11-30T19:20:00');
  ok('last hour: wears off in 40 min, amber', (await txt('.mymed .mmt')) === 'wears off in 40 min' && await p.locator('.mymed .mmt.soon').count() === 1, await txt('.mymed .mmt'));
  await p.evaluate(() => go('home')); await p.waitForTimeout(200);
  ok('Home tile: wears off 8 pm', (await p.locator('.t-fuel .pts').textContent()) === '8:00 pm Concerta wears off', await p.locator('.t-fuel .pts').textContent());
  await T('2026-11-30T20:30:00');
  ok('Home tile: fading after that', (await p.locator('.t-fuel .pts').textContent()) === 'Fading Concerta', await p.locator('.t-fuel .pts').textContent());
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(200);
  ok('Fuel: wearing off to ~10 pm', (await txt('.mymed .mmt')) === 'wearing off to ~10:00 pm', await txt('.mymed .mmt'));
  // rating
  ok('3 h after the dose, How did it work shows inside the med card', await p.locator('.hud .mymed .rate').count() === 1 && await p.locator('.hud.rate').count() === 0 && (await txt('.mymed .rate .k')) === 'How did it work today?');
  await p.click('.mymed .rate .seg button:has-text("Worked well")'); await p.waitForTimeout(150);
  await p.click('.mymed .rate .chip:has-text("Appetite down")'); await p.click('.mymed .rate .chip:has-text("Jittery")'); await p.click('.mymed .rate .chip:has-text("Jittery")');
  ok('effects toggle', await p.evaluate(() => JSON.stringify(S.fuel.entries.find(e => e.type === 'medication').effects) === '["Appetite down"]'));
  await p.click('.mymed .rate .btn:has-text("Done")'); await p.waitForTimeout(200);
  ok('Done hides it for the day', await p.locator('.rate').count() === 0);
  // the rating can be changed later from the dose's Edit entry sheet
  await p.locator('.card.list-card .tl.tap', { hasText: 'Concerta' }).click(); await p.waitForTimeout(200);
  ok('Edit entry shows how it worked, as rated', (await txt('.sheet h2')) === 'Edit entry' && (await txt('.sheet .seg button.on')) === 'Worked well' && await p.locator('.sheet .chip.acc', { hasText: 'Appetite down' }).count() === 1);
  await p.click('.sheet .seg button:has-text("Okay")'); await p.click('.sheet .chip:has-text("Headache")');
  await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  ok('a changed rating is saved', await p.evaluate(() => { const e = S.fuel.entries.find(x => x.type === 'medication'); return e.rating === 'okay' && JSON.stringify(e.effects) === '["Appetite down","Headache"]' && e.rated === true; }));
  await p.evaluate(() => { const e = S.fuel.entries.find(x => x.type === 'medication'); e.rating = 'well'; e.effects = ['Appetite down']; save(); render(); });
  await p.evaluate(() => { setOpen('fuel-doc', true); render(); });
  const sum = await txt('.sumtext');
  ok('doctor summary has how it worked and what you noticed', sum.includes('How it worked (1 day rated): well 1, okay 0, not much 0.') && sum.includes('Noticed: appetite down (1).'), sum);
  // bedtime caffeine (no sleep logged → 11 pm from settings)
  await p.evaluate(() => { S.fuel.entries.push({ id: 'c1', type: 'caffeine', item: 'Coffee', mg: 96, at: Date.now() - 6 * 3600e3 }); save(); render(); });
  const aria = () => p.evaluate(() => document.querySelector('svg.chart').getAttribute('aria-label'));
  const nums = await p.evaluate(() => { const bed = bedTs(); return [Math.round(cafAt(bed)), Math.round(cafAt(bed) + cafDose(96, (bed - Date.now()) / 36e5))]; });
  let bc = await aria();
  ok('curve gives bedtime caffeine (11 pm from settings), matching the model', bc.includes('About ' + nums[0] + ' mg caffeine at bedtime, 11:00 pm') && (await txt('svg.chart .bedv')) === nums[0] + ' mg', JSON.stringify(nums) + ' ' + bc);
  await p.click('.mini.more'); await p.waitForTimeout(150);
  bc = await aria();
  ok('+1 drink previews one more 96 mg drink at bedtime', bc.includes('or ' + nums[1] + ' mg with one more 96 mg drink now') && (await txt('svg.chart .bedv')) === nums[0] + ' → ' + nums[1] + ' mg' && await p.locator('svg.chart .ghost').count() === 1, bc);
  await p.click('.mini.more'); await p.waitForTimeout(150);
  ok('tap again hides it', await p.locator('svg.chart .ghost').count() === 0);
  // refill warning
  await p.evaluate(() => { myMeds()[0].pickup = '2026-11-05'; save(); render(); });
  ok('5 days left: amber bar and days', (await txt('.mymed .mmr')) === '5 days' && await p.locator('.mymed .mmr.warn').count() === 1 && await p.locator('.mymed .refill.warn .bar').count() === 1, await txt('.mymed .mmr'));
  await p.evaluate(() => go('home')); await p.waitForTimeout(200);
  ok('Home tile warns from the same day as My meds', (await p.locator('.t-fuel .pts').textContent()) === '5 days Concerta refill', await p.locator('.t-fuel .pts').textContent());
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(200);
  await p.evaluate(() => { myMeds()[0].pickup = '2026-11-01'; save(); go('home'); });
  await p.waitForTimeout(200);
  ok('Home tile: refill comes first at 1 day left', (await p.locator('.t-fuel .pts').textContent()) === '1 day Concerta refill', await p.locator('.t-fuel .pts').textContent());
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(200);
  await p.click('.mymed button:has-text("Picked up")'); await p.waitForTimeout(200);
  ok('Picked up restarts the countdown', (await txt('.mymed .mmr')) === '30 days');
  // guide
  await p.click('button:has-text("Med guide")'); await p.waitForTimeout(300);
  const heads = await p.locator('#app .sec .sl').allTextContents();
  ok('guide: your med first, then stimulants and non-stimulants', heads.join('|') === 'Your med|Stimulants|Non-stimulants', heads.join('|'));
  ok('11 meds, yours open and on top', await p.locator('.gcard').count() === 11 && (await txt('.gcard summary b')) === 'Concerta' && await p.locator('.gcard details[open]').count() === 1);
  ok('card shows type and timing', (await txt('.gcard summary span')) === 'Stimulant · methylphenidate · Kicks in after about 1.5 hours. Lasts 10 to 12 hours.', await txt('.gcard summary span'));
  const strat = p.locator('.gcard', { hasText: 'Strattera' });
  await strat.locator('summary').click();
  ok('non-stimulant timing and missed-dose rule', (await strat.textContent()).includes('Builds up over 1 to 4 weeks') && (await strat.textContent()).includes('don’t go over your total daily dose in 24 hours'));
  ok('help card present', (await txt('.ghelp')).includes('Call 911'));
  ok('guide fits 360 px', await p.evaluate(() => document.getElementById('app').scrollWidth <= innerWidth));
  await p.screenshot({ path: OUT + '/v53-guide.png', fullPage: false });
  await p.goBack(); await p.waitForTimeout(300);
  ok('back returns to Fuel', (await txt('.phead .ttl')) === 'Fuel');
  ok('Fuel fits 360 px', await p.evaluate(() => document.getElementById('app').scrollWidth <= innerWidth));
  await p.screenshot({ path: OUT + '/v53-fuel.png' });

  // A call must on screen at 360
  await p.evaluate(() => { S.musts = [{ day: today(), text: 'Call the clinic', why: '$50/mo', doneAt: null, setAt: Date.now(), kind: 'call', phone: '1-800-555-0123', open: '09:00', close: '17:00', weekdays: true, ready: 'Health card\nReferral letter', notes: 'Ref 4471' }]; save(); go('home'); });
  await T('2026-11-30T14:00:00');
  ok('Home fits 360 px with a call must', await p.evaluate(() => document.getElementById('app').scrollWidth <= innerWidth));
  await p.screenshot({ path: OUT + '/v53-home.png' });
  await p.click('.must .mdone'); await p.waitForTimeout(500);
  ok('done call must keeps the notes visible', (await txt('.must .mnotes')) === 'Ref 4471' && await p.locator('.must a.callbtn').count() === 0);

  // patch notes
  await p.evaluate(() => { S.seenVersion = '5.2'; save(); render(); });
  const V = await p.evaluate(() => VERSION);
  ok('Updated to line shows the current version', (await txt('.updated')).includes('Updated to V' + V));
  await p.click('.brandline .ver'); await p.waitForTimeout(200);
  ok('notes start with the current version', (await p.locator('.note-card .nv').first().textContent()) === 'V' + V);

  ok('no page errors', errs.length === 0, errs.join(' / '));
  console.log(R.join('\n')); console.log(R.filter(r => r.startsWith('PASS')).length + '/' + R.length);
  await b.close();
})();
