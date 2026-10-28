// Demo farm for the screen recording: an Owner and "Demo Farm" with six named
// sows, each waiting at the stage her step in the video needs — built through
// the app's own API (so every rule and automatic plan is the real one), with
// dates counted back from the day it runs. Re-run it any time (e.g. the day
// before recording): it first removes ONLY the demo farm and the two demo
// accounts, then rebuilds. The Caretaker is NOT made here: they sign up and
// join during the video. Tasks are left empty on purpose (to demonstrate them).
//
//   cd backend
//   node --env-file=.env scripts/seed-demo.js
//
// Password: DEMO_OWNER_PASSWORD, else a new one is made and printed once.

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");

const OWNER_EMAIL = "owner@sow2track.demo";
const CARETAKER_EMAIL = "caretaker@sow2track.demo";
const OWNER_NAME = "Owner";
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
// Bruno is registered during the video.
const BOARS = [
  { boarNumber: "Toro", breed: "Large White" },
];

// Each sow: how she's identified, and her cycles oldest first. A cycle:
//   { bred, boar, tries: [...extra failed tries before it took], litter: [total, alive, still, mumm], farrowDay, weanAfter }
//   or the current one: { bred, boar, now: 'gestation' | 'awaiting-early' | 'awaiting-check' | 'second-due' | 'awaiting-decide'
//                          | 'not-pregnant' | 'lost' | 'nursing' }
// One sow per step of the video (Angel is registered during the video).
const SOWS = [
  // Weaned 5 days ago, back in heat — bred on camera
  { tagId: "Bella", idType: "name", looks: "Black spot on left ear", pen: "1", breed: "Landrace",
    cycles: [{ bred: 400, boar: 0, litter: [12, 11, 1, 0] }, { bred: 147, boar: 0, litter: [13, 12, 1, 0] }] },
  // Day 20 — her 1st heat check (Day 18–24) is due
  { tagId: "Rosa", idType: "name", looks: "White with a brown patch on her back", pen: "2", breed: "Duroc",
    cycles: [{ bred: 330, boar: 0, litter: [12, 11, 0, 1] }, { bred: 20, boar: 0, now: "awaiting-check" }] },
  // Day 40 — no heat at the 1st check, her 2nd (Day 38–45) is due, then confirmed
  { tagId: "Luna", idType: "name", looks: "Short tail, black ears", pen: "3", breed: "Duroc",
    cycles: [{ bred: 290, boar: 0, litter: [11, 10, 1, 0] }, { bred: 40, boar: 0, now: "second-due" }] },
  // Day 88, inside "4 weeks before farrowing" — her vaccine can be planned and done today
  { tagId: "Maya", idType: "name", looks: "Big and all white, notch on right ear", pen: "4", breed: "Large White",
    cycles: [{ bred: 300, boar: 0, litter: [12, 11, 1, 0] }, { bred: 88, boar: 0, now: "gestation" }] },
  // At her due date — farrowed on camera
  { tagId: "Detdet", idType: "name", looks: "Brown with a spotted belly", pen: "5", breed: "Landrace",
    cycles: [{ bred: 350, boar: 0, litter: [13, 12, 0, 1] }, { bred: 114, boar: 0, now: "gestation" }] },
  // Farrowed 30 days ago — her planned weaning day; weaned on camera
  { tagId: "Tisay", idType: "name", looks: "Pink with a white face", pen: "6", breed: "Large White",
    cycles: [{ bred: 420, boar: 0, litter: [11, 10, 1, 0] }, { bred: 144, boar: 0, now: "nursing", litter: [12, 11, 1, 0] }] },
];

const HEAT = { method: "back-pressure" };

async function buildSow(call, sowDef, boarIds, healthLog) {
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
    if (c.now === "second-due") continue; // Day 38–45: her 2nd heat check is due now.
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

    console.log("Boars…");
    const boarIds = [];
    for (const b of BOARS) {
      const { boar } = await owner.call("POST", "/api/boars", { ...b, weight: "", notes: "", registrationDate: ago(600) });
      boarIds.push(boar.id);
    }

    console.log("Sows and their history…");
    const healthLog = [];
    for (const s of SOWS) {
      await buildSow(owner.call, s, boarIds, healthLog);
      process.stdout.write(`  ${s.tagId} ✓\n`);
    }

    console.log("Health checks on the current pregnancies and litters…");
    const NORMAL = { appetite: "normal", activityLevel: "normal", movement: "normal", bodyCondition: "good", bodySigns: [], pregnancySigns: [], udderSigns: [], behavior: "normal" };
    for (const h of healthLog) {
      // Two earlier normal checks (dated back), then the latest.
      const dates = h.nursing ? [] : [Math.max(25, h.dayNow - 60), Math.max(35, h.dayNow - 20)].filter((d) => d < h.dayNow);
      for (const d of dates) {
        const { assessment } = await owner.call("POST", "/api/health-assessments", { formVersion: 2, sowId: h.sowId, ...NORMAL });
        await pool.query(`UPDATE health_assessments SET assessment_date = $1, gestation_day = $2 WHERE id = $3`, [plus(h.bred, d), d, assessment.id]);
      }
      const { assessment } = await owner.call("POST", "/api/health-assessments", { formVersion: 2, sowId: h.sowId, ...NORMAL });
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
    await pool.query(`UPDATE sows SET created_at = $2::date - 600 WHERE farm_id = $1`, [farmId, TODAY]);
    await pool.query(`DELETE FROM notifications WHERE farm_id = $1`, [farmId]);
    const { rows: tasks } = await pool.query(`SELECT count(*)::int AS n FROM tasks WHERE farm_id = $1`, [farmId]);

    console.log("\nDone. Demo Farm is ready.\n");
    console.log(`  Owner      ${OWNER_EMAIL}`);
    console.log(`             password: ${ownerPw}`);
    console.log(`  Caretaker  ${CARETAKER_EMAIL} — signs up during the video`);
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
