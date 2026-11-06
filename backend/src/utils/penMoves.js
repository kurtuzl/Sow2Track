// A sow's pen through one cycle: moved to the farrowing pen (asked when her
// "Transfer to Farrowing Pen" is marked done) and back again (asked when her
// litter ends, or her pregnancy is lost after the move). Both are optional.
// Each move is kept with the cycle (breedings.pen_*) for her history, and her
// own pen (sows.pen) follows it. Undo puts her pen back — only when no one
// changed it since.

const MAX_PEN = 100; // same as sows.pen (utils/identification.js)

/** A pen picked in the app, trimmed — or null when none was picked. */
const cleanPen = (value) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, MAX_PEN) : null;

const sowOf = async (exec, breedingId) => {
  const { rows } = await exec.query(
    `SELECT b.sow_id, s.pen, b.pen_before_move, b.pen_moved_to, b.pen_before_back, b.pen_back_to
     FROM breedings b JOIN sows s ON s.id = b.sow_id WHERE b.id = $1`,
    [breedingId]
  );
  return rows[0] ?? null;
};

/** Moved to [pen] on [date] (her pen before is kept for the way back). */
const moveIn = async (exec, breedingId, pen, date) => {
  const row = await sowOf(exec, breedingId);
  if (!row) return;
  await exec.query(
    `UPDATE breedings SET pen_before_move = $2, pen_moved_to = $3, pen_moved_on = $4::date WHERE id = $1`,
    [breedingId, row.pen ?? "", pen, date]
  );
  await exec.query(`UPDATE sows SET pen = $2, updated_at = now() WHERE id = $1`, [row.sow_id, pen]);
};

/** Her move taken back ("Mark as moved" undone): her pen as before. */
const undoMoveIn = async (exec, breedingId) => {
  const row = await sowOf(exec, breedingId);
  if (!row || row.pen_moved_to == null) return;
  if ((row.pen ?? "") === row.pen_moved_to) {
    await exec.query(`UPDATE sows SET pen = $2, updated_at = now() WHERE id = $1`, [row.sow_id, row.pen_before_move ?? ""]);
  }
  await exec.query(
    `UPDATE breedings SET pen_before_move = NULL, pen_moved_to = NULL, pen_moved_on = NULL WHERE id = $1`,
    [breedingId]
  );
};

/** Back to [pen] on [date] (after her litter, or a pregnancy lost). */
const moveBack = async (exec, breedingId, pen, date) => {
  const row = await sowOf(exec, breedingId);
  if (!row) return;
  await exec.query(
    `UPDATE breedings SET pen_before_back = $2, pen_back_to = $3, pen_back_on = $4::date WHERE id = $1`,
    [breedingId, row.pen ?? "", pen, date]
  );
  await exec.query(`UPDATE sows SET pen = $2, updated_at = now() WHERE id = $1`, [row.sow_id, pen]);
};

/** Her litter's end / pregnancy lost taken back: her pen as before. */
const undoMoveBack = async (exec, breedingId) => {
  const row = await sowOf(exec, breedingId);
  if (!row || row.pen_back_to == null) return;
  if ((row.pen ?? "") === row.pen_back_to) {
    await exec.query(`UPDATE sows SET pen = $2, updated_at = now() WHERE id = $1`, [row.sow_id, row.pen_before_back ?? ""]);
  }
  await exec.query(
    `UPDATE breedings SET pen_before_back = NULL, pen_back_to = NULL, pen_back_on = NULL WHERE id = $1`,
    [breedingId]
  );
};

/** The cycle's pen moves, for the apps (null fields = not moved). */
const serializePenMoves = (row) => ({
  penMovedTo: row.pen_moved_to ?? null,
  penMovedOn: row.pen_moved_on ?? null,
  penBeforeMove: row.pen_before_move ?? null,
  penBackTo: row.pen_back_to ?? null,
  penBackOn: row.pen_back_on ?? null,
});

/** For SELECT lists: the pen columns, dates as YYYY-MM-DD text. */
const PEN_MOVE_COLUMNS = `pen_before_move, pen_moved_to, pen_moved_on::text AS pen_moved_on,
  pen_before_back, pen_back_to, pen_back_on::text AS pen_back_on`;

module.exports = { cleanPen, moveIn, undoMoveIn, moveBack, undoMoveBack, serializePenMoves, PEN_MOVE_COLUMNS };
