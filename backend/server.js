// Loads backend/.env into process.env for local development, resolved by
// __dirname (not process.cwd()) so it works the same whether this is
// launched via `cd backend && npm run dev`, `node server.js` from the repo
// root, or anything else. Only loads when the file exists — production has
// no .env (it's gitignored and never deployed) and gets DATABASE_URL etc.
// injected directly by its hosting platform, so this is a no-op there.
const fs = require("node:fs");
const path = require("node:path");
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) process.loadEnvFile(envPath);

const express = require("express");
const cors = require("cors");
// Side-effect-only: initializes the Firebase Admin default app (the one
// remaining reason this module is still required here — nothing in this
// file uses its `db`/`auth` exports directly anymore). Must run before
// authRoutes is required below: authController.js calls getAuth() at module
// load time, which throws if no default app has been initialized yet.
require("./src/config/firebase");
const userRoutes = require("./src/routes/userRoutes");
const authRoutes = require("./src/routes/authRoutes");
const farmRoutes = require("./src/routes/farmRoutes");
const sowRoutes = require("./src/routes/sowRoutes");
const boarRoutes = require("./src/routes/boarRoutes");
const breedingRoutes = require("./src/routes/breedingRoutes");
const taskRoutes = require("./src/routes/taskRoutes");
const healthAssessmentRoutes = require("./src/routes/healthAssessmentRoutes");
const vaccinationRecordRoutes = require("./src/routes/vaccinationRecordRoutes");
const notificationRoutes = require("./src/routes/notificationRoutes");
const caretakerRoutes = require("./src/routes/caretakerRoutes");
const adminRoutes = require("./src/routes/adminRoutes");
const helpRequestRoutes = require("./src/routes/helpRequestRoutes");
const { startNotificationScheduler } = require("./src/jobs/notificationScheduler");
const { pushAfterResponse } = require("./src/utils/pushSender");


const app = express();
const PORT = process.env.PORT || 5000;

// Browsers block cross-origin XHR/fetch without CORS headers. The web client runs
// on a Vite dev server whose port can drift (5173 → 5174 …); override the list in
// production via the CORS_ORIGINS env var (comma-separated).
const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  "http://localhost:5173,http://localhost:5174,http://localhost:5175"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Keep-awake ping (an outside pinger calls it every 10 minutes, 5 AM–10 PM):
// on Render's free plan the server sleeps when idle, and a sleeping server
// sends no timed reminders. No database call, so it never wakes Neon.
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());
// Push pop-ups for notifications a request just made (no polling).
app.use(pushAfterResponse);

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/farms", farmRoutes);
app.use("/api/sows", sowRoutes);
app.use("/api/boars", boarRoutes);
app.use("/api/breedings", breedingRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/health-assessments", healthAssessmentRoutes);
app.use("/api/vaccination-records", vaccinationRecordRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/caretakers", caretakerRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/help-requests", helpRequestRoutes);

app.get("/", (req, res) => {
  res.json({
    message: "Sow2Track backend is running!"
  });
});

app.listen(PORT, () => {
  console.log(`Sow2Track backend running on port ${PORT}`);
});

// Proactive Task Reminder generation (Phase 4G) — see
// src/jobs/notificationScheduler.js for why this exists and why it's a plain
// in-process timer rather than new infrastructure.
startNotificationScheduler();
