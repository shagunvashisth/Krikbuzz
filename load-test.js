import WebSocket from "ws";

const base = process.argv[2] || "ws://localhost:3000";
const N = Number(process.argv[3] || 50);
const SECONDS = Number(process.argv[4] || 30);

const httpBase = base.replace(/^ws/, "http");
const { latestSeq } = await (await fetch(`${httpBase}/api/matches/demo`)).json();
console.log(`Connecting ${N} clients from seq ${latestSeq} ...`);

const arrivals = new Map(); // seq -> har client ke pahunchne ka time
const lastSeqOf = [];
let outOfOrder = 0;
let opened = 0;

for (let i = 0; i < N; i++) {
  lastSeqOf[i] = latestSeq;
  const ws = new WebSocket(`${base}/ws?matchId=demo&since=${latestSeq}`);
  ws.on("open", () => opened++);
  ws.on("message", (data) => {
    const m = JSON.parse(data.toString());
    if (m.type !== "ball") return;
    if (m.seq !== lastSeqOf[i] + 1) outOfOrder++;
    lastSeqOf[i] = m.seq;
    if (!arrivals.has(m.seq)) arrivals.set(m.seq, []);
    arrivals.get(m.seq).push(Date.now());
  });
  ws.on("error", () => {});
}

await new Promise((r) => setTimeout(r, SECONDS * 1000));

let worst = 0;
let incomplete = 0;
for (const times of arrivals.values()) {
  if (times.length < N) incomplete++;
  worst = Math.max(worst, Math.max(...times) - Math.min(...times));
}
console.log(`opened: ${opened}/${N}`);
console.log(`balls seen: ${arrivals.size}`);
console.log(`balls not received by all clients: ${incomplete}`);
console.log(`gaps or out-of-order: ${outOfOrder}`);
console.log(`worst gap between first and last client: ${worst} ms`);
process.exit(0);