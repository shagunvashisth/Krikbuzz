import "dotenv/config";
import { pool } from "./db.js";

const email = process.argv[2];
if (!email) {
  console.log("Use: node make-admin.js email@example.com");
  process.exit(1);
}
const r = await pool.query(
  "UPDATE users SET role = 'admin' WHERE email = $1 RETURNING email",
  [email.toLowerCase()]
);
console.log(r.rowCount ? "Admin ban gaya: " + email : "User nahi mila");
await pool.end();