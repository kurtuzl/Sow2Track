#!/usr/bin/env node
// scripts/migrate-to-postgres.js
//
// Firestore -> Neon PostgreSQL data migration (first migration). Firestore is
// only ever read here, never written, updated, or deleted. Postgres writes
// only happen with --execute; without it, this reports what WOULD happen
// (dry run).
//
// Usage:
//   node scripts/migrate-to-postgres.js                 # dry run (default)
//   node scripts/migrate-to-postgres.js --execute        # actually inserts
//   node scripts/migrate-to-postgres.js --execute --only=users,farms

const { db } = require("../src/config/firebase");
// "pg" is required lazily inside withPg(), only when --execute is passed —
// it is not yet installed (see migration package §G), so a dry run (the
// default) and this script's unit tests must not need it to be present.

const EXECUTE = process.argv.includes("--execute");
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "")
  .replace("--only=", "")
  .split(",")
  .filter(Boolean);

function shouldRun(name) {
  return ONLY.length === 0 || ONLY.includes(name);
}

// ============================================================================
// Report — five clearly separated outcome buckets, per-table counts plus a
// human-readable detail line for every skip / null-fallback / real error.
// ============================================================================
const report = {
  inserted: {},       // freshly INSERTed this run
  alreadyExists: {},  // ON CONFLICT fired and the row was confirmed present (safe re-run)
  skipped: {},        // whole Firestore document was not migrated at all
  nulled: {},         // a nullable column was set to NULL instead of an unresolved source value
  insertFailed: {},   // a real Postgres INSERT exception
  details: {
    skipped: [],
    nulled: [],
    errors: [],
  },
};

const recordSkip = (table, msg) => {
  report.skipped[table] = (report.skipped[table] || 0) + 1;
  report.details.skipped.push(msg);
};
const recordNulled = (table, msg) => {
  report.nulled[table] = (report.nulled[table] || 0) + 1;
  report.details.nulled.push(msg);
};
const recordError = (msg) => {
  report.details.errors.push(msg);
};

// ============================================================================
// Generic validators (no hardcoded document IDs — these apply to any record,
// today's or future, that has the same shape of problem).
// ============================================================================

// A real Firebase Auth UID can never contain whitespace. A Firestore users/
// document whose ID fails this can never correspond to an account anyone can
// sign into, and must never reach Postgres as a "user".
const hasWhitespace = (str) => /\s/.test(String(str));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isValidCalendarDate = (s) => DATE_RE.test(s) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime());

// Firestore Timestamp | plain Date | null -> JS Date | null.
function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

// Bare "YYYY-MM-DD" string -> itself, or null + an error note if it's present
// but malformed (distinguishes "never set" from "actually invalid").
function toDateString(value, { doc, field }) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "string" && DATE_RE.test(value) && isValidCalendarDate(value)) return value;
  recordError(`${doc}: ${field} is not a valid YYYY-MM-DD date (got ${JSON.stringify(value)})`);
  return null;
}

