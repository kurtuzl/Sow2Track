// How a sow / boar is identified, and where she is — shared by the sow and
// boar controllers. The ID itself is sows.tag_id / boars.boar_number.

/** Ear tag (tag number), ear notch (notch number) or a name (and looks). */
const ID_TYPES = ["ear_tag", "ear_notch", "name"];
const MAX_TEXT = 100;

/**
 * Reads idType / looks / pen from a create or edit body. Each is optional
 * (older apps don't send them); a field left out isn't touched. Looks only
 * go with a name — a tag or notch number already tells her apart.
 * Returns { error } or { fields: { id_type?, looks?, pen? } }.
 */
const parseIdentification = (body) => {
  const fields = {};
  if (body.idType !== undefined) {
    if (body.idType !== null && !ID_TYPES.includes(body.idType)) {
      return { error: "Choose how she is identified: ear tag, ear notch or name." };
    }
    fields.id_type = body.idType;
    if (body.idType !== "name") fields.looks = "";
  }
  if (typeof body.looks === "string" && fields.looks === undefined) {
    fields.looks = body.looks.trim().slice(0, MAX_TEXT);
  }
  if (typeof body.pen === "string") fields.pen = body.pen.trim().slice(0, MAX_TEXT);
  return { fields };
};

/** The client shape of these columns. */
const serializeIdentification = (row) => ({
  idType: row.id_type ?? null,
  looks: row.looks ?? "",
  pen: row.pen ?? "",
});

module.exports = { ID_TYPES, parseIdentification, serializeIdentification };
