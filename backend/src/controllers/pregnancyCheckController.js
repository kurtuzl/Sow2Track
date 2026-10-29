// Guided pregnancy check — heat checks / scans for a breeding waiting for its
// pregnancy check. Recording a check never changes the breeding: the Owner
// still confirms (POST /breedings/:id/confirm) or marks it unsuccessful.
// Rules: utils/pregnancyCheck.js.

const { pool } = require("../config/postgres");
const { manilaToday } = require("../utils/gestation");
const { findMyActiveCaretaker, isAssignedSow } = require("../utils/caretakerAccess");
const { validateCheck, dayOf, roundOfDay, checkStatusOf, duplicateCheckOf } = require("../utils/pregnancyCheck");
const {
  completeHeatCheckTasks,
  reopenHeatCheckTask,
  listOpenHeatCheckTasks,
  removeLaterHeatCheckTasks,
} = require("../utils/heatCheckTasks");

const CHECK_COLUMNS = `id, farm_id, breeding_id, sow_id, attempt_date::text AS attempt_date,
  check_date::text AS check_date, method, result, notes, checked_by_uid, checked_by_role,
  checked_by_name, task_id, created_at`;

const BREEDING_COLUMNS = `id, farm_id, owner_id, sow_id, sow_number, breeding_date::text AS breeding_date,
  pregnancy_status, completed`;

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

const serializeCheck = (row) => ({
  id: row.id,
  breedingId: row.breeding_id,
  sowId: row.sow_id,
  attemptDate: row.attempt_date,
  checkDate: row.check_date,
  day: dayOf(row.attempt_date, row.check_date),
  method: row.method,
  result: row.result,
  notes: row.notes ?? "",
  checkedByUid: row.checked_by_uid ?? null,
  checkedByRole: row.checked_by_role,
  checkedByName: row.checked_by_name ?? "",
  taskId: row.task_id ?? null,
  createdAt: toISO(row.created_at),
});

const loadBreeding = async (id) => {
  const { rows } = await pool.query(`SELECT ${BREEDING_COLUMNS} FROM breedings WHERE id = $1`, [id]);
  return rows[0] ?? null;
};

/** This attempt's checks, for the status returned after a write. */
const attemptChecks = async (breeding) => {
  const { rows } = await pool.query(
    `SELECT ${CHECK_COLUMNS} FROM pregnancy_checks WHERE breeding_id = $1 AND attempt_date = $2`,
    [breeding.id, breeding.breeding_date]
  );
  return rows.map(serializeCheck);
};

/** Saves the check, then completes the sow's open Heat Check task for this
 *  heat check (by the recorder; the first one is linked to the check). A
 *  caretaker whose task the Owner's check completed is told. Heat seen: her
 *  later heat check's task isn't needed — removed, and its caretaker told. */
const insertCheck = async (breeding, body, by) => {
  const saved = await insertCheckRow(breeding, body, by);
  if (saved.duplicate) return saved;
  const round = roundOfDay(dayOf(breeding.breeding_date, body.checkDate));
  const done = await completeHeatCheckTasks(pool, {
    farmId: breeding.farm_id,
    sowId: breeding.sow_id,
    completedBy: by.role === "Caretaker" ? by.uid : null,
    round,
    breedingDate: breeding.breeding_date,
  });
  if (body.result === "heat" || body.result === "not-pregnant") {
    try {
      const removed = await removeLaterHeatCheckTasks(pool, {
        farmId: breeding.farm_id,
        sowId: breeding.sow_id,
        round,
        breedingDate: breeding.breeding_date,
      });
      // Loaded here, not at the top (no require cycle at start).
      const { notifyCaretaker } = require("./taskController");
      for (const task of removed) {
        if (!task.assigned_to) continue;
        await notifyCaretaker(task.assigned_to, task.farm_id, "taskDeletedByOwner", {
          taskTitle: task.title,
          sowId: task.sow_id ?? null,
          taskCategory: task.category,
          taskAction: task.action ?? null,
        });
      }
    } catch (removeError) {
      console.error(removeError);
    }
  }
  if (done.length === 0) return saved;
  await pool.query(`UPDATE pregnancy_checks SET task_id = $1 WHERE id = $2`, [done[0].id, saved.id]);
  if (by.role === "Owner") {
    for (const task of done) {
      if (!task.assigned_to) continue;
      try {
        await pool.query(
          `INSERT INTO notifications (type, farm_id, caretaker_id, sow_id, task_id, data)
           VALUES ('taskCompletedByOwner', $1, $2, $3, $4, $5)`,
          [breeding.farm_id, task.assigned_to, breeding.sow_id, task.id, JSON.stringify({ taskTitle: task.title || "" })]
        );
      } catch (notifyError) {
        console.error(notifyError);
      }
    }
  }
  return { ...saved, task_id: done[0].id };
};

/** Saves the check — unless one already covers it ({ duplicate }): one record
 *  per day, one "No heat" per heat check. Checked and saved under a lock on
 *  her breeding, so two people saving at the same moment can't both get in. */
