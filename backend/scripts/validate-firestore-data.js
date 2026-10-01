#!/usr/bin/env node
// scripts/validate-firestore-data.js
//
// Pre-migration validation for the Firestore -> Neon PostgreSQL migration.
// READ-ONLY: every call below is a Firestore .get(); nothing is written,
// updated, or deleted, in Firestore or anywhere else. No PostgreSQL/Neon
// connection is made by this script at all.
//
// Checks performed (per the reviewed migration package, §D):
//   - duplicate sow tags within a farm (case-insensitive)
//   - duplicate boar numbers within a farm (case-insensitive)
//   - multiple non-completed ("active") breedings for one sow
//   - invalid enum values across every enum field in the target schema
//   - invalid/malformed dates
//   - invalid litter-total arithmetic
//   - broken FK-like references (farmId/sowId/boarId/ownerId/etc. pointing
//     at a document that doesn't exist)
//   - missing required (NOT NULL in the target schema) fields
//
// Usage: node scripts/validate-firestore-data.js

const { db } = require("../src/config/firebase");

const issues = [];
const note = (msg) => issues.push(msg);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isValidCalendarDate = (s) => DATE_RE.test(s) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime());

async function validateUsersAndFarms() {
  const usersSnap = await db.collection("users").get();
  const validUserUids = new Set();
  for (const doc of usersSnap.docs) {
    const d = doc.data();
    if (!d.email) note(`users/${doc.id}: missing email`);
    if (!d.displayName) note(`users/${doc.id}: missing displayName`);
    if (!d.role || !["Owner", "Caretaker", "Admin"].includes(d.role)) note(`users/${doc.id}: invalid/missing role "${d.role}"`);
    validUserUids.add(doc.id);
  }
  const emailCounts = new Map();
  for (const doc of usersSnap.docs) {
    const email = (doc.data().email || "").toLowerCase();
    emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
  }
  for (const [email, count] of emailCounts) {
    if (count > 1) note(`DUPLICATE email across users: "${email}" appears ${count} times — violates planned users.email UNIQUE`);
  }

  const farmsSnap = await db.collection("farms").get();
  const validFarmIds = new Set();
  for (const doc of farmsSnap.docs) {
    const d = doc.data();
    if (!d.ownerId) note(`farms/${doc.id}: missing ownerId`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE farms/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (!d.farmName) note(`farms/${doc.id}: missing farmName`);
    validFarmIds.add(doc.id);
  }
  return { validUserUids, validFarmIds };
}

async function validateCaretakers(validFarmIds, validUserUids) {
  const snap = await db.collection("caretakers").get();
  const validCaretakerIds = new Set();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId) note(`caretakers/${doc.id}: missing farmId`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE caretakers/${doc.id}: farmId ${d.farmId} does not exist`);
    if (!d.ownerId) note(`caretakers/${doc.id}: missing ownerId`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE caretakers/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (!d.email) note(`caretakers/${doc.id}: missing email`);
    if (d.status && !["pending", "active", "declined"].includes(d.status)) note(`caretakers/${doc.id}: invalid status "${d.status}"`);
    if (d.caretakerUid && !validUserUids.has(d.caretakerUid)) note(`caretakers/${doc.id}: caretakerUid ${d.caretakerUid} does not resolve (will migrate as NULL)`);
    validCaretakerIds.add(doc.id);
  }
  return validCaretakerIds;
}

async function validateSows(validFarmIds, validUserUids) {
  const snap = await db.collection("sows").get();
  const byFarm = new Map(); // farmId -> Map(lowerTagId -> [docIds])
  const validSowIds = new Set();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.tagId) note(`sows/${doc.id}: missing tagId`);
    if (!d.farmId) note(`sows/${doc.id}: missing farmId`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE sows/${doc.id}: farmId ${d.farmId} does not exist`);
    if (!d.ownerId) note(`sows/${doc.id}: missing ownerId`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE sows/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (d.status && !["Open", "In Gestation"].includes(d.status)) note(`sows/${doc.id}: invalid status "${d.status}"`);
    validSowIds.add(doc.id);
    if (!d.farmId || !d.tagId) continue;
    const key = (d.tagId || "").toLowerCase();
    if (!byFarm.has(d.farmId)) byFarm.set(d.farmId, new Map());
    const perFarm = byFarm.get(d.farmId);
    if (!perFarm.has(key)) perFarm.set(key, []);
    perFarm.get(key).push(doc.id);
  }
  for (const [farmId, tags] of byFarm) {
    for (const [tag, ids] of tags) {
      if (ids.length > 1) note(`DUPLICATE sow tag "${tag}" in farm ${farmId}: ${ids.join(", ")}`);
    }
  }
  return validSowIds;
}

