// Vaccination, Medication & Practice — lifecycle rules (single source of
// truth; Web lib/vaccinationTimeline.ts and Mobile core/vaccination_timeline
// mirror it).
//
// A sow is in exactly one of three states, judged in Philippine time:
//   - "gestation" — an unfinished breeding with a CONFIRMED pregnancy. Sow
//     records for that cycle can be planned/edited/completed (no piglets yet).
//   - "lactating" — her latest breeding has farrowed within the last
//     LACTATION_WINDOW_DAYS days and she has not been rebred since. Sow
//     (after-farrowing) and piglet records for that cycle can be
//     added/edited/completed.
//   - "none" — open, awaiting a pregnancy check, unsuccessful, or past
//     weaning. Her records are view-only.
// Only the cycle the sow is CURRENTLY in (gestation or lactating) is ever
// writable; every other cycle's records are view-only.

const { manilaToday, isRealDate } = require("./gestation");

/** Lactation ends with the last scheduled column (piglet "Day 37"). */
const LACTATION_WINDOW_DAYS = 37;

const PAST_PLAN_MESSAGE =
  "A planned date can't be in the past. Pick today or a later date, or record it as done.";

// Same columns as the timeline UI (offsets in days from the farrowing date —
// expected while in gestation, actual once farrowed).
const SOW_COLS = [
  { key: "4w-bf", offset: -28 },
  { key: "3w-bf", offset: -21 },
  { key: "2w-bf", offset: -14 },
  { key: "10d-bf", offset: -10 },
  { key: "7d-bf", offset: -7 },
  { key: "farrowing", offset: 0 },
  { key: "1w-af", offset: 7 },
  { key: "2w-af", offset: 14 },
  { key: "4w-af", offset: 28 },
  { key: "30d-af", offset: 30 },
  { key: "35d-af", offset: 33 },
];
const PIGLET_COLS = [
  { key: "birth", offset: 0 },
  { key: "d3", offset: 3 },
  { key: "d7", offset: 7 },
  { key: "d10", offset: 10 },
  { key: "d14", offset: 14 },
  { key: "d21", offset: 21 },
  { key: "d24", offset: 24 },
  { key: "d28", offset: 28 },
  { key: "d30", offset: 30 },
  { key: "d37", offset: 37 },
];

const DAY_MS = 86400000;
const toUTC = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const daysBetween = (from, to) => Math.round((toUTC(to) - toUTC(from)) / DAY_MS);
const addDays = (date, n) => new Date(toUTC(date) + n * DAY_MS).toISOString().slice(0, 10);

/** A column's span of day-offsets — same derivation as the UI's slot range:
 *  a "before" column runs from its offset to just before the next column,
 *  an "after" column from just after the previous column to its offset,
 *  and farrowing day is a single day. */
const slotSpan = (cols, key) => {
  const i = cols.findIndex((c) => c.key === key);
  if (i < 0) return null;
  const col = cols[i];
  if (col.offset === 0) return { start: 0, end: 0 };
  if (col.offset < 0) {
    const next = cols[i + 1];
    return { start: col.offset, end: next ? next.offset - 1 : col.offset };
  }
  const prev = cols[i - 1];
  return { start: prev ? prev.offset + 1 : col.offset, end: col.offset };
};

/**
 * The sow's lifecycle state from all of her breedings (rows with
 * breeding_date / expected_farrowing_date / farrowing_date as YYYY-MM-DD
 * text, pregnancy_status, completed).
 * Returns { status: 'gestation'|'lactating'|'none', breeding }.
 */
const sowStatusOf = (breedings, today = manilaToday()) => {
  const list = Array.isArray(breedings) ? breedings : [];
  const active = list.find((b) => !b.completed);
  if (active) {
    // Rebred (or awaiting a check): never lactating any more.
    return active.pregnancy_status === "confirmed"
      ? { status: "gestation", breeding: active }
      : { status: "none", breeding: active };
  }
  const farrowed = list
    .filter((b) => b.completed && b.farrowing_date)
    .sort((a, b) => b.farrowing_date.localeCompare(a.farrowing_date))[0];
  if (farrowed) {
    const age = daysBetween(farrowed.farrowing_date, today);
    if (age >= 0 && age <= LACTATION_WINDOW_DAYS) return { status: "lactating", breeding: farrowed };
  }
  return { status: "none", breeding: null };
};

const VIEW_ONLY_MESSAGE =
  "This sow's records are view-only. Records can only be added or changed while she is in gestation or lactating (up to 37 days after farrowing).";

/**
 * Whether a record of `type` on `breedingId` may be created or changed, given
 * the sow's lifecycle state. Returns { error } (409) or { refDate } — the
 * date the record's timing columns are measured from.
 */
const writableCycle = ({ type, breedingId }, state) => {
  if (!breedingId || !state.breeding || state.breeding.id !== breedingId) {
    return { error: VIEW_ONLY_MESSAGE };
  }
  if (state.status === "gestation") {
    if (type === "piglet") return { error: "Piglet records can only be added after farrowing." };
    return { refDate: state.breeding.expected_farrowing_date, status: "gestation" };
  }
  if (state.status === "lactating") {
    return { refDate: state.breeding.farrowing_date, status: "lactating" };
  }
  return { error: VIEW_ONLY_MESSAGE };
};

