'use strict';
/* =====================================================================
   PATCH NOTES: what changed in each version, newest first.
   Open it by tapping the version next to the title on Home.
   When you release a new version, add it at the top of NOTES.
   ===================================================================== */
const NOTES = [
  { v: '5.20.1', date: 'Dec 3', items: [
    'Tidier look: the first label on every card is in the same small capitals, on Status, Backup, the Med guide and Quick reset too.',
    'Health: movement is in Health’s own colour, like sleep. Section titles read Sleep, Movement and Last 7 days, with their numbers on the right like every other page.',
    'Fuel: Med guide shows once when you haven’t added a med yet.',
    'Counts say 1 night, 1 game, 1 day instead of 1 nights, and Status shows the day you started.',
    'Small fixes at 360 px: Auto’s 10 days fits on one line, and a section’s number on the right is no longer cut off.',
  ] },
  { v: '5.20', date: 'Dec 3', items: [
    'Credit card: Safe to spend counts pay you expect before the bill is due.',
    'Give a revenue stream an expected amount, how often it comes, and a Next pay date. Each payment after today and on or before the card’s due date counts. Pay due today counts once you log it.',
    'The card shows how much expected pay it’s counting, and by when.',
  ] },
  { v: '5.19', date: 'Dec 3', items: [
    'Credit card: Safe to spend. It’s the lower of what your balance could still pay off after what you owe, and what’s left of your own monthly limit.',
    'Set a monthly limit in Card settings (optional). Once there’s a statement day, the month runs from statement to statement.',
    'The purchase sheet shows what’s safe to spend, and a purchase over it says by how much. Nothing is blocked.',
  ] },
  { v: '5.18.2', date: 'Dec 3', items: [
    'Balance: the credit card is plainer and its number smaller, so it reads as separate from your balance.',
    'Card activity sits right under the card instead of near the bottom.',
    'Over time starts at your first week with anything in it (three weeks at least), instead of always six, so a short history isn’t squeezed to one side.',
    'Under the charts, each label stays on the same line as its number, and what you owe on the card has its own line.',
  ] },
  { v: '5.18.1', date: 'Dec 3', items: [
    'Balance, Over time: the card line is light grey instead of amber, so amber only means money out.',
  ] },
  { v: '5.18', date: 'Dec 3', items: [
    'Auto: one page for what Nudge does by itself, at the bottom of Home. It all runs on this phone, while Nudge is open.',
    'Repeating items: Daily, Weekly or Monthly in an item\u2019s Edit, or + Add on Auto. Tick one and the next one waits in Coming up on its own date. A small loop marks them.',
    'At: an item can have a time. On its day it waits at the bottom of Today until then, then moves to the top.',
    'A call must whose hours have passed moves itself to the next open day that has no must, once. Home says so once, with Did it if you already had.',
    'Dose reminder: from your usual time until you log it, Home shows your med with Took it. With no usual time set, it uses when you usually log it. \u00d7 hides it for the day.',
    'Refill: extra doses you log bring the run-out date forward. Auto sets how many days ahead it warns.',
  ] },
  { v: '5.17.1', date: 'Dec 2', items: [
    'Balance, Over time: what you owe on the credit card is a second line on the spendable chart, with its amount in the readout.',
  ] },
  { v: '5.17', date: 'Dec 2', items: [
    'Balance has a credit card. Set your limit, statement day and due day, then log purchases and refunds on it.',
    'The card shows what you owe, what’s left of your limit, and what’s due from the last statement and by when.',
    'Pay takes the money out of your balance in the same tap, and shows on both. Changing or deleting it on one changes the other.',
  ] },
  { v: '5.16.1', date: 'Dec 2', items: [
    'Cleaner colours. Every page now sits on the same neutral charcoal instead of a dark tint of its own colour. The page colour stays on buttons, bars, labels and the title stroke.',
  ] },
  { v: '5.16', date: 'Dec 2', items: [
    'Matte instead of glossy. Cards, tiles and buttons are flat colour with a thin edge; no gloss, gradient edges, background lights or glow.',
    'The bold sizes stay: large titles and numbers, spaced-capital labels, taller Home tiles.',
  ] },
  { v: '5.15.1', date: 'Dec 2', items: [
    'Less glow. Only the top card and the main button glow now, and more softly. Bars, Fuel’s curve and gauge, and the title stroke are flat.',
  ] },
  { v: '5.15', date: 'Dec 1', items: [
    'A new finish on the same layout and colours. Card edges catch the light in each page’s colour, and two soft lights sit behind each page.',
    'Big numbers are larger and finer, page titles are larger, and small labels are spaced capitals.',
    'Main buttons are glossy with a coloured glow under them. Bars glow, and so does Fuel’s caffeine curve.',
    'Home tiles are taller, with the value up front and a colour chip behind each icon.',
  ] },
  { v: '5.14.1', date: 'Dec 1', items: [
    'Fuel: with no usual time set for a med, Took it goes across the card instead of leaving a gap beside it.',
  ] },
  { v: '5.14', date: 'Dec 1', items: [
    'Fewer words. Each Home tile leads with one big number: money to spend, when your med wears off or days to a refill, last night’s sleep, your Stuck step.',
    'Your med card is a bar from when you took it to when it wears off, and the refill is a bar of days left.',
    'The explanations under buttons and charts are gone. Fuel’s chart key is under Key and sources.',
    'Pages slide in from the right and back out to the left. Ticking an item off fills the circle, strikes it through and folds it into Done.',
    'After Mark done, the XP bar fills from where it was. The must card has a slow light across it, the Rest dot breathes, and the now point on Fuel’s chart pulses.',
    'Tiles, buttons and rows answer when you press them. With reduced motion on in your phone’s settings, all of this stays still.',
  ] },
  { v: '5.13.1', date: 'Dec 1', items: [
    'Home tiles: the bars sit at the bottom of each tile, so they line up across a row whatever the text.',
    'The sleep goal on the Health tile is a lighter stretch of the bar instead of a box.',
    'The Fuel tile’s bar shows what its line says: days of your med left before a refill, today’s dose, or caffeine.',
  ] },
  { v: '5.13', date: 'Dec 1', items: [
    'Fixes: a time you pick with At on Fuel is for one log only, and Fuel always opens on now. An afternoon or evening rest isn’t counted as last night, and a night you woke up in counts in full. The must’s Opens and Closes each have their own line.',
    'Past days: on Fuel, the list under Log follows the chart, so Prev reaches yesterday’s drinks and doses to fix them. On Health, tap a day on Movement · 7 days to see and change its moves.',
    'How did it work now sits inside your med’s card, and you can change the rating later from the dose’s Edit entry.',
    'A must marked done by mistake has Not done. Goals, streams and games: tap one to change it, Delete is inside, Undo after. Renaming a stream moves its entries too. Goals show their category and date. Entries past the first 60 are under Show more.',
    'Caffeine is orange everywhere on Fuel, and your meds sit on top of the chart, as on the page. Movement · 7 days has a scale like Sleep.',
    'Charts and bars build up when a page opens, then stay still. Home tiles have a small picture each: your dose, last night against your sleep goal, goals covered, and the Stuck steps.',
    'Less repeated: Fuel’s Last 7 days is gone, Recent leaves out your own meds, and Status lost its old Pages row. Sheets read the same everywhere, and pop-up boxes are now sheets.',
  ] },
  { v: '5.12', date: 'Dec 1', items: [
    'Fuel: your meds lead Right now, with Took it, how far through today’s dose you are, and the refill countdown. Caffeine comes after, smaller.',
    'Caffeine is labelled: mg in body on the gauge, Caffeine today on the bar.',
    'One chart instead of two. The Timeline sits right under Right now: caffeine solid up to now and dashed after, bedtime with what’s left, your meds and when caffeine is felt. +1 drink is on it.',
    'Caffeine felt is shown one way only, the green band, so the times agree.',
  ] },
  { v: '5.11', date: 'Dec 1', items: [
    'Fuel: tap anything in Today to change what it was, how much and when, or to delete it. Undo puts it back.',
    'If it’s one of your usuals, tick Change my usual too to fix the usual at the same time.',
    'My usual: tap Edit, then tap a usual to change its name or amount, or to remove it.',
  ] },
  { v: '5.10', date: 'Dec 1', items: [
    'Fuel: Right now is mostly pictures now. Beside the gauge, Today shows what you’ve had against 400 mg as a bar that turns red at the limit.',
    'Under it, a curve of caffeine through the day: solid up to now, dashed after. The dotted line is where it stops being felt, with the time it drops under it, and the moon is bedtime with what’s left then.',
    'Tap +1 drink to see what one more of your usual drink now would do to the curve and to bedtime.',
  ] },
  { v: '5.9.1', date: 'Dec 1', items: [
    'Fuel: the 400 mg daily limit moved off the gauge. It counts what you drink in a day, while the gauge shows what’s in your body now, so it’s now Had today beside the gauge, like 195 of 400 mg. It turns red at the limit.',
    'Under 87 mg is now called Felt until: about when your caffeine stops being felt.',
    'Today’s peak keeps its time together on one line, and small amounts at bedtime say a quarter of a coffee when that’s closer than a third.',
  ] },
  { v: '5.9', date: 'Dec 1', items: [
    'Balance: + Money in and − Money out sit in the top frame. Each opens Log money with In or Out already picked, and closes when you tap Add.',
    'Setting your balance with Adjust balance no longer resets In and Out. They now count every entry.',
  ] },
  { v: '5.8', date: 'Dec 1', items: [
    'Movement on Health: tap Start moving when you start and Done when you stop. It times itself, then one tap says what it was.',
    'Stuck? Quick reset: one small move with a countdown, like a stretch or a short walk. Tap Another for a different one. Late at night it only offers gentle ones.',
    'Already moved? Log it still has the quick picks and the form. Tap any move to change its type, minutes or time, or to delete it.',
  ] },
  { v: '5.7', date: 'Dec 1', items: [
    'Balance: tap an entry to change its amount, date, In or Out, stream, tag or note, or to delete it.',
    'Tags: pick one when you log money (Food, Bills, Transport, Games, or a new one of your own). A sold game can have one too.',
    'By tag, under Over time: what you spent or earned with each tag in the last 30 days, 12 months or all time, biggest first.',
  ] },
  { v: '5.6', date: 'Dec 1', items: [
    'Balance: Over time, under Goals. A line shows Spendable each day, with a dashed line for what all your goals cost. Columns show money in and out each week, or each month once there’s more than 16 weeks of it.',
    'Tap a week (or month) to see what came in, what went out, and Spendable at the end of it.',
    'Revenue streams: each stream shows its share of all money in.',
  ] },
  { v: '5.5', date: 'Dec 1', items: [
    'Health: each night now sits under the day you went to bed, so 11 pm Monday to 7 am Tuesday is Monday night. A bedtime after midnight still counts as the night before.',
    'Tap a bar on the sleep chart, then Edit this night to change its date or times, or delete it. Empty nights have Add this night.',
  ] },
  { v: '5.4', date: 'Dec 1', items: [
    'Send to Claude (bottom of Home, and on Backup): copies a short update for your ADHD project with your must, lists, sleep, meds and caffeine. Money stays out. Save your project link once and one tap copies it and opens the project.',
    'Add links from the project can now bring a call or form must with its number, hours and checklist, dated Coming up items, and your meds for My meds.',
  ] },
  { v: '5.3', date: 'Nov 30', items: [
    'Remind me on the must: puts it in your calendar at a time you pick, so you get a reminder even with Nudge closed.',
    'A must can be a call: tap to call, whether they’re open right now, what to have ready, and a notes box for the reference number. If they’re closed for the day, one tap moves it to the next day they’re open.',
    'A must can be a form: a button to open it, what you need, and where you left off.',
    'My meds on Fuel: one tap for Took it, a refill countdown, and calendar reminders for your daily dose and your refill.',
    'A few hours after a dose, Fuel asks how it worked and what you noticed. It goes into the doctor summary.',
    'Wear-off heads-up on Fuel and the Home tile, and how much caffeine will still be in you at bedtime.',
    'Med guide: how each ADHD med sold in Canada works, how to take it, side effects, what changes it, missed doses, and when to get help.',
  ] },
  { v: '5.2', date: 'Nov 30', items: [
    'Patch notes: tap the version next to the title on Home to see what changed in each version.',
    'After an update, Home shows "Updated to" with the new version once, with a link to what’s new.',
  ] },
  { v: '5.1', date: 'Nov 30', items: [
    'XP comes from musts only, including XP carried over from the old Nudge. Check-in and Lock In points are no longer counted.',
  ] },
  { v: '5.0', date: 'Nov 30', items: [
    'Home tiles show a live line: money to spend, what’s active in Fuel, last night’s sleep, your Stuck step.',
    'Coming up items can have a date. They sort by date and move to Today on their day.',
    'Tap any item to edit it, change its date, make it the must, add it to your calendar, or delete it.',
    'Add to calendar saves an all-day event with a 9 am reminder for your calendar app.',
    'No must yet? Your oldest items are offered as one-tap picks.',
    'After the must is done, the next thing from Today shows with a Done button.',
    'From 6 pm, Plan tomorrow: set tomorrow’s must and sort what’s left into Tomorrow, Later or Drop.',
    'Date and time under the title, icons on the tiles, counts on Today and Coming up.',
  ] },
  { v: '4.8', date: 'Nov 30', items: ['The version lines up with the title.'] },
  { v: '4.7', date: 'Nov 30', items: ['Pull down from the top of a page and let go to refresh.'] },
  { v: '4.6', date: 'Nov 30', items: ['The version shows next to the title on Home.'] },
  { v: '4.5', date: 'Nov 30', items: [
    'Nudge checks for updates when you come back to it and switches to the new version by itself, never while you’re typing.',
  ] },
  { v: '4.4', date: 'Nov 30', items: [
    'Add links: a link (or code pasted on the Backup page) adds a must and items without replacing anything.',
    'Done always shows your 5 most recent items.',
  ] },
  { v: '4.3', date: 'Nov 30', items: [
    'Health: last night is your most recent sleep, whatever time you woke. Each bar sits under the day you woke up.',
  ] },
  { v: '4.2', date: 'Nov 30', items: [
    'Fuel: the log form shows right away when there’s nothing to tap yet, and stays open after you use it.',
    '"Back to now" only appears after you change the time.',
  ] },
  { v: '4.1', date: 'Nov 30', items: [
    'Fixed Fuel breaking right after an update. Each update now loads as a matched set of files.',
    'If a page ever hits an error, it says so on screen instead of breaking.',
  ] },
  { v: '4.0', date: 'Nov 30', items: [
    'Rebuilt to match your Nudge: Home as the hub with tiles, Status for your level, a Rest page with the dial.',
    'Fuel leads with Right now: the caffeine gauge beside what medication is active.',
    'Health is sleep and movement only. Stuck has the step ring. Balance is back to the Nov 28 layout.',
    'Check-in, the bottom tab bar and food logging are gone.',
  ] },
  { v: '3.0', date: 'Nov 30', items: [
    'Friendlier look: rounded cards, plain wording, bigger text.',
    'Fixed the bottom bar jumping while scrolling, in Samsung Internet and in Firefox.',
  ] },
  { v: '2.0', date: 'Nov 30', items: ['Brought over Fuel, Health, Balance and Stuck from the old Nudge pages.'] },
  { v: '1.0', date: 'Nov 30', items: [
    'First version that runs on the phone with no Claude: one must a day, quick logs, Rest, works offline, backup and restore.',
  ] },
];

