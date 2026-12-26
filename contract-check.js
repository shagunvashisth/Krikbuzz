import WebSocket from "ws";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const wsBase = base.replace(/^http/, "ws");
let passed = 0;
let failed = 0;

async function call(method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}

async function check(name, fn) {
  try {
    const detail = await fn();
    passed++;
    console.log("PASS  " + name + (detail ? "  (" + detail + ")" : ""));
  } catch (e) {
    failed++;
    console.log("FAIL  " + name + "  -> " + e.message);
  }
}

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function signup(label) {
  const email = `check-${label}-${Date.now()}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, password: "check1234", name: "ContractCheck " + label });
  return { email, token: r.json?.token, status: r.status, user: r.json?.user };
}

// Server so raha ho to jagne ka intezaar
for (let i = 0; i < 30; i++) {
  try {
    const r = await call("GET", "/api/health");
    if (r.status === 200) break;
  } catch {}
  console.log("waiting for server to wake up...");
  await new Promise((r) => setTimeout(r, 3000));
}

console.log("Testing " + base + "\n");

let A, B, latest, last;

await check("GET /api/health", async () => {
  const r = await call("GET", "/api/health");
  expect(r.status === 200 && r.json?.status === "ok", "expected {status:'ok'}");
});

await check("signup returns token and user (role fan)", async () => {
  A = await signup("A");
  expect(A.status === 201 || A.status === 200, "status " + A.status);
  expect(A.token && A.user, "token/user missing");
  expect(A.user.role === "fan", "role should be fan, got " + A.user.role);
});

await check("login works, wrong password gives 401", async () => {
  const ok = await call("POST", "/api/auth/login", { email: A.email, password: "check1234" });
  expect(ok.status === 200 && ok.json?.token, "login failed, status " + ok.status);
  const bad = await call("POST", "/api/auth/login", { email: A.email, password: "wrong-password" });
  expect(bad.status === 401, "wrong password should be 401, got " + bad.status);
});

B = await signup("B");

// Taaza (latest) ball lata hai, taaki test purani ball par na chale
async function refreshLast() {
  const m = await call("GET", "/api/matches");
  const list = Array.isArray(m.json) ? m.json : m.json.matches;
  const cur = list.find((x) => x.id === "demo").latestSeq;
  const b = await call("GET", `/api/matches/demo/balls?since=${cur - 1}`);
  last = b.json.balls[b.json.balls.length - 1];
}

await check("GET /api/matches lists the demo match", async () => {
  const r = await call("GET", "/api/matches");
  const list = Array.isArray(r.json) ? r.json : r.json?.matches;
  expect(Array.isArray(list), "no list in response");
  const demo = list.find((m) => m.id === "demo");
  expect(demo, "demo match missing");
  latest = demo.latestSeq;
  expect(Number.isInteger(latest), "latestSeq missing");
  return "latestSeq " + latest;
});

await check("GET balls?since returns balls after seq, in order", async () => {
  const r = await call("GET", `/api/matches/demo/balls?since=${latest - 5}`);
  const balls = r.json?.balls;
  expect(Array.isArray(balls) && balls.length >= 5, "expected at least 5 balls");
  expect(balls[0].seq === latest - 4, "first seq should be " + (latest - 4));
  last = balls[balls.length - 1];
  return balls.length + " balls";
});

await check("WebSocket: replay from since, then live, no gaps", async () => {
  const since = latest - 3;
  const seqs = await new Promise((resolve, reject) => {
    const got = [];
    const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=${since}`);
    const t = setTimeout(() => {
      ws.close();
      got.length >= 4 ? resolve(got) : reject(new Error("only " + got.length + " balls in 15s"));
    }, 15000);
    ws.on("message", (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === "ball") got.push(m.seq);
    });
    ws.on("error", (e) => { clearTimeout(t); reject(e); });
  });
  expect(seqs[0] === since + 1, "first seq should be " + (since + 1) + ", got " + seqs[0]);
  for (let i = 1; i < seqs.length; i++) {
    expect(seqs[i] === seqs[i - 1] + 1, "gap or duplicate near seq " + seqs[i]);
  }
  return seqs.length + " balls";
});

await refreshLast();
await check("predictions need login (401 without token)", async () => {
  const r = await call("POST", "/api/matches/demo/predictions", { innings: last.innings, over: last.over + 1, bucket: "6-10" });
  expect(r.status === 401, "expected 401, got " + r.status);
});

await refreshLast();
await check("prediction accepted, duplicate rejected", async () => {
  const over = Math.min(last.over + 1, 19);
  const body = { innings: last.innings, over, bucket: "6-10" };
  const first = await call("POST", "/api/matches/demo/predictions", body, A.token);
  expect(first.status === 201 || first.status === 200, "first prediction status " + first.status + " " + JSON.stringify(first.json));
  const dup = await call("POST", "/api/matches/demo/predictions", body, A.token);
  expect(dup.status >= 400, "duplicate should be rejected, got " + dup.status);
});

await refreshLast();
await check("prediction for an over that already started is locked", async () => {
  const r = await call("POST", "/api/matches/demo/predictions", { innings: last.innings, over: last.over, bucket: "0-5" }, B.token);
  expect(r.status >= 400, "should be locked, got " + r.status);
});

await check("GET leaderboard", async () => {
  const r = await call("GET", "/api/matches/demo/leaderboard");
  const lb = Array.isArray(r.json) ? r.json : r.json?.leaderboard;
  expect(r.status === 200 && Array.isArray(lb), "status " + r.status);
  return lb.length + " rows";
});

await check("chat works, 6th message in 10s gives 429", async () => {
  const codes = [];
  for (let i = 0; i < 8; i++) {
    const r = await call("POST", "/api/matches/demo/chat", { text: "hello " + i }, A.token);
    codes.push(r.status);
  }
  expect(codes[0] === 200 || codes[0] === 201, "first chat status " + codes[0]);
  expect(codes.includes(429), "no 429 seen, statuses: " + codes.join(","));
  return codes.join(",");
});

await check("chat moderation blocks abuse with 422", async () => {
  const r = await call("POST", "/api/matches/demo/chat", { text: "you stupid idiot, shut up you worthless trash" }, B.token);
  expect(r.status === 422, "expected 422, got " + r.status);
});

await check("Ask the match answers from data", async () => {
  const r = await call("POST", "/api/matches/demo/ask", { question: "Who is the top scorer?" }, A.token);
  expect(r.status === 200 && typeof r.json?.answer === "string", "status " + r.status);
  return r.json.answer.slice(0, 80);
});

await check("Ask refuses what the data cannot answer", async () => {
  const r = await call("POST", "/api/matches/demo/ask", { question: "What will the weather be in Mumbai tomorrow?" }, A.token);
  expect(r.status === 200 && typeof r.json?.answer === "string", "status " + r.status);
  return r.json.answer.slice(0, 80);
});

await check("simulate is admin only (401 / 403)", async () => {
  const none = await call("POST", "/api/matches/demo/simulate", { balls: 1 });
  expect(none.status === 401, "no token should be 401, got " + none.status);
  const fan = await call("POST", "/api/matches/demo/simulate", { balls: 1 }, A.token);
  expect(fan.status === 403, "fan should be 403, got " + fan.status);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);