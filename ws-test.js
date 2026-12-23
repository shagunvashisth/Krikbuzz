import WebSocket from "ws";

const base = process.argv[2] || "ws://localhost:3000";
const since = process.argv[3] || "0";
const ws = new WebSocket(`${base}/ws?matchId=demo&since=${since}`);

let count = 0;
ws.on("open", () => console.log("connected, since =", since));
ws.on("message", (data) => {
  const m = JSON.parse(data.toString());
  if (m.type !== "ball") return;
  count++;
  console.log(`seq ${m.seq}   ${m.score.runs}/${m.score.wickets} (${m.score.overs})`);
});
ws.on("close", () => console.log("closed, balls received:", count));
ws.on("error", (e) => console.log("error:", e.message));