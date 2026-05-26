import pg from "pg";
const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "school_hub",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "admin",
  max: 20,
  idleTimeoutMillis: 30000,
});

if (!process.env.DB_PASSWORD) {
  console.warn("WARNING: DB_PASSWORD not set in environment. Using default password. Set DB_PASSWORD in .env for production.");
}

export default pool;
