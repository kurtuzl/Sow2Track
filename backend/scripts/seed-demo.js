// Demo farm for presentations: an Owner, a Caretaker and "Demo Farm" with
// sows at every stage, each with history — built through the app's own API
// (so every rule and automatic plan is the real one), with dates counted back
// from the day it runs. Re-run it any time (e.g. the day before a demo): it
// first removes ONLY the demo farm and the two demo accounts, then rebuilds.
// Tasks are left empty on purpose (to demonstrate them).
//
//   cd backend
//   node --env-file=.env scripts/seed-demo.js
//
// Passwords: DEMO_OWNER_PASSWORD / DEMO_CARETAKER_PASSWORD, else new ones are
// made and printed once.

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");

const OWNER_EMAIL = "sow2track.capstone+owner@outlook.ph";
const CARETAKER_EMAIL = "sow2track.capstone+caretaker@outlook.ph";
const OWNER_NAME = "Ramon Dela Cruz";
const CARETAKER_NAME = "Ana Reyes";
const FARM_NAME = "Demo Farm";
const PORT = 5099;
const API = `http://localhost:${PORT}`;

const password = (env) =>
  process.env[env] || `Demo-${crypto.randomBytes(6).toString("base64url")}-${crypto.randomInt(10, 99)}`;

const { pool } = require("../src/config/postgres");
const firebaseAuth = () => require("../src/config/firebase").auth;

const webApiKey = (() => {
  const text = fs.readFileSync(path.join(__dirname, "../../web/.env"), "utf8");
  const m = text.match(/^VITE_FIREBASE_API_KEY=(.+)$/m);
  if (!m) throw new Error("VITE_FIREBASE_API_KEY not found in web/.env");
  return m[1].trim();
})();

// ── Dates (Manila "today") ───────────────────────────────────────────────────
const manilaToday = () => {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
};
const TODAY = manilaToday();
const day = (offset) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
const ago = (n) => day(-n);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// ── Remove the old demo (only it) ────────────────────────────────────────────
async function removeOldDemo() {
  const { rows: users } = await pool.query(`SELECT uid FROM users WHERE lower(email) IN ($1, $2)`, [OWNER_EMAIL, CARETAKER_EMAIL]);
  const uids = users.map((u) => u.uid);
  if (uids.length > 0) {
    const { rows: farms } = await pool.query(`SELECT id FROM farms WHERE owner_id = ANY($1)`, [uids]);
    const farmIds = farms.map((f) => f.id);
    if (farmIds.length > 0) {
      const byFarm = (table) => pool.query(`DELETE FROM ${table} WHERE farm_id = ANY($1)`, [farmIds]);
      await byFarm("notifications");
      await byFarm("health_assessment_activities");
      await byFarm("pregnancy_checks");
      await byFarm("tasks");
      await byFarm("vaccination_records");
      await byFarm("health_assessments");
      await byFarm("breedings");
      await byFarm("sows");
      await byFarm("boars");
      await byFarm("caretakers");
      await pool.query(`UPDATE users SET farm_id = NULL, migrated_farm_id = NULL WHERE farm_id = ANY($1) OR migrated_farm_id = ANY($1)`, [farmIds]);
      await pool.query(`DELETE FROM farms WHERE id = ANY($1)`, [farmIds]);
    }
    await pool.query(`DELETE FROM notifications WHERE recipient_uid = ANY($1) OR owner_id = ANY($1)`, [uids]);
    await pool.query(`DELETE FROM caretakers WHERE caretaker_uid = ANY($1) OR lower(email) = $2`, [uids, CARETAKER_EMAIL]);
    await pool.query(`DELETE FROM push_tokens WHERE user_uid = ANY($1)`, [uids]);
    await pool.query(`DELETE FROM users WHERE uid = ANY($1)`, [uids]);
  }
  for (const email of [OWNER_EMAIL, CARETAKER_EMAIL]) {
    try {
      const u = await firebaseAuth().getUserByEmail(email);
      await firebaseAuth().deleteUser(u.uid);
    } catch (e) {
      if (e?.code !== "auth/user-not-found") throw e;
    }
  }
}

