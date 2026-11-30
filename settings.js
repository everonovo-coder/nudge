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

  // Shown under the must once it's done. Use '' to show nothing.
  afterDone: 'Tick it off in Finch.',

  // Little sounds when you finish things (the phone's silent mode still wins).
  sounds: true,

  // ── Stuck ───────────────────────────────────────────────
  stuckMinutes: 2,      // the "just start" timer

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
  caffeineDailyGuide: 400,    // mg a day, Health Canada's guidance for most adults

  // ── Health ──────────────────────────────────────────────
  sleepGoalHours: [7, 9],     // the shaded band on the sleep chart
  quickMoves: [
    { type: 'Walk', minutes: 10 },
    { type: 'Walk', minutes: 20 },
    { type: 'Stretch', minutes: 10 },
    { type: 'Workout', minutes: 30 },
  ],
  moveTypes: ['Walk', 'Workout', 'Stretch', 'Bike', 'Sport', 'Other'],

  // ── Balance ─────────────────────────────────────────────
  currency: 'CAD',
  salesTax: 13,               // % added to goals that have tax on (Ontario HST)
  goalCategories: ['Needs', 'Tools', 'Fun'],
  gamePlatforms: ['PS3', 'Wii', 'Switch'],

  // ── Other ───────────────────────────────────────────────
  historyDays: 21,      // how far back Past days looks
  backupEveryDays: 7,   // show a backup reminder after this many days
  minRestMinutes: 15,   // rest shorter than this isn't logged
};
