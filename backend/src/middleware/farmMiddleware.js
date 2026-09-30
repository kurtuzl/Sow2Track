const { farmsCollection, ensureOwnerFarm } = require("../utils/farmContext");

// See roleMiddleware.js's identical constant/comment — same quota-exhaustion
// condition, same reasoning: this middleware also runs on every (Owner)
// request, independent of and invisible to notificationScheduler.js's
// cooldown.
const isQuotaExhausted = (error) => Boolean(error) && error.code === 8;

// resolveFarm — determines the farm this request operates on and puts it on
// `req.farmId`. Runs after verifyToken (needs req.user.uid) and requireRole.
//
// Precedence:
//   1. `X-Farm-Id` header, if that farm exists, is owned by the caller, and is
//      active.
//   2. otherwise the owner's selected farm (`users/{uid}.farmId`), bootstrapped
//      + validated by ensureOwnerFarm (which also creates the default farm and
//      runs the one-time migration on an owner's very first request).
//
// A request carrying another owner's farmId fails here with 404 before any data
// query runs — an Owner can never reach another Owner's farm.
const resolveFarm = async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const { currentFarmId } = await ensureOwnerFarm(uid);

    const headerFarmId =
      req.headers["x-farm-id"] || req.headers["X-Farm-Id"] || null;

    if (headerFarmId && headerFarmId !== currentFarmId) {
      const snap = await farmsCollection().doc(String(headerFarmId)).get();
      if (!snap.exists || snap.data().ownerId !== uid) {
        return res.status(404).json({ success: false, message: "Farm not found." });
      }
      if (snap.data().status === "archived") {
        return res.status(409).json({
          success: false,
          message: "This farm has been archived. Select another farm.",
        });
      }
      req.farmId = String(headerFarmId);
    } else {
      req.farmId = currentFarmId;
    }

    next();
  } catch (error) {
    if (isQuotaExhausted(error)) {
      console.warn("Firestore quota exhausted while resolving the active farm.");
    } else {
      console.error(error);
    }
    res
      .status(500)
      .json({ success: false, message: "Failed to resolve the active farm." });
  }
};

module.exports = { resolveFarm };
