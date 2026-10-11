// Caretaker Care Planning — what a caretaker may do with the vaccination /
// medication / practice records of their assigned sows.
//
// Every caretaker (switch on or off) may:
//   - mark planned care done;
//   - undo a completion they made themselves (never someone else's);
//   - record care they gave ("already done" / ad-hoc entry);
//   - change or remove what they added themselves.
// With the Owner's "Care Planning" switch (caretakers.can_manage_care) on,
// they may also add plans and change or remove the Owner's plans.
// A plan the Owner gave them as a task (tasks.vaccination_record_id) is
// never changed or removed by a caretaker — they only carry it out.
// Pure functions; the controllers call them after the assignment check.

const PLAN_OWNER_ONLY =
  "Only the Owner plans care for this sow. You can mark planned care done or record care you gave.";
const CHANGE_OWNER_ONLY = "Only the Owner (or whoever added it) can change or remove this plan.";
const OWNER_TASK_LOCKED = "This plan was assigned by the Owner. Only the Owner can change or delete it.";
const UNDO_NOT_YOURS = "Only the person who marked this done (or the Owner) can undo it.";

/** Pure: whether this caretaker has the Owner's Care Planning switch on. */
const canManageCare = (caretaker) => Boolean(caretaker) && caretaker.can_manage_care === true;

/** Pure: why a caretaker can't add this record, or null. An already-done
 *  entry (isAdHoc) is always allowed — it records care they gave. */
const createCareError = (caretaker, { isAdHoc }) =>
  isAdHoc === true || canManageCare(caretaker) ? null : PLAN_OWNER_ONLY;

/** Pure: why a caretaker can't change or delete `record` (a snake_case row
 *  with linked_task / created_by_uid), or null. */
const changeCareError = (caretaker, uid, record) => {
  if (record?.linked_task) return OWNER_TASK_LOCKED;
  if (canManageCare(caretaker)) return null;
  return record?.created_by_uid && record.created_by_uid === uid ? null : CHANGE_OWNER_ONLY;
};

/** Pure: why a caretaker can't undo `record`'s completion, or null. */
const undoCareError = (uid, record) =>
  record?.completed_by_uid && record.completed_by_uid === uid ? null : UNDO_NOT_YOURS;

module.exports = {
  PLAN_OWNER_ONLY,
  CHANGE_OWNER_ONLY,
  OWNER_TASK_LOCKED,
  UNDO_NOT_YOURS,
  canManageCare,
  createCareError,
  changeCareError,
  undoCareError,
};
