import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

const { rows: enc } = await pool.query("SELECT name, setting FROM pg_settings WHERE name IN ('server_encoding','client_encoding','lc_ctype')");
console.log("Encoding settings:", JSON.stringify(enc, null, 2));

const { rows: classes } = await pool.query("SELECT id, name FROM public.classes LIMIT 5");
for (const r of classes) {
  const buf = Buffer.from(r.name || '', 'utf8');
  console.log(r.id, '|', r.name, '| hex:', buf.toString('hex'));
}

const { rows: subjects } = await pool.query("SELECT id, name FROM public.subjects LIMIT 3");
for (const r of subjects) {
  console.log(r.id, '|', r.name);
}

const { rows: sch } = await pool.query("SELECT value FROM public.school_config WHERE key = 'school_name'");
if (sch.length) console.log('school name:', sch[0].value);

await pool.end();
