const express = require("express");
const { db } = require("./src/config/firebase");
const userRoutes = require("./src/routes/userRoutes");
const authRoutes = require("./src/routes/authRoutes");
const sowRoutes = require("./src/routes/sowRoutes");


const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/sows", sowRoutes);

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

app.use("/api/users", userRoutes);

app.listen(PORT, () => {
  console.log(`Sow2Track backend running on port ${PORT}`);
});

