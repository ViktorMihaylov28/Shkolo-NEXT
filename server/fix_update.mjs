import fs from 'fs';
import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

const raw = fs.readFileSync('../bazadanni.sql');
const text = raw.toString('latin1');

function fixVal(v) {
  if (!v || v === '\\N') return null;
  const fixed = Buffer.from(v, 'latin1').toString('utf8');
  if (fixed === v) return null; // unchanged
  return fixed;
}

const tables = ['profiles', 'classes', 'subjects', 'grades', 'absences', 'remarks',
  'holidays', 'curriculum_topics', 'homework', 'messages', 'schedule', 'lessons', 'terms',
  'students', 'user_roles', 'teacher_subjects', 'homework_submissions'];

for (const table of tables) {
  const pattern = `COPY public.${table} (`;
  const idx = text.indexOf(pattern);
  if (idx === -1) continue;

  const headerEnd = text.indexOf(' FROM stdin;', idx);
  const headerPart = text.slice(idx + pattern.length - 1, headerEnd);
  const colNames = headerPart.split(',').map(c => c.trim().replace(/"/g, ''));

  const dataStart = text.indexOf('\n', headerEnd) + 1;
  const dataEnd = text.indexOf('\n\\.', dataStart);
  const lines = dataSection = text.slice(dataStart, dataEnd).split('\n').filter(l => l.trim());
  if (lines.length === 0) continue;

  // Get text column indices
  const { rows: colInfo } = await pool.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`, [table]);

  const textIdx = {};
  colInfo.forEach((c, i) => {
    if (['text', 'character varying', 'character'].includes(c.data_type)) textIdx[i] = c.column_name;
  });

  if (Object.keys(textIdx).length === 0) continue;

  // Find id column index
  const idIdx = colNames.indexOf('id');
  if (idIdx === -1) {
    // Try user_id for tables like students, user_roles
    const uidIdx = colNames.indexOf('user_id');
    if (uidIdx === -1) { console.log(`${table}: no id column`); continue; }
    var idCol = 'user_id';
    var idIndex = uidIdx;
  } else {
    var idCol = 'id';
    var idIndex = idIdx;
  }

  let fixed = 0;
  for (const line of lines) {
    const cols = line.split('\t');
    const idVal = cols[idIndex];
    if (!idVal || idVal === '\\N') continue;

    const updates = {};
    for (const [ci, cname] of Object.entries(textIdx)) {
      const rawVal = cols[parseInt(ci)] || '\\N';
      const fixedVal = fixVal(rawVal);
      if (fixedVal !== null) updates[cname] = fixedVal;
    }

    if (Object.keys(updates).length === 0) continue;

    const setClauses = Object.entries(updates)
      .map(([k], i) => `"${k}" = $${i + 1}`).join(', ');
    const vals = Object.values(updates);

    try {
      const result = await pool.query(
        `UPDATE public."${table}" SET ${setClauses} WHERE "${idCol}" = $${vals.length + 1}`,
        [...vals, idVal]
      );
      if (result.rowCount > 0) fixed++;
    } catch (err) {
      // skip errors (e.g. row not found, type mismatch)
    }
  }
  console.log(`${table}: fixed ${fixed}/${lines.length} rows`);
}

// Verify
console.log('\n=== Verify ===');
const { rows: cls } = await pool.query("SELECT name FROM public.classes ORDER BY name LIMIT 15");
for (const r of cls) console.log(`  class: ${r.name}`);
const { rows: subj } = await pool.query("SELECT name FROM public.subjects ORDER BY name LIMIT 5");
for (const r of subj) console.log(`  subject: ${r.name}`);

await pool.end();