// ── A local copy of the server, quiet (no pop-ups, no scheduler) ─────────────
function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["server.js"], {
      cwd: path.join(__dirname, ".."),
      env: { ...process.env, PORT: String(PORT), PUSH_NOTIFICATIONS: "off", NOTIFICATIONS_SCHEDULER: "off" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const timer = setTimeout(() => reject(new Error("Server did not start")), 30000);
    child.stdout.on("data", (b) => {
      if (String(b).includes("running on port")) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on("data", (b) => process.stderr.write(`[server] ${b}`));
    child.on("exit", (code) => code && reject(new Error(`Server exited ${code}`)));
  });
}

// ── API helpers ──────────────────────────────────────────────────────────────
async function signIn(email, pw) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${webApiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pw, returnSecureToken: true }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Sign-in failed for ${email}: ${body.error?.message}`);
  return body.idToken;
}

function client(token) {
  return async (method, url, body) => {
    const res = await fetch(`${API}${url}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${url} → ${res.status}: ${json.message || JSON.stringify(json)}`);
    return json;
  };
}

async function makeAccount(email, pw, displayName, role, extra = {}) {
  const res = await fetch(`${API}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pw, displayName }),
  });
  if (!res.ok) throw new Error(`Register ${email}: ${(await res.json()).message}`);
  const token = await signIn(email, pw);
  const call = client(token);
  await call("POST", "/api/users/profile", { email, displayName, role, ...extra });
  const u = await firebaseAuth().getUserByEmail(email);
  await firebaseAuth().updateUser(u.uid, { emailVerified: true });
  return { uid: u.uid, call };
}

// ── The farm ─────────────────────────────────────────────────────────────────
const BOARS = [
  { boarNumber: "BRAHH", breed: "Large White" },
  { boarNumber: "DUROC-2", breed: "Duroc" },
  { boarNumber: "LW-07", breed: "Landrace" },
];

