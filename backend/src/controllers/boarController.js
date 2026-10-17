const { pool } = require("../config/postgres");
const { parseIdentification, serializeIdentification } = require("../utils/identification");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// TIMESTAMPTZ columns come back from node-postgres as JS Date objects.
const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Philippine-time calendar day (UTC+8) as "YYYY-MM-DD" — the default
// registration date, matching the web/mobile "today" helpers.
const manilaToday = () => {
  const shifted = new Date(Date.now() + 8 * 3_600_000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
};

// Columns selected on every read — registration_date is cast to text so it
// always comes back as a plain "YYYY-MM-DD" string (matching the Firestore
// shape this replaces), independent of node-postgres's DATE type parsing.
const SELECT_COLUMNS = `id, boar_number, id_type, looks, pen, breed, weight, notes,
       registration_date::text AS registration_date,
       archived, archived_at, farm_id, owner_id, created_at`;

// Shape returned to clients — matches the Boar type used by the Sow2Track Web
// UI (web/src/lib/types.ts) and the Flutter Boar model (mobile/lib/models/boar.dart).
const serializeBoar = (row) => ({
  id: row.id,
  boarNumber: row.boar_number,
  // How he's identified (null = not set yet), how he looks, where he is.
  ...serializeIdentification(row),
  breed: row.breed,
  weight: row.weight,
  notes: row.notes,
  registrationDate: row.registration_date,
  archived: row.archived,
  archivedAt: toISO(row.archived_at),
  farmId: row.farm_id,
  ownerId: row.owner_id,
  createdAt: toISO(row.created_at),
});

const isUniqueViolation = (error) => error && error.code === "23505";

// GET /api/boars — every boar in the request's active farm.
const getBoars = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM boars WHERE farm_id = $1 ORDER BY created_at DESC`,
      [req.farmId]
    );
    res.json({ success: true, boars: rows.map(serializeBoar) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load boars." });
  }
};

// GET /api/boars/:id — one boar, only if it belongs to the active farm.
const getBoarById = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SELECT_COLUMNS} FROM boars WHERE id = $1`,
      [req.params.id]
    );
    const row = rows[0];

    if (!row || row.farm_id !== req.farmId || row.owner_id !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Boar not found." });
    }

    res.json({ success: true, boar: serializeBoar(row) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load boar." });
  }
};

// POST /api/boars — register a new boar in the active farm. Duplicate
// boar-number detection (case-insensitive, per farm) is enforced by the
// database's uq_boar_number_per_farm unique index on (farm_id,
// lower(boar_number)) — catching its violation here is race-free, unlike a
// separate pre-check query would be.
const createBoar = async (req, res) => {
  try {
    const body = req.body || {};
    const boarNumber = typeof body.boarNumber === "string" ? body.boarNumber.trim() : "";
    const breed = typeof body.breed === "string" ? body.breed.trim() : "";
    const weight = typeof body.weight === "string" ? body.weight.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!boarNumber) {
      return res.status(400).json({ success: false, message: "boarNumber is required." });
    }
    const identification = parseIdentification(body);
    if (identification.error) {
      return res.status(400).json({ success: false, message: identification.error });
    }
    const { id_type: idType = null, looks = "", pen = "" } = identification.fields;

    let registrationDate = manilaToday();
    if (body.registrationDate !== undefined) {
      if (typeof body.registrationDate !== "string" || !DATE_RE.test(body.registrationDate)) {
        return res.status(400).json({
          success: false,
          message: "registrationDate must be in YYYY-MM-DD format.",
        });
      }
      registrationDate = body.registrationDate;
    }

    let result;
    try {
      result = await pool.query(
        `INSERT INTO boars (farm_id, owner_id, boar_number, breed, weight, notes, registration_date, id_type, looks, pen)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING ${SELECT_COLUMNS}`,
        [req.farmId, req.user.uid, boarNumber, breed, weight, notes, registrationDate, idType, looks, pen]
      );
    } catch (insertError) {
      if (isUniqueViolation(insertError)) {
        return res.status(409).json({
          success: false,
          message: "This Boar ID already exists. Please use a different ID.",
        });
      }
      throw insertError;
    }

    res.status(201).json({ success: true, boar: serializeBoar(result.rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to create boar." });
  }
};

// PATCH /api/boars/:id — edit fields and/or archive/restore. Farm-scoped.
// Every SET column name below comes from a fixed whitelist, never from user
// input; only values are parameterized.
const updateBoar = async (req, res) => {
  try {
    const existing = await pool.query(`SELECT farm_id, owner_id FROM boars WHERE id = $1`, [
      req.params.id,
    ]);
    const current = existing.rows[0];

    if (!current || current.farm_id !== req.farmId || current.owner_id !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Boar not found." });
    }

    const body = req.body || {};
    const setClauses = ["updated_at = now()"];
    const values = [];

    if (typeof body.boarNumber === "string") {
      const next = body.boarNumber.trim();
      if (!next) {
        return res.status(400).json({ success: false, message: "boarNumber cannot be empty." });
      }
      values.push(next);
      setClauses.push(`boar_number = $${values.length}`);
    }

    if (typeof body.breed === "string") {
      values.push(body.breed.trim());
      setClauses.push(`breed = $${values.length}`);
    }
    if (typeof body.weight === "string") {
      values.push(body.weight.trim());
      setClauses.push(`weight = $${values.length}`);
    }
    if (typeof body.notes === "string") {
      values.push(body.notes.trim());
      setClauses.push(`notes = $${values.length}`);
    }
    // How he's identified, and where he is (each optional).
    const identification = parseIdentification(body);
    if (identification.error) {
      return res.status(400).json({ success: false, message: identification.error });
    }
    for (const [column, value] of Object.entries(identification.fields)) {
      values.push(value);
      setClauses.push(`${column} = $${values.length}`);
    }

    if (body.registrationDate !== undefined) {
      if (typeof body.registrationDate !== "string" || !DATE_RE.test(body.registrationDate)) {
        return res.status(400).json({
          success: false,
          message: "registrationDate must be in YYYY-MM-DD format.",
        });
      }
      values.push(body.registrationDate);
      setClauses.push(`registration_date = $${values.length}`);
    }

    if (typeof body.archived === "boolean") {
      values.push(body.archived);
      setClauses.push(`archived = $${values.length}`);
      values.push(body.archived ? new Date() : null);
      setClauses.push(`archived_at = $${values.length}`);
    }

    values.push(req.params.id);

    let result;
    try {
      result = await pool.query(
        `UPDATE boars SET ${setClauses.join(", ")} WHERE id = $${values.length}
         RETURNING ${SELECT_COLUMNS}`,
        values
      );
    } catch (updateError) {
      if (isUniqueViolation(updateError)) {
        return res.status(409).json({
          success: false,
          message: "This Boar ID already exists. Please use a different ID.",
        });
      }
      throw updateError;
    }

    res.json({ success: true, boar: serializeBoar(result.rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update boar." });
  }
};

// DELETE /api/boars/:id — hard delete. Farm-scoped in the WHERE clause itself
// (existence + ownership + delete in one atomic query).
const deleteBoar = async (req, res) => {
  try {
    // A boar used in a breeding (or a breeding attempt) is kept, so that
    // breeding still shows its boar — archive him instead.
    const { rows: used } = await pool.query(
      `SELECT 1 FROM breedings
        WHERE farm_id = $2
          AND (boar_id = $1 OR breeding_attempts @> jsonb_build_array(jsonb_build_object('boarId', $1::text)))
        LIMIT 1`,
      [req.params.id, req.farmId]
    );
    if (used.length > 0 && req.query?.withRecords !== "true") {
      return res.status(409).json({
        success: false,
        message:
          "This boar was used in breedings, so he can't be deleted. Archive him instead — your farm history stays correct.",
      });
    }

    if (used.length > 0) {
      // The Owner saw the warning and typed the code: the breedings stay on
      // the sows, and each breeding try keeps his number (as plain text).
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const { rows: boarRows } = await client.query(
          `SELECT boar_number FROM boars WHERE id = $1 AND farm_id = $2 AND owner_id = $3`,
          [req.params.id, req.farmId, req.user.uid]
        );
        if (boarRows.length === 0) {
          await client.query("ROLLBACK");
          return res.status(404).json({ success: false, message: "Boar not found." });
        }
        await client.query(
          `UPDATE breedings
              SET breeding_attempts = (
                SELECT jsonb_agg(
                         CASE WHEN a->>'boarId' = $1 THEN jsonb_set(a, '{boarId}', to_jsonb($2::text)) ELSE a END
                         ORDER BY ord)
                  FROM jsonb_array_elements(breeding_attempts) WITH ORDINALITY AS x(a, ord))
            WHERE farm_id = $3
              AND breeding_attempts @> jsonb_build_array(jsonb_build_object('boarId', $1::text))`,
          [req.params.id, boarRows[0].boar_number, req.farmId]
        );
        // breedings.boar_id clears itself (ON DELETE SET NULL).
        await client.query(`DELETE FROM boars WHERE id = $1`, [req.params.id]);
        await client.query("COMMIT");
      } catch (txError) {
        await client.query("ROLLBACK");
        throw txError;
      } finally {
        client.release();
      }
      return res.json({ success: true, message: "Boar deleted successfully." });
    }

    const result = await pool.query(
      `DELETE FROM boars WHERE id = $1 AND farm_id = $2 AND owner_id = $3`,
      [req.params.id, req.farmId, req.user.uid]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Boar not found." });
    }

    res.json({ success: true, message: "Boar deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete boar." });
  }
};

module.exports = {
  getBoars,
  getBoarById,
  createBoar,
  updateBoar,
  deleteBoar,
};
