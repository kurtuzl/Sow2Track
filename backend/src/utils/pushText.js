// Push pop-up text — the same title and message the 🔔 list shows, in the
// person's language. The wording comes from the phone app's own translations
// (src/utils/pushStrings.json — regenerate with scripts/build-push-strings.js
// after changing any notification wording); the rules below follow the
// phone's notification lists (Owner: notification_center_sheet.dart +
// notification_look.dart; Caretaker: caretaker_notification_center_sheet.dart).
// Sent right after the notification is made, so "in 2 days" is still today's
// count.

const STRINGS = require("./pushStrings.json");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Tagalog short months — the same as the app ("Nob 14").
const MONTHS_TL = ["Ene", "Peb", "Mar", "Abr", "May", "Hun", "Hul", "Ago", "Set", "Okt", "Nob", "Dis"];

/** A translator for `lang` ('en' / 'tl'), falling back to English. It keeps
 *  its language (`t.lang`) for the dates it writes. */
const translator = (lang) => {
  const t = (key, values = {}) => {
    const s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match));
  };
  t.lang = lang;
  return t;
};

// Philippine time (UTC+8): today's YYYY-MM-DD and the clock "HH:mm".
const manilaNow = (now = Date.now()) => {
  const d = new Date(now + 8 * 3_600_000);
  return {
    today: d.toISOString().slice(0, 10),
    hhmm: d.toISOString().slice(11, 16),
  };
};
const dayNumber = (iso) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);
const addDaysIso = (iso, n) => new Date((dayNumber(iso) + n) * 86_400_000).toISOString().slice(0, 10);
const isIso = (iso) => typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso);

/** "Oct 15" ("Okt 15" in Tagalog) — with the year only when it isn't this year. */
const shortDay = (iso, now, lang = "en") => {
  if (!isIso(iso)) return iso ?? "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const label = `${(lang === "tl" ? MONTHS_TL : MONTHS)[m - 1]} ${d}`;
  return String(y) === manilaNow(now).today.slice(0, 4) ? label : `${label}, ${y}`;
};

/** "today", "yesterday", "tomorrow", "3 days ago", else "on Oct 2". */
const relDay = (t, iso, now) => {
  if (!isIso(iso)) return iso ?? "";
  const diff = dayNumber(manilaNow(now).today) - dayNumber(iso);
  if (diff === 0) return t("notifDayToday");
  if (diff === 1) return t("notifDayYesterday");
  if (diff === -1) return t("notifDayTomorrow");
  if (diff > 1 && diff < 7) return t("notifDaysAgo", { n: diff });
  return t("notifOnDate", { date: shortDay(iso, now, t.lang) });
};

// Which kind of task / care it's about.
const careKindKey = (category) =>
  category === "medication" ? "medicationCategory" : category === "practice" ? "practiceCategory" : "vaccineCategory";
const taskKindKey = (data) => {
  const { taskAction: action, taskCategory: category } = data;
  if (action === "health_assessment" || category === "health-monitoring") return "kindHealthCheck";
  if (action === "heat_check" || category === "heat-check") return "kindHeatCheck";
  if (action === "vaccination_record" || category === "vaccination") return careKindKey(data.careCategory);
  return "kindFarmTask";
};

/** "Farm Task overdue", "Vaccine given" … — null: the type's own title. */
const kindTitle = (t, type, data) => {
  const kind = t(taskKindKey(data));
  const care = t(careKindKey(data.category));
  const k = (key, value) => t(key, { kind: value });
  switch (type) {
    case "taskReminder": return k("notifTitleUpcoming", kind);
    case "taskOverdue": return k("notifTitleOverdue", kind);
    case "taskCompleted":
    case "taskCompletedByOwner": return k("notifTitleDone", kind);
    case "taskNoteAdded": return k("notifTitleNote", kind);
    case "taskReopened":
    case "taskReopenedByOwner": return k("notifTitleReopened", kind);
    case "taskCreated":
    case "taskAssigned": return k("notifTitleNew", kind);
    case "taskEdited":
    case "taskEditedByOwner": return k("notifTitleChanged", kind);
    case "taskDeleted":
    case "taskDeletedByOwner": return k("notifTitleDeleted", kind);
    case "healthAssessmentCreated": return k("notifTitleDone", t("kindHealthCheck"));
    case "healthAssessmentUpdated":
      return data.actionTaken ? t("notifTitleActionWritten") : k("notifTitleChanged", t("kindHealthCheck"));
    case "careDue": return k("notifTitleDueToday", care);
    case "careOverdue": return k("notifTitleOverdue", care);
    case "careUpdatedByCaretaker":
      switch (data.action) {
        case "cleaned": return t("notifTitlePenCleaned");
        case "moved": return t("notifTitlePenMoved");
        case "recorded": return k("notifTitleGiven", care);
        case "changed": return k("notifTitleChanged", care);
        case "deleted": return k("notifTitleRemoved", care);
        case "undone": return k("notifTitleReopened", care);
        default: return k("notifTitlePlanned", care);
      }
    default: return null;
  }
};

