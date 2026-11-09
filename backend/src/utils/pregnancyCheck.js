// Guided pregnancy check — pure rules (mirrored by web/src/lib/pregnancyCheck.ts
// and mobile/lib/core/pregnancy_check.dart).
//
// How small-to-medium farms tell a sow is pregnant: she does NOT come back
// into heat. A sow that isn't pregnant usually returns about 21 days after
// breeding, so the farmer checks (boar near her, or pressing on her back) on
// Day 18–24, and again on Day 38–45 for a late return. Ultrasound by a vet or
// technician is optional, from about Day 25. The app only suggests — the
// Owner confirms or marks the breeding unsuccessful.

const FIRST_WINDOW = { from: 18, to: 24 };
const SECOND_WINDOW = { from: 38, to: 45 };
const ULTRASOUND_FROM_DAY = 25;

const METHODS = ["boar", "back-pressure", "back-pressure+boar", "ultrasound"];
const HEAT_RESULTS = ["heat", "no-heat"];
const SCAN_RESULTS = ["pregnant", "not-pregnant"];

const DAY_MS = 24 * 60 * 60 * 1000;
const toUtc = (date) => Date.parse(`${date}T00:00:00Z`);
/** Days since breeding (breeding day = 0). */
const dayOf = (breedingDate, date) => Math.round((toUtc(date) - toUtc(breedingDate)) / DAY_MS);
const addDays = (date, n) => new Date(toUtc(date) + n * DAY_MS).toISOString().slice(0, 10);

/** Day 18–24 and Day 38–45 as dates. */
const windowsOf = (breedingDate) => ({
  first: { from: addDays(breedingDate, FIRST_WINDOW.from), to: addDays(breedingDate, FIRST_WINDOW.to) },
  second: { from: addDays(breedingDate, SECOND_WINDOW.from), to: addDays(breedingDate, SECOND_WINDOW.to) },
});

/** Pure: why this check can't be recorded, or null. `breeding` =
 *  { breedingDate, pregnancyStatus, completed }. */
const validateCheck = (check, breeding, today) => {
  if (!breeding || breeding.completed || breeding.pregnancyStatus !== "pending") {
    return "This breeding isn't waiting for a pregnancy check.";
  }
  if (!METHODS.includes(check.method)) return `method must be one of: ${METHODS.join(", ")}.`;
  const results = check.method === "ultrasound" ? SCAN_RESULTS : HEAT_RESULTS;
  if (!results.includes(check.result)) return `result must be one of: ${results.join(", ")}.`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(check.checkDate ?? ""))) return "checkDate must be YYYY-MM-DD.";
  if (check.checkDate > today) return "A check can't be in the future.";
  const day = dayOf(breeding.breedingDate, check.checkDate);
  if (check.method === "ultrasound" && day < ULTRASOUND_FROM_DAY) {
    return `Ultrasound is reliable from Day ${ULTRASOUND_FROM_DAY}.`;
  }
  if (day < FIRST_WINDOW.from) return `Heat checks start on Day ${FIRST_WINDOW.from}.`;
  return null;
};

/** 1st or 2nd heat check, by the day she was checked. */
const roundOfDay = (day) => (day >= SECOND_WINDOW.from ? 2 : 1);

/** Pure: a check that already covers this one, or null. One record per day
 *  (two people seeing the same thing) — except "Heat seen" after a "No heat"
 *  that day (heat can start in the afternoon; heat always wins) — and one
 *  "No heat" per heat check ("Heat seen" stays open: heat can show a few days
 *  after "no heat"). `checks` = this attempt's ({ checkDate, result, checkedByName }). */
const duplicateCheckOf = (check, checks, breedingDate) => {
  const sameDay = (checks ?? []).find(
    (c) => c.checkDate === check.checkDate && !(check.result === "heat" && c.result === "no-heat")
  );
  if (sameDay) return { reason: "heatCheckSameDay", existing: sameDay };
  if (check.result === "no-heat") {
    const round = roundOfDay(dayOf(breedingDate, check.checkDate));
    const noHeat = (checks ?? []).find(
      (c) => c.result === "no-heat" && roundOfDay(dayOf(breedingDate, c.checkDate)) === round
    );
    if (noHeat) return { reason: "heatCheckNoHeatDone", existing: noHeat, round };
  }
  return null;
};