// Each sow: how she's identified, and her cycles oldest first. A cycle:
//   { bred, boar, tries: [...extra failed tries before it took], litter: [total, alive, still, mumm], farrowDay, weanAfter }
//   or the current one: { bred, boar, now: 'gestation' | 'awaiting-early' | 'awaiting-check' | 'awaiting-decide'
//                          | 'not-pregnant' | 'lost' | 'nursing' }
const SOWS = [
  // In Gestation
  { tagId: "Bella", idType: "name", looks: "Black spot on left ear", pen: "3", breed: "Landrace",
    cycles: [{ bred: 520, boar: 0, litter: [13, 12, 1, 0] }, { bred: 370, boar: 2, litter: [12, 11, 1, 0] }, { bred: 112, boar: 0, now: "gestation" }] },
  { tagId: "LW-21", idType: "ear_tag", pen: "2", breed: "Large White",
    cycles: [{ bred: 500, boar: 2, litter: [12, 11, 1, 0] }, { bred: 350, boar: 0, litter: [13, 12, 0, 1] }, { bred: 114, boar: 0, now: "gestation", caretakerFarrows: true }] },
  { tagId: "23-4", idType: "ear_notch", pen: "4", breed: "Landrace",
    cycles: [{ bred: 300, boar: 1, litter: [11, 10, 1, 0] }, { bred: 70, boar: 1, now: "gestation" }] },
  { tagId: "105", idType: "ear_tag", pen: "1", breed: "Large White",
    cycles: [{ bred: 330, boar: 0, tries: 1, litter: [10, 9, 1, 0] }, { bred: 30, boar: 2, now: "gestation" }] },
  // Awaiting Check
  { tagId: "Rosa", idType: "name", looks: "White with a brown patch on her back", pen: "5", breed: "Duroc",
    cycles: [{ bred: 260, boar: 1, litter: [12, 11, 0, 1] }, { bred: 10, boar: 1, now: "awaiting-early" }] },
  { tagId: "112", idType: "ear_tag", pen: "6", breed: "Large White",
    cycles: [{ bred: 480, boar: 0, litter: [11, 10, 1, 0] }, { bred: 330, boar: 2, litter: [12, 11, 1, 0] }, { bred: 20, boar: 0, now: "awaiting-check" }] },
  { tagId: "31-2", idType: "ear_notch", pen: "7", breed: "Landrace",
    cycles: [{ bred: 290, boar: 2, litter: [11, 10, 0, 1] }, { bred: 41, boar: 2, now: "awaiting-decide" }] },
  // Needs Rebreeding
  { tagId: "88", idType: "ear_tag", pen: "8", breed: "Large White",
    cycles: [{ bred: 470, boar: 1, litter: [10, 9, 1, 0] }, { bred: 300, boar: 0, litter: [11, 10, 1, 0] }, { bred: 25, boar: 1, now: "not-pregnant" }] },
  { tagId: "Luna", idType: "name", looks: "Short tail, black ears", pen: "9", breed: "Duroc",
    cycles: [{ bred: 280, boar: 1, litter: [9, 7, 2, 0] }, { bred: 75, boar: 1, now: "lost" }] },
  // After Farrowing
  { tagId: "120", idType: "ear_tag", pen: "10", breed: "Landrace",
    cycles: [{ bred: 400, boar: 2, litter: [12, 11, 1, 0] }, { bred: 122, boar: 0, now: "nursing", litter: [11, 10, 1, 0] }] },
  { tagId: "Maya", idType: "name", looks: "Big and all white, notch on right ear", pen: "11", breed: "Large White",
    cycles: [{ bred: 420, boar: 0, litter: [12, 11, 1, 0] }, { bred: 143, boar: 2, now: "nursing", litter: [13, 12, 1, 0] }] },
  // Open (weaned, ready to breed)
  { tagId: "77-1", idType: "ear_notch", pen: "12", breed: "Duroc",
    cycles: [{ bred: 440, boar: 1, litter: [8, 6, 2, 0] }, { bred: 280, boar: 1, tries: 2, litter: [7, 5, 1, 1] }] },
  { tagId: "99", idType: "ear_tag", pen: "13", breed: "Large White",
    cycles: [{ bred: 330, boar: 0, litter: [11, 10, 1, 0] }, { bred: 155, boar: 2, litter: [12, 11, 1, 0] }] },
  { tagId: "Ganda", idType: "name", looks: "Brown with a spotted belly", pen: "14", breed: "Landrace",
    cycles: [{ bred: 170, boar: 2, litter: [13, 12, 1, 0] }] },
];

const HEAT = { method: "back-pressure" };

