// farmMiddleware.resolveFarm tests. farmContext.ensureOwnerFarm and
// farmContext.getFarmById are stubbed directly (both have their own, more
// thorough tests in farmContext.test.js) — this file only exercises
// resolveFarm's own header-precedence and response logic.

const test = require("node:test");
const assert = require("node:assert/strict");

const farmContext = require("../src/utils/farmContext");
const { resolveFarm } = require("../src/middleware/farmMiddleware");

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function withStubs({ ensureOwnerFarm, getFarmById }, fn) {
  const original = {
    ensureOwnerFarm: farmContext.ensureOwnerFarm,
    getFarmById: farmContext.getFarmById,
  };
  farmContext.ensureOwnerFarm = ensureOwnerFarm;
  farmContext.getFarmById = getFarmById;
  return fn().finally(() => {
    farmContext.ensureOwnerFarm = original.ensureOwnerFarm;
    farmContext.getFarmById = original.getFarmById;
  });
}

test("resolveFarm — sets req.farmId to the owner's current farm when no header is sent", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async (uid) => {
        assert.equal(uid, "owner-1");
        return { currentFarmId: "farm-1" };
      },
      getFarmById: async () => {
        throw new Error("should not be called when no header is sent");
      },
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: {} };
      const res = makeRes();
      let nextCalled = false;

      await resolveFarm(req, res, () => {
        nextCalled = true;
      });

      assert.equal(req.farmId, "farm-1");
      assert.equal(nextCalled, true);
    }
  );
});

test("resolveFarm — header farm matching the current farm skips the lookup entirely", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async () => ({ currentFarmId: "farm-1" }),
      getFarmById: async () => {
        throw new Error("should not be called — header equals currentFarmId");
      },
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: { "x-farm-id": "farm-1" } };
      const res = makeRes();
      let nextCalled = false;

      await resolveFarm(req, res, () => {
        nextCalled = true;
      });

      assert.equal(req.farmId, "farm-1");
      assert.equal(nextCalled, true);
    }
  );
});

test("resolveFarm — switches req.farmId via a valid X-Farm-Id header for a different active farm", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async () => ({ currentFarmId: "farm-1" }),
      getFarmById: async (id) => {
        assert.equal(id, "farm-2");
        return { id: "farm-2", owner_id: "owner-1", status: "active" };
      },
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: { "x-farm-id": "farm-2" } };
      const res = makeRes();
      let nextCalled = false;

      await resolveFarm(req, res, () => {
        nextCalled = true;
      });

      assert.equal(req.farmId, "farm-2");
      assert.equal(nextCalled, true);
    }
  );
});

test("resolveFarm — 404 when the header farm doesn't exist", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async () => ({ currentFarmId: "farm-1" }),
      getFarmById: async () => null,
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: { "x-farm-id": "missing" } };
      const res = makeRes();

      await resolveFarm(req, res, () => {});

      assert.equal(res.statusCode, 404);
    }
  );
});

test("resolveFarm — 404 when the header farm belongs to a different owner", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async () => ({ currentFarmId: "farm-1" }),
      getFarmById: async () => ({ id: "farm-2", owner_id: "owner-2", status: "active" }),
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: { "x-farm-id": "farm-2" } };
      const res = makeRes();

      await resolveFarm(req, res, () => {});

      assert.equal(res.statusCode, 404);
    }
  );
});

test("resolveFarm — 409 when the header farm is archived", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async () => ({ currentFarmId: "farm-1" }),
      getFarmById: async () => ({ id: "farm-2", owner_id: "owner-1", status: "archived" }),
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: { "x-farm-id": "farm-2" } };
      const res = makeRes();

      await resolveFarm(req, res, () => {});

      assert.equal(res.statusCode, 409);
    }
  );
});

test("resolveFarm — 500 when ensureOwnerFarm fails", async () => {
  await withStubs(
    {
      ensureOwnerFarm: async () => {
        throw new Error("db unreachable");
      },
      getFarmById: async () => null,
    },
    async () => {
      const req = { user: { uid: "owner-1" }, headers: {} };
      const res = makeRes();

      await resolveFarm(req, res, () => {});

      assert.equal(res.statusCode, 500);
    }
  );
});
