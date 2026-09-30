const { logFirestoreError } = require("../utils/logFirestoreError");
const { db } = require("../config/firebase");
const {
  farmsCollection,
  usersCollection,
  serializeFarm,
  backfillOwnerRecords,
  ensureOwnerFarm,
  FARM_SCOPED_COLLECTIONS,
} = require("../utils/farmContext");

const trimOrEmpty = (v) => (typeof v === "string" ? v.trim() : "");

// GET /api/farms — every farm the caller owns (active + archived) plus the
// caller's currently-selected farmId. Bootstraps the owner's default farm and
// runs the one-time migration on first call.
const listFarms = async (req, res) => {
  try {
    const { farms, currentFarmId } = await ensureOwnerFarm(req.user.uid);
    // Newest farm first.
    farms.sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
    res.json({ success: true, farms, currentFarmId });
  } catch (error) {
    logFirestoreError(error);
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
      return res
        .status(400)
        .json({ success: false, message: "Farm name is required." });
    }

    // Reject a farm whose name already matches one of the owner's ACTIVE farms
    // (case-insensitive). Also guards against a client retry after a transient
    // network error silently creating a second copy of the same farm. Archived
    // farms are ignored so a name can be reused after archiving.
    const owned = await farmsCollection()
      .where("ownerId", "==", req.user.uid)
      .get();
    const duplicate = owned.docs.some(
      (doc) =>
        doc.data().status !== "archived" &&
        (doc.data().farmName || "").trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "A farm with this name already exists.",
      });
    }

    const now = new Date();
    const ref = await farmsCollection().add({
      farmName: name,
      address: trimOrEmpty(body.location),
      phone: trimOrEmpty(body.contactNumber),
      description: trimOrEmpty(body.description),
      status: "active",
      ownerId: req.user.uid,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await ref.get();
    res.status(201).json({ success: true, farm: serializeFarm(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to create farm." });
  }
};

// PATCH /api/farms/:id — edit fields, or archive/restore via `status`. Farms are
// never deleted. Owner-scoped.
const updateFarm = async (req, res) => {
  try {
    const ref = farmsCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Farm not found." });
    }

    const body = req.body || {};
    const updates = { updatedAt: new Date() };

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) {
        return res
          .status(400)
          .json({ success: false, message: "Farm name cannot be empty." });
      }
      updates.farmName = name;
    }
    if (typeof body.location === "string") updates.address = body.location.trim();
    if (typeof body.contactNumber === "string")
      updates.phone = body.contactNumber.trim();
    if (typeof body.description === "string")
      updates.description = body.description.trim();

    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "archived") {
        return res.status(400).json({
          success: false,
          message: 'status must be "active" or "archived".',
        });
      }

      if (body.status === "archived" && snap.data().status !== "archived") {
        // An owner must always keep at least one active farm.
        const ownerFarms = await farmsCollection()
          .where("ownerId", "==", req.user.uid)
          .get();
        const activeOthers = ownerFarms.docs.filter(
          (d) => d.id !== req.params.id && d.data().status !== "archived"
        );
        if (activeOthers.length === 0) {
          return res.status(409).json({
            success: false,
            message: "You must keep at least one active farm.",
          });
        }

        updates.status = "archived";
        updates.archivedAt = new Date();

        // If the archived farm was the caller's selected farm, move the
        // selection to their newest other active farm.
        const userRef = usersCollection().doc(req.user.uid);
        const userSnap = await userRef.get();
        if (userSnap.exists && userSnap.data().farmId === req.params.id) {
          const next = activeOthers.sort((a, b) => {
            const ta = a.data().createdAt;
            const tb = b.data().createdAt;
            const va =
              ta && typeof ta.toDate === "function" ? ta.toDate().getTime() : 0;
            const vb =
              tb && typeof tb.toDate === "function" ? tb.toDate().getTime() : 0;
            return vb - va;
          })[0];
          await userRef.set({ farmId: next.id }, { merge: true });
        }
      } else if (body.status === "active") {
        updates.status = "active";
        updates.archivedAt = null;
      }
    }

    await ref.update(updates);
    const saved = await ref.get();
    res.json({ success: true, farm: serializeFarm(saved) });
  } catch (error) {
    logFirestoreError(error);
    res.status(500).json({ success: false, message: "Failed to update farm." });
  }
};

// POST /api/farms/backfill — idempotent migration a client can call defensively.
// Ensures the owner has a default farm, then stamps every farmId-less
// farm-owned record with the owner's initial/default farm (the OLDEST active
// farm) — never the currently-selected farm, which may have been switched.
const backfillFarms = async (req, res) => {
  try {
    await ensureOwnerFarm(req.user.uid);
    const active = (
      await farmsCollection().where("ownerId", "==", req.user.uid).get()
    ).docs.filter((d) => d.data().status !== "archived");
    const oldest = active.sort((a, b) => {
      const ta = a.data().createdAt;
      const tb = b.data().createdAt;
      const va = ta && typeof ta.toDate === "function" ? ta.toDate().getTime() : 0;
      const vb = tb && typeof tb.toDate === "function" ? tb.toDate().getTime() : 0;
      return va - vb;
    })[0].id;
    const counts = await backfillOwnerRecords(req.user.uid, oldest);
    res.json({ success: true, farmId: oldest, stamped: counts });
  } catch (error) {
    logFirestoreError(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to migrate records." });
  }
};

// DELETE /api/farms/:id — permanently remove a farm. Archiving first is NOT
// required — Delete is available directly on any farm the caller owns
// (active or archived). Deletion is still deliberately narrow and never
// cascades: the farm must have zero remaining records in every farm-scoped
// collection (sows, boars, breedings, tasks, healthAssessments), otherwise the
// Owner is told to clear those records first. The random confirmation code
// (frontend-only) is the safety gate against an accidental click; this
// zero-records check is the safety gate against losing data.
const deleteFarm = async (req, res) => {
  try {
    const ref = farmsCollection().doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().ownerId !== req.user.uid) {
      return res.status(404).json({ success: false, message: "Farm not found." });
    }

    for (const name of FARM_SCOPED_COLLECTIONS) {
      const has = await db
        .collection(name)
        .where("farmId", "==", req.params.id)
        .limit(1)
        .get();
      if (!has.empty) {
        return res.status(409).json({
          success: false,
          message:
            "This farm still has records (sows, boars, breedings, tasks, or " +
            "health assessments). Remove them before deleting the farm.",
        });
      }
    }

    await ref.delete();

    // If the deleted farm was the caller's currently-selected farm, move the
    // selection to another of the owner's active farms so it isn't left
    // pointing at a deleted doc. If none remain, the next GET /api/farms call
    // self-heals by bootstrapping a fresh default farm (ensureOwnerFarm).
    const userRef = usersCollection().doc(req.user.uid);
    const userSnap = await userRef.get();
    if (userSnap.exists && userSnap.data().farmId === req.params.id) {
      const others = (
        await farmsCollection().where("ownerId", "==", req.user.uid).get()
      ).docs.filter((d) => d.data().status !== "archived");
      if (others.length > 0) {
        const next = others.sort((a, b) => {
          const ta = a.data().createdAt;
          const tb = b.data().createdAt;
          const va =
            ta && typeof ta.toDate === "function" ? ta.toDate().getTime() : 0;
          const vb =
            tb && typeof tb.toDate === "function" ? tb.toDate().getTime() : 0;
          return vb - va;
        })[0];
        await userRef.set({ farmId: next.id }, { merge: true });
      }
    }

    res.json({ success: true, message: "Farm deleted." });
  } catch (error) {
    logFirestoreError(error);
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