async function buildSow(call, sowDef, boarIds, caretakerId, healthLog) {
  const { sow } = await call("POST", "/api/sows", {
    tagId: sowDef.tagId, idType: sowDef.idType, looks: sowDef.looks || "", pen: sowDef.pen,
    breed: sowDef.breed, weight: "", notes: "",
  });
  for (const c of sowDef.cycles) {
    const bred = ago(c.bred);
    const boarId = boarIds[c.boar];
    let { breeding } = await call("POST", "/api/breedings", {
      sowId: sow.id, sowNumber: sow.tagId, breed: sow.breed, breedingDate: bred, gestationDays: 114, boarId, notes: "",
    });
    let attemptDate = bred;
    // Tries that didn't take: heat seen on Day 21 → not pregnant → bred again the next day.
    for (let i = 0; i < (c.tries || 0); i++) {
      await call("POST", `/api/breedings/${breeding.id}/pregnancy-checks`, { ...HEAT, result: "heat", checkDate: plus(attemptDate, 21) });
      await call("POST", `/api/breedings/${breeding.id}/unsuccessful`, { reason: "heat-seen" });
      attemptDate = plus(attemptDate, 22);
      ({ breeding } = await call("POST", `/api/breedings/${breeding.id}/rebreed`, { breedingDate: attemptDate, boarId }));
    }
    const dayNow = Math.round((Date.parse(`${TODAY}T00:00:00Z`) - Date.parse(`${attemptDate}T00:00:00Z`)) / 86400000);

    if (c.now === "awaiting-early") continue; // Day 10: nothing to record yet.
    if (c.now === "awaiting-check") continue; // Day 20: her 1st heat check is due now.
    if (c.now === "not-pregnant") {
      await call("POST", `/api/breedings/${breeding.id}/pregnancy-checks`, { ...HEAT, result: "heat", checkDate: plus(attemptDate, 21) });
      await call("POST", `/api/breedings/${breeding.id}/unsuccessful`, { reason: "heat-seen" });
      continue;
    }
    // No heat at the 1st check (and the 2nd, once she's that far).
    await call("POST", `/api/breedings/${breeding.id}/pregnancy-checks`, { ...HEAT, result: "no-heat", checkDate: plus(attemptDate, 20) });
    if (dayNow >= 39) {
      await call("POST", `/api/breedings/${breeding.id}/pregnancy-checks`, { ...HEAT, result: "no-heat", checkDate: plus(attemptDate, 39) });
    }
    if (c.now === "awaiting-decide") continue; // No heat twice: ready to confirm.
    await call("POST", `/api/breedings/${breeding.id}/confirm`);
    if (c.now === "lost") {
      await call("POST", `/api/breedings/${breeding.id}/lost`, { lostDate: ago(12), reason: "aborted" });
      continue;
    }
    if (c.now === "gestation") {
      if (c.caretakerFarrows) await call("POST", `/api/breedings/${breeding.id}/farrowing-handler`, { caretakerId });
      healthLog.push({ sowId: sow.id, breedingId: breeding.id, bred: attemptDate, dayNow });
      continue;
    }
    // Farrowed (past cycle, or nursing now).
    const farrowDate = plus(attemptDate, 114);
    const [totalBorn, bornAlive, stillborn, mummified] = c.litter;
    await call("POST", `/api/breedings/${breeding.id}/farrow`, {
      farrowingDate: farrowDate, totalBorn, bornAlive, stillborn, mummified, notes: "",
    });
    if (c.now === "nursing") {
      healthLog.push({ sowId: sow.id, breedingId: breeding.id, bred: attemptDate, dayNow, nursing: true });
      continue;
    }
    await call("POST", `/api/breedings/${breeding.id}/wean`, { weanedOn: plus(farrowDate, 28), reason: "weaned" });
  }
  return sow;
}