// Who did it: the caretaker, or the Owner (care / a heat check on the
// caretaker's sow).
const actorName = (data) => (data.byOwner ? data.ownerName : null) || data.caretakerName || "";

const sowAttentionText = (t, data) => {
  const sow = data.sowNumber || "";
  if (data.checkedBy) {
    return t(data.riskLevel === "medium" ? "notifSowAttentionByBodyMedium" : "notifSowAttentionByBody", {
      name: data.checkedBy,
      sow,
    });
  }
  return t(data.riskLevel === "medium" ? "notifSowAttentionBodyMedium" : "notifSowAttentionBody", { sow });
};

const careText = (t, data) => {
  const values = { name: actorName(data), care: data.name || "", sow: data.sowNumber || "", n: data.count ?? 1 };
  const key = {
    cleaned: "notifPenCleanedBody",
    moved: "notifPenMovedBody",
    recorded: "notifCareRecordedBody",
    changed: "notifCareChangedBody",
    deleted: "notifCareDeletedBody",
    undone: "notifCareUndoneBody",
  }[data.action] ?? ((data.count ?? 1) > 1 ? "notifCarePlannedManyBody" : "notifCarePlannedBody");
  return t(key, values);
};

const heatCheckText = (t, data) =>
  t(
    { heat: "notifHeatCheckRecordedHeat", pregnant: "notifScanRecordedPregnant", "not-pregnant": "notifScanRecordedNotPregnant" }[
      data.result
    ] ?? "notifHeatCheckRecordedNoHeat",
    { name: actorName(data), sow: data.sowNumber || "", day: data.day ?? 0 }
  );

const archiveReasonKey = (reason) =>
  ({ sold: "archiveReasonSold", culled: "archiveReasonCulled", died: "archiveReasonDied" })[reason] ?? "archiveReasonOther";

