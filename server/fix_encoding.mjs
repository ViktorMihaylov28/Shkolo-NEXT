import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

function fixEncoding(str) {
  if (typeof str !== 'string' || !str) return str;
  // Try to detect if already correct — check if contains valid Cyrillic
  const buf = Buffer.from(str, 'latin1');
  const decoded = buf.toString('utf8');
  // If the decoded version has proper Cyrillic characters (Unicode range U+0400-U+04FF),
  // the original was double-encoded
  return decoded;
}

const tables = [
  { name: 'profiles', cols: ['first_name', 'last_name', 'email'] },
  { name: 'classes', cols: ['name'] },
  { name: 'subjects', cols: ['name', 'color'] },
  { name: 'absences', cols: ['note'] },
  { name: 'grades', cols: ['note'] },
  { name: 'remarks', cols: ['text'] },
  { name: 'holidays', cols: ['name'] },
  { name: 'curriculum_topics', cols: ['title', 'description'] },
  { name: 'homework', cols: ['title', 'description'] },
  { name: 'messages', cols: ['body'] },
  { name: 'schedule', cols: ['room'] },
  { name: 'lessons', cols: ['topic'] },
];

let totalFixed = 0;

for (const table of tables) {
  // Check table exists
  const { rows: exists } = await pool.query(
    "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1)",
    [table.name]
  );
  if (!exists[0].exists) continue;

  // Get all rows
  const { rows } = await pool.query(`SELECT * FROM public."${table.name}"`);

  for (const row of rows) {
    const updates = {};
    for (const col of table.cols) {
      const val = row[col];
      if (typeof val === 'string' && val.length > 0) {
        // Check if double-encoded: latin1→utf8 produces different string
        const fixed = Buffer.from(val, 'latin1').toString('utf8');
        if (fixed !== val) {
          updates[col] = fixed;
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      const setClauses = Object.keys(updates).map((k, i) => `"${k}" = $${i + 1}`).join(', ');
      const values = Object.values(updates);
      await pool.query(
        `UPDATE public."${table.name}" SET ${setClauses} WHERE id = $${values.length + 1}`,
        [...values, row.id]
      );
      totalFixed++;
    }
  }
}

console.log(`Fixed encoding for ${totalFixed} rows.`);

// Verify
const { rows: classes } = await pool.query("SELECT id, name FROM public.classes ORDER BY name LIMIT 5");
for (const r of classes) {
  console.log(`  ${r.id} → ${r.name}`);
}

await pool.end();
