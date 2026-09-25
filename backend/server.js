const express = require("express");
const cors = require("cors");
const { db } = require("./src/config/firebase");
const userRoutes = require("./src/routes/userRoutes");
const authRoutes = require("./src/routes/authRoutes");
const farmRoutes = require("./src/routes/farmRoutes");
const sowRoutes = require("./src/routes/sowRoutes");
const boarRoutes = require("./src/routes/boarRoutes");
const breedingRoutes = require("./src/routes/breedingRoutes");
const taskRoutes = require("./src/routes/taskRoutes");
const healthAssessmentRoutes = require("./src/routes/healthAssessmentRoutes");
const notificationRoutes = require("./src/routes/notificationRoutes");
const caretakerRoutes = require("./src/routes/caretakerRoutes");
const { startNotificationScheduler } = require("./src/jobs/notificationScheduler");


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

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/farms", farmRoutes);
app.use("/api/sows", sowRoutes);
app.use("/api/boars", boarRoutes);
app.use("/api/breedings", breedingRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/health-assessments", healthAssessmentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/caretakers", caretakerRoutes);

app.get("/", (req, res) => {
  res.json({
    message: "Sow2Track backend is running!"
  });
});

app.get("/test-firebase", async (req, res) => {
  try {
    await db.collection("test").limit(1).get();

    res.json({
      success: true,
      message: "Firebase connection is working!"
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Firebase connection failed"
    });
  }
});

app.listen(PORT, () => {
  console.log(`Sow2Track backend running on port ${PORT}`);
});

// Proactive Task Reminder generation (Phase 4G) — see
// src/jobs/notificationScheduler.js for why this exists and why it's a plain
// in-process timer rather than new infrastructure.
startNotificationScheduler();
