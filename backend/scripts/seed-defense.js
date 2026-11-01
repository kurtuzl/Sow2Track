// Capstone defense farm: an Owner (Juan Dela Cruz) with "Dela Cruz Farm", a
// Caretaker (Pedro Santos) who has ALREADY joined, two boars and six named
// sows, each waiting at one step of the cycle so the whole flow can be shown
// live — built through the app's own API (so every rule and automatic plan is
// the real one), with dates counted back from the day it runs. Every sow has
// past litters and normal (healthy) health checks.
//
// Separate from seed-demo.js (the video demo): re-running this removes ONLY
// the defense farm and the two defense accounts, then rebuilds.
//
//   cd backend
//   node --env-file=.env scripts/seed-defense.js
//
// Password: DEFENSE_PASSWORD, else "Defense2026!".

const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

const OWNER_EMAIL = "owner@sow2track.defense";
const CARETAKER_EMAIL = "caretaker@sow2track.defense";
const OWNER_NAME = "Juan Dela Cruz";
const CARETAKER_NAME = "Pedro Santos";
const FARM_NAME = "Dela Cruz Farm";
const PORT = 5098;
const API = `http://localhost:${PORT}`;
const PASSWORD = process.env.DEFENSE_PASSWORD || "Defense2026!";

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

// ── Remove the old defense farm (only it) ────────────────────────────────────
async function removeOld() {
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
  { boarNumber: "Toro", breed: "Large White" },
  { boarNumber: "Bruno", breed: "Duroc" },
];

// Each sow: her cycles oldest first. Each new breeding is 5 days after the
// last weaning (weaned 28 days after farrowing), so the history is realistic.
//   past cycle:    { bred, boar, tries, litter: [total, alive, still, mumm] }
//   current cycle: { bred, boar, now: 'gestation' | 'awaiting-check' | 'second-due' }
// A sow with no `now` cycle is Open (her last litter weaned).
const SOWS = [
  // Open — weaned 5 days ago, ready to breed (bred on camera)
  { tagId: "Tisay", looks: "Pink with a white face", pen: "1", breed: "Large White",
    cycles: [{ bred: 294, boar: 0, litter: [11, 10, 1, 0] }, { bred: 147, boar: 1, litter: [12, 11, 1, 0] }] },
  // Day 20 — her 1st heat check (Day 18–24) is due
  { tagId: "Rosa", looks: "White with a brown patch on her back", pen: "2", breed: "Duroc",
    cycles: [{ bred: 314, boar: 1, litter: [12, 11, 0, 1] }, { bred: 167, boar: 0, litter: [11, 11, 0, 0] }, { bred: 20, boar: 1, now: "awaiting-check" }] },
  // Day 40 — no heat at the 1st check; her 2nd check (Day 38–45) is due, then confirm
  { tagId: "Bella", looks: "Black spot on left ear", pen: "3", breed: "Landrace",
    cycles: [{ bred: 334, boar: 0, litter: [12, 11, 1, 0] }, { bred: 187, boar: 1, litter: [13, 12, 1, 0] }, { bred: 40, boar: 0, now: "second-due" }] },
  // Day 60 — a normal pregnancy (one earlier try didn't take)
  { tagId: "Maya", looks: "Big and all white, notch on right ear", pen: "4", breed: "Large White",
    cycles: [{ bred: 376, boar: 0, tries: 1, litter: [12, 11, 1, 0] }, { bred: 207, boar: 1, litter: [12, 12, 0, 0] }, { bred: 60, boar: 0, now: "gestation" }] },
  // Day 88 — inside "4 weeks before farrowing": a vaccine can be planned and done today
  { tagId: "Luna", looks: "Short tail, black ears", pen: "5", breed: "Duroc",
    cycles: [{ bred: 382, boar: 1, litter: [11, 10, 1, 0] }, { bred: 235, boar: 0, litter: [12, 11, 0, 1] }, { bred: 88, boar: 1, now: "gestation" }] },
  // Day 114 — due today; pen cleaned, moved to the farrowing pen, all before-farrowing care done
  { tagId: "Detdet", looks: "Brown with a spotted belly", pen: "Farrowing 1", breed: "Landrace",
    cycles: [{ bred: 408, boar: 0, litter: [13, 12, 0, 1] }, { bred: 261, boar: 1, litter: [12, 11, 1, 0] }, { bred: 114, boar: 0, now: "gestation" }] },
];

