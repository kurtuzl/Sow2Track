// Health Assessment Tasks — an ordinary Owner task (tasks table, existing
// assignment/notification system) with the explicit subtype
// tasks.action = 'health_assessment'. Its completion IS a Health Risk
// Assessment of its related sow, performed through the existing assessment
// flow (healthAssessmentController.createMyAssessment with `taskId`), never
// by ticking the task. Undoing the task undoes that assessment (current state
// only; history kept). Other Health Monitoring tasks are unaffected.

const HEALTH_ASSESSMENT_ACTION = "health_assessment";
const HEALTH_MONITORING_CATEGORY = "health-monitoring";

/** Pure: true for a Health Assessment task row (snake_case tasks row). */
const isHealthAssessmentTask = (row) => Boolean(row) && row.action === HEALTH_ASSESSMENT_ACTION;

/** Pure: validates the shape a Health Assessment task must have — Health
 *  Monitoring category, a related sow, and a caretaker assignee who is that
 *  sow's assigned caretaker (otherwise nobody could ever complete it under the
 *  sow-assignment rule). `ownerOwn`: the Owner's own task (a recheck they
 *  took) — no assignee; the Owner completes it by assessing the sow.
 *  Returns an error message or null. */
const validateHealthAssessmentTask = ({ category, sowId, assignedTo, sowAssignedTo, ownerOwn = false }) => {
  if (category !== HEALTH_MONITORING_CATEGORY) {
    return "A Health Assessment task must use the Health Monitoring category.";
  }
  if (!sowId) return "A Health Assessment task needs a related sow.";
  if (ownerOwn && !assignedTo) return null;
  if (!assignedTo) return "A Health Assessment task must be assigned to a caretaker.";
  if (sowAssignedTo !== assignedTo) {
    return "Assign the Health Assessment task to the caretaker responsible for that sow.";
  }
  return null;
};

module.exports = {
  HEALTH_ASSESSMENT_ACTION,
  HEALTH_MONITORING_CATEGORY,
  isHealthAssessmentTask,
  validateHealthAssessmentTask,
};
