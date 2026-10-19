const DEFAULT_GESTATION_DAYS = 114;
const MIN_GESTATION_DAYS = 105;
const MAX_GESTATION_DAYS = 125;

/**
 * Expected farrowing date = breeding date + gestation days (calendar days).
 * Uses UTC arithmetic on a "YYYY-MM-DD" string so the result is a pure calendar
 * calculation, matching the web client and the Figma prototype.
 *
 * @param {string} breedingDate  "YYYY-MM-DD"
 * @param {number} gestationDays  whole days (default 114)
 * @returns {string} "YYYY-MM-DD"
 */
const computeEFD = (breedingDate, gestationDays) => {
  const d = new Date(breedingDate);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Invalid breedingDate. Expected YYYY-MM-DD.");
  }
  d.setUTCDate(d.getUTCDate() + Number(gestationDays));
  return d.toISOString().slice(0, 10);
};

/**
 * Returns a copy of the attempts array with the most recent attempt's `result`
 * set to the given value. Non-mutating.
 */
const withLastAttempt = (attempts, result) => {
  const list = Array.isArray(attempts) ? attempts.map((a) => ({ ...a })) : [];
  if (list.length > 0) {
    list[list.length - 1].result = result;
  }
  return list;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-09-21" → "Sep 21, 2026" — how a date reads in a message people see
 *  (same style as the apps). Anything else is returned as it is. */
const readableDate = (iso) => {
  if (typeof iso !== "string" || !DATE_RE.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
const PHT_OFFSET_MS = 8 * 60 * 60 * 1000;

/**
 * Today's calendar date in the Philippines (UTC+8, no DST) as "YYYY-MM-DD".
 * All breeding/farrowing date rules are judged against this, never the
 * server's own timezone.
 */
const manilaToday = (now = new Date()) =>
  new Date(now.getTime() + PHT_OFFSET_MS).toISOString().slice(0, 10);

/**
 * True for a real calendar date in "YYYY-MM-DD" form — rejects impossible
 * dates such as "2026-02-30" that JavaScript would silently roll over.
 */
const isRealDate = (value) => {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

/**
 * Validates a breeding/rebreeding/farrowing event date: a real calendar date,
 * not after today (Philippine time), and — when `notBefore` is given — not
 * before that date. Returns an error message for a 400, or null when valid.
 * "YYYY-MM-DD" strings compare correctly as plain strings.
 */
const validateEventDate = (value, field, { notBefore, notBeforeLabel, now } = {}) => {
  if (!isRealDate(value)) {
    return `${field} must be a real date in YYYY-MM-DD format.`;
  }
  if (value > manilaToday(now)) {
    return `${field} cannot be in the future (Philippine time).`;
  }
  if (notBefore && value < notBefore) {
    return `${field} cannot be before ${notBeforeLabel || "the breeding date"} (${readableDate(notBefore)}).`;
  }
  return null;
};

/**
 * Returns a copy of the attempts with the CURRENT attempt's date set to
 * `date`. The current attempt is always the newest one — create seeds it
 * and every rebreed appends a new one while setting the row's breeding date
 * to it — so earlier (failed) attempts are never touched. Non-mutating.
 */
const withCurrentAttemptDate = (attempts, date) => {
  const list = Array.isArray(attempts) ? attempts.map((a) => ({ ...a })) : [];
  if (list.length > 0) {
    list[list.length - 1].date = date;
  }
  return list;
};

/** Date of the attempt before the current one (the last failed attempt), or null. */
const previousAttemptDate = (attempts) =>
  Array.isArray(attempts) && attempts.length > 1 ? attempts[attempts.length - 2].date || null : null;

// ── Real-farm limits (same on Web + Mobile) ─────────────────────────────
// Sows farrow 105–125 days after breeding (the same range as "previous
// gestation days"); a litter is at most 30 piglets (over 25 is asked about
// on screen); a pregnancy can't be told before Day 18 (the first heat check).

const MAX_LITTER = 30;
const CONFIRM_FROM_DAY = 18;

const DAY_MS = 86400000;
const toUTC = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
/** Whole days from one "YYYY-MM-DD" to another. */
const dayOf = (fromDate, toDate) => Math.round((toUTC(toDate) - toUTC(fromDate)) / DAY_MS);

/** Pure: why she can't have farrowed on `farrowingDate`, or null. */
const farrowingDayError = (breedingDate, farrowingDate) => {
  const day = dayOf(breedingDate, farrowingDate);
  if (day < MIN_GESTATION_DAYS) {
    return `Day ${day} is too early for a farrowing. Sows farrow around Day 114 (between Day ${MIN_GESTATION_DAYS} and ${MAX_GESTATION_DAYS}). If she lost the pregnancy, use "Pregnancy lost". If a date is wrong, check her breeding date.`;
  }
  if (day > MAX_GESTATION_DAYS) {
    return `Day ${day} is too late for a farrowing — no sow is pregnant that long. Check her breeding date.`;
  }
  return null;
};

/** Pure: why a litter of `totalBorn` can't be right, or null. */
const litterSizeError = (totalBorn) => {
  if (totalBorn === 0) return 'No piglets at all? Use "Pregnancy lost" instead.';
  if (totalBorn > MAX_LITTER) {
    return `${totalBorn} piglets is more than a sow can have (${MAX_LITTER} at most). Check the numbers.`;
  }
  return null;
};

/** Pure: why a pregnancy can't be confirmed yet on `today`, or null. */
const confirmTooEarlyError = (breedingDate, today) => {
  const day = dayOf(breedingDate, today);
  if (day >= CONFIRM_FROM_DAY) return null;
  const from = new Date(toUTC(breedingDate) + CONFIRM_FROM_DAY * DAY_MS).toISOString().slice(0, 10);
  return `Too early to confirm (Day ${day}). You can confirm from Day ${CONFIRM_FROM_DAY} (${readableDate(from)}).`;
};

module.exports = {
  readableDate,
  MAX_LITTER,
  CONFIRM_FROM_DAY,
  dayOf,
  farrowingDayError,
  litterSizeError,
  confirmTooEarlyError,
  DEFAULT_GESTATION_DAYS,
  MIN_GESTATION_DAYS,
  MAX_GESTATION_DAYS,
  computeEFD,
  withLastAttempt,
  manilaToday,
  isRealDate,
  validateEventDate,
  withCurrentAttemptDate,
  previousAttemptDate,
};