PAGES.notes = {
  theme: 'home',
  render() {
    S.seenVersion = VERSION; save();
    return [
      pageHead('Patch notes', 'You’re on V' + VERSION),
      NOTES.map(n => h('section', { class: 'card note-card' + (n.v === VERSION ? ' cur' : '') },
        h('div', { class: 'qhead' },
          h('span', { class: 'nv', text: 'V' + n.v }),
          h('span', { class: 'k', text: n.v === VERSION ? 'This version · ' + n.date : n.date })),
        h('ul', { class: 'notes' }, n.items.map(t => h('li', { text: t }))))),
    ];
  },
};

// Compares versions part by part, so 5.10 is newer than 5.9 and 5.9.1 is newer than 5.9.
// Returns a positive number when a is newer, negative when b is newer, 0 when they match.
function verCmp(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}
// After an update, Home shows a one-time line with the new version. Never on a first install,
// and not when the app is on an older version than the one last seen.
function updatedNote() {
  if (!S.seenVersion || verCmp(VERSION, S.seenVersion) <= 0) return null;
  return h('div', { class: 'card updated' },
    h('button', { class: 'un', type: 'button', onclick: () => go('notes') }, h('b', { text: 'Updated to V' + VERSION }), h('span', { text: 'See what’s new ›' })),
    h('button', { class: 'x', type: 'button', 'aria-label': 'Dismiss', onclick: () => { S.seenVersion = VERSION; commit(); } }, '×'));
}