async function main() {
  const ownerPw = password("DEMO_OWNER_PASSWORD");
  const caretakerPw = password("DEMO_CARETAKER_PASSWORD");

  console.log(`Today (Manila): ${TODAY}`);
  console.log("Removing the old demo farm and demo accounts (only those)…");
  await removeOldDemo();

  console.log("Starting a quiet local server…");
  const server = await startServer();
  try {
    console.log("Creating the Owner and the farm…");
    const owner = await makeAccount(OWNER_EMAIL, ownerPw, OWNER_NAME, "Owner", { farmName: FARM_NAME });
    await owner.call("GET", "/api/farms"); // makes "Demo Farm"
    await owner.call("PATCH", "/api/users/me", { phone: "0917 555 0101" });

    console.log("Inviting the Caretaker…");
    await owner.call("POST", "/api/caretakers", { email: CARETAKER_EMAIL });
    const caretaker = await makeAccount(CARETAKER_EMAIL, caretakerPw, CARETAKER_NAME, "Caretaker");
    await caretaker.call("GET", "/api/caretakers/me"); // links the invite, like the app does
    await caretaker.call("POST", "/api/caretakers/me/accept");
    await caretaker.call("PATCH", "/api/users/me", { phone: "0918 555 0202" });
    const { caretakers } = await owner.call("GET", "/api/caretakers");
    const caretakerId = caretakers.find((c) => c.status === "active").id;

    console.log("Boars…");
    const boarIds = [];
    for (const b of BOARS) {
      const { boar } = await owner.call("POST", "/api/boars", { ...b, weight: "", notes: "", registrationDate: ago(600) });
      boarIds.push(boar.id);
    }

    console.log("Sows and their history…");
    const healthLog = [];
    for (const s of SOWS) {
      await buildSow(owner.call, s, boarIds, caretakerId, healthLog);
      process.stdout.write(`  ${s.tagId} ✓\n`);
    }

    console.log("Health checks on the current pregnancies and litters…");
    const NORMAL = { appetite: "normal", activityLevel: "normal", movement: "normal", bodyCondition: "good", bodySigns: [], pregnancySigns: [], udderSigns: [], behavior: "normal" };
    for (const h of healthLog) {
      const isBella = (await pool.query(`SELECT tag_id FROM sows WHERE id = $1`, [h.sowId])).rows[0].tag_id === "Bella";
      // Two earlier normal checks (dated back), then the latest.
      const dates = h.nursing ? [] : [Math.max(25, h.dayNow - 60), Math.max(35, h.dayNow - 20)].filter((d) => d < h.dayNow);
      for (const d of dates) {
        const { assessment } = await owner.call("POST", "/api/health-assessments", { formVersion: 2, sowId: h.sowId, ...NORMAL });
        await pool.query(`UPDATE health_assessments SET assessment_date = $1, gestation_day = $2 WHERE id = $3`, [plus(h.bred, d), d, assessment.id]);
      }
      const latest = isBella
        ? { ...NORMAL, appetite: "no-appetite", activityLevel: "very-inactive", notes: "Not eating since yesterday; feels warm." }
        : NORMAL;
      const { assessment } = await owner.call("POST", "/api/health-assessments", { formVersion: 2, sowId: h.sowId, ...latest });
      await pool.query(`UPDATE health_assessments SET assessment_date = $1 WHERE id = $2`, [ago(1), assessment.id]);
    }

    console.log("Tidying history: past care done, sows registered long ago, no old pop-ups…");
    const { rows: farm } = await pool.query(`SELECT id FROM farms WHERE owner_id = $1`, [owner.uid]);
    const farmId = farm[0].id;
    // Care planned for days already past was done on its day.
    await pool.query(
      `UPDATE vaccination_records SET completed = true, completed_date = scheduled_date, completed_by = $2, completed_by_uid = $3
       WHERE farm_id = $1 AND NOT completed AND scheduled_date IS NOT NULL AND scheduled_date < $4`,
      [farmId, OWNER_NAME, owner.uid, TODAY]
    );
    await pool.query(`UPDATE sows SET created_at = $2::date - 600 WHERE farm_id = $1`, [farmId, TODAY]);
    await pool.query(`DELETE FROM notifications WHERE farm_id = $1`, [farmId]);
    const { rows: tasks } = await pool.query(`SELECT count(*)::int AS n FROM tasks WHERE farm_id = $1`, [farmId]);

    console.log("\nDone. Demo Farm is ready.\n");
    console.log(`  Owner      ${OWNER_EMAIL}`);
    console.log(`             password: ${ownerPw}`);
    console.log(`  Caretaker  ${CARETAKER_EMAIL}`);
    console.log(`             password: ${caretakerPw}`);
    console.log(`  Tasks on the farm: ${tasks[0].n} (empty for the demo)`);
  } finally {
    server.kill();
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("\nFAILED:", e.message);
    process.exit(1);
  });
