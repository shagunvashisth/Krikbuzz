import "dotenv/config";
import express from "express";
import { initDb } from "./db.js";
import authRoutes from "./auth.js";

const app = express();
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);

const PORT = process.env.PORT || 3000;

initDb()
  .then(() => app.listen(PORT, () => console.log("Server running on " + PORT)))
  .catch((err) => {
    console.error("DB init failed:", err.message);
    process.exit(1);
  });