async function withPg(fn) {
  if (!EXECUTE) return fn(null); // dry run never opens a connection, never requires "pg"
  const { Client } = require("pg");
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

// ============================================================================
// insertRow — returns true ONLY when the row is confirmed present in
// Postgres after this call (freshly inserted, or already there from a prior
// run of this idempotent script). Returns false on any real failure.
// Callers MUST gate dependency-Set membership on this return value.
// ============================================================================
const PRIMARY_KEY = {
  users: "uid",
  farms: "id",
  caretakers: "id",
  sows: "id",
  boars: "id",
  breedings: "id",
  tasks: "id",
  health_assessments: "id",
  notifications: "id",
};

async function insertRow(table, row) {
  const pk = PRIMARY_KEY[table];
  const pkValue = row[pk];
  return withPgRow(table, pk, pkValue, row);
}

async function withPgRow(table, pk, pkValue, row) {
  return currentClient
    ? insertRowExecuting(table, pk, pkValue, row, currentClient)
    : insertRowDryRun(table);
}

function insertRowDryRun(table) {
  // Dry run: no database to confirm against. Every NOT NULL / FK-backed field
  // was already validated against the in-memory Sets before this call, so a
  // dry run reports "would succeed" — it cannot catch a DB-level failure
  // that isn't expressible as a Set check (e.g. a CHECK constraint on an
  // enum value the §D validator didn't already screen for).
  report.inserted[table] = (report.inserted[table] || 0) + 1;
  return true;
}

async function insertRowExecuting(table, pk, pkValue, row, client) {
  const columns = Object.keys(row);
  const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
  const values = columns.map((c) => row[c]);
  const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders}) ON CONFLICT (${pk}) DO NOTHING`;
  try {
    const result = await client.query(sql, values);
    if (result.rowCount > 0) {
      report.inserted[table] = (report.inserted[table] || 0) + 1;
      return true;
    }
    const existing = await client.query(`SELECT 1 FROM ${table} WHERE ${pk} = $1`, [pkValue]);
    if (existing.rowCount > 0) {
      report.alreadyExists[table] = (report.alreadyExists[table] || 0) + 1;
      return true;
    }
    recordError(`INSERT ${table} ${pk}=${pkValue}: ON CONFLICT fired but row could not be confirmed present`);
    return false;
  } catch (err) {
    report.insertFailed[table] = (report.insertFailed[table] || 0) + 1;
    recordError(`INSERT ${table} ${pk}=${pkValue}: ${err.message}`);
    return false;
  }
}

// Module-scoped so insertRow() doesn't need a client threaded through every
// call site; set once per withPg() invocation in main().
let currentClient = null;

// ============================================================================
// Phase 1a: users
// ============================================================================
async function migrateUsers() {
  const validUserUids = new Set();
  if (!shouldRun("users")) return validUserUids;
  const snap = await db.collection("users").get();
  for (const doc of snap.docs) {
    if (hasWhitespace(doc.id)) {
      recordSkip("users", `users/${JSON.stringify(doc.id)}: Invalid Firebase Auth UID/document ID — SKIPPED`);
      continue;
    }
    const d = doc.data();
    if (!d.email || !d.displayName || !d.role) {
      recordSkip("users", `users/${doc.id}: missing required field(s) (email/displayName/role) — SKIPPED`);
      continue;
    }
    const ok = await insertRow("users", {
      uid: doc.id,
      email: d.email,
      display_name: d.displayName,
      role: d.role,
      farm_id: null,            // filled in by backfillUserFarmLinks once farms exist
      migrated_farm_id: null,
      pending_farm_name: d.pendingFarmName ?? null,
      language: d.language ?? "en",
      notification_settings: JSON.stringify(d.notificationSettings ?? {}),
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt),
    });
    if (ok) validUserUids.add(doc.id);
  }
  return validUserUids;
}

// ============================================================================
// Phase 1c: backfill users.farm_id / users.migrated_farm_id
// ============================================================================
async function backfillUserFarmLinks(farmIdSet, validUserUids) {
  if (!shouldRun("users")) return;
  const snap = await db.collection("users").get();
  for (const doc of snap.docs) {
    if (!validUserUids.has(doc.id)) continue; // never inserted — nothing to update
    const d = doc.data();
    const farmId = d.farmId && farmIdSet.has(d.farmId) ? d.farmId : null;
    const migratedFarmId = d.migratedFarmId && farmIdSet.has(d.migratedFarmId) ? d.migratedFarmId : null;
    if (d.farmId && !farmId) recordNulled("users", `users/${doc.id}: farmId ${d.farmId} does not resolve to a migrated farm — left NULL`);
    if (d.migratedFarmId && !migratedFarmId) recordNulled("users", `users/${doc.id}: migratedFarmId ${d.migratedFarmId} does not resolve to a migrated farm — left NULL`);
    if (!currentClient) continue; // dry run — nothing to update
    if (farmId || migratedFarmId) {
      await currentClient.query(
        `UPDATE users SET farm_id = $1, migrated_farm_id = $2 WHERE uid = $3`,
        [farmId, migratedFarmId, doc.id]
      );
    }
  }
}

// ============================================================================
// Phase 1b: farms
// ============================================================================
async function migrateFarms(userUidSet) {
  const farmIdSet = new Set();
  if (!shouldRun("farms")) return farmIdSet;
  const snap = await db.collection("farms").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("farms", `farms/${doc.id}: ownerId ${d.ownerId} does not resolve to a migrated user — SKIPPED`);
      continue;
    }
    if (!d.farmName) {
      recordSkip("farms", `farms/${doc.id}: missing farmName — SKIPPED`);
      continue;
    }
    const ok = await insertRow("farms", {
      id: doc.id,
      owner_id: d.ownerId,
      farm_name: d.farmName,
      address: d.address ?? "",
      phone: d.phone ?? "",
      description: d.description ?? "",
      status: d.status === "archived" ? "archived" : "active",
      archived_at: toDate(d.archivedAt),
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) farmIdSet.add(doc.id);
  }
  return farmIdSet;
}

// ============================================================================
// Phase 2: caretakers
// ============================================================================
async function migrateCaretakers(farmIdSet, userUidSet) {
  const caretakerIdSet = new Set();
  if (!shouldRun("caretakers")) return caretakerIdSet;
  const snap = await db.collection("caretakers").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("caretakers", `caretakers/${doc.id}: farmId ${d.farmId} not found — SKIPPED`);
      continue;
    }
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("caretakers", `caretakers/${doc.id}: ownerId ${d.ownerId} not found — SKIPPED`);
      continue;
    }
    if (d.caretakerUid && !userUidSet.has(d.caretakerUid)) {
      recordNulled("caretakers", `caretakers/${doc.id}: caretakerUid ${d.caretakerUid} not found — migrating with NULL`);
    }
    const ok = await insertRow("caretakers", {
      id: doc.id,
      farm_id: d.farmId,
      owner_id: d.ownerId,
      email: d.email ?? "",
      status: ["pending", "active", "declined"].includes(d.status) ? d.status : "pending",
      caretaker_uid: d.caretakerUid && userUidSet.has(d.caretakerUid) ? d.caretakerUid : null,
      leave_request_status: d.leaveRequest?.status === "pending" ? "pending" : null,
      leave_request_at: toDate(d.leaveRequest?.requestedAt),
      invited_at: toDate(d.invitedAt) ?? new Date(),
      joined_at: toDate(d.joinedAt),
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) caretakerIdSet.add(doc.id);
  }
  return caretakerIdSet;
}

// ============================================================================
// Phase 3: sows
// ============================================================================
async function migrateSows(farmIdSet, userUidSet, caretakerIdSet) {
  const sowIdSet = new Set();
  if (!shouldRun("sows")) return sowIdSet;
  const snap = await db.collection("sows").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("sows", `sows/${doc.id}: farmId ${d.farmId} not found — SKIPPED`);
      continue;
    }
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("sows", `sows/${doc.id}: ownerId ${d.ownerId} not found — SKIPPED`);
      continue;
    }
    if (!d.tagId) {
      recordSkip("sows", `sows/${doc.id}: missing tagId — SKIPPED`);
      continue;
    }
    if (d.assignedTo && !caretakerIdSet.has(d.assignedTo)) {
      recordNulled("sows", `sows/${doc.id}: assignedTo ${d.assignedTo} not found — migrating with NULL`);
    }
    const ok = await insertRow("sows", {
      id: doc.id,
      farm_id: d.farmId,
      owner_id: d.ownerId,
      tag_id: d.tagId,
      breed: d.breed ?? "",
      weight: d.weight ?? "",
      status: d.status === "In Gestation" ? "In Gestation" : "Open",
      notes: d.notes ?? "",
      previous_gestation_days: d.previousGestationDays ?? null,
      manual_previous_gestation_days: d.manualPreviousGestationDays ?? null,
      archived: Boolean(d.archived),
      archived_at: toDate(d.archivedAt),
      assigned_to: d.assignedTo && caretakerIdSet.has(d.assignedTo) ? d.assignedTo : null,
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) sowIdSet.add(doc.id);
  }
  return sowIdSet;
}

// ============================================================================
// Phase 4: boars
// ============================================================================
async function migrateBoars(farmIdSet, userUidSet) {
  const boarIdSet = new Set();
  if (!shouldRun("boars")) return boarIdSet;
  const snap = await db.collection("boars").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("boars", `boars/${doc.id}: farmId ${d.farmId} not found — SKIPPED`);
      continue;
    }
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("boars", `boars/${doc.id}: ownerId ${d.ownerId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.boarNumber) {
      recordSkip("boars", `boars/${doc.id}: missing boarNumber — SKIPPED`);
      continue;
    }
    const regDate = toDateString(d.registrationDate, { doc: `boars/${doc.id}`, field: "registrationDate" });
    const ok = await insertRow("boars", {
      id: doc.id,
      farm_id: d.farmId,
      owner_id: d.ownerId,
      boar_number: d.boarNumber,
      breed: d.breed ?? "",
      weight: d.weight ?? "",
      notes: d.notes ?? "",
      registration_date: regDate,
      archived: Boolean(d.archived),
      archived_at: toDate(d.archivedAt),
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) boarIdSet.add(doc.id);
  }
  return boarIdSet;
}

