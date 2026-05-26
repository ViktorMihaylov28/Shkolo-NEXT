import bcrypt from "bcryptjs";
import pg from "pg";
const { Pool } = pg;

const pool = new Pool({
  host: "localhost",
  port: 5432,
  database: "school_hub",
  user: "postgres",
  password: "admin",
});

const defaultPassword = "password123";
const hashed = await bcrypt.hash(defaultPassword, 10);
await pool.query("UPDATE auth.users SET encrypted_password = $1 WHERE encrypted_password IS NULL OR encrypted_password = ''", [hashed]);
const { rowCount } = await pool.query("UPDATE auth.users SET encrypted_password = $1 WHERE encrypted_password != $1", [hashed]);
console.log(`Set password to "${defaultPassword}" for all users. Updated: ${rowCount?.rowCount || 0}`);
await pool.end();