const HEAT = { method: "back-pressure" };

async function buildSow(call, sowDef, boarIds) {
  const { sow } = await call("POST", "/api/sows", {
    tagId: sowDef.tagId, idType: "name", looks: sowDef.looks, pen: sowDef.pen,
    breed: sowDef.breed, weight: "", notes: "",
  });
  let current = null;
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
    if (c.now) current = { breedingId: breeding.id, bred: attemptDate, dayNow, now: c.now };

    if (c.now === "awaiting-check") continue;
    await call("POST", `/api/breedings/${breeding.id}/pregnancy-checks`, { ...HEAT, result: "no-heat", checkDate: plus(attemptDate, 20) });
    if (c.now === "second-due") continue;
    if (dayNow >= 39) {
      await call("POST", `/api/breedings/${breeding.id}/pregnancy-checks`, { ...HEAT, result: "no-heat", checkDate: plus(attemptDate, 39) });
    }
    await call("POST", `/api/breedings/${breeding.id}/confirm`);
    if (c.now === "gestation") continue;
    // Past cycle: farrowed on Day 114, weaned 28 days later.
    const farrowDate = plus(attemptDate, 114);
    const [totalBorn, bornAlive, stillborn, mummified] = c.litter;
    await call("POST", `/api/breedings/${breeding.id}/farrow`, {
      farrowingDate: farrowDate, totalBorn, bornAlive, stillborn, mummified, notes: "",
    });
    await call("POST", `/api/breedings/${breeding.id}/wean`, { weanedOn: plus(farrowDate, 28), reason: "weaned" });
  }
  return { sow, current };
}

