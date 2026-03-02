const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({ origin: ["http://localhost:5173", "http://127.0.0.1:5173"] }));
app.use(express.json());

// MongoDB connection (graceful — app works without it)
const MONGO_URI = process.env.MONGO_URI;
if (MONGO_URI) {
  mongoose.connect(MONGO_URI)
    .then(() => console.log("✅ MongoDB connected — weather caching enabled"))
    .catch(err => console.error("⚠️ MongoDB connection failed (caching disabled):", err.message));
} else {
  console.log("ℹ️ No MONGO_URI set — weather caching disabled. Add MONGO_URI to .env to enable.");
}

// Routes
app.use("/api", require("./routes/weather"));
app.use("/api/auth", require("./routes/auth"));

// Health check
app.get("/", (req, res) => res.json({ status: "Pranvaayu server running", port: PORT, dbConnected: mongoose.connection.readyState === 1 }));

if (process.env.NODE_ENV !== "production") {
  app.listen(PORT, () => {
    console.log(`🚀 Pranvaayu server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