// ============================================================================
// Phase 5: breedings
// ============================================================================
async function migrateBreedings(farmIdSet, userUidSet, sowIdSet, boarIdSet) {
  const breedingIdSet = new Set();
  if (!shouldRun("breedings")) return breedingIdSet;
  const snap = await db.collection("breedings").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.sowId || !sowIdSet.has(d.sowId)) {
      recordSkip("breedings", `breedings/${doc.id}: sowId ${d.sowId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("breedings", `breedings/${doc.id}: farmId ${d.farmId} not found — SKIPPED`);
      continue;
    }
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("breedings", `breedings/${doc.id}: ownerId ${d.ownerId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (d.boarId && !boarIdSet.has(d.boarId)) {
      recordNulled("breedings", `breedings/${doc.id}: boarId ${JSON.stringify(d.boarId)} not found — migrating with NULL`);
    }
    const breedingDate = toDateString(d.breedingDate, { doc: `breedings/${doc.id}`, field: "breedingDate" });
    const expectedFarrowingDate = toDateString(d.expectedFarrowingDate, { doc: `breedings/${doc.id}`, field: "expectedFarrowingDate" });
    if (!breedingDate || !expectedFarrowingDate) {
      recordSkip("breedings", `breedings/${doc.id}: missing/invalid breedingDate or expectedFarrowingDate (both NOT NULL) — SKIPPED`);
      continue;
    }
    let farrowedByUserId = null;
    if (d.farrowedBy?.userId) {
      if (userUidSet.has(d.farrowedBy.userId)) {
        farrowedByUserId = d.farrowedBy.userId;
      } else {
        recordNulled("breedings", `breedings/${doc.id}: farrowedBy.userId ${d.farrowedBy.userId} not found — migrating with NULL`);
      }
    }
    const ok = await insertRow("breedings", {
      id: doc.id,
      farm_id: d.farmId,
      owner_id: d.ownerId,
      sow_id: d.sowId,
      boar_id: d.boarId && boarIdSet.has(d.boarId) ? d.boarId : null,
      sow_number: d.sowNumber ?? "",
      breed: d.breed ?? "",
      notes: d.notes ?? "",
      breeding_date: breedingDate,
      gestation_days: d.gestationDays ?? 114,
      expected_farrowing_date: expectedFarrowingDate,
      pregnancy_status: ["pending", "confirmed", "unsuccessful"].includes(d.pregnancyStatus) ? d.pregnancyStatus : "pending",
      breeding_attempts: JSON.stringify(Array.isArray(d.breedingAttempts) ? d.breedingAttempts : []),
      completed: Boolean(d.completed),
      farrowing_date: toDateString(d.farrowingDate, { doc: `breedings/${doc.id}`, field: "farrowingDate" }),
      total_born: d.totalBorn ?? null,
      born_alive: d.bornAlive ?? null,
      stillborn: d.stillborn ?? null,
      mummified: d.mummified ?? null,
      farrowing_notes: d.farrowingNotes ?? "",
      farrowed_by_role: d.farrowedBy?.role ?? null,
      farrowed_by_user_id: farrowedByUserId,
      farrowed_by_name: d.farrowedBy?.name ?? null,
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) breedingIdSet.add(doc.id);
  }
  return breedingIdSet;
}

// ============================================================================
// Phase 6: tasks
// ============================================================================
async function migrateTasks(farmIdSet, userUidSet, sowIdSet, caretakerIdSet) {
  const taskIdSet = new Set();
  if (!shouldRun("tasks")) return taskIdSet;
  const snap = await db.collection("tasks").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("tasks", `tasks/${doc.id}: farmId ${d.farmId} not found — SKIPPED`);
      continue;
    }
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("tasks", `tasks/${doc.id}: ownerId ${d.ownerId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.title) {
      recordSkip("tasks", `tasks/${doc.id}: missing title — SKIPPED`);
      continue;
    }
    const dueDate = toDateString(d.dueDate, { doc: `tasks/${doc.id}`, field: "dueDate" });
    if (!dueDate) {
      recordSkip("tasks", `tasks/${doc.id}: missing/invalid dueDate (NOT NULL) — SKIPPED`);
      continue;
    }
    if (d.sowId && !sowIdSet.has(d.sowId)) recordNulled("tasks", `tasks/${doc.id}: sowId ${d.sowId} not found — migrating with NULL`);
    if (d.assignedTo && !caretakerIdSet.has(d.assignedTo)) recordNulled("tasks", `tasks/${doc.id}: assignedTo ${d.assignedTo} not found — migrating with NULL`);
    if (d.createdBy && !userUidSet.has(d.createdBy)) recordNulled("tasks", `tasks/${doc.id}: createdBy ${d.createdBy} not found — migrating with NULL`);
    if (d.completedBy && !userUidSet.has(d.completedBy)) recordNulled("tasks", `tasks/${doc.id}: completedBy ${d.completedBy} not found — migrating with NULL`);
    const ok = await insertRow("tasks", {
      id: doc.id,
      farm_id: d.farmId,
      owner_id: d.ownerId,
      sow_id: d.sowId && sowIdSet.has(d.sowId) ? d.sowId : null,
      assigned_to: d.assignedTo && caretakerIdSet.has(d.assignedTo) ? d.assignedTo : null,
      created_by: d.createdBy && userUidSet.has(d.createdBy) ? d.createdBy : null,
      completed_by: d.completedBy && userUidSet.has(d.completedBy) ? d.completedBy : null,
      title: d.title,
      description: d.description ?? "",
      category: ["general", "feeding", "cleaning", "health-monitoring", "farrowing", "assisted-farrowing"].includes(d.category) ? d.category : "general",
      due_date: dueDate,
      due_time: d.dueTime ?? "09:00",
      completed: Boolean(d.completed),
      completed_at: toDateString(d.completedAt, { doc: `tasks/${doc.id}`, field: "completedAt" }),
      completion_notes: d.completionNotes ?? null,
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) taskIdSet.add(doc.id);
  }
  return taskIdSet;
}

// ============================================================================
// Phase 7: health_assessments
// ============================================================================
async function migrateHealthAssessments(farmIdSet, userUidSet, sowIdSet, breedingIdSet) {
  const assessmentIdSet = new Set();
  if (!shouldRun("health_assessments")) return assessmentIdSet;
  const snap = await db.collection("healthAssessments").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.breedingId || !breedingIdSet.has(d.breedingId)) {
      recordSkip("health_assessments", `healthAssessments/${doc.id}: breedingId ${d.breedingId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.sowId || !sowIdSet.has(d.sowId)) {
      recordSkip("health_assessments", `healthAssessments/${doc.id}: sowId ${d.sowId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("health_assessments", `healthAssessments/${doc.id}: farmId ${d.farmId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.ownerId || !userUidSet.has(d.ownerId)) {
      recordSkip("health_assessments", `healthAssessments/${doc.id}: ownerId ${d.ownerId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    if (!d.submittedBy || !userUidSet.has(d.submittedBy)) {
      recordSkip("health_assessments", `healthAssessments/${doc.id}: submittedBy ${d.submittedBy} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    const assessmentDate = toDateString(d.assessmentDate, { doc: `healthAssessments/${doc.id}`, field: "assessmentDate" });
    if (!assessmentDate) {
      recordSkip("health_assessments", `healthAssessments/${doc.id}: missing/invalid assessmentDate (NOT NULL) — SKIPPED`);
      continue;
    }
    const ok = await insertRow("health_assessments", {
      id: doc.id,
      farm_id: d.farmId,
      owner_id: d.ownerId,
      breeding_id: d.breedingId,
      sow_id: d.sowId,
      submitted_by: d.submittedBy,
      sow_number: d.sowNumber ?? "",
      submitted_by_name: d.submittedByName ?? "",
      assessment_date: assessmentDate,
      gestation_day: d.gestationDay ?? 0,
      appetite: d.appetite,
      activity_level: d.activityLevel,
      movement: d.movement,
      physical_condition: d.physicalCondition,
      behavior: d.behavior,
      other_signs: d.otherSigns,
      notes: d.notes ?? "",
      action_taken: d.actionTaken ?? "",
      action_taken_by: d.actionTakenBy ?? "",
      photos: Array.isArray(d.photos) ? d.photos : [],
      risk_level: d.riskLevel,
      risk_indicators: Array.isArray(d.riskIndicators) ? d.riskIndicators : [],
      recommendation: d.recommendation ?? "",
      created_at: toDate(d.createdAt) ?? new Date(),
      updated_at: toDate(d.updatedAt) ?? new Date(),
    });
    if (ok) assessmentIdSet.add(doc.id);
  }
  return assessmentIdSet;
}

// ============================================================================
// Phase 8: notifications
// ============================================================================
async function migrateNotifications(farmIdSet, userUidSet, caretakerIdSet, sowIdSet, breedingIdSet, taskIdSet, assessmentIdSet) {
  if (!shouldRun("notifications")) return;
  const snap = await db.collection("notifications").get();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId || !farmIdSet.has(d.farmId)) {
      recordSkip("notifications", `notifications/${doc.id}: farmId ${d.farmId} not found — SKIPPED (NOT NULL)`);
      continue;
    }
    const eventKey = d.eventKey ?? (doc.id.length < 30 && doc.id.includes("_") ? doc.id : null);
    if (d.ownerId && !userUidSet.has(d.ownerId)) recordNulled("notifications", `notifications/${doc.id}: ownerId ${d.ownerId} not found — migrating with NULL`);
    if (d.caretakerId && !caretakerIdSet.has(d.caretakerId)) recordNulled("notifications", `notifications/${doc.id}: caretakerId ${d.caretakerId} not found — migrating with NULL`);
    if (d.sowId && !sowIdSet.has(d.sowId)) recordNulled("notifications", `notifications/${doc.id}: sowId ${d.sowId} not found — migrating with NULL`);
    if (d.breedingId && !breedingIdSet.has(d.breedingId)) recordNulled("notifications", `notifications/${doc.id}: breedingId ${d.breedingId} not found — migrating with NULL`);
    if (d.taskId && !taskIdSet.has(d.taskId)) recordNulled("notifications", `notifications/${doc.id}: taskId ${d.taskId} not found — migrating with NULL`);
    if (d.healthAssessmentId && !assessmentIdSet.has(d.healthAssessmentId)) recordNulled("notifications", `notifications/${doc.id}: healthAssessmentId ${d.healthAssessmentId} not found — migrating with NULL`);
    await insertRow("notifications", {
      id: doc.id,
      event_key: eventKey,
      type: d.type,
      farm_id: d.farmId,
      owner_id: d.ownerId && userUidSet.has(d.ownerId) ? d.ownerId : null,
      caretaker_id: d.caretakerId && caretakerIdSet.has(d.caretakerId) ? d.caretakerId : null,
      sow_id: d.sowId && sowIdSet.has(d.sowId) ? d.sowId : null,
      breeding_id: d.breedingId && breedingIdSet.has(d.breedingId) ? d.breedingId : null,
      task_id: d.taskId && taskIdSet.has(d.taskId) ? d.taskId : null,
      health_assessment_id: d.healthAssessmentId && assessmentIdSet.has(d.healthAssessmentId) ? d.healthAssessmentId : null,
      data: JSON.stringify(d.data ?? {}),
      read: Boolean(d.read),
      read_at: toDate(d.readAt),
      created_at: toDate(d.createdAt) ?? new Date(),
    });
    // No downstream Set depends on notification ids — nothing references notifications.
  }
}

async function main() {
  await withPg(async (client) => {
    currentClient = client;
    const userUidSet = await migrateUsers();
    const farmIdSet = await migrateFarms(userUidSet);
    await backfillUserFarmLinks(farmIdSet, userUidSet);
    const caretakerIdSet = await migrateCaretakers(farmIdSet, userUidSet);
    const sowIdSet = await migrateSows(farmIdSet, userUidSet, caretakerIdSet);
    const boarIdSet = await migrateBoars(farmIdSet, userUidSet);
    const breedingIdSet = await migrateBreedings(farmIdSet, userUidSet, sowIdSet, boarIdSet);
    const taskIdSet = await migrateTasks(farmIdSet, userUidSet, sowIdSet, caretakerIdSet);
    const assessmentIdSet = await migrateHealthAssessments(farmIdSet, userUidSet, sowIdSet, breedingIdSet);
    await migrateNotifications(farmIdSet, userUidSet, caretakerIdSet, sowIdSet, breedingIdSet, taskIdSet, assessmentIdSet);
    currentClient = null;
  });

  console.log(EXECUTE ? "=== EXECUTED ===" : "=== DRY RUN (no writes) ===");
  console.log(JSON.stringify(
    {
      inserted: report.inserted,
      alreadyExists: report.alreadyExists,
      skipped: report.skipped,
      nulled: report.nulled,
      insertFailed: report.insertFailed,
    },
    null,
    2,
  ));

  if (report.details.skipped.length > 0) {
    console.log(`\n--- ${report.details.skipped.length} row(s) skipped entirely ---`);
    report.details.skipped.forEach((m) => console.log("- " + m));
  }
  if (report.details.nulled.length > 0) {
    console.log(`\n--- ${report.details.nulled.length} reference(s) converted to NULL ---`);
    report.details.nulled.forEach((m) => console.log("- " + m));
  }
  if (report.details.errors.length > 0) {
    console.log(`\n--- ${report.details.errors.length} actual error(s) ---`);
    report.details.errors.forEach((m) => console.log("- " + m));
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main()
    .then(() => process.exit(process.exitCode ?? 0))
    .catch((err) => {
      console.error("Migration script failed:", err);
      process.exit(1);
    });
}

module.exports = { hasWhitespace, isValidCalendarDate };