async function main() {
  console.log(`Today (Manila): ${TODAY}`);
  console.log("Removing the old defense farm and accounts (only those)…");
  await removeOld();

  console.log("Starting a quiet local server…");
  const server = await startServer();
  try {
    console.log("Owner and farm…");
    const owner = await makeAccount(OWNER_EMAIL, PASSWORD, OWNER_NAME, "Owner", { farmName: FARM_NAME });
    await owner.call("GET", "/api/farms"); // makes the farm
    await owner.call("PATCH", "/api/users/me", { phone: "0917 555 0202" });

    console.log("Caretaker: invited and joined…");
    const { caretaker: invite } = await owner.call("POST", "/api/caretakers", { email: CARETAKER_EMAIL });
    const caretaker = await makeAccount(CARETAKER_EMAIL, PASSWORD, CARETAKER_NAME, "Caretaker");
    await caretaker.call("GET", "/api/caretakers/me");
    await caretaker.call("POST", `/api/caretakers/me/${invite.id}/accept`);
    await owner.call("PATCH", `/api/caretakers/${invite.id}/care-permission`, { canManageCare: true });
    await owner.call("PATCH", `/api/caretakers/${invite.id}/pregnancy-permission`, { canDecidePregnancy: true });

    console.log("Boars…");
    const boarIds = [];
    for (const b of BOARS) {
      const { boar } = await owner.call("POST", "/api/boars", { ...b, weight: "", notes: "", registrationDate: ago(800) });
      boarIds.push(boar.id);
    }

    console.log("Sows and their history…");
    const built = [];
    for (const s of SOWS) {
      built.push({ def: s, ...(await buildSow(owner.call, s, boarIds)) });
      process.stdout.write(`  ${s.tagId} ✓\n`);
    }

    console.log("Health checks (all healthy)…");
    const NORMAL = { appetite: "normal", activityLevel: "normal", movement: "normal", bodyCondition: "good", behavior: "normal", bodySigns: [], pregnancySigns: [], udderSigns: [] };
    for (const { sow, current } of built) {
      // Earlier checks in her current stage (gestation days), then yesterday's.
      let earlier = [];
      if (current?.now === "gestation") earlier = [current.dayNow - 50, current.dayNow - 20].filter((d) => d >= 25);
      else if (current) earlier = [current.dayNow - 10].filter((d) => d >= 5);
      const checks = [...earlier.map((d) => ({ date: plus(current.bred, d), gDay: d })),
        { date: ago(1), gDay: current ? current.dayNow - 1 : 0 }];
      for (const ch of checks) {
        const { assessment } = await owner.call("POST", "/api/health-assessments", { formVersion: 2, sowId: sow.id, ...NORMAL });
        await pool.query(`UPDATE health_assessments SET assessment_date = $1, gestation_day = $2 WHERE id = $3`, [ch.date, ch.gDay, assessment.id]);
      }
    }

    const { rows: farm } = await pool.query(`SELECT id FROM farms WHERE owner_id = $1`, [owner.uid]);
    const farmId = farm[0].id;

    console.log("Tidying history: past care done, Detdet's before-farrowing care done…");
    // Care planned for days already past was done on its day.
    await pool.query(
      `UPDATE vaccination_records SET completed = true, completed_date = scheduled_date, completed_by = $2, completed_by_uid = $3
       WHERE farm_id = $1 AND NOT completed AND scheduled_date IS NOT NULL AND scheduled_date < $4`,
      [farmId, OWNER_NAME, owner.uid, TODAY]
    );
    // A pregnancy confirmed (here, today) after her pen windows passed gets no
    // automatic Pen cleaning / Farrowing pen — on a real farm they were done
    // 10 and 7 days before farrowing, so add them as done on those days.
    for (const [name, key, before] of [["Clean Farrowing Pen", "10d-bf", 10], ["Transfer to Farrowing Pen", "7d-bf", 7]]) {
      await pool.query(
        `INSERT INTO vaccination_records (farm_id, owner_id, sow_id, breeding_id, type, name, category, notes, timing_key,
           scheduled_date, completed, completed_date, completed_by, completed_by_uid, is_ad_hoc)
         SELECT b.farm_id, b.owner_id, b.sow_id, b.id, 'sow', $2, 'practice', '', $3,
           b.expected_farrowing_date::date - $4::int, true, b.expected_farrowing_date::date - $4::int, $5, b.owner_id, false
         FROM breedings b
         WHERE b.farm_id = $1 AND NOT b.completed AND b.farrowing_date IS NULL AND b.pregnancy_status = 'confirmed'
           AND b.expected_farrowing_date::date - $4::int < $6::date
           AND NOT EXISTS (SELECT 1 FROM vaccination_records v WHERE v.breeding_id = b.id AND v.timing_key = $3 AND v.name = $2)`,
        [farmId, name, key, before, OWNER_NAME, TODAY]
      );
    }
    // Detdet (due today): anything before farrowing planned for today is done too.
    const detdet = built.find((b) => b.def.tagId === "Detdet");
    await pool.query(
      `UPDATE vaccination_records SET completed = true, completed_date = scheduled_date, completed_by = $2, completed_by_uid = $3
       WHERE breeding_id = $1 AND NOT completed AND scheduled_date IS NOT NULL AND scheduled_date <= $4`,
      [detdet.current.breedingId, OWNER_NAME, owner.uid, TODAY]
    );

    console.log("Tasks for Pedro…");
    const rosa = built.find((b) => b.def.tagId === "Rosa");
    const maya = built.find((b) => b.def.tagId === "Maya");
    await owner.call("POST", "/api/tasks", {
      title: "Heat check Rosa", category: "heat-check", action: "heat_check",
      sowId: rosa.sow.id, assignedTo: invite.id, dueDate: TODAY, dueTime: "08:00",
    });
    await owner.call("POST", "/api/tasks", {
      title: "Health check Maya", category: "health-monitoring", action: "health_assessment",
      sowId: maya.sow.id, assignedTo: invite.id, dueDate: TODAY, dueTime: "09:00",
    });

    await pool.query(`UPDATE sows SET created_at = $2::date - 800 WHERE farm_id = $1`, [farmId, TODAY]);
    await pool.query(`UPDATE caretakers SET invited_at = $2::date - 60, joined_at = $2::date - 59 WHERE id = $1`, [invite.id, TODAY]);
    await pool.query(`DELETE FROM notifications WHERE farm_id = $1 OR recipient_uid = ANY($2)`, [farmId, [owner.uid, caretaker.uid]]);

    console.log("\nDone. Dela Cruz Farm is ready.\n");
    console.log(`  Owner      ${OWNER_NAME}  ${OWNER_EMAIL}`);
    console.log(`  Caretaker  ${CARETAKER_NAME}  ${CARETAKER_EMAIL} (joined)`);
    console.log(`  Password   ${PASSWORD}  (both)`);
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