async function validateBoars(validFarmIds, validUserUids) {
  const snap = await db.collection("boars").get();
  const byFarm = new Map();
  const validBoarIds = new Set();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.boarNumber) note(`boars/${doc.id}: missing boarNumber`);
    if (!d.farmId) note(`boars/${doc.id}: missing farmId`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE boars/${doc.id}: farmId ${d.farmId} does not exist`);
    if (!d.ownerId) note(`boars/${doc.id}: missing ownerId`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE boars/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (d.registrationDate && !isValidCalendarDate(d.registrationDate)) {
      note(`boars/${doc.id}: invalid registrationDate "${d.registrationDate}"`);
    }
    if (!d.registrationDate) note(`boars/${doc.id}: missing registrationDate`);
    validBoarIds.add(doc.id);
    if (!d.farmId || !d.boarNumber) continue;
    const key = (d.boarNumber || "").toLowerCase();
    if (!byFarm.has(d.farmId)) byFarm.set(d.farmId, new Map());
    const perFarm = byFarm.get(d.farmId);
    if (!perFarm.has(key)) perFarm.set(key, []);
    perFarm.get(key).push(doc.id);
  }
  for (const [farmId, numbers] of byFarm) {
    for (const [num, ids] of numbers) {
      if (ids.length > 1) note(`DUPLICATE boar number "${num}" in farm ${farmId}: ${ids.join(", ")}`);
    }
  }
  return validBoarIds;
}

async function validateBreedings(validFarmIds, validUserUids, validSowIds, validBoarIds) {
  const snap = await db.collection("breedings").get();
  const activeBySow = new Map(); // sowId -> [docIds] where completed === false
  const validBreedingIds = new Set();
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.sowId) note(`sows/MISSING breedings/${doc.id}: missing sowId`);
    else if (!validSowIds.has(d.sowId)) note(`BROKEN REFERENCE breedings/${doc.id}: sowId ${d.sowId} does not exist in sows`);
    if (!d.farmId) note(`breedings/${doc.id}: missing farmId`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE breedings/${doc.id}: farmId ${d.farmId} does not exist in farms`);
    if (!d.ownerId) note(`breedings/${doc.id}: missing ownerId`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE breedings/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (d.boarId && !validBoarIds.has(d.boarId)) note(`breedings/${doc.id}: boarId ${d.boarId} does not resolve to an existing boar (will migrate as NULL)`);
    if (!d.breedingDate) note(`breedings/${doc.id}: missing breedingDate`);
    else if (!isValidCalendarDate(d.breedingDate)) note(`breedings/${doc.id}: invalid breedingDate "${d.breedingDate}"`);
    if (!d.expectedFarrowingDate) note(`breedings/${doc.id}: missing expectedFarrowingDate`);
    else if (!isValidCalendarDate(d.expectedFarrowingDate)) note(`breedings/${doc.id}: invalid expectedFarrowingDate "${d.expectedFarrowingDate}"`);
    if (d.farrowingDate && !isValidCalendarDate(d.farrowingDate)) note(`breedings/${doc.id}: invalid farrowingDate "${d.farrowingDate}"`);
    if (d.pregnancyStatus && !["pending", "confirmed", "unsuccessful"].includes(d.pregnancyStatus)) {
      note(`breedings/${doc.id}: invalid pregnancyStatus "${d.pregnancyStatus}"`);
    }
    if (d.farrowedBy?.role && !["Owner", "Caretaker"].includes(d.farrowedBy.role)) {
      note(`breedings/${doc.id}: invalid farrowedBy.role "${d.farrowedBy.role}"`);
    }
    if (d.completed && d.totalBorn != null) {
      const sum = (d.bornAlive ?? 0) + (d.stillborn ?? 0) + (d.mummified ?? 0);
      if (sum !== d.totalBorn) {
        note(`INVALID LITTER TOTAL breedings/${doc.id}: totalBorn=${d.totalBorn} but bornAlive+stillborn+mummified=${sum}`);
      }
    }
    validBreedingIds.add(doc.id);
    if (d.sowId && !d.completed) {
      if (!activeBySow.has(d.sowId)) activeBySow.set(d.sowId, []);
      activeBySow.get(d.sowId).push(doc.id);
    }
  }
  for (const [sowId, ids] of activeBySow) {
    if (ids.length > 1) note(`MULTIPLE ACTIVE BREEDINGS for sow ${sowId}: ${ids.join(", ")}`);
  }
  return validBreedingIds;
}