const insertCheckRow = async (breeding, body, by) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT id FROM breedings WHERE id = $1 FOR UPDATE`, [breeding.id]);
    const { rows: existing } = await client.query(
      `SELECT ${CHECK_COLUMNS} FROM pregnancy_checks WHERE breeding_id = $1 AND attempt_date = $2`,
      [breeding.id, breeding.breeding_date]
    );
    const duplicate = duplicateCheckOf(body, existing.map(serializeCheck), breeding.breeding_date);
    if (duplicate) {
      await client.query("ROLLBACK");
      return { duplicate };
    }
    const saved = await insertCheckQuery(client, breeding, body, by);
    await client.query("COMMIT");
    return saved;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

/** A check already covers this one: 409 with why (the apps say it in the
 *  user's language) and which check it was. */
const respondDuplicate = (res, duplicate) => {
  const e = duplicate.existing;
  res.status(409).json({
    success: false,
    reason: duplicate.reason,
    message:
      duplicate.reason === "heatCheckSameDay"
        ? `Already recorded for ${e.checkDate} by ${e.checkedByName}. Nothing was added.`
        : `The ${duplicate.round === 2 ? "2nd" : "1st"} heat check already has "No heat" (${e.checkDate}, by ${e.checkedByName}). Nothing was added.`,
    existing: { checkDate: e.checkDate, result: e.result, checkedByName: e.checkedByName, round: duplicate.round ?? null },
  });
};

const insertCheckQuery = async (client, breeding, body, by) => {
  const { rows } = await client.query(
    `INSERT INTO pregnancy_checks (farm_id, breeding_id, sow_id, attempt_date, check_date, method, result, notes,
       checked_by_uid, checked_by_role, checked_by_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING ${CHECK_COLUMNS}`,
    [
      breeding.farm_id,
      breeding.id,
      breeding.sow_id,
      breeding.breeding_date,
      body.checkDate,
      body.method,
      body.result,
      typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "",
      by.uid,
      by.role,
      by.name,
    ]
  );
  return rows[0];
};

/** The check as sent, or the reason it can't be saved. */
const checkFromBody = (body, breeding, today) => {
  const check = {
    method: body?.method,
    result: body?.result,
    checkDate: body?.checkDate ?? today,
    notes: body?.notes,
  };
  const error = validateCheck(
    check,
    { breedingDate: breeding.breeding_date, pregnancyStatus: breeding.pregnancy_status, completed: breeding.completed },
    today
  );
  return { check, error };
};

const respondSaved = async (res, breeding, saved, today) => {
  const checks = await attemptChecks(breeding);
  res.status(201).json({
    success: true,
    check: serializeCheck(saved),
    status: checkStatusOf(breeding.breeding_date, checks, today),
  });
};

const nameOf = (req, role) => req.userProfile?.displayName || req.userProfile?.email || role;

// GET /api/breedings/pregnancy-checks — every check on the farm (Owner).
const listChecks = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${CHECK_COLUMNS} FROM pregnancy_checks WHERE farm_id = $1 ORDER BY check_date, created_at`,
      [req.farmId]
    );
    // Each sow's open Heat Check task — shown on the card and the task form.
    const openTasks = await listOpenHeatCheckTasks(req.farmId);
    res.json({ success: true, checks: rows.map(serializeCheck), openTasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load pregnancy checks." });
  }
};

// POST /api/breedings/:id/pregnancy-checks — Owner.
const recordCheck = async (req, res) => {
  try {
    const breeding = await loadBreeding(req.params.id);
    if (!breeding || breeding.farm_id !== req.farmId) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const today = manilaToday();
    const { check, error } = checkFromBody(req.body, breeding, today);
    if (error) return res.status(400).json({ success: false, message: error });
    const saved = await insertCheck(breeding, check, { uid: req.user.uid, role: "Owner", name: nameOf(req, "Owner") });
    if (saved.duplicate) return respondDuplicate(res, saved.duplicate);
    // (No "sow's caretaker" any more — caretakers work on the whole farm and
    // see her checks on her card; whoever holds her Heat Check task is told
    // by that task.)
    await respondSaved(res, breeding, saved, today);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save the pregnancy check." });
  }
};

// DELETE /api/breedings/pregnancy-checks/:checkId — Owner (a mistaken entry).
const deleteCheck = async (req, res) => {
  try {
    const { rows, rowCount } = await pool.query(
      `DELETE FROM pregnancy_checks WHERE id = $1 AND farm_id = $2 RETURNING task_id`,
      [req.params.checkId, req.farmId]
    );
    if (!rowCount) return res.status(404).json({ success: false, message: "Pregnancy check not found." });
    // The Heat Check task it completed is open again.
    await reopenHeatCheckTask(pool, rows?.[0]?.task_id ?? null);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete the pregnancy check." });
  }
};

