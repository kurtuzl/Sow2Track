const express = require("express");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    message: "Sow2Track backend is running! "
  });
});

app.listen(PORT, () => {
  console.log(`Sow2Track backend running on port ${PORT}`);
});