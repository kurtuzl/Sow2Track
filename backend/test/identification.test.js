const test = require("node:test");
const assert = require("node:assert/strict");
const { parseIdentification, serializeIdentification } = require("../src/utils/identification");

test("parseIdentification — the three ways, looks only with a name, pen kept", () => {
  assert.deepEqual(parseIdentification({ idType: "name", looks: " black, white spot ", pen: " Pen 3 " }).fields, {
    id_type: "name",
    looks: "black, white spot",
    pen: "Pen 3",
  });
  // A tag / notch number already tells her apart: looks cleared.
  assert.deepEqual(parseIdentification({ idType: "ear_tag", looks: "black" }).fields, { id_type: "ear_tag", looks: "" });
  assert.deepEqual(parseIdentification({ idType: "ear_notch" }).fields, { id_type: "ear_notch", looks: "" });
});

test("parseIdentification — optional (older apps), and only known types", () => {
  assert.deepEqual(parseIdentification({}).fields, {});
  assert.match(parseIdentification({ idType: "pen" }).error, /ear tag, ear notch or name/);
  assert.equal(parseIdentification({ pen: "x".repeat(150) }).fields.pen.length, 100);
});

test("serializeIdentification — not set yet: null / empty", () => {
  assert.deepEqual(serializeIdentification({}), { idType: null, looks: "", pen: "" });
  assert.deepEqual(serializeIdentification({ id_type: "ear_tag", looks: "", pen: "B2" }), {
    idType: "ear_tag",
    looks: "",
    pen: "B2",
  });
});