// GET /api/breedings/mine/pregnancy-checks — checks on the farm's sows (a
// caretaker works on the whole farm), and every open Heat Check task.
const listMyChecks = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) {
      return res.status(404).json({ success: false, message: "No active caretaker relationship found for this account." });
    }
    const { rows } = await pool.query(
      `SELECT ${CHECK_COLUMNS} FROM pregnancy_checks
       WHERE farm_id = $1 AND sow_id IN (SELECT id FROM sows WHERE farm_id = $1 AND NOT archived)
       ORDER BY check_date, created_at`,
      [caretaker.farm_id]
    );
    const openTasks = await listOpenHeatCheckTasks(caretaker.farm_id);
    res.json({ success: true, checks: rows.map(serializeCheck), openTasks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load pregnancy checks." });
  }
};

// POST /api/breedings/mine/:id/pregnancy-checks — a caretaker records what
// they saw on a sow of their farm; the Owner is told and decides.
const recordMyCheck = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    const breeding = caretaker ? await loadBreeding(req.params.id) : null;
    if (!caretaker || !breeding || breeding.farm_id !== caretaker.farm_id) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    const { rows: sowRows } = await pool.query(`SELECT farm_id, archived FROM sows WHERE id = $1`, [breeding.sow_id]);
    if (!isAssignedSow(sowRows[0] ?? null, caretaker)) {
      return res.status(404).json({ success: false, message: "Breeding not found." });
    }
    // A heat check is an observation: any caretaker may record it, even one
    // given to someone else (heat shows only briefly). Giving it decides who
    // is reminded; recording it completes that task, whoever had it.
    const today = manilaToday();
    const { check, error } = checkFromBody(req.body, breeding, today);
    if (error) return res.status(400).json({ success: false, message: error });
    const name = nameOf(req, "Caretaker");
    const saved = await insertCheck(breeding, check, { uid: req.user.uid, role: "Caretaker", name });
    if (saved.duplicate) return respondDuplicate(res, saved.duplicate);

    try {
      await pool.query(
        `INSERT INTO notifications (type, farm_id, owner_id, sow_id, breeding_id, data)
         VALUES ('heatCheckRecorded', $1, $2, $3, $4, $5)`,
        [
          breeding.farm_id,
          breeding.owner_id,
          breeding.sow_id,
          breeding.id,
          JSON.stringify({
            checkId: saved.id,
            caretakerName: name,
            sowNumber: breeding.sow_number,
            method: check.method,
            result: check.result,
            day: dayOf(breeding.breeding_date, check.checkDate),
          }),
        ]
      );
    } catch (notifyError) {
      console.error(notifyError);
    }

    await respondSaved(res, breeding, saved, today);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save the pregnancy check." });
  }
};

/** How long the person who saved a check can take it back. */
const UNDO_MINUTES = 5;

// DELETE /api/breedings/mine/pregnancy-checks/:checkId — a caretaker takes
// back their OWN check within 5 minutes (a tap on the wrong answer), while
// the Owner hasn't decided yet. After that only the Owner removes it. Her
// Heat Check task opens again and the Owner's notification about it goes.
const undoMyCheck = async (req, res) => {
  try {
    const caretaker = await findMyActiveCaretaker(req.user.uid);
    if (!caretaker) return res.status(404).json({ success: false, message: "Pregnancy check not found." });
    const { rows } = await pool.query(
      `SELECT c.id, c.task_id, c.checked_by_uid, c.attempt_date::text AS attempt_date,
              c.created_at > now() - make_interval(mins => $3) AS in_time,
              b.pregnancy_status, b.completed, b.breeding_date::text AS breeding_date
         FROM pregnancy_checks c JOIN breedings b ON b.id = c.breeding_id
        WHERE c.id = $1 AND c.farm_id = $2`,
      [req.params.checkId, caretaker.farm_id, UNDO_MINUTES]
    );
    const check = rows[0];
    if (!check || check.checked_by_uid !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Pregnancy check not found." });
    }
    if (check.completed || check.pregnancy_status !== "pending" || check.attempt_date !== check.breeding_date) {
      return res.status(409).json({
        success: false,
        reason: "heatCheckUndoDecided",
        message: "The owner already decided — this check can't be undone.",
      });
    }
    if (!check.in_time) {
      return res.status(409).json({
        success: false,
        reason: "heatCheckUndoTooLate",
        message: `Too late to undo (${UNDO_MINUTES} minutes passed). Tell the owner — only they can remove it now.`,
      });
    }
    await pool.query(`DELETE FROM pregnancy_checks WHERE id = $1`, [check.id]);
    await reopenHeatCheckTask(pool, check.task_id ?? null);
    try {
      await pool.query(
        `DELETE FROM notifications WHERE type = 'heatCheckRecorded' AND farm_id = $1 AND data->>'checkId' = $2`,
        [caretaker.farm_id, check.id]
      );
    } catch (notifyError) {
      console.error(notifyError);
    }
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to undo the pregnancy check." });
  }
};

module.exports = {
  undoMyCheck,
  listChecks,
  recordCheck,
  deleteCheck,
  listMyChecks,
  recordMyCheck,
  serializeCheck,
};