/** The message under the title. */
const bodyOf = (t, row, now) => {
  const data = row.data || {};
  const type = row.type;
  const days = data.days ?? 0;
  const sow = data.sowNumber || "";
  const task = data.taskTitle || "";
  const created = isIso(row.created_at) ? row.created_at : manilaNow(now).today;
  switch (type) {
    case "farrowingReminder":
      if (days < 0) return t("notifFarrowingBodyLate", { sow, days: -days });
      if (days === 0) return t("notifFarrowingBodyToday", { sow });
      if (days === 1) return t("notifFarrowingBodyOne", { sow });
      return t("notifFarrowingBodyMany", { sow, days });
    case "taskReminder": {
      const { today, hhmm } = manilaNow(now);
      const pastTime = days === 0 && typeof data.dueTime === "string" && data.dueTime.length >= 5 && hhmm >= data.dueTime.slice(0, 5);
      if (days < 0 || pastTime) {
        return t("notifTaskOverdueBody", { task, date: relDay(t, data.dueDate || addDaysIso(created || today, days), now) });
      }
      if (days === 0) return t("notifTaskReminderBodyToday", { task });
      if (days === 1) return t("notifTaskReminderBodyOne", { task });
      return t("notifTaskReminderBodyMany", { task, days });
    }
    case "taskOverdue":
      return t("notifTaskOverdueBody", { task, date: relDay(t, data.dueDate, now) });
    case "sowAttention":
      return sowAttentionText(t, data);
    case "caretakerJoined":
      return t("notifCaretakerJoinedBody", { name: data.caretakerName || "" });
    case "invitationDeclined":
      return t("notifInvitationDeclinedBody", { name: data.caretakerName || "" });
    case "caretakerAccountDeleted":
      return t("notifCaretakerAccountDeletedBody", { name: data.caretakerName || "" });
    case "caretakerLeaveRequested": {
      const farrowings = data.farrowingCount ?? 0;
      const tasks = data.activeTaskCount ?? 0;
      const what = [
        farrowings > 0 ? (farrowings === 1 ? t("notifCountFarrowingOne") : t("notifCountFarrowings", { n: farrowings })) : "",
        tasks > 0 ? (tasks === 1 ? t("notifCountTaskOne") : t("notifCountTasks", { n: tasks })) : "",
      ].filter(Boolean);
      let body = t("notifCaretakerLeaveRequestedBody", { name: data.caretakerName || "" });
      if (what.length > 0) body += " " + t("notifLeaveStillAssigned", { what: what.join(", ") });
      return body;
    }
    case "taskCompleted":
      return t("notifTaskCompletedBody", { name: data.caretakerName || "", task });
    case "taskNoteAdded":
      return t("notifTaskNoteAddedBody", { name: data.caretakerName || "", task, note: data.note || "" });
    case "litterEndRecorded":
      return t(
        data.sowDied
          ? "notifLitterEndSowDiedBody"
          : data.reason === "died"
            ? "notifLitterEndDiedBody"
            : data.reason === "fostered"
              ? "notifLitterEndTakenBody"
              : data.reason === "gone"
                ? "notifLitterEndGoneBody"
                : "notifLitterEndWeanedBody",
        { name: data.caretakerName || "", sow }
      );
    case "farrowingRecorded":
      return t("notifFarrowingRecordedBody", {
        name: data.caretakerName || "",
        sow,
        bornAlive: data.bornAlive ?? 0,
        totalBorn: data.totalBorn ?? 0,
      });
    case "taskReopened":
      return t("notifTaskReopenedBody", { name: data.caretakerName || "", task });
    case "taskCreated":
      return t("notifTaskCreatedBody", { name: data.caretakerName || "", task });
    case "taskEdited":
      return t("notifTaskEditedBody", { name: data.caretakerName || "", task });
    case "taskDeleted":
      return t("notifTaskDeletedBody", { name: data.caretakerName || "", task });
    case "healthAssessmentCreated":
      return t("notifHealthAssessmentCreatedBody", { name: data.caretakerName || "", sow });
    case "healthAssessmentUpdated":
      return data.actionTaken
        ? t("notifActionWrittenBody", { name: data.caretakerName || "", sow, action: data.actionTaken })
        : t("notifHealthAssessmentUpdatedBody", { name: data.caretakerName || "", sow });
    case "heatCheckDue":
    case "secondHeatCheckDue":
      return t(type === "heatCheckDue" ? "notifHeatCheckDueBody" : "notifSecondHeatCheckDueBody", {
        sow,
        from: shortDay(data.from, now, t.lang),
        to: shortDay(data.to, now, t.lang),
      });
    case "heatCheckLastDay":
      return t(data.round === 2 ? "notifHeatCheckLastDaySecondBody" : "notifHeatCheckLastDayBody", { sow });
    case "heatCheckRecorded":
      return heatCheckText(t, data);
    case "pregnancyConfirmedByCaretaker":
    case "breedingUnsuccessfulByCaretaker":
      return t(
        type === "pregnancyConfirmedByCaretaker" ? "notifPregnancyConfirmedByCaretakerBody" : "notifBreedingUnsuccessfulByCaretakerBody",
        { name: data.caretakerName || "", sow }
      );
    case "pregnancyDecisionDue":
      return t("notifPregnancyDecisionDueBody", { sow, day: data.day ?? 0 });
    case "careDue":
    case "careOverdue":
      return t(type === "careDue" ? "notifCareDueBody" : "notifCareOverdueBody", {
        care: data.name || "",
        sow,
        date: relDay(t, data.dueDate, now),
      });
    case "careUpdatedByCaretaker":
      return careText(t, data);
    // ── The caretaker's side ──
    case "carePlanningChanged":
      return t(data.allowed ? "notifCarePlanningOnBody" : "notifCarePlanningOffBody");
    case "pregnancyDecisionChanged":
      return t(data.allowed ? "notifPregnancyDecisionOnBody" : "notifPregnancyDecisionOffBody");
    case "taskAssigned":
      return t("notifTaskAssignedBody", { task });
    case "taskCompletedByOwner":
      return data.viaAssessment
        ? t("notifTaskAssessedByOwnerBody", { sow, task })
        : t("notifTaskCompletedByOwnerBody", { task });
    case "farmInvitation":
      return t("notifFarmInvitationBody", { owner: data.ownerName || "", farm: data.farmName || "" });
    case "taskEditedByOwner":
      return t("notifTaskEditedByOwnerBody", { task });
    case "taskDeletedByOwner":
      return t("notifTaskDeletedByOwnerBody", { task });
    case "sowAssigned":
      return t("notifSowAssignedBody", { tagId: data.tagId || "" });
    case "taskReopenedByOwner":
      return t("notifTaskReopenedByOwnerBody", { task });
    case "taskUnassigned":
      return t("notifTaskUnassignedBody", { task });
    case "sowUnassigned":
      if (data.archived) {
        return data.archiveReason
          ? t("notifSowArchivedReasonBody", { tagId: data.tagId || "", reason: t(archiveReasonKey(data.archiveReason)) })
          : t("notifSowArchivedBody", { tagId: data.tagId || "" });
      }
      return (data.movedTasks ?? 0) > 0
        ? t("notifSowUnassignedTasksBody", { tagId: data.tagId || "", n: data.movedTasks })
        : t("notifSowUnassignedBody", { tagId: data.tagId || "" });
    case "farrowingHandedOver":
      return t("notifFarrowingHandedOverBody", { sow });
    case "farrowingTakenBack":
      return t("notifFarrowingTakenBackBody", { sow });
    case "farrowingRecordedByOwner":
      return t("notifFarrowingRecordedByOwnerBody", { sow, bornAlive: data.bornAlive ?? 0, totalBorn: data.totalBorn ?? 0 });
    case "healthAssessmentCreatedByOwner":
      return t("notifHealthAssessmentCreatedByOwnerBody", { sow });
    case "breedingRecordedByOwner":
      return t("notifBreedingRecordedByOwnerBody", { sow });
    case "pregnancyConfirmedByOwner":
      return t("notifPregnancyConfirmedByOwnerBody", { sow });
    case "gestationReopenedByOwner":
      return t("notifGestationReopenedByOwnerBody", { sow });
    case "breedingRemovedByOwner":
      return t("notifBreedingRemovedByOwnerBody", { sow });
    case "healthAssessmentUpdatedByOwner":
      return t("notifHealthAssessmentUpdatedByOwnerBody", { sow });
    case "healthAssessmentDeletedByOwner":
      return t("notifHealthAssessmentDeletedByOwnerBody", { sow });
    case "breedingUpdatedByOwner": {
      const moved = Number(data.movedDays) || 0;
      return moved !== 0
        ? t("notifBreedingUpdatedMovedBody", {
            sow,
            move: t(moved < 0 ? (moved === -1 ? "oneDayEarlier" : "nDaysEarlier") : moved === 1 ? "oneDayLater" : "nDaysLater", {
              n: Math.abs(moved),
            }),
          })
        : t("notifBreedingUpdatedByOwnerBody", { sow });
    }
    case "breedingUnsuccessfulByOwner":
      return t("notifBreedingUnsuccessfulByOwnerBody", { sow });
    case "rebreedingRecordedByOwner":
      return t("notifRebreedingRecordedByOwnerBody", { sow });
    case "leaveRequestDeclined":
      return t("notifLeaveRequestDeclinedBody");
    case "removedFromFarm":
      return data.reason === "leaveApproved"
        ? t("notifRemovedFromFarmBodyLeaveApproved", { farmName: data.farmName || "" })
        : t("notifRemovedFromFarmBodyRemoved", { farmName: data.farmName || "" });
    default:
      return "";
  }
};

/** "New farm task" — the 🔔 lists' one title style. */
const sentenceCase = (text) => (text ? text[0].toUpperCase() + text.slice(1).toLowerCase() : text);

/** Pure: the pop-up for one notification row (the Owner's or a caretaker's). */
const pushTextFor = (row, { lang = "en", now = Date.now() } = {}) => {
  const t = translator(lang === "tl" ? "tl" : "en");
  const data = row.data || {};
  // Both 🔔 lists: what kind and what happened ("New farm task"), else the
  // type's own label — one title style: sentence case.
  const title = sentenceCase(kindTitle(t, row.type, data) || t(`${row.type}Label`));
  return { title, body: bodyOf(t, row, now) };
};

module.exports = { pushTextFor };
