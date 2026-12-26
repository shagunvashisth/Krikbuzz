import "dotenv/config";
import http from "http";
import express from "express";
import { trackActivity } from "./idle.js";
import { initDb } from "./db.js";
import authRoutes from "./auth.js";
import matchRoutes from "./matches.js";
import chatRoutes from "./chat.js";
import predictionRoutes from "./predictions.js";
import askRoutes from "./ask.js";
import { publishBall, watchFans } from "./commentary.js";
import { startSimulator } from "./simulator.js";
import { attachHub } from "./hub.js";

const app = express();
const server = http.createServer(app);
trackActivity(app, server);
app.use(express.json());
app.use(express.static("public"));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", askRoutes);

attachHub(server);
watchFans(server);

const PORT = process.env.PORT || 3000;

initDb()
  .then(() => startSimulator({ onBall: publishBall }))
  .then(() => server.listen(PORT, () => console.log("Server running on " + PORT)))
  .catch((err) => {
    console.error("Startup failed:", err.message);
    process.exit(1);
  });