/** Pure: where she is in the check. `checks` = this attempt's checks
 *  ({ checkDate, result, createdAt? }). Phases:
 *   heat-seen      → suggest Unsuccessful (a check saw heat / scan not pregnant)
 *   scan-pregnant  → suggest Confirm
 *   no-return      → no heat at the 2nd check → suggest Confirm
 *   before-first   → Day 0–17
 *   first-due      → Day 18–24, not checked yet
 *   first-missed   → Day 25–37, no 1st check
 *   waiting-second → no heat at the 1st check, waiting for Day 38
 *   second-due     → Day 38–45
 *   second-missed  → after Day 45, no 2nd check */
const checkStatusOf = (breedingDate, checks, today) => {
  const day = dayOf(breedingDate, today);
  const list = [...(checks ?? [])].sort(
    (a, b) => a.checkDate.localeCompare(b.checkDate) || String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""))
  );
  const decisive = list.filter((c) => c.result !== "no-heat");
  const last = decisive[decisive.length - 1];
  const dayOfCheck = (c) => dayOf(breedingDate, c.checkDate);
  const noHeat = list.filter((c) => c.result === "no-heat");
  const hasFirst = noHeat.some((c) => dayOfCheck(c) >= FIRST_WINDOW.from);
  const hasSecond = noHeat.some((c) => dayOfCheck(c) >= SECOND_WINDOW.from);

  let phase;
  if (last && (last.result === "heat" || last.result === "not-pregnant")) phase = "heat-seen";
  else if (last && last.result === "pregnant") phase = "scan-pregnant";
  else if (hasSecond) phase = "no-return";
  else if (day < FIRST_WINDOW.from) phase = "before-first";
  else if (day <= FIRST_WINDOW.to) phase = hasFirst ? "waiting-second" : "first-due";
  else if (day < SECOND_WINDOW.from) phase = hasFirst ? "waiting-second" : "first-missed";
  else if (day <= SECOND_WINDOW.to) phase = "second-due";
  else phase = "second-missed";

  const suggestion =
    phase === "heat-seen" ? "unsuccessful" : phase === "scan-pregnant" || phase === "no-return" ? "confirm" : null;
  return { day, phase, suggestion, windows: windowsOf(breedingDate), checkCount: list.length };
};

/** Pure: the reminder due today for this breeding, or null. The window's
 *  first day: "due"; its last day, still not checked: "last day". Once each
 *  (the event key carries the attempt date, so a rebreed gets new ones). */
const heatCheckReminderOf = (breedingId, breedingDate, checks, today) => {
  const { phase, day } = checkStatusOf(breedingDate, checks, today);
  const round = phase === "first-due" ? 1 : phase === "second-due" ? 2 : null;
  if (!round) return null;
  const lastDay = round === 1 ? FIRST_WINDOW.to : SECOND_WINDOW.to;
  if (day === lastDay) {
    return { type: "heatCheckLastDay", round, eventKey: `heatCheckLastDay:${round}:${breedingId}:${breedingDate}` };
  }
  const type = round === 1 ? "heatCheckDue" : "secondHeatCheckDue";
  return { type, round, eventKey: `${type}:${breedingId}:${breedingDate}` };
};

/** Reminders go out from 6 AM Philippine time (the morning feeding round). */
const REMINDER_FROM_HOUR = 6;
const manilaHour = (now = Date.now()) => new Date(now + 8 * 60 * 60 * 1000).getUTCHours();

module.exports = {
  FIRST_WINDOW,
  SECOND_WINDOW,
  ULTRASOUND_FROM_DAY,
  METHODS,
  dayOf,
  addDays,
  windowsOf,
  validateCheck,
  roundOfDay,
  duplicateCheckOf,
  checkStatusOf,
  heatCheckReminderOf,
  REMINDER_FROM_HOUR,
  manilaHour,
};
