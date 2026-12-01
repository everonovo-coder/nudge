/* =====================================================================
   NUDGE SETTINGS
   Safe to change. Save the file, upload it, then reopen the app.
   Don't put anything private here if your repository is public:
   anything in this file is visible to anyone. Your entries are never
   stored in files; they stay on your phone.
   ===================================================================== */
const CONFIG = {
  name: 'Nudge',

  // A new day starts at this hour (24-hour clock). With 5, 1 am still
  // counts as the night before, so a late night doesn't wipe your day.
  dayStartsAt: 5,

  // Level: XP you start with, and XP needed to reach levels 2 to 10 (then +1000 a level).
  startXp: 15,
  levels: [40, 100, 190, 325, 525, 825, 1275, 1950, 2950],
  xpPerMust: 10,

  // Little sounds when you finish things (the phone's silent mode still wins).
  sounds: true,

  // ── Fuel ────────────────────────────────────────────────
  // Drinks you can pick. mg = typical caffeine; you can change it when logging.
  drinks: [
    { name: 'Coffee, brewed (1 cup)', mg: 96 },
    { name: 'Espresso (1 shot)', mg: 64 },
    { name: 'Black tea (1 cup)', mg: 48 },
    { name: 'Green tea (1 cup)', mg: 29 },
    { name: 'Energy drink (small can)', mg: 80 },
    { name: 'Energy drink (large can)', mg: 160 },
    { name: 'Cola (1 can)', mg: 33 },
    { name: 'Pre-workout (1 scoop, check label)', mg: 200 },
  ],
  caffeineHalfLifeHours: 5,   // average; real half-life varies a lot between people
  caffeineLimit: 400,         // mg a day, Health Canada's adult maximum (red tick on the gauge)
  gaugeMax: 500,              // top of the caffeine gauge
  feltBelow: 87,              // mg: about where a cup stops being felt

  // ── Health ──────────────────────────────────────────────
  sleepGoalHours: [7, 9],     // the shaded band on the sleep chart
  quickMoves: [
    { type: 'Walk', minutes: 10 },
    { type: 'Walk', minutes: 20 },
    { type: 'Stretch', minutes: 10 },
    { type: 'Workout', minutes: 30 },
  ],
  moveTypes: ['Walk', 'Workout', 'Stretch', 'Bike', 'Sport', 'Other'],
  // Quick resets on Health: one small move with a countdown. gentle: also offered late at night.
  resets: [
    { text: 'Stand up and stretch', minutes: 2, type: 'Stretch', gentle: true },
    { text: 'Shake out your arms and legs', minutes: 1, type: 'Other', gentle: true },
    { text: 'Slow neck and shoulder rolls', minutes: 2, type: 'Stretch', gentle: true },
    { text: 'Walk around your home', minutes: 3, type: 'Walk', gentle: true },
    { text: 'Step outside for some air', minutes: 3, type: 'Walk' },
    { text: 'Walk to the end of the street and back', minutes: 5, type: 'Walk' },
    { text: 'Go up and down the stairs', minutes: 3, type: 'Other' },
    { text: '10 squats or wall push-ups', minutes: 2, type: 'Workout' },
  ],

  // ── Balance ─────────────────────────────────────────────
  currency: 'CAD',
  salesTax: 13,               // % added to goals that have tax on (Ontario HST)
  goalCategories: ['Needs', 'Tools', 'Fun'],
  gamePlatforms: ['PS3', 'Wii', 'Switch'],
  entryTags: ['Food', 'Bills', 'Transport', 'Games'],   // tags offered when you log money (tags you make are added)

  // ── Home ────────────────────────────────────────────────
  planFrom: 18,         // "Plan tomorrow" shows on Home from this hour (24-hour clock)
  reminderHour: 9,      // calendar reminders for dated items go off at this hour that day
  refillWarnDays: 7,    // My meds turns amber, and the refill reminder goes off, this many days before you run out
  bedtime: '23:00',     // used for caffeine at bedtime until the Rest button has a week of sleep to go on

  // ── Other ───────────────────────────────────────────────
  backupEveryDays: 7,   // show a backup reminder after this many days
  minRestMinutes: 15,   // rest shorter than this isn't logged
};
