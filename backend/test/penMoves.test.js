// A sow's pen moves in a cycle: to the farrowing pen and back — her own pen
// follows; Undo puts it back only when no one changed it since.

const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanPen, moveIn, undoMoveIn, moveBack, undoMoveBack, serializePenMoves } = require("../src/utils/penMoves");

/** A tiny in-memory stand-in for the two tables the helper touches. */
const fakeDb = (sowPen) => {
  const sow = { id: "s1", pen: sowPen };
  const b = { id: "b1", sow_id: "s1" };
  return {
    sow,
    b,
    async query(sql, params) {
      if (/^SELECT/.test(sql.trim())) return { rows: [{ ...b, pen: sow.pen }] };
      if (/UPDATE sows SET pen/.test(sql)) {
        sow.pen = params[1];
        return { rows: [] };
      }
      const set = sql.match(/SET (.*) WHERE/s)[1];
      for (const part of set.split(",")) {
        const [col, val] = part.split("=").map((x) => x.trim());
        const m = val.match(/\$(\d+)/);
        b[col] = m ? params[Number(m[1]) - 1] : null;
      }
      return { rows: [] };
    },
  };
};

test("cleanPen — trims; empty means none", () => {
  assert.equal(cleanPen("  Farrowing pen 1 "), "Farrowing pen 1");
  assert.equal(cleanPen("   "), null);
  assert.equal(cleanPen(undefined), null);
});

test("moved to the farrowing pen and back: her pen follows, the cycle keeps both moves", async () => {
  const db = fakeDb("Pen 2");
  await moveIn(db, "b1", "Farrowing pen 1", "2026-10-31");
  assert.equal(db.sow.pen, "Farrowing pen 1");
  await moveBack(db, "b1", "Pen 3", "2026-12-07");
  assert.equal(db.sow.pen, "Pen 3");
  assert.deepEqual(serializePenMoves(db.b), {
    penMovedTo: "Farrowing pen 1",
    penMovedOn: "2026-10-31",
    penBeforeMove: "Pen 2",
    penBackTo: "Pen 3",
    penBackOn: "2026-12-07",
  });
});

test("Undo puts her pen back — unless someone changed it since", async () => {
  const db = fakeDb("Pen 2");
  await moveIn(db, "b1", "Farrowing pen 1", "2026-10-31");
  await moveBack(db, "b1", "Pen 3", "2026-12-07");
  await undoMoveBack(db, "b1");
  assert.equal(db.sow.pen, "Farrowing pen 1");
  assert.equal(db.b.pen_back_to, null);
  await undoMoveIn(db, "b1");
  assert.equal(db.sow.pen, "Pen 2");
  assert.equal(db.b.pen_moved_to, null);

  const edited = fakeDb("Pen 2");
  await moveIn(edited, "b1", "Farrowing pen 1", "2026-10-31");
  edited.sow.pen = "Pen 9"; // changed by hand in Edit Sow
  await undoMoveIn(edited, "b1");
  assert.equal(edited.sow.pen, "Pen 9");
});
