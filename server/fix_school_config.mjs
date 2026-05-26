// Script to fix school config stored in subjects table
// Run: node server/fix_school_config.mjs

import pg from "pg";
const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "school_hub",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "admin",
});

const SCHOOL_CFG_ID = "00000000-0000-0000-0000-000000000001";

async function main() {
  const { rows } = await pool.query("SELECT id, name, code FROM public.subjects WHERE id = $1", [SCHOOL_CFG_ID]);
  if (rows.length === 0) {
    console.log("No school config row found. Creating default...");
    const defaultCfg = {
      type: "school_cfg",
      fullName: 'Професионална гимназия по икономика и технологии "Д-р Иван Богоров"',
      shortName: 'ПГИТ "Д-р Иван Богоров"',
      kind: "Професионална гимназия",
      city: "Варна",
      address: 'Варна, ж.к. Младост, ул. "Васил Чекаларов"',
      phone: "+35952747830",
      website: "http://pgi-varna.com",
      email: "info-400044@edu.mon.bg",
      directorName: "",
      directorId: null,
      deputyDirectorIds: [],
      iban: "BG51CECB97903124161200",
      bank: "Централна кооперативна банка АД",
      bic: "CECBBGSF",
    };
    await pool.query(
      `INSERT INTO public.subjects (id, name, code, color, created_at) VALUES ($1, $2, '__school_cfg__', '#888', now())`,
      [SCHOOL_CFG_ID, JSON.stringify(defaultCfg)]
    );
    console.log("Default school config created.");
  } else {
    const raw = rows[0].name;
    console.log("Current raw name length:", raw.length);
    console.log("Raw name preview:", raw.substring(0, 200));
    try {
      const parsed = JSON.parse(raw);
      console.log("JSON is VALID. Type:", parsed.type || "none/unknown", "FullName:", parsed.fullName || "N/A");
      if (parsed.type !== "school_cfg") {
        console.log("Warning: config type is not 'school_cfg' ->", parsed.type);
      }
    } catch (e) {
      console.error("INVALID JSON:", e.message);
      // Try to fix
      try {
        const fixed = raw
          .replace(/,(\s*[}\]])/g, "$1")
          .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?\s*:/g, '"$2":')
          .replace(/:\s*'([^']*)'/g, ':"$1"')
          .replace(/\\(?!["\\\/bfnrtu])/g, "\\\\");
        const parsed = JSON.parse(fixed);
        console.log("Auto-fixed JSON is valid. Updating database...");
        await pool.query("UPDATE public.subjects SET name = $1 WHERE id = $2", [JSON.stringify(parsed), SCHOOL_CFG_ID]);
        console.log("Database updated with fixed JSON.");
      } catch (fixErr) {
        console.error("Could not auto-fix JSON:", fixErr.message);
        console.log("You need to manually update the subjects table name column for id", SCHOOL_CFG_ID);
      }
    }
  }
  await pool.end();
}

main().catch(console.error);
