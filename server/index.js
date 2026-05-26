import "dotenv/config";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import pool from "./db.js";

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || "school-hub-local-secret-key-2024";
if (!process.env.JWT_SECRET) {
  console.warn("WARNING: JWT_SECRET not set in environment. Using insecure default. Set JWT_SECRET in .env for production.");
}
const JWT_EXPIRES = 86400; // 24h

// Whitelist of allowed table names to prevent SQL injection via table parameter
const ALLOWED_TABLES = new Set([
  "profiles", "user_roles", "classes", "students", "subjects",
  "teacher_subjects", "grades", "absences", "lessons", "remarks",
  "schedule", "homework", "homework_submissions", "messages",
  "terms", "holidays", "curriculum_topics", "pending_students",
]);

function validateTable(table) {
  if (!ALLOWED_TABLES.has(table)) {
    throw new Error(`Table "${table}" is not allowed`);
  }
}

app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:8080",
  credentials: true,
  exposedHeaders: ["content-range", "x-total-count", "x-total-cache"],
}));
app.use(express.json({ limit: "10mb" }));

// ─── Helpers ─────────────────────────────────────

function signJWT(userId, email, role) {
  return jwt.sign({ sub: userId, email, role, aud: "authenticated", iat: Math.floor(Date.now() / 1000) }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

function verifyJWT(token) {
  try { return jwt.verify(token, JWT_SECRET); } catch { return null; }
}

async function getUserRoles(userId) {
  const { rows } = await pool.query("SELECT role FROM public.user_roles WHERE user_id = $1", [userId]);
  return rows.map(r => r.role);
}

function authMiddleware(requireAuth = true) {
  return (req, res, next) => {
    const auth = req.headers.authorization;
    if (auth?.startsWith("Bearer ")) {
      const payload = verifyJWT(auth.slice(7));
      if (payload) { req.user = payload; return next(); }
      if (requireAuth) return res.status(401).json({ message: "Invalid token" });
    } else if (requireAuth) {
      return res.status(401).json({ message: "No token" });
    }
    req.user = null;
    next();
  };
}

function makeUserResponse(user, email, roles) {
  const role = roles[0] || "authenticated";
  return {
    id: user.id, aud: "authenticated", role: "authenticated", email,
    email_confirmed_at: new Date().toISOString(), phone: "", confirmed_at: new Date().toISOString(),
    created_at: user.created_at || new Date().toISOString(), updated_at: user.updated_at || new Date().toISOString(),
    user_metadata: { first_name: user.first_name || "", last_name: user.last_name || "", role },
    app_metadata: { provider: "email", role, roles: [role] },
  };
}

// ─── SUPABASE AUTH ENDPOINTS ────────────────────

// POST /auth/v1/token?grant_type=password
app.post("/auth/v1/token", async (req, res) => {
  const grant_type = req.query.grant_type || "password";
  if (grant_type === "refresh_token") {
    try {
      if (!req.body || !req.body.refresh_token) {
        console.error("Refresh token missing in request body");
        return res.status(400).json({ message: "Refresh token missing" });
      }
      const payload = verifyJWT(req.body.refresh_token);
      if (!payload) return res.status(400).json({ message: "Invalid refresh token" });
      const roles = await getUserRoles(payload.sub);
      const role = roles[0] || "authenticated";
      const accessToken = signJWT(payload.sub, payload.email, role);
      const refreshToken = signJWT(payload.sub, payload.email, role);
      return res.json({
        access_token: accessToken, token_type: "bearer", expires_in: JWT_EXPIRES, refresh_token: refreshToken,
        expires_at: Math.floor(Date.now() / 1000) + JWT_EXPIRES,
        user: makeUserResponse({ id: payload.sub, first_name: "", last_name: "" }, payload.email, roles),
      });
    } catch (err) {
      console.error("Refresh token error:", err);
      return res.status(400).json({ message: "Invalid refresh token" });
    }
  }
  if (grant_type !== "password") return res.status(400).json({ message: "Unsupported grant_type" });

  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: "Email and password required" });

  try {
    const { rows: profiles } = await pool.query("SELECT id, email, first_name, last_name, avatar_url, created_at, updated_at FROM public.profiles WHERE email = $1", [email]);
    if (!profiles.length) return res.status(400).json({ message: "Invalid email or password" });

    const { rows: authRows } = await pool.query("SELECT encrypted_password FROM auth.users WHERE id = $1", [profiles[0].id]);
    if (!authRows.length) return res.status(400).json({ message: "Invalid email or password" });

    const valid = await bcrypt.compare(password, authRows[0].encrypted_password);
    if (!valid) return res.status(400).json({ message: "Invalid email or password" });

    const roles = await getUserRoles(profiles[0].id);
    const role = roles[0] || "authenticated";
    const accessToken = signJWT(profiles[0].id, email, role);
    const refreshToken = signJWT(profiles[0].id, email, role);

    res.json({
      access_token: accessToken,
      token_type: "bearer",
      expires_in: JWT_EXPIRES,
      expires_at: Math.floor(Date.now() / 1000) + JWT_EXPIRES,
      refresh_token: refreshToken,
      user: makeUserResponse(profiles[0], email, roles),
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ message: err.message });
  }
});

