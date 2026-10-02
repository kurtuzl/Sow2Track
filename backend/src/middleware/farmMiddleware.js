// Imported as a module object (not destructured) so tests can stub
// farmContext.ensureOwnerFarm / farmContext.getFarmById directly — both now
// shared with farmController.js (see this migration's report).
const farmContext = require("../utils/farmContext");

// resolveFarm — determines the farm this request operates on and puts it on
// `req.farmId`. Runs after verifyToken (needs req.user.uid) and requireRole.
//
// Precedence:
//   1. `X-Farm-Id` header, if that farm exists, is owned by the caller, and is
//      active.
//   2. otherwise the owner's selected farm (users.farm_id), bootstrapped +
//      validated by ensureOwnerFarm (which also creates the default farm and
//      runs the one-time migration on an owner's very first request).
//
// A request carrying another owner's farmId fails here with 404 before any
// data query runs — an Owner can never reach another Owner's farm.
const resolveFarm = async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const { currentFarmId } = await farmContext.ensureOwnerFarm(uid);

    const headerFarmId =
      req.headers["x-farm-id"] || req.headers["X-Farm-Id"] || null;

    if (headerFarmId && headerFarmId !== currentFarmId) {
      const farm = await farmContext.getFarmById(String(headerFarmId));
      if (!farm || farm.owner_id !== uid) {
        return res.status(404).json({ success: false, message: "Farm not found." });
      }
      if (farm.status === "archived") {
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
    console.error(error);
    res
      .status(500)
      .json({ success: false, message: "Failed to resolve the active farm." });
  }
};

module.exports = { resolveFarm };
