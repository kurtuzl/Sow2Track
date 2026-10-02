const { pool } = require("../config/postgres");
// Kept ONLY for backfillOwnerRecords, which stamps a missing farmId onto
// farm-owned documents in collections that have not been migrated yet
// (sows, breedings, tasks, healthAssessments). That is a distinct concern
// from farm/user *context resolution* (now entirely PostgreSQL, below) and
// is explicitly out of scope for this migration step.
const { db } = require("../config/firebase");

// Collections whose documents are farm-owned, still live in Firestore, and
// must carry a farmId. "boars" is deliberately absent: it now lives in
// PostgreSQL, where farm_id is NOT NULL, so no row there can ever lack one.
const FARM_SCOPED_COLLECTIONS = ["sows", "breedings", "tasks", "healthAssessments"];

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

// ── Idempotent migration (unchanged in substance — still Firestore) ────────
// Stamp every farm-owned record belonging to `uid`, in a collection that has
// not been migrated to PostgreSQL yet, that has no farmId, with `farmId`.
// Only touches documents where farmId is missing/empty — never overwrites an
// existing value, never creates or deletes documents. Safe to run repeatedly.
const backfillOwnerRecords = async (uid, farmId) => {
  const counts = {};
  for (const name of FARM_SCOPED_COLLECTIONS) {
    const snap = await db.collection(name).where("ownerId", "==", uid).get();
    let stamped = 0;
    let batch = db.batch();
    let pending = 0;
    for (const doc of snap.docs) {
      const current = doc.data().farmId;
      if (current) continue; // already assigned — leave it
      batch.update(doc.ref, { farmId, updatedAt: new Date() });
      stamped += 1;
      pending += 1;
      if (pending >= 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
    if (pending > 0) await batch.commit();
    counts[name] = stamped;
  }
  return counts;
};

const byOldest = (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
const byNewest = (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

// ── Owner farm bootstrap (PostgreSQL) ───────────────────────────────────────
// Guarantees the owner has at least one active farm and that
// users.farm_id points at a valid active farm. Runs the one-time Firestore
// backfill only when it actually creates the owner's first farm, or when a
// prior run never finished it — same timing as the Firestore version this
// replaces.
//
// Race safety: the Firestore version used a transaction (optimistic,
// re-run-on-conflict) so two concurrent first requests for the same owner
// could never both create a "default farm". PostgreSQL's SELECT ... FOR
// UPDATE can't reproduce this on its own here, because the race is over ZERO
// existing rows — there is nothing yet to lock. Instead this takes a
// transaction-scoped advisory lock keyed by a hash of the owner's uid
// (pg_advisory_xact_lock), which blocks a second concurrent call for the
// *same* owner until the first commits — at which point it re-reads and
// correctly finds the farm the first call just created. Different owners
// hash to different keys and never contend with each other. The lock is
// released automatically on COMMIT/ROLLBACK.
const ensureOwnerFarm = async (uid) => {
  const client = await pool.connect();
  let farmRowsSnapshot;
  let currentFarmId;
  let needsBackfillMarker = false;
  let backfillTargetFarmId = null;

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
      needsBackfillMarker = true;
      backfillTargetFarmId = created.id;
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
        needsBackfillMarker = true;
        backfillTargetFarmId = [...activeRows].sort(byOldest)[0].id;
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

  // Deliberately outside the PostgreSQL transaction/connection above — this
  // touches a different database (Firestore) and must not hold a Postgres
  // connection or the advisory lock while it runs. Mirrors the Firestore
  // version's exact ordering: stamp first, mark done second, via a plain
  // (non-transactional) pool.query — so a crash between the two just retries
  // the idempotent stamp on the next call, exactly as before.
  if (needsBackfillMarker) {
    await backfillOwnerRecords(uid, backfillTargetFarmId);
    await pool.query(`UPDATE users SET migrated_farm_id = $1 WHERE uid = $2`, [
      backfillTargetFarmId,
      uid,
    ]);
  }

  return { farms: farmRowsSnapshot.map(serializeFarm), currentFarmId };
};

module.exports = {
  FARM_SCOPED_COLLECTIONS,
  serializeFarm,
  getFarmById,
  backfillOwnerRecords,
  ensureOwnerFarm,
  resolveInitialFarmName,
};
