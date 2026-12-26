import "dotenv/config";
import http from "http";
import express from "express";
import { initDb } from "./db.js";
import authRoutes from "./auth.js";
import matchRoutes from "./matches.js";
import chatRoutes from "./chat.js";
import { startSimulator } from "./simulator.js";
import { attachHub, broadcast } from "./hub.js";
import predictionRoutes from "./predictions.js";

const app = express();
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", predictionRoutes);

const server = http.createServer(app);
attachHub(server);

const PORT = process.env.PORT || 3000;

initDb()
  .then(() => startSimulator({ onBall: (ball) => broadcast(ball.matchId, ball) }))
  .then(() => server.listen(PORT, () => console.log("Server running on " + PORT)))
  .catch((err) => {
    console.error("Startup failed:", err.message);
    process.exit(1);
  });