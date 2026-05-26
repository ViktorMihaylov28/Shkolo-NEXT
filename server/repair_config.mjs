// Emergency repair script for school config
// The stored JSON has broken escaping of quotes in school names

import pg from "pg";
const { Pool } = pg;
const pool = new Pool({ host:"localhost", port:5432, database:"school_hub", user:"postgres", password:"admin" });

const SCHOOL_CFG_ID = "00000000-0000-0000-0000-000000000001";

// Fresh, properly escaped JSON for the school config
const DEFAULT_CFG = {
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

const { rows } = await pool.query("SELECT id, name FROM public.subjects WHERE id = $1", [SCHOOL_CFG_ID]);

if (rows.length === 0) {
  console.log("No config row found. Creating...");
  await pool.query(
    "INSERT INTO public.subjects (id, name, code, color) VALUES ($1, $2, $3, $4)",
    [SCHOOL_CFG_ID, JSON.stringify(DEFAULT_CFG), "__school_cfg__", "#888"]
  );
  console.log("Created.");
} else {
  const raw = rows[0].name;
  try {
    JSON.parse(raw);
    console.log("Existing JSON is already valid. No fix needed.");
  } catch {
    console.log("Existing JSON is INVALID. Replacing with properly escaped config...");
    console.log("Old value (first 100 chars):", raw.substring(0, 100));
    await pool.query("UPDATE public.subjects SET name = $1 WHERE id = $2", [JSON.stringify(DEFAULT_CFG), SCHOOL_CFG_ID]);
    console.log("Repaired.");
  }
}

// Verify
const { rows: check } = await pool.query("SELECT name FROM public.subjects WHERE id = $1", [SCHOOL_CFG_ID]);
try {
  const parsed = JSON.parse(check[0].name);
  console.log("Verification: JSON is valid. School:", parsed.shortName);
} catch (e) {
  console.error("Verification FAILED:", e.message);
}

await pool.end();