// POST /auth/v1/signup
app.post("/auth/v1/signup", async (req, res) => {
  const { email, password, data } = req.body;
  if (!email || !password) return res.status(400).json({ message: "Email and password required" });

  try {
    const { rows: existing } = await pool.query("SELECT id FROM public.profiles WHERE email = $1", [email]);
    if (existing.length) return res.status(409).json({ message: "User already registered" });

    const hashed = await bcrypt.hash(password, 10);
    const id = crypto.randomUUID();
    const first_name = data?.first_name || "";
    const last_name = data?.last_name || "";
    // Block public registration as admin – only existing admins can assign admin role
    const role = (data?.role || "student") === "admin" ? "student" : (data?.role || "student");

    await pool.query("INSERT INTO auth.users (id, email, encrypted_password, created_at, updated_at) VALUES ($1, $2, $3, now(), now())", [id, email, hashed]);
    await pool.query("INSERT INTO public.profiles (id, email, first_name, last_name, created_at, updated_at) VALUES ($1, $2, $3, $4, now(), now())", [id, email, first_name, last_name]);
    await pool.query("INSERT INTO public.user_roles (user_id, role) VALUES ($1, $2)", [id, role]);

    const accessToken = signJWT(id, email, role);
    const refreshToken = signJWT(id, email, role);
    res.json({
      access_token: accessToken,
      token_type: "bearer",
      expires_in: JWT_EXPIRES,
      expires_at: Math.floor(Date.now() / 1000) + JWT_EXPIRES,
      refresh_token: refreshToken,
      user: makeUserResponse({ id, first_name, last_name, created_at: new Date(), updated_at: new Date() }, email, [role]),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /auth/v1/user
app.get("/auth/v1/user", authMiddleware(), async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT id, email, first_name, last_name, avatar_url, created_at, updated_at FROM public.profiles WHERE id = $1", [req.user.sub]);
    if (!rows.length) return res.status(404).json({ message: "User not found" });
    const roles = await getUserRoles(req.user.sub);
    res.json(makeUserResponse(rows[0], rows[0].email, roles));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /auth/v1/user (update user)
app.put("/auth/v1/user", authMiddleware(), async (req, res) => {
  try {
    const { email, password, data } = req.body;
    if (password) {
      const hashed = await bcrypt.hash(password, 10);
      await pool.query("UPDATE auth.users SET encrypted_password = $1, updated_at = now() WHERE id = $2", [hashed, req.user.sub]);
    }
    if (data?.first_name || data?.last_name) {
      const { first_name, last_name } = data || {};
      await pool.query("UPDATE public.profiles SET first_name = COALESCE($1, first_name), last_name = COALESCE($2, last_name), updated_at = now() WHERE id = $3", [first_name || null, last_name || null, req.user.sub]);
    }
    res.json({ id: req.user.sub });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /auth/v1/logout
app.post("/auth/v1/logout", authMiddleware(), (req, res) => {
  res.json({});
});

// POST /auth/v1/reset_password_for_email (stub — no email in local dev)
app.post("/auth/v1/reset_password_for_email", authMiddleware(false), (req, res) => {
  res.json({});
});

// ─── SUPABASE REST (PostgREST) ENDPOINTS ─────────

// Known PostgREST operators (longer first for prefix matching)
const OPS = ["not.eq", "not.in", "neq", "gte", "lte", "like", "ilike", "eq", "gt", "lt", "in", "is", "cs", "cd", "ov", "fts", "plfts", "phfts", "wfts"];

const OP_SQL = {
  eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=",
  like: "LIKE", ilike: "ILIKE", is: "IS",
};

// Split string by commas at the top level (not inside parentheses)
function splitParen(str) {
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    if (ch === ")" && depth > 0) depth--;
    if (ch === "," && depth === 0) { parts.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  const t = cur.trim();
  if (t) parts.push(t);
  return parts;
}

// Parse a filter value into { op, value }
function parseFilter(val) {
  if (typeof val !== "string") return { op: "eq", value: val };
  for (const op of OPS) {
    if (val.startsWith(op + ".")) {
      let value = val.slice(op.length + 1);
      // Strip outer parentheses for in/not.in: (a,b,c) → a,b,c
      if ((op === "in" || op === "not.in") && value.startsWith("(") && value.endsWith(")")) {
        value = value.slice(1, -1);
      }
      return { op, value };
    }
  }
  return { op: "eq", value: val };
}

// Build a SQL condition from a single filter string like "col.eq.val"
// Returns { sql: "...", params: [...] } or null
function parseCondition(cond, params) {
  // cond format: "col.op.val" or "col.op.val1.val2..."
  // op could be multi-part like "not.eq"
  const dot = cond.indexOf(".");
  if (dot === -1) return null;
  const col = cond.slice(0, dot);
  const rest = cond.slice(dot + 1);
  const { op, value } = parseFilter(rest);
  return makeClause(col, op, value, params);
}

// Build a SQL clause for column + operator + value
function makeClause(colRaw, op, value, params) {
  const col = `"${colRaw}"`;
  const sqlOp = OP_SQL[op] || op;

  // Handle NOT prefix
  if (op.startsWith("not.")) {
    const innerOp = op.slice(4);
    const inner = makeClause(colRaw, innerOp, value, params);
    if (!inner) return null;
    return { sql: `NOT (${inner.sql})`, params: inner.params };
  }

  if (op === "eq") {
    if (value === "null") return { sql: `${col} IS NULL`, params };
    const pi = params.length + 1;
    params.push(value);
    return { sql: `${col} = $${pi}`, params };
  }
  if (op === "neq") {
    if (value === "null") return { sql: `${col} IS NOT NULL`, params };
    const pi = params.length + 1;
    params.push(value);
    return { sql: `${col} <> $${pi}`, params };
  }
  if (op === "in") {
    const items = value.split(",").filter(Boolean);
    if (items.length === 0) return { sql: "1=0", params };
    const ph = items.map(v => { params.push(v); return `$${params.length}`; }).join(",");
    // Use IN(...) instead of = ANY(ARRAY[...]) for proper UUID casting
    return { sql: `${col} IN (${ph})`, params };
  }
  if (op === "is") {
    return { sql: `${col} IS ${value === "null" ? "NULL" : value}`, params };
  }
  if (op === "like" || op === "ilike") {
    const pi = params.length + 1;
    params.push(value);
    return { sql: `${col} ${sqlOp} $${pi}`, params };
  }

  // Generic operator (gt, gte, lt, lte, cs, cd, ov, fts, etc.)
  const pi = params.length + 1;
  params.push(value);
  return { sql: `${col} ${sqlOp} $${pi}`, params };
}

// Recursively parse a PostgREST or/and filter expression
// expr format: "col.op.val" | "and(expr1,expr2,...)" | "or(expr1,expr2,...)" | "(expr1,expr2)"
function parseOrExpr(expr, params) {
  const trimmed = expr.trim();

  // Parenthesized list at top level: (expr1,expr2) — implicit AND inside or(), OR at top level
  // But we only get here from inside or() or and(), so treat parenthesized as AND
  if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
    // Could be "and(...)" or "or(...)" or "(...)"
    const inner = trimmed.slice(1, -1);
    // Check if it starts with a known function
    if (inner.startsWith("and(") && inner.endsWith(")")) return parseOrExpr(inner, params);
    if (inner.startsWith("or(") && inner.endsWith(")")) return parseOrExpr(inner, params);
    // Plain parenthesized list — treat as AND
    const parts = splitParen(inner);
    const results = parts.map(p => parseOrExpr(p, params)).filter(Boolean);
    if (results.length === 0) return null;
    if (results.length === 1) return results[0];
    return { sql: "(" + results.map(r => r.sql).join(" AND ") + ")", params };
  }

  // and(expr1,expr2,...)
  if (trimmed.startsWith("and(") && trimmed.endsWith(")")) {
    const inner = trimmed.slice(4, -1);
    const parts = splitParen(inner);
    const results = parts.map(p => parseOrExpr(p, params)).filter(Boolean);
    if (results.length === 0) return null;
    if (results.length === 1) return results[0];
    return { sql: "(" + results.map(r => r.sql).join(" AND ") + ")", params };
  }

  // or(expr1,expr2,...)
  if (trimmed.startsWith("or(") && trimmed.endsWith(")")) {
    const inner = trimmed.slice(3, -1);
    const parts = splitParen(inner);
    const results = parts.map(p => parseOrExpr(p, params)).filter(Boolean);
    if (results.length === 0) return null;
    if (results.length === 1) return results[0];
    return { sql: "(" + results.map(r => r.sql).join(" OR ") + ")", params };
  }

  // Simple filter: col.op.val
  return parseCondition(trimmed, params);
}

// Build WHERE clauses from query parameters
function buildWhere(table, query, params) {
  const clauses = [];
  const skip = ["select", "order", "limit", "offset", "head", "count", "or", "and"];

  for (const [key, val] of Object.entries(query)) {
    if (skip.includes(key)) continue;
    // Skip relation keys (with parentheses) — they come from Supabase client but are not filters
    if (key.includes("(") || key.includes("!")) continue;
    if (Array.isArray(val)) {
      // Multiple values for same key → OR
      const ors = val.map(v => {
        const { op, value } = parseFilter(v);
        return makeClause(key, op, value, [...params]);
      }).filter(Boolean);
      if (ors.length > 0) {
        params.push(...ors[ors.length - 1].params.slice(params.length));
        clauses.push("(" + ors.map(r => r.sql).join(" OR ") + ")");
      }
    } else {
      const { op, value } = parseFilter(val);
      const clause = makeClause(key, op, value, params);
      if (clause) clauses.push(clause.sql);
    }
  }

  // Handle or filter (PostgREST `or` query parameter)
  if (query.or) {
    // query.or could be a string or array
    const ors = Array.isArray(query.or) ? query.or : [query.or];
    for (const orExpr of ors) {
      const parsed = parseOrExpr(orExpr, params);
      if (parsed) clauses.push(parsed.sql);
    }
  }

  return clauses;
}

// ─── Nested relation (join) support ──────────────

// Extract FK column name from a foreign key constraint name or column name
// Pattern: {referencing_table}_{referencing_column}_fkey
// If it doesn't match a constraint pattern, treat it as a direct column name
function fkColumnFromConstraint(fkName) {
  const m = fkName.match(/^(\w+)\_(.+)\_fkey$/);
  return m ? m[1] : fkName;
}

// Infer FK column name for a relation table in the context of the parent table
function inferFkColumn(relTable) {
  if (relTable === "profiles") return null; // ambiguous — must use explicit FK name
  // Hardcoded irregular plural → singular mappings
  const irregular = { classes: "class", absences: "absence" };
  if (irregular[relTable]) return irregular[relTable] + "_id";
  // Default: strip trailing 's'
  const singular = relTable.endsWith("s") ? relTable.slice(0, -1) : relTable;
  return singular + "_id";
}

// Parse SELECT expression into columns and relations
function parseSelect(selectStr, table) {
  if (!selectStr || selectStr === "*") return { columns: ["*"], relations: [] };

  const parts = splitParen(selectStr);
  const columns = [];
  const relations = [];

  for (const part of parts) {
    // Check if it's a relation:
    //   table(col) or table!fk(col) or table!inner(col)
    //   alias:table(col) or alias:table!fk(col)
    const m = part.match(/^(?:(\w+):)?(\w+(?:!\w+)*(?:!inner)?)\((.+)\)$/);
    if (m) {
      const alias = m[1] || null;
      const prefix = m[2];
      const innerSelect = m[3];
      const prefixParts = prefix.split("!");
      const relTable = prefixParts[0];
      const hasInner = prefixParts.includes("inner");
      const fkName = prefixParts.find(p => p !== relTable && p !== "inner") || null;

      // Determine FK column
      let fkCol;
      if (fkName) {
        fkCol = fkColumnFromConstraint(fkName);
      } else {
        fkCol = inferFkColumn(relTable);
      }

      if (fkCol) {
        const innerCols = splitParen(innerSelect).filter(c => c !== "*");
        relations.push({ table: relTable, columns: innerCols, fkCol, isInner: hasInner, alias });
      }
    } else {
      // Regular column
      if (part !== "*") columns.push(part);
      // If *, we still need to track it but expand later
    }
  }

  // If no explicit columns but there are relations, we need the parent's FK columns
  if (columns.length === 0 && relations.length > 0) return { columns: ["*"], relations };

  return { columns: columns.length > 0 ? columns : ["*"], relations };
}

// Build a SQL query with relation subqueries
function buildQuery(table, selectStr, query) {
  const { columns, relations } = parseSelect(selectStr, table);
  const params = [];
  const selects = [];
  const aliases = [];

  // Add main table columns
  if (columns.length === 1 && columns[0] === "*") {
    selects.push(`"${table}".*`);
  } else {
    for (const col of columns) {
      selects.push(`"${table}"."${col}"`);
    }
  }

  // Add relation subqueries
  for (const rel of relations) {
    const relAlias = `${rel.table}_rel`;
    aliases.push(relAlias);
    const colExprs = rel.columns.map(c => `'${c}', "${relAlias}"."${c}"`).join(", ");
    // Use COALESCE to handle missing FK values (LEFT JOIN behavior)
    selects.push(`(SELECT COALESCE(json_build_object(${colExprs})::jsonb, '{}'::jsonb) FROM public."${rel.table}" "${relAlias}" WHERE "${relAlias}".id = "${table}"."${rel.fkCol}") AS "${relAlias}"`);
  }

  const wheres = buildWhere(table, query, params);
  let sql = `SELECT ${selects.join(", ")} FROM public."${table}"`;

  if (wheres.length) sql += " WHERE " + wheres.join(" AND ");

  // Parse order
  if (query.order) {
    const parts = query.order.split(",");
    const orders = parts.map(p => {
      const dot = p.indexOf(".");
      if (dot === -1) return `"${table}"."${p}"`;
      const col = p.slice(0, dot);
      let dir = p.slice(dot + 1);
      // Handle nulls ordering: desc.nullslast, asc.nullsfirst, etc.
      let nulls = "";
      if (dir.includes(".")) {
        const d = dir.split(".");
        dir = d[0];
        nulls = " " + d.slice(1).join(" ");
      }
      const sqlDir = dir === "desc" ? "DESC" : "ASC";
      return `"${table}"."${col}" ${sqlDir}${nulls ? " " + nulls.toUpperCase().replace("NULLS", "NULLS") : ""}`;
    });
    sql += " ORDER BY " + orders.join(", ");
  }

  if (query.limit) sql += ` LIMIT ${parseInt(query.limit)}`;
  if (query.offset) sql += ` OFFSET ${parseInt(query.offset)}`;

  return { sql, params, aliases };
}

async function executeQuery(table, req, res) {
  try {
    const selectStr = req.query.select || "*";
    const { sql, params } = buildQuery(table, selectStr, req.query);

    const { rows, rowCount } = await pool.query(sql, params);

    // Post-process: rename relation aliases back to table names
    const { relations } = parseSelect(selectStr, table);
    if (relations.length > 0) {
      for (const row of rows) {
        for (const rel of relations) {
          const dbAlias = `${rel.table}_rel`;
          const resultKey = rel.alias || rel.table;
          if (row[dbAlias] !== undefined) {
            const val = row[dbAlias];
            if (typeof val === "object" && val !== null && Object.keys(val).length === 0) {
              row[resultKey] = null;
            } else {
              row[resultKey] = val;
            }
            delete row[dbAlias];
          }
        }
      }
    }

    // Handle count/head
    if (req.query.head === "true" || req.query.count === "exact" || req.headers.prefer?.includes("count=exact")) {
      res.set("X-Total-Count", rowCount.toString());
      res.set("content-range", `0-${Math.min(rowCount - 1, 0)}/${rowCount}`);
    }

    // If Accept header asks for single object (application/vnd.pgrst.object+json)
    // postgrest-js handles this client-side, but we support it for completeness
    if (req.headers.accept?.includes("vnd.pgrst.object+json")) {
      if (rows.length === 0) return res.status(406).json({ message: "No rows found" });
      if (rows.length > 1) return res.status(406).json({ message: "Multiple rows found" });
      return res.json(rows[0]);
    }

    res.json(rows);
  } catch (err) {
    console.error("REST query error:", err.message, "SQL:", err.query || "");
    let msg = err.message;
    if (msg && msg.includes("does not exist")) msg += " — вероятно таблицата не е създадена. Изпълни: psql -U postgres -d school_hub -f bazadanni_clean.sql";
    res.status(400).json({ message: msg, hint: err.hint || "", details: err.detail || "" });
  }
}

// HEAD /rest/v1/{table} (for count queries)
app.head("/rest/v1/:table", authMiddleware(false), async (req, res) => {
  if (req.params.table === "rpc") return res.status(404).end();
  try {
    validateTable(req.params.table);
    const selectStr = req.query.select || "*";
    const { sql, params } = buildQuery(req.params.table, selectStr, req.query);
    const countSql = `SELECT COUNT(*) as cnt FROM (${sql}) _sub`;
    const { rows } = await pool.query(countSql, params);
    const count = parseInt(rows[0]?.cnt || "0");
    res.set("X-Total-Count", count.toString());
    res.set("content-range", `0-${Math.min(count - 1, 0)}/${count}`);
    res.end();
  } catch (err) {
    console.error("REST head error:", err.message);
    res.status(400).json({ message: err.message });
  }
});

// GET /rest/v1/{table}
app.get("/rest/v1/:table", authMiddleware(false), async (req, res) => {
  if (req.params.table === "rpc") return res.status(404).json({ message: "Not found" });
  try {
    validateTable(req.params.table);
    await executeQuery(req.params.table, req, res);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /rest/v1/{table}
app.post("/rest/v1/:table", authMiddleware(), async (req, res) => {
  try {
    const table = req.params.table;
    validateTable(table);
    const body = Array.isArray(req.body) ? req.body : [req.body];
    const cols = Object.keys(body[0]);
    const vals = body.map(row => cols.map(c => row[c]));
    const placeholders = vals.map((_, ri) => "(" + cols.map((_, ci) => `$${ri * cols.length + ci + 1}`).join(", ") + ")").join(", ");
    const flatVals = vals.flat();

    const onConflict = req.query.on_conflict;
    const prefer = req.headers.prefer || "";
    let conflictClause = "";
    if (onConflict) {
      if (prefer.includes("resolution=merge-duplicates") || prefer.includes("resolution=update")) {
        const updates = cols.map(c => `"${c}" = EXCLUDED."${c}"`).join(", ");
        conflictClause = ` ON CONFLICT (${onConflict}) DO UPDATE SET ${updates}`;
      } else {
        conflictClause = ` ON CONFLICT (${onConflict}) DO NOTHING`;
      }
    }
    const { rows } = await pool.query(
      `INSERT INTO public.${table} (${cols.map(c => `"${c}"`).join(", ")}) VALUES ${placeholders}${conflictClause} RETURNING *`,
      flatVals
    );
    res.status(201).json(rows.length === 1 ? rows[0] : rows);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PATCH /rest/v1/{table}
app.patch("/rest/v1/:table", authMiddleware(), async (req, res) => {
  try {
    const table = req.params.table;
    validateTable(table);
    const body = req.body;
    const queryParams = [];
    const sets = Object.entries(body).map(([k, v]) => { queryParams.push(v); return `"${k}" = $${queryParams.length}`; });
    const wheres = buildWhere(table, req.query, queryParams);
    let sql = `UPDATE public.${table} SET ${sets.join(", ")}`;
    if (wheres.length) sql += " WHERE " + wheres.join(" AND ");
    sql += " RETURNING *";
    const { rows } = await pool.query(sql, queryParams);
    res.json(rows.length === 1 ? rows[0] : rows);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /rest/v1/{table}
app.delete("/rest/v1/:table", authMiddleware(), async (req, res) => {
  try {
    const table = req.params.table;
    validateTable(table);
    const queryParams = [];
    const wheres = buildWhere(table, req.query, queryParams);
    let sql = `DELETE FROM public.${table}`;
    if (wheres.length) sql += " WHERE " + wheres.join(" AND ");
    else return res.status(400).json({ message: "No filter provided for delete" });
    sql += " RETURNING *";
    const { rows } = await pool.query(sql, queryParams);
    res.json(rows);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// RPC calls – require admin role
app.post("/rest/v1/rpc/:fn", authMiddleware(), async (req, res) => {
  const fn = req.params.fn;
  // Check admin role for sensitive RPCs
  const roles = await getUserRoles(req.user.sub);
  if (!roles.includes("admin")) {
    return res.status(403).json({ message: "Only admins can call this function" });
  }
  if (fn === "admin_set_password") {
    const { user_id, new_password } = req.body || {};
    if (!user_id || !new_password) return res.status(400).json({ message: "user_id and new_password required" });
    const hashed = await bcrypt.hash(new_password, 10);
    await pool.query("UPDATE auth.users SET encrypted_password = $1, updated_at = now() WHERE id = $2", [hashed, user_id]);
    return res.json(true);
  }
  if (fn === "delete_user_full") {
    const { user_id } = req.body || {};
    if (!user_id) return res.status(400).json({ message: "user_id required" });
    await pool.query("DELETE FROM public.grades WHERE student_id = $1", [user_id]);
    await pool.query("DELETE FROM public.absences WHERE student_id = $1", [user_id]);
    await pool.query("DELETE FROM public.remarks WHERE student_id = $1", [user_id]);
    await pool.query("DELETE FROM public.homework_submissions WHERE student_id = $1", [user_id]);
    await pool.query("DELETE FROM public.homework WHERE student_id = $1", [user_id]);
    await pool.query("DELETE FROM public.students WHERE user_id = $1", [user_id]);
    await pool.query("DELETE FROM public.schedule WHERE teacher_id = $1", [user_id]);
    await pool.query("DELETE FROM public.lessons WHERE teacher_id = $1", [user_id]);
    await pool.query("DELETE FROM public.user_roles WHERE user_id = $1", [user_id]);
    await pool.query("DELETE FROM public.profiles WHERE id = $1", [user_id]);
    await pool.query("DELETE FROM auth.users WHERE id = $1", [user_id]);
    return res.json(true);
  }
  res.status(404).json({ message: `Unknown RPC function: ${fn}` });
});

// ─── HEALTH / DIAGNOSTICS ─────────────────────────

app.get("/health", async (req, res) => {
  const result = { status: "ok", db: "unknown", tables: [] };
  try {
    await pool.query("SELECT 1");
    result.db = "connected";
    const { rows } = await pool.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    result.tables = rows.map(r => r.table_name);
  } catch (err) {
    result.status = "error";
    result.db = err.message;
  }
  res.json(result);
});

// ─── START ───────────────────────────────────────

async function initDatabase() {
  try {
    // Test connection
    await pool.query("SELECT 1");
    console.log("Database connection OK");

    // Check schema
    const { rows } = await pool.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    const tables = rows.map(r => r.table_name);
    console.log("Existing tables:", tables.join(", ") || "(none)");
    const missing = ALLOWED_TABLES.difference(new Set(tables));
    if (missing.size > 0) {
      console.warn("WARNING: Missing tables:", [...missing].join(", "));
      console.warn("Import schema: psql -U postgres -d school_hub -f bazadanni_clean.sql");
    }
  } catch (err) {
    console.error("DATABASE ERROR:", err.message);
    console.error("Ensure PostgreSQL is running on localhost:5432");
    console.error("Ensure database 'school_hub' exists and user 'postgres' has access");
    console.error("Import schema: psql -U postgres -d school_hub -f bazadanni_clean.sql");
  }
}

app.listen(PORT, async () => {
  console.log(`Local Supabase API running on http://localhost:${PORT}`);
  console.log(`Point VITE_SUPABASE_URL to http://localhost:${PORT}`);
  await initDatabase();
});