async function validateTasks(validFarmIds, validUserUids, validSowIds, validCaretakerIds) {
  const snap = await db.collection("tasks").get();
  const CATEGORIES = ["general", "feeding", "cleaning", "health-monitoring", "farrowing", "assisted-farrowing"];
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.title) note(`tasks/${doc.id}: missing title`);
    if (!d.farmId) note(`tasks/${doc.id}: missing farmId`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE tasks/${doc.id}: farmId ${d.farmId} does not exist`);
    if (!d.ownerId) note(`tasks/${doc.id}: missing ownerId`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE tasks/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (d.category && !CATEGORIES.includes(d.category)) note(`tasks/${doc.id}: invalid category "${d.category}"`);
    if (!d.dueDate) note(`tasks/${doc.id}: missing dueDate`);
    else if (!isValidCalendarDate(d.dueDate)) note(`tasks/${doc.id}: invalid dueDate "${d.dueDate}"`);
    if (d.completedAt && !isValidCalendarDate(d.completedAt)) note(`tasks/${doc.id}: invalid completedAt "${d.completedAt}"`);
    if (d.sowId && !validSowIds.has(d.sowId)) note(`tasks/${doc.id}: sowId ${d.sowId} does not resolve (will migrate as NULL)`);
    if (d.assignedTo && !validCaretakerIds.has(d.assignedTo)) note(`tasks/${doc.id}: assignedTo ${d.assignedTo} does not resolve (will migrate as NULL)`);
    if (d.createdBy && !validUserUids.has(d.createdBy)) note(`tasks/${doc.id}: createdBy ${d.createdBy} does not resolve (will migrate as NULL)`);
    if (d.completedBy && !validUserUids.has(d.completedBy)) note(`tasks/${doc.id}: completedBy ${d.completedBy} does not resolve (will migrate as NULL)`);
  }
}

async function validateHealthAssessments(validFarmIds, validUserUids, validSowIds, validBreedingIds) {
  const snap = await db.collection("healthAssessments").get();
  const ENUMS = {
    appetite: ["normal", "reduced", "no-appetite"],
    activityLevel: ["normal", "less-active", "very-inactive"],
    movement: ["normal", "difficulty-walking"],
    physicalCondition: ["no-concern", "swelling", "wound-or-injury"],
    behavior: ["normal", "unusual"],
    otherSigns: ["none", "unusual-discharge", "other-concern"],
  };
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.submittedBy) note(`healthAssessments/${doc.id}: missing submittedBy (NOT NULL in target schema)`);
    else if (!validUserUids.has(d.submittedBy)) note(`BROKEN REFERENCE healthAssessments/${doc.id}: submittedBy ${d.submittedBy} does not exist in users`);
    if (!d.farmId) note(`healthAssessments/${doc.id}: missing farmId`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE healthAssessments/${doc.id}: farmId ${d.farmId} does not exist`);
    if (!d.ownerId) note(`healthAssessments/${doc.id}: missing ownerId (NOT NULL in target schema)`);
    else if (!validUserUids.has(d.ownerId)) note(`BROKEN REFERENCE healthAssessments/${doc.id}: ownerId ${d.ownerId} does not exist in users`);
    if (!d.breedingId) note(`healthAssessments/${doc.id}: missing breedingId`);
    else if (!validBreedingIds.has(d.breedingId)) note(`BROKEN REFERENCE healthAssessments/${doc.id}: breedingId ${d.breedingId} does not exist — would be SKIPPED entirely (RESTRICT, NOT NULL)`);
    if (!d.sowId) note(`healthAssessments/${doc.id}: missing sowId`);
    else if (!validSowIds.has(d.sowId)) note(`BROKEN REFERENCE healthAssessments/${doc.id}: sowId ${d.sowId} does not exist — would be SKIPPED`);
    if (!d.assessmentDate) note(`healthAssessments/${doc.id}: missing assessmentDate`);
    else if (!isValidCalendarDate(d.assessmentDate)) note(`healthAssessments/${doc.id}: invalid assessmentDate "${d.assessmentDate}"`);
    for (const [field, allowed] of Object.entries(ENUMS)) {
      if (!d[field]) note(`healthAssessments/${doc.id}: missing ${field}`);
      else if (!allowed.includes(d[field])) note(`healthAssessments/${doc.id}: invalid ${field} "${d[field]}"`);
    }
    if (!d.riskLevel) note(`healthAssessments/${doc.id}: missing riskLevel`);
    else if (!["low", "medium", "high"].includes(d.riskLevel)) note(`healthAssessments/${doc.id}: invalid riskLevel "${d.riskLevel}"`);
    if (!d.recommendation) note(`healthAssessments/${doc.id}: missing recommendation`);
  }
}