// ── After-farrowing records planned during gestation ─────────────────────
// Their dates count from the ACTUAL farrowing day, which isn't known until
// she farrows (sows often farrow a few days early or late). So while she is
// in gestation they are saved without a date, and get one automatically when
// the farrowing is recorded (see syncVaccinationDatesToFarrowing).

const AWAITING_FARROWING_MESSAGE =
  "After-farrowing records get their date automatically from the actual farrowing day — they can't be given a date or marked done before she farrows.";

/** A sow "After Farrowing" column (1 Wk … Day 31–35). */
const isAfterFarrowingKey = (type, timingKey) =>
  type === "sow" && SOW_COLS.some((c) => c.key === timingKey && c.offset > 0);

/** In gestation, an after-farrowing record has no date and can't be done. */
const awaitingFarrowingError = ({ type, timingKey, scheduledDate, completing }, status) => {
  if (status !== "gestation" || !isAfterFarrowingKey(type, timingKey)) return null;
  return completing || scheduledDate ? AWAITING_FARROWING_MESSAGE : null;
};

const offsetCase = (cols) => `CASE timing_key ${cols.map((c) => `WHEN '${c.key}' THEN ${c.offset}`).join(" ")} END`;

/**
 * Re-dates a cycle's open (not completed) records from its actual farrowing
 * date: sow After Farrowing records and piglet records get farrowing date +
 * their column's offset (the column date). With `farrowingDate` null (the
 * farrowing record was deleted), sow After Farrowing records go back to "date
 * set after farrowing"; piglet records are left as they are.
 * `exec` is a pg client/pool (run it inside the farrowing transaction).
 */
const syncVaccinationDatesToFarrowing = async (exec, breedingId, farrowingDate) => {
  const afterCols = SOW_COLS.filter((c) => c.offset > 0);
  if (!farrowingDate) {
    await exec.query(
      `UPDATE vaccination_records SET scheduled_date = NULL, updated_at = now()
       WHERE breeding_id = $1 AND type = 'sow' AND NOT completed AND timing_key = ANY($2)`,
      [breedingId, afterCols.map((c) => c.key)]
    );
    return;
  }
  await exec.query(
    `UPDATE vaccination_records SET scheduled_date = $2::date + ${offsetCase(afterCols)}, updated_at = now()
     WHERE breeding_id = $1 AND type = 'sow' AND NOT completed AND timing_key = ANY($3)`,
    [breedingId, farrowingDate, afterCols.map((c) => c.key)]
  );
  await exec.query(
    `UPDATE vaccination_records SET scheduled_date = $2::date + ${offsetCase(PIGLET_COLS)}, updated_at = now()
     WHERE breeding_id = $1 AND type = 'piglet' AND NOT completed AND timing_key = ANY($3)`,
    [breedingId, farrowingDate, PIGLET_COLS.map((c) => c.key)]
  );
};

/** The date range a timing column covers for this cycle, or null when the
 *  record has no known column (custom / ad-hoc). */
const slotRangeOf = (type, timingKey, refDate) => {
  if (!timingKey || !refDate) return null;
  const span = slotSpan(type === "piglet" ? PIGLET_COLS : SOW_COLS, timingKey);
  return span ? { minDate: addDays(refDate, span.start), maxDate: addDays(refDate, span.end) } : null;
};

/** Earliest date a record may be marked done: its column's window start,
 *  else its own scheduled date. */
const completableFrom = (record, refDate) => {
  const range = slotRangeOf(record.type, record.timingKey, refDate);
  if (range) return range.minDate;
  return record.scheduledDate || null;
};

/** Validates a planned date: real, today or later (Philippine time), and
 *  inside its column window. An unchanged date on an edit is left alone, so
 *  an overdue record can still have its name/notes corrected. */
const validateScheduledDate = (record, refDate, today = manilaToday(), unchangedFrom = null) => {
  if (record.scheduledDate == null) return null;
  if (!isRealDate(record.scheduledDate)) return "scheduledDate must be a real date (YYYY-MM-DD).";
  if (record.scheduledDate < today && record.scheduledDate !== unchangedFrom) {
    return PAST_PLAN_MESSAGE;
  }
  const range = slotRangeOf(record.type, record.timingKey, refDate);
  if (range && (record.scheduledDate < range.minDate || record.scheduledDate > range.maxDate)) {
    return `scheduledDate must be between ${range.minDate} and ${range.maxDate} for this timing.`;
  }
  return null;
};

/** Validates a completion date: real, not in the future (PH time), and not
 *  before the record becomes completable. */
const validateCompletedDate = (completedDate, record, refDate, today = manilaToday()) => {
  if (!isRealDate(completedDate)) return "completedDate must be a real date (YYYY-MM-DD).";
  if (completedDate > today) return "completedDate cannot be in the future (Philippine time).";
  const from = completableFrom(record, refDate);
  if (from && completedDate < from) {
    return `This record can't be completed before ${from}.`;
  }
  return null;
};

module.exports = {
  LACTATION_WINDOW_DAYS,
  SOW_COLS,
  PIGLET_COLS,
  daysBetween,
  addDays,
  slotSpan,
  sowStatusOf,
  writableCycle,
  slotRangeOf,
  completableFrom,
  validateScheduledDate,
  validateCompletedDate,
  VIEW_ONLY_MESSAGE,
  PAST_PLAN_MESSAGE,
  AWAITING_FARROWING_MESSAGE,
  isAfterFarrowingKey,
  awaitingFarrowingError,
  syncVaccinationDatesToFarrowing,
};
