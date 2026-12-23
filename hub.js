import { WebSocketServer } from "ws";
import { pool, getBallsSince } from "./db.js";

const rooms = new Map(); // matchId -> us match ke sab connected fans

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

// Har naya ball (ya message) match ke sab fans ko bhejo
export function broadcast(matchId, msg) {
  const room = rooms.get(matchId);
  if (!room) return;
  const text = JSON.stringify(msg); // ek hi baar stringify, sabko wahi bhejo
  for (const ws of room) {
    if (!ws.ready) ws.pending.push(msg); // abhi replay chal raha hai, live ko rok lo
    else if (ws.readyState === ws.OPEN) ws.send(text);
  }
}

export function attachHub(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", async (ws, req) => {
    const url = new URL(req.url, "http://localhost");
    const matchId = url.searchParams.get("matchId");
    const sinceRaw = url.searchParams.get("since");
    const since = sinceRaw === null ? 0 : Number(sinceRaw);

    if (!matchId || !Number.isInteger(since) || since < 0) {
      ws.close(1008, "matchId and a valid since are required");
      return;
    }
    const m = await pool.query("SELECT 1 FROM matches WHERE id = $1", [matchId]);
    if (!m.rows[0]) {
      ws.close(1008, "match not found");
      return;
    }

    // 1) Pehle room mein register karo, taaki koi live ball na chhute
    ws.ready = false;
    ws.pending = [];
    ws.isAlive = true;
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(ws);
    ws.on("close", () => rooms.get(matchId)?.delete(ws));
    ws.on("error", () => {});
    ws.on("pong", () => { ws.isAlive = true; });

    try {
      // 2) Chhoote hue balls, order mein
      let cursor = since;
      for (;;) {
        const balls = await getBallsSince(matchId, cursor, 500);
        for (const b of balls) {
          send(ws, b);
          cursor = b.seq;
        }
        if (balls.length < 500) break;
      }
      // 3) Replay ke dauran jo live balls aayi, unhe bhejo (duplicate hata kar)
      for (const msg of ws.pending) {
        if (msg.type === "ball") {
          if (msg.seq <= cursor) continue;
          cursor = msg.seq;
        }
        send(ws, msg);
      }
      ws.pending = [];
      // 4) Ab live
      ws.ready = true;
    } catch (e) {
      console.error("replay failed:", e.message);
      ws.close(1011, "replay failed");
    }
  });

  // Mare hue connections hata do
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
}