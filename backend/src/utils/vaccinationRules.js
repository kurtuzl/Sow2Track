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
// writable; every other cycle's records are view-only — except the piglet
// care of her last litter, which stays open until weaning (Day 37) even when
// she is bred again before that (her piglets still need it).

const { manilaToday, isRealDate, readableDate } = require("./gestation");
const { syncLinkedTaskDueDates } = require("./vaccinationRecordTasks");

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
  // Her last litter while it is still nursing (≤ 37 days) — its piglet care
  // stays open even if she is bred again.
  const farrowed = list
    .filter((b) => b.completed && b.farrowing_date)
    .sort((a, b) => b.farrowing_date.localeCompare(a.farrowing_date))[0];
  const age = farrowed ? daysBetween(farrowed.farrowing_date, today) : -1;
  const litter = farrowed && age >= 0 && age <= LACTATION_WINDOW_DAYS ? farrowed : null;
  const active = list.find((b) => !b.completed);
  if (active) {
    // Rebred (or awaiting a check): never lactating any more.
    return active.pregnancy_status === "confirmed"
      ? { status: "gestation", breeding: active, litter }
      : { status: "none", breeding: active, litter };
  }
  if (litter) return { status: "lactating", breeding: litter, litter };
  return { status: "none", breeding: null, litter: null };
};

const VIEW_ONLY_MESSAGE =
  "This sow's records are view-only. Records can only be added or changed while she is in gestation or lactating (up to 37 days after farrowing).";

/**
 * Whether a record of `type` on `breedingId` may be created or changed, given
 * the sow's lifecycle state. Returns { error } (409) or { refDate } — the
 * date the record's timing columns are measured from.
 */
const writableCycle = ({ type, breedingId }, state) => {
  // Her last litter's piglet care stays open until weaning, even after she is
  // bred again.
  if (type === "piglet" && breedingId && state.litter && state.litter.id === breedingId) {
    return { refDate: state.litter.farrowing_date, status: "lactating" };
  }
  if (!breedingId || !state.breeding || state.breeding.id !== breedingId) {
    return { error: VIEW_ONLY_MESSAGE };
  }
  if (state.status === "gestation") {
    // Piglet plans are allowed too — like After Farrowing, they wait for the
    // actual farrowing day for their dates (see awaitingFarrowingError).
    return { refDate: state.breeding.expected_farrowing_date, status: "gestation" };
  }
  if (state.status === "lactating") {
    return { refDate: state.breeding.farrowing_date, status: "lactating" };
  }
  return { error: VIEW_ONLY_MESSAGE };
};

// ── Farrowing Day / After Farrowing records planned during gestation ─────
// Their dates count from the ACTUAL farrowing day, which isn't known until
// she farrows (sows often farrow a few days early or late). So while she is
// in gestation they are saved without a date, and get one automatically when
// the farrowing is recorded (see syncVaccinationDatesToFarrowing).

const AWAITING_FARROWING_MESSAGE =
  "Farrowing-day and after-farrowing records get their date automatically from the actual farrowing day — they can't be given a date or marked done before she farrows.";

/** A sow "After Farrowing" column (1 Wk … Day 31–35). */
const isAfterFarrowingKey = (type, timingKey) =>
  type === "sow" && SOW_COLS.some((c) => c.key === timingKey && c.offset > 0);

/** Farrowing Day or After Farrowing: dated from the actual farrowing day. */
const isDatedAtFarrowingKey = (type, timingKey) =>
  type === "piglet" || (type === "sow" && SOW_COLS.some((c) => c.key === timingKey && c.offset >= 0));

/** In gestation, a Farrowing Day / After Farrowing / piglet record has no
 *  date and can't be done — it's dated from the actual farrowing day. */
const awaitingFarrowingError = ({ type, timingKey, scheduledDate, completing }, status) => {
  if (status !== "gestation" || !isDatedAtFarrowingKey(type, timingKey)) return null;
  return completing || scheduledDate ? AWAITING_FARROWING_MESSAGE : null;
};

const offsetCase = (cols) => `CASE timing_key ${cols.map((c) => `WHEN '${c.key}' THEN ${c.offset}`).join(" ")} END`;

/**
 * Re-dates a cycle's open (not completed) records from its actual farrowing
 * date: sow Farrowing Day / After Farrowing records and piglet records get
 * farrowing date + their column's offset (the column date). With
 * `farrowingDate` null (the farrowing record was deleted), those sow records
 * and the piglet records go back to "date set when she farrows".
 * `exec` is a pg client/pool (run it inside the farrowing transaction).
 */
const syncVaccinationDatesToFarrowing = async (exec, breedingId, farrowingDate) => {
  const afterCols = SOW_COLS.filter((c) => c.offset >= 0);
  if (!farrowingDate) {
    await exec.query(
      `UPDATE vaccination_records SET scheduled_date = NULL, updated_at = now()
       WHERE breeding_id = $1 AND type = 'sow' AND NOT completed AND timing_key = ANY($2)`,
      [breedingId, afterCols.map((c) => c.key)]
    );
    // Piglet plans wait for the farrowing day again too.
    await exec.query(
      `UPDATE vaccination_records SET scheduled_date = NULL, updated_at = now()
       WHERE breeding_id = $1 AND type = 'piglet' AND NOT completed`,
      [breedingId]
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
  // Tasks linked to these plans follow their new dates.
  await syncLinkedTaskDueDates(exec, { breedingId });
};

/**
 * Marks the chosen Farrowing Day plan records done on the farrowing date —
 * the "given at farrowing" checklist on Record Farrowing. Only this cycle's
 * open sow Farrowing Day records are touched; anything else in `ids` is
 * ignored. Run inside the farrowing transaction.
 */
const completeFarrowingDayPlan = async (exec, breedingId, ids, farrowingDate, completedBy, completedByUid = null) => {
  const list = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && id) : [];
  if (list.length === 0) return;
  await exec.query(
    `UPDATE vaccination_records
     SET completed = true, completed_date = $3, completed_by = $4, completed_by_uid = $5, updated_at = now()
     WHERE id = ANY($1) AND breeding_id = $2 AND type = 'sow' AND timing_key = 'farrowing' AND NOT completed`,
    [list, breedingId, farrowingDate, completedBy, completedByUid]
  );
  // A task linked to a plan given at farrowing is done too.
  await exec.query(
    `UPDATE tasks SET completed = true, completed_at = now(), updated_at = now()
     WHERE NOT completed AND vaccination_record_id = ANY($1)
       AND vaccination_record_id IN (SELECT id FROM vaccination_records WHERE breeding_id = $2 AND completed)`,
    [list, breedingId]
  );
};

/** The date range a timing column covers for this cycle, or null when the
 *  record has no known column (custom / ad-hoc). */
const slotRangeOf = (type, timingKey, refDate) => {
  if (!timingKey || !refDate) return null;
  const span = slotSpan(type === "piglet" ? PIGLET_COLS : SOW_COLS, timingKey);
  return span ? { minDate: addDays(refDate, span.start), maxDate: addDays(refDate, span.end) } : null;
};

// ── Transfer to Farrowing Pen ────────────────────────────────────────────
// Every pregnant sow is moved, so it's planned automatically when the
// pregnancy is confirmed (7 Days Before farrowing). A Practice record
// recognised by its name + column, part of every pregnancy: it can't be
// edited or deleted (its date follows her expected farrowing), and it's done
// by whoever farrows her. Done from its day, 7 days before farrowing.
const PEN_TRANSFER = { name: "Transfer to Farrowing Pen", category: "practice", timingKey: "7d-bf" };

const isPenTransfer = (record) =>
  record?.type === "sow" &&
  record.timingKey === PEN_TRANSFER.timingKey &&
  String(record.name || "").trim().toLowerCase() === PEN_TRANSFER.name.toLowerCase();

/**
 * Plans "Transfer to Farrowing Pen" for a just-confirmed breeding (row with
 * id / sow_id / farm_id / owner_id / expected_farrowing_date), unless that
 * cycle already has it. Dated 7 days before the expected farrowing (or today
 * if that has passed but the window is still open); skipped when the whole
 * window has passed. Run inside the confirmation transaction.
 */
const autoPlanPenTransfer = async (exec, breeding, today = manilaToday()) => {
  const efd = breeding?.expected_farrowing_date;
  if (!efd || breeding.completed) return;
  const colDate = addDays(efd, -7);
  const windowEnd = addDays(efd, -1);
  const date = colDate >= today ? colDate : windowEnd >= today ? today : null;
  if (!date) return;
  const { rows } = await exec.query(
    `SELECT 1 FROM vaccination_records
     WHERE breeding_id = $1 AND type = 'sow' AND timing_key = $2 AND lower(trim(name)) = lower($3)
     LIMIT 1`,
    [breeding.id, PEN_TRANSFER.timingKey, PEN_TRANSFER.name]
  );
  if (rows && rows.length > 0) return;
  await exec.query(
    `INSERT INTO vaccination_records (
       farm_id, owner_id, sow_id, breeding_id, type, name, category, notes, timing_key,
       scheduled_date, completed, is_ad_hoc
     )
     VALUES ($1, $2, $3, $4, 'sow', $5, $6, '', $7, $8, false, false)`,
    [
      breeding.farm_id,
      breeding.owner_id,
      breeding.sow_id,
      breeding.id,
      PEN_TRANSFER.name,
      PEN_TRANSFER.category,
      PEN_TRANSFER.timingKey,
      date,
    ]
  );
};

// ── Clean Farrowing Pen ──────────────────────────────────────────────────
// The pen is cleaned and left to dry before she moves in, so it's planned
// automatically with the pen move: 10 Days Before farrowing (3 days before
// the move). Like the pen move: part of every pregnancy (not editable or
// deletable), done by whoever farrows her. It can be marked cleaned from 14
// days before farrowing (a pen cleaned a little early still counts).
const PEN_CLEANING = { name: "Clean Farrowing Pen", category: "practice", timingKey: "10d-bf" };
const PEN_CLEANING_FROM_DAYS = 14;

const isPenCleaning = (record) =>
  record?.type === "sow" &&
  record.timingKey === PEN_CLEANING.timingKey &&
  String(record.name || "").trim().toLowerCase() === PEN_CLEANING.name.toLowerCase();

/** The pen cleaning or the pen move — part of every pregnancy. */
const isPenPrep = (record) => isPenTransfer(record) || isPenCleaning(record);

/** SQL: a vaccination_records row (alias `v`) is one of the two. */
const PEN_PREP_SQL = (v = "v") => `(${v}.type = 'sow' AND (
  (${v}.timing_key = '${PEN_TRANSFER.timingKey}' AND lower(trim(${v}.name)) = lower('${PEN_TRANSFER.name}'))
  OR (${v}.timing_key = '${PEN_CLEANING.timingKey}' AND lower(trim(${v}.name)) = lower('${PEN_CLEANING.name}'))))`;

const PEN_PREP_LOCKED =
  "This is part of every pregnancy, so it can't be changed or removed. Its date follows her expected farrowing.";

/**
 * Plans "Clean Farrowing Pen" for a just-confirmed breeding, unless that
 * cycle already has it. Dated 10 days before the expected farrowing (or
 * today while it's still before her pen move); skipped once her pen move
 * day has come. Run inside the confirmation transaction.
 */
const autoPlanPenCleaning = async (exec, breeding, today = manilaToday()) => {
  const efd = breeding?.expected_farrowing_date;
  if (!efd || breeding.completed) return;
  const colDate = addDays(efd, -10);
  const lastDay = addDays(efd, -8); // the day before her pen move
  const date = colDate >= today ? colDate : lastDay >= today ? today : null;
  if (!date) return;
  const { rows } = await exec.query(
    `SELECT 1 FROM vaccination_records
     WHERE breeding_id = $1 AND type = 'sow' AND timing_key = $2 AND lower(trim(name)) = lower($3)
     LIMIT 1`,
    [breeding.id, PEN_CLEANING.timingKey, PEN_CLEANING.name]
  );
  if (rows && rows.length > 0) return;
  await exec.query(
    `INSERT INTO vaccination_records (
       farm_id, owner_id, sow_id, breeding_id, type, name, category, notes, timing_key,
       scheduled_date, completed, is_ad_hoc
     )
     VALUES ($1, $2, $3, $4, 'sow', $5, $6, '', $7, $8, false, false)`,
    [
      breeding.farm_id,
      breeding.owner_id,
      breeding.sow_id,
      breeding.id,
      PEN_CLEANING.name,
      PEN_CLEANING.category,
      PEN_CLEANING.timingKey,
      date,
    ]
  );
};

/**
 * The expected farrowing date moved by `days` (breeding date / gestation
 * days corrected): open, dated before-farrowing records move with it, keeping
 * their place in their window. Run inside the breeding-update transaction.
 */
const shiftBeforeFarrowingDates = async (exec, breedingId, days) => {
  if (!days) return 0;
  const result = await exec.query(
    `UPDATE vaccination_records SET scheduled_date = scheduled_date + $2::int, updated_at = now()
     WHERE breeding_id = $1 AND type = 'sow' AND NOT completed AND scheduled_date IS NOT NULL
       AND timing_key = ANY($3)`,
    [breedingId, days, SOW_COLS.filter((c) => c.offset < 0).map((c) => c.key)]
  );
  await syncLinkedTaskDueDates(exec, { breedingId });
  return result.rowCount ?? 0;
};

/** Earliest date a record may be marked done: its column's window start,
 *  else its own scheduled date. */
const completableFrom = (record, refDate) => {
  if (refDate && isPenCleaning(record)) return addDays(refDate, -PEN_CLEANING_FROM_DAYS);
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
    return `The planned date must be between ${readableDate(range.minDate)} and ${readableDate(range.maxDate)} for this timing.`;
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
    return `This can't be marked done before ${readableDate(from)}.`;
  }
  return null;
};

// ── "Record care given" (care not on the schedule) ──────────────────────
// Its date must fall in the sow's CURRENT cycle and the stage she's in: in
// gestation, from her breeding date (sow care only — the piglets aren't born
// yet); after farrowing, from the farrowing date. Never in the future.

const PIGLETS_NOT_BORN_MESSAGE = "Piglet care can be recorded once she farrows.";

/** Pure: the allowed dates for care given on this cycle, or { error }.
 *  `cycle` is { status, breeding } from sowStatusOf (snake_case row). */
const recordGivenRange = (type, cycle, today = manilaToday()) => {
  if (!cycle?.breeding) return { error: VIEW_ONLY_MESSAGE };
  if (cycle.status === "gestation") {
    if (type === "piglet") return { error: PIGLETS_NOT_BORN_MESSAGE };
    return { min: cycle.breeding.breeding_date || null, max: today };
  }
  if (cycle.status === "lactating") return { min: cycle.breeding.farrowing_date || null, max: today };
  return { error: VIEW_ONLY_MESSAGE };
};

/** Pure: why `date` can't be the date of care given, or null. */
const validateRecordGivenDate = (date, type, cycle, today = manilaToday()) => {
  const range = recordGivenRange(type, cycle, today);
  if (range.error) return range.error;
  if (date > range.max) return "completedDate cannot be in the future (Philippine time).";
  if (range.min && date < range.min) {
    return cycle.status === "gestation"
      ? `Care given in this pregnancy can only be dated from her breeding date (${readableDate(range.min)}).`
      : `Care given after farrowing can only be dated from the farrowing date (${readableDate(range.min)}).`;
  }
  return null;
};

// ── No live piglets ──────────────────────────────────────────────────────
// A farrowing with no live piglets (all stillborn / mummified): her open
// piglet plans go — there's no litter to give them to. Her own after-
// farrowing care stays; piglet care already marked done stays as history.
const removePigletPlansIfNoLitter = async (exec, breedingId, bornAlive) => {
  if (Number(bornAlive) !== 0) return;
  await exec.query(
    `DELETE FROM vaccination_records WHERE breeding_id = $1 AND type = 'piglet' AND NOT completed`,
    [breedingId]
  );
};

// ── "Use last cycle's plan" ──────────────────────────────────────────────
// When a sow is pregnant again, the Owner can plan again what was on her
// last farrowed cycle's timeline — planned or recorded as done there (not
// the recommended schedule, not "other care" given off the timeline, not the
// automatic pen move), each moved to this cycle's dates. Offered until
// planning for this cycle has started.

const planKeyOf = (r) => `${r.type}|${r.timingKey}|${String(r.name || "").trim().toLowerCase()}`;

const colOf = (type, timingKey) => (type === "piglet" ? PIGLET_COLS : SOW_COLS).find((c) => c.key === timingKey);

/** Something on a timeline slot — planned, or recorded as done there (not
 *  "other care" given off the timeline, not the automatic pen move). */
const isOwnSlotPlan = (r) =>
  Boolean(r.timingKey) && Boolean(colOf(r.type, r.timingKey)) && !isPenTransfer(r) && !isPenCleaning(r);

/**
 * Pure: the date a carried-over plan gets on a cycle IN GESTATION — null
 * for one dated at farrowing (it waits for the actual farrowing day); the
 * column date before farrowing, or today while its window is still open;
 * undefined once its window has passed (it can't be planned any more).
 */
const carryOverDateOf = (type, timingKey, expectedFarrowingDate, today = manilaToday()) => {
  if (isDatedAtFarrowingKey(type, timingKey)) return null;
  const col = colOf(type, timingKey);
  const range = slotRangeOf(type, timingKey, expectedFarrowingDate);
  if (!col || !range) return undefined;
  const colDate = addDays(expectedFarrowingDate, col.offset);
  if (colDate >= today) return colDate;
  return range.maxDate >= today ? today : undefined;
};

/**
 * Pure: what to offer from the last farrowed cycle's records for the current
 * one (records are { type, name, category, notes, timingKey, isAdHoc }).
 * Nothing once this cycle has a plan of its own; never a duplicate; never a
 * slot whose window has already passed. Sow plans first, each in timeline
 * order.
 */
const previousPlanSuggestions = (previousRecords, currentRecords, expectedFarrowingDate, today = manilaToday()) => {
  if (!expectedFarrowingDate || currentRecords.some(isOwnSlotPlan)) return [];
  const seen = new Set(currentRecords.map(planKeyOf));
  const items = [];
  for (const r of previousRecords) {
    if (!isOwnSlotPlan(r)) continue;
    const key = planKeyOf(r);
    if (seen.has(key)) continue;
    seen.add(key);
    const scheduledDate = carryOverDateOf(r.type, r.timingKey, expectedFarrowingDate, today);
    if (scheduledDate === undefined) continue;
    items.push({
      type: r.type,
      name: String(r.name).trim(),
      category: r.category,
      notes: r.notes || "",
      timingKey: r.timingKey,
      scheduledDate,
    });
  }
  const order = (i) => (i.type === "piglet" ? 1000 : 0) + colOf(i.type, i.timingKey).offset;
  return items.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
};

module.exports = {
  removePigletPlansIfNoLitter,
  planKeyOf,
  carryOverDateOf,
  previousPlanSuggestions,
  recordGivenRange,
  validateRecordGivenDate,
  PIGLETS_NOT_BORN_MESSAGE,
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
  isDatedAtFarrowingKey,
  awaitingFarrowingError,
  syncVaccinationDatesToFarrowing,
  completeFarrowingDayPlan,
  PEN_TRANSFER,
  isPenTransfer,
  autoPlanPenTransfer,
  PEN_CLEANING,
  isPenCleaning,
  autoPlanPenCleaning,
  isPenPrep,
  PEN_PREP_SQL,
  PEN_PREP_LOCKED,
  shiftBeforeFarrowingDates,
};
