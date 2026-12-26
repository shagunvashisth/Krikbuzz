// Ek baar chalao: node setup-final.js
import fs from "fs";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";

const edit = (file, find, replace, done) => {
  const s = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (s.includes(done)) return console.log(file, "pehle se theek");
  if (!s.includes(find)) return console.log(file, "BADLA NAHI, mujhe batao");
  fs.writeFileSync(file, s.replace(find, () => replace));
  console.log(file, "update ho gayi");
};

edit("simulator.js", "  setInterval(() => {", "  setInterval(() => {\n    if (isIdle()) return;", "isIdle()");
edit("simulator.js", 'import { pool,', 'import { isIdle } from "./idle.js";\nimport { pool,', './idle.js');
// routes se pehle activity track karni hai
edit("server.js", "const server = http.createServer(app);\n", "", "trackActivity(app");
edit("server.js", "const app = express();", "const app = express();\nconst server = http.createServer(app);\ntrackActivity(app, server);", "trackActivity(app");
edit("server.js", 'import { initDb }', 'import { trackActivity } from "./idle.js";\nimport { initDb }', './idle.js');
edit("package.json", '"test": "node --test"', '"test": "node --test scoring.test.js"', "scoring.test.js");

for (const [email, password, name, role] of [
  ["fan@krikbuzz.test", "fanpass123", "Demo Fan", "fan"],
  ["admin@krikbuzz.test", "adminpass123", "Demo Admin", "admin"],
]) {
  await pool.query(
    `INSERT INTO users (email, password_hash, name, role) VALUES ($1,$2,$3,$4)
     ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = $4`,
    [email, await bcrypt.hash(password, 10), name, role]
  );
  console.log("demo login ready:", email);
}
await pool.end();
