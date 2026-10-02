const { pool } = require("../config/postgres");

const toISO = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

// Client shape for a farm. Identical to the Firestore version this replaces.
const serializeFarm = (row) => {
  const status = row.status === "archived" ? "archived" : "active";
  return {
    id: row.id,
    name: row.farm_name || "",
    location: row.address || "",
    contactNumber: row.phone || "",
    description: row.description || "",
    status,
    archived: status === "archived",
    ownerId: row.owner_id,
    createdAt: toISO(row.created_at),
    updatedAt: toISO(row.updated_at),
  };
};

// One farm by id, or null. Used by farmMiddleware's X-Farm-Id header
// validation (replaces the old farmsCollection().doc(id).get()).
const getFarmById = async (id) => {
  const { rows } = await pool.query(`SELECT * FROM farms WHERE id = $1`, [id]);
  return rows[0] || null;
};

// Pure: the farm name to use when bootstrapping an Owner's very first farm —
// their own trimmed signup-entered name when present, otherwise "Main Farm"
// (e.g. for Web, which never collects a farm name at signup). Exported for
// unit tests.
const resolveInitialFarmName = (pendingFarmName) => {
  const trimmed = typeof pendingFarmName === "string" ? pendingFarmName.trim() : "";
  return trimmed || "Main Farm";
};

const byOldest = (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
const byNewest = (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

// ── Owner farm bootstrap (PostgreSQL) ───────────────────────────────────────
// Guarantees the owner has at least one active farm and that
// users.farm_id points at a valid active farm.
//
// Race safety: two concurrent first requests for the same owner could
// otherwise both decide "zero active farms" and insert a second default
// farm. PostgreSQL's SELECT ... FOR UPDATE can't reproduce the old Firestore
// transaction's guarantee here, because the race is over ZERO existing
// rows — there is nothing yet to lock. Instead this takes a transaction-
// scoped advisory lock keyed by a hash of the owner's uid
// (pg_advisory_xact_lock), which blocks a second concurrent call for the
// *same* owner until the first commits — at which point it re-reads and
// correctly finds the farm the first call just created. Different owners
// hash to different keys and never contend with each other. The lock is
// released automatically on COMMIT/ROLLBACK.
const ensureOwnerFarm = async (uid) => {
  const client = await pool.connect();
  let farmRowsSnapshot;
  let currentFarmId;
  let needsMigratedFarmIdMarker = false;
  let migratedFarmIdTarget = null;

  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [uid]);

    const { rows: farmRows } = await client.query(`SELECT * FROM farms WHERE owner_id = $1`, [uid]);
    const activeRows = farmRows.filter((r) => r.status !== "archived");

    if (activeRows.length === 0) {
      // No active farm — create the owner's default farm, using the Owner's
      // own signup-entered farm name (users.pending_farm_name, set by
      // userController.createUserProfile) when present, otherwise "Main Farm".
      const { rows: userRows } = await client.query(
        `SELECT pending_farm_name FROM users WHERE uid = $1`,
        [uid]
      );
      const name = resolveInitialFarmName(userRows[0]?.pending_farm_name ?? null);

      const { rows: createdRows } = await client.query(
        `INSERT INTO farms (owner_id, farm_name, address, phone, description, status)
         VALUES ($1, $2, '', '', '', 'active')
         RETURNING *`,
        [uid, name]
      );
      const created = createdRows[0];

      await client.query(`UPDATE users SET farm_id = $1 WHERE uid = $2`, [created.id, uid]);
      await client.query("COMMIT");

      farmRowsSnapshot = [...farmRows, created];
      currentFarmId = created.id;
      needsMigratedFarmIdMarker = true;
      migratedFarmIdTarget = created.id;
    } else {
      // Owner already has active farm(s). Make sure users.farm_id is valid.
      const activeIds = new Set(activeRows.map((r) => r.id));
      const { rows: userRows } = await client.query(
        `SELECT farm_id, migrated_farm_id FROM users WHERE uid = $1`,
        [uid]
      );
      const selected = userRows[0]?.farm_id ?? null;

      currentFarmId = selected;
      if (!currentFarmId || !activeIds.has(currentFarmId)) {
        currentFarmId = [...activeRows].sort(byNewest)[0].id;
        await client.query(`UPDATE users SET farm_id = $1 WHERE uid = $2`, [currentFarmId, uid]);
      }

      if (!userRows[0]?.migrated_farm_id) {
        needsMigratedFarmIdMarker = true;
        migratedFarmIdTarget = [...activeRows].sort(byOldest)[0].id;
      }

      await client.query("COMMIT");
      farmRowsSnapshot = farmRows;
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  // migrated_farm_id is a one-time marker left over from the original
  // Firestore -> PostgreSQL migration (it recorded which farm a legacy
  // owner's pre-existing records were backfilled against). The backfill
  // itself has been removed as obsolete: every farm-scoped table now has
  // farm_id NOT NULL in PostgreSQL, so a record missing one can no longer
  // exist. The column and this marking write are preserved as-is (no schema
  // change) — harmless bookkeeping an existing account may still be "waiting
  // on", now resolved with nothing left to actually do.
  if (needsMigratedFarmIdMarker) {
    await pool.query(`UPDATE users SET migrated_farm_id = $1 WHERE uid = $2`, [
      migratedFarmIdTarget,
      uid,
    ]);
  }

  return { farms: farmRowsSnapshot.map(serializeFarm), currentFarmId };
};

module.exports = {
  serializeFarm,
  getFarmById,
  ensureOwnerFarm,
  resolveInitialFarmName,
};
