// The web pop-up's icon for each notification — the same icon and colour as
// the Web 🔔 list (web/src/lib/notificationStyle.ts), as a picture in
// web/public/push-icons/<icon>-<colour>.png.

/** A task's or care's kind → its icon picture. */
const KIND_ICON = {
  farm: "ClipboardList-farm",
  health: "HealthIcon-health",
  heat: "ClipboardCheck-heat",
  vaccine: "Syringe-care",
  medication: "Pill-care",
  practice: "Hand-care",
};

const careKind = (category) =>
  category === "medication" ? "medication" : category === "practice" ? "practice" : "vaccine";

const taskKind = (data) =>
  data.taskAction === "health_assessment" || data.taskCategory === "health-monitoring"
    ? "health"
    : data.taskAction === "heat_check" || data.taskCategory === "heat-check"
      ? "heat"
      : data.taskAction === "vaccination_record" || data.taskCategory === "vaccination"
        ? careKind(data.careCategory)
        : "farm";

/** Pure: the picture's name for one notification row. */
const webIconOf = (row) => {
  const data = row.data && typeof row.data === "object" ? row.data : {};
  switch (row.type) {
    case "farrowingReminder":
    case "pregnancyConfirmedByCaretaker":
    case "pregnancyDecisionDue":
      return "SowHeadIcon-sow";
    case "breedingUnsuccessfulByCaretaker":
      return "HeartCrack-sow";
    case "farrowingRecorded":
    case "litterEndRecorded":
      return "SowWithPigletIcon-litter";
    case "sowAttention":
    case "healthAssessmentCreated":
    case "healthAssessmentUpdated":
      return "HealthIcon-health";
    case "heatCheckDue":
    case "secondHeatCheckDue":
    case "heatCheckLastDay":
    case "heatCheckRecorded":
      return "ClipboardCheck-heat";
    case "caretakerJoined":
      return "Users-people";
    case "invitationDeclined":
      return "MailX-people";
    case "caretakerAccountDeleted":
      return "UserMinus-people";
    case "caretakerLeaveRequested":
      return "LogOut-people";
    case "careDue":
    case "careOverdue":
      return KIND_ICON[careKind(data.category)];
    case "careUpdatedByCaretaker":
      return data.action === "cleaned"
        ? "Droplets-care"
        : data.action === "moved"
          ? "Fence-care"
          : KIND_ICON[careKind(data.category)];
    case "taskReminder":
    case "taskOverdue":
    case "taskCompleted":
    case "taskNoteAdded":
    case "taskReopened":
    case "taskCreated":
    case "taskEdited":
    case "taskDeleted":
      return KIND_ICON[taskKind(data)];
    default:
      return "Bell-people";
  }
};

/** Pure: the picture's address on the website. */
const webIconUrl = (row) => `/push-icons/${webIconOf(row)}.png`;

module.exports = { webIconOf, webIconUrl };
