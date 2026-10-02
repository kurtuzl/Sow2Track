const { pool } = require("../config/postgres");
// Imported as a module object (not destructured) so tests can stub
// farmContext.ensureOwnerFarm directly — also shared with farmMiddleware.js.
const farmContext = require("../utils/farmContext");

const trimOrEmpty = (v) => (typeof v === "string" ? v.trim() : "");
const byNewestRow = (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
const isForeignKeyViolation = (error) => error && error.code === "23503";

// Every farm-scoped table, checked before a farm is deleted. All five are
// PostgreSQL now (boarController.js/sowController.js/breedingController.js/
// taskController.js/healthAssessmentController.js) — this used to be a
// mixed Postgres+Firestore check (boars only in Postgres, the rest via a
// now-stale Firestore read left over from before those controllers
// migrated); it is a plain PostgreSQL check across the board now.
const FARM_SCOPED_TABLES = ["boars", "sows", "breedings", "tasks", "health_assessments"];

// GET /api/farms — every farm the caller owns (active + archived) plus the
// caller's currently-selected farmId. Bootstraps the owner's default farm on
// first call via the shared farmContext.ensureOwnerFarm (same PostgreSQL
// bootstrap farmMiddleware.js's resolveFarm uses for every other route).
const listFarms = async (req, res) => {
  try {
    const { farms, currentFarmId } = await farmContext.ensureOwnerFarm(req.user.uid);
    farms.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    res.json({ success: true, farms, currentFarmId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load farms." });
  }
};

// POST /api/farms — register a new farm for the caller. Does NOT change the
// selected farm (client switches explicitly).
const createFarm = async (req, res) => {
  try {
    const body = req.body || {};
    const name = trimOrEmpty(body.name);
    if (!name) {
      return res.status(400).json({ success: false, message: "Farm name is required." });
    }

    // Reject a farm whose name already matches one of the owner's ACTIVE farms
    // (case-insensitive). No DB constraint backs this (same as the Firestore
    // version it replaces) — archived farms are ignored so a name can be
    // reused after archiving.
    const { rows: owned } = await pool.query(
      `SELECT farm_name, status FROM farms WHERE owner_id = $1`,
      [req.user.uid]
    );
    const duplicate = owned.some(
      (r) => r.status !== "archived" && (r.farm_name || "").trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({ success: false, message: "A farm with this name already exists." });
    }

    const { rows } = await pool.query(
      `INSERT INTO farms (owner_id, farm_name, address, phone, description, status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       RETURNING *`,
      [req.user.uid, name, trimOrEmpty(body.location), trimOrEmpty(body.contactNumber), trimOrEmpty(body.description)]
    );

    res.status(201).json({ success: true, farm: farmContext.serializeFarm(rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create farm." });
  }
};

// PATCH /api/farms/:id — edit fields, or archive/restore via `status`. Farms
// are never deleted this way. Owner-scoped.
const updateFarm = async (req, res) => {
  try {
    const { rows: existingRows } = await pool.query(`SELECT * FROM farms WHERE id = $1`, [
      req.params.id,
    ]);
    const current = existingRows[0];
    if (!current || current.owner_id !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Farm not found." });
    }

    const body = req.body || {};
    const setClauses = ["updated_at = now()"];
    const values = [];

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) {
        return res.status(400).json({ success: false, message: "Farm name cannot be empty." });
      }
      values.push(name);
      setClauses.push(`farm_name = $${values.length}`);
    }
    if (typeof body.location === "string") {
      values.push(body.location.trim());
      setClauses.push(`address = $${values.length}`);
    }
    if (typeof body.contactNumber === "string") {
      values.push(body.contactNumber.trim());
      setClauses.push(`phone = $${values.length}`);
    }
    if (typeof body.description === "string") {
      values.push(body.description.trim());
      setClauses.push(`description = $${values.length}`);
    }

    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "archived") {
        return res.status(400).json({ success: false, message: 'status must be "active" or "archived".' });
      }

      if (body.status === "archived" && current.status !== "archived") {
        // An owner must always keep at least one active farm.
        const { rows: activeOthers } = await pool.query(
          `SELECT id, created_at FROM farms WHERE owner_id = $1 AND id != $2 AND status != 'archived'`,
          [req.user.uid, req.params.id]
        );
        if (activeOthers.length === 0) {
          return res.status(409).json({ success: false, message: "You must keep at least one active farm." });
        }

        values.push("archived");
        setClauses.push(`status = $${values.length}`);
        setClauses.push(`archived_at = now()`);

        // If the archived farm was the caller's selected farm, move the
        // selection to their newest other active farm.
        const { rows: userRows } = await pool.query(`SELECT farm_id FROM users WHERE uid = $1`, [
          req.user.uid,
        ]);
        if (userRows[0]?.farm_id === req.params.id) {
          const next = [...activeOthers].sort(byNewestRow)[0];
          await pool.query(`UPDATE users SET farm_id = $1 WHERE uid = $2`, [next.id, req.user.uid]);
        }
      } else if (body.status === "active") {
        values.push("active");
        setClauses.push(`status = $${values.length}`);
        setClauses.push(`archived_at = NULL`);
      }
    }

    values.push(req.params.id);
    const { rows } = await pool.query(
      `UPDATE farms SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );

    res.json({ success: true, farm: farmContext.serializeFarm(rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update farm." });
  }
};

// POST /api/farms/backfill — idempotent, defensive endpoint a client can
// call (not currently used by Web/Mobile). Ensures the owner has a default
// farm. The original Firestore version also stamped a missing farmId onto
// any farm-owned record that lacked one; every farm-scoped table now has
// farm_id NOT NULL in PostgreSQL, so no record can ever need backfilling —
// the `stamped` counts are therefore always zero, kept only for
// response-shape stability.
const backfillFarms = async (req, res) => {
  try {
    await farmContext.ensureOwnerFarm(req.user.uid);
    const { rows: active } = await pool.query(
      `SELECT id, created_at FROM farms WHERE owner_id = $1 AND status != 'archived'`,
      [req.user.uid]
    );
    const oldest = [...active].sort(byNewestRow).slice(-1)[0].id;

    res.json({
      success: true,
      farmId: oldest,
      stamped: { sows: 0, boars: 0, breedings: 0, tasks: 0, healthAssessments: 0 },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to migrate records." });
  }
};

// DELETE /api/farms/:id — permanently remove a farm. Archiving first is NOT
// required. Deletion is deliberately narrow and never cascades: the farm
// must have zero remaining records across every farm-scoped table
// (FARM_SCOPED_TABLES above), otherwise the Owner is told to clear those
// records first. Previously this read Firestore for everything except
// boars — now stale, since sows/breedings/tasks/health_assessments are all
// PostgreSQL-backed and that Firestore copy stopped being written to once
// each of those controllers migrated. This is a plain PostgreSQL check now.
//
// The FK-violation catch around the DELETE itself is defense-in-depth, not
// the primary guard: the pre-check above already reports the same 409 for
// the common case, but a CHECK-then-DELETE always has a race window (a
// record could be inserted between the two), and every farm-scoped table's
// farm_id has ON DELETE RESTRICT — so a race here would otherwise surface as
// an unhandled 500 instead of the same clean 409.
const deleteFarm = async (req, res) => {
  try {
    const { rows: existingRows } = await pool.query(
      `SELECT owner_id FROM farms WHERE id = $1`,
      [req.params.id]
    );
    const current = existingRows[0];
    if (!current || current.owner_id !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Farm not found." });
    }

    let hasRecords = false;
    for (const table of FARM_SCOPED_TABLES) {
      const { rows } = await pool.query(`SELECT 1 FROM ${table} WHERE farm_id = $1 LIMIT 1`, [
        req.params.id,
      ]);
      if (rows.length > 0) {
        hasRecords = true;
        break;
      }
    }

    if (hasRecords) {
      return res.status(409).json({
        success: false,
        message:
          "This farm still has records (sows, boars, breedings, tasks, or " +
          "health assessments). Remove them before deleting the farm.",
      });
    }

    try {
      await pool.query(`DELETE FROM farms WHERE id = $1`, [req.params.id]);
    } catch (deleteError) {
      if (isForeignKeyViolation(deleteError)) {
        return res.status(409).json({
          success: false,
          message:
            "This farm still has records (sows, boars, breedings, tasks, or " +
            "health assessments). Remove them before deleting the farm.",
        });
      }
      throw deleteError;
    }

    // If the deleted farm was the caller's currently-selected farm, move the
    // selection to another of the owner's active farms. If none remain, the
    // next listFarms call self-heals via farmContext.ensureOwnerFarm.
    const { rows: userRows } = await pool.query(`SELECT farm_id FROM users WHERE uid = $1`, [
      req.user.uid,
    ]);
    if (userRows[0]?.farm_id === req.params.id) {
      const { rows: others } = await pool.query(
        `SELECT id, created_at FROM farms WHERE owner_id = $1 AND status != 'archived'`,
        [req.user.uid]
      );
      if (others.length > 0) {
        const next = [...others].sort(byNewestRow)[0];
        await pool.query(`UPDATE users SET farm_id = $1 WHERE uid = $2`, [next.id, req.user.uid]);
      }
    }

    res.json({ success: true, message: "Farm deleted." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete farm." });
  }
};

module.exports = {
  listFarms,
  createFarm,
  updateFarm,
  deleteFarm,
  backfillFarms,
};