async function validateNotifications(validFarmIds) {
  const snap = await db.collection("notifications").get();
  const TYPES = [
    "farmInvitation", "sowAssigned", "taskAssigned", "taskCompleted",
    "taskCompletedByOwner", "taskCreated", "taskDeleted", "taskDeletedByOwner",
    "taskEdited", "taskEditedByOwner", "taskOverdue", "taskReminder", "taskReopened",
    "farrowingRecorded", "farrowingReminder", "healthAssessmentCreated",
    "sowAttention", "caretakerJoined", "invitationDeclined", "caretakerLeaveRequested",
  ];
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.farmId) note(`notifications/${doc.id}: missing farmId (NOT NULL in target schema)`);
    else if (!validFarmIds.has(d.farmId)) note(`BROKEN REFERENCE notifications/${doc.id}: farmId ${d.farmId} does not exist — would be SKIPPED`);
    if (!d.type) note(`notifications/${doc.id}: missing type`);
    else if (!TYPES.includes(d.type)) note(`notifications/${doc.id}: invalid type "${d.type}"`);
  }
}

async function main() {
  const { validUserUids, validFarmIds } = await validateUsersAndFarms();
  const validCaretakerIds = await validateCaretakers(validFarmIds, validUserUids);
  const validSowIds = await validateSows(validFarmIds, validUserUids);
  const validBoarIds = await validateBoars(validFarmIds, validUserUids);
  const validBreedingIds = await validateBreedings(validFarmIds, validUserUids, validSowIds, validBoarIds);
  await validateTasks(validFarmIds, validUserUids, validSowIds, validCaretakerIds);
  await validateHealthAssessments(validFarmIds, validUserUids, validSowIds, validBreedingIds);
  await validateNotifications(validFarmIds);

  console.log(`=== Validation report: ${issues.length} issue(s) ===`);
  issues.forEach((i) => console.log("- " + i));
  process.exitCode = issues.length > 0 ? 1 : 0;
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error("Validation script failed:", err);
    process.exit(1);
  });
