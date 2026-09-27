const { db } = require("../config/firebase");

const farmsCollection = () => db.collection("farms");
const usersCollection = () => db.collection("users");

// Collections whose documents are farm-owned and must carry a `farmId`.
// (No `actionsTaken` — that is a separate feature and is intentionally excluded.)
const FARM_SCOPED_COLLECTIONS = [
  "sows",
  "boars",
  "breedings",
  "tasks",
  "healthAssessments",
];

const toISO = (value) =>
  value && typeof value.toDate === "function"
    ? value.toDate().toISOString()
    : value ?? null;

// Client shape for a farm. Storage uses the approved schema
// (farmName/address/phone); `description` is an approved optional extra.
const serializeFarm = (doc) => {
  const data = doc.data();
  const status = data.status === "archived" ? "archived" : "active";
  return {
    id: doc.id,
    name: data.farmName || "",
    location: data.address || "",
    contactNumber: data.phone || "",
    description: data.description || "",
    status,
    archived: status === "archived",
    ownerId: data.ownerId,
    createdAt: toISO(data.createdAt),
    updatedAt: toISO(data.updatedAt),
  };
};

// ── Idempotent migration ──────────────────────────────────────────────────────
// Stamp every farm-owned record belonging to `uid` that has no `farmId` with
// `farmId`. Only touches documents where `farmId` is missing/empty — never
// overwrites an existing value, never creates or deletes documents, never
// changes any other field. Safe to run repeatedly.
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

// Pure: the farm name to use when bootstrapping an Owner's very first farm —
// their own trimmed signup-entered name (`users/{uid}.pendingFarmName`) when
// present, otherwise the existing "Main Farm" default (e.g. for Web, which
// never collects a farm name at signup, or a missing/whitespace-only value).
// Exported for unit tests.
const resolveInitialFarmName = (pendingFarmName) => {
  const trimmed =
    typeof pendingFarmName === "string" ? pendingFarmName.trim() : "";
  return trimmed || "Main Farm";
};

// ── Owner farm bootstrap ──────────────────────────────────────────────────────
// Guarantees the owner has at least one active farm and that
// `users/{uid}.farmId` points at a valid active farm. Runs the one-time
// migration only when it actually creates the owner's first farm.
//
// Returns { farms: <all owner farm docs, serialized>, currentFarmId }.
const ensureOwnerFarm = async (uid) => {
  const ownerFarmsSnap = await farmsCollection()
    .where("ownerId", "==", uid)
    .get();

  const farmDocs = ownerFarmsSnap.docs;
  const activeDocs = farmDocs.filter((d) => d.data().status !== "archived");

  // Newest-first helper (createdAt may be a Timestamp).
  const byNewest = (a, b) => {
    const ta = a.data().createdAt;
    const tb = b.data().createdAt;
    const va = ta && typeof ta.toDate === "function" ? ta.toDate().getTime() : 0;
    const vb = tb && typeof tb.toDate === "function" ? tb.toDate().getTime() : 0;
    return vb - va;
  };

  const userRef = usersCollection().doc(uid);

  if (activeDocs.length === 0) {
    // No active farm — create the owner's default farm. A transaction
    // guarantees exactly one default farm even under concurrent first
    // requests. Uses the Owner's own signup-entered farm name
    // (`users/{uid}.pendingFarmName`, set by userController.createUserProfile)
    // when present, falling back to "Main Farm" otherwise — e.g. for Web,
    // which never collects a farm name at signup.
    const now = new Date();
    const createdRef = await db.runTransaction(async (tx) => {
      const existing = await tx.get(
        farmsCollection().where("ownerId", "==", uid).limit(1)
      );
      if (!existing.empty) return null; // lost the race — another request created it
      const userSnap = await tx.get(userRef);
      const ref = farmsCollection().doc();
      tx.set(ref, {
        farmName: resolveInitialFarmName(
          userSnap.exists ? userSnap.data().pendingFarmName : null
        ),
        address: "",
        phone: "",
        description: "",
        status: "active",
        ownerId: uid,
        createdAt: now,
        updatedAt: now,
      });
      tx.set(userRef, { farmId: ref.id }, { merge: true });
      return ref;
    });

    if (createdRef === null) {
      // Another concurrent request created the default farm — re-run the normal
      // path (it will now hit the "already has farms" branch).
      return ensureOwnerFarm(uid);
    }

    // One-time, idempotent backfill of pre-existing records for this owner.
    await backfillOwnerRecords(uid, createdRef.id);
    // Mark the migration done so it is not re-attempted on every request. If the
    // process died mid-backfill above, the marker is not written and the
    // "already has farms" branch below finishes the sweep on a later request.
    await userRef.set({ migratedFarmId: createdRef.id }, { merge: true });

    const created = await createdRef.get();
    return {
      farms: [...farmDocs.map(serializeFarm), serializeFarm(created)],
      currentFarmId: createdRef.id,
    };
  }

  // Owner already has active farm(s). Make sure users/{uid}.farmId is valid.
  const activeIds = new Set(activeDocs.map((d) => d.id));
  const userSnap = await userRef.get();
  const userData = userSnap.exists ? userSnap.data() : {};
  const selected = userData.farmId || null;

  let currentFarmId = selected;
  if (!currentFarmId || !activeIds.has(currentFarmId)) {
    currentFarmId = [...activeDocs].sort(byNewest)[0].id;
    await userRef.set({ farmId: currentFarmId }, { merge: true });
  }

  // Finish a migration that never completed (e.g. the process was restarted
  // mid-backfill when the owner's first farm was created). Idempotent, and
  // marked done so it runs at most until it succeeds. Pre-existing records
  // always belong to the owner's initial/default farm — the OLDEST one.
  if (!userData.migratedFarmId) {
    const oldest = [...activeDocs].sort((a, b) => byNewest(b, a))[0].id;
    await backfillOwnerRecords(uid, oldest);
    await userRef.set({ migratedFarmId: oldest }, { merge: true });
  }

  return { farms: farmDocs.map(serializeFarm), currentFarmId };
};

module.exports = {
  farmsCollection,
  usersCollection,
  FARM_SCOPED_COLLECTIONS,
  serializeFarm,
  backfillOwnerRecords,
  ensureOwnerFarm,
  // exported for unit tests (pure function — no Firestore call)
  resolveInitialFarmName,
};
