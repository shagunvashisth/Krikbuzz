import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "./db.js";

const router = Router();

function makeToken(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.name }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
}

// SIGNUP: role body se kabhi nahi lete, hamesha 'fan' banta hai
router.post("/signup", async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!email || !password || !name) {
    return res.status(400).json({ error: "email, password and name are required" });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: "password must be at least 6 characters" });
  }
  try {
    const hash = await bcrypt.hash(String(password), 10);
    const r = await pool.query(
      "INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, email, name, role",
      [String(email).toLowerCase().trim(), hash, String(name).trim()]
    );
    const user = r.rows[0];
    res.status(201).json({ token: makeToken(user), user });
  } catch (e) {
    if (e.code === "23505") return res.status(409).json({ error: "email already registered" });
    console.error(e);
    res.status(500).json({ error: "server error" });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required" });
  }
  try {
    const r = await pool.query("SELECT * FROM users WHERE email = $1", [
      String(email).toLowerCase().trim(),
    ]);
    const row = r.rows[0];
    const ok = row && (await bcrypt.compare(String(password), row.password_hash));
    if (!ok) return res.status(401).json({ error: "invalid email or password" });
    const user = { id: row.id, email: row.email, name: row.name, role: row.role };
    res.json({ token: makeToken(user), user });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "server error" });
  }
});

export default router;

// Ye do guard baad mein routes par lagayenge (chat, predictions, simulate)
export function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "missing token" });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "invalid token" });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "admin only" });
  next();
}
