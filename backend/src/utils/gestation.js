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

module.exports = {
  DEFAULT_GESTATION_DAYS,
  MIN_GESTATION_DAYS,
  MAX_GESTATION_DAYS,
  computeEFD,
  withLastAttempt,
};
