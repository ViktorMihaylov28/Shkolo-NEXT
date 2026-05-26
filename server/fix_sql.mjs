import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

// Fix by reimporting from raw dump bytes
import fs from 'fs';
const raw = fs.readFileSync('../bazadanni.sql');
const text = raw.toString('latin1');

function fixVal(v) {
  if (!v || v === '\\N') return null;
  return Buffer.from(v, 'latin1').toString('utf8');
}

const tables = ['profiles', 'classes', 'subjects', 'grades', 'absences', 'remarks',
  'holidays', 'curriculum_topics', 'homework', 'messages', 'schedule', 'lessons', 'terms',
  'students', 'user_roles', 'teacher_subjects', 'homework_submissions'];

for (const table of tables) {
  const pattern = `COPY public.${table} (`;
  const idx = text.indexOf(pattern);
  if (idx === -1) { console.log(`${table}: skip (no COPY)`); continue; }

  const headerEnd = text.indexOf(' FROM stdin;', idx);
  const headerPart = text.slice(idx + pattern.length - 1, headerEnd);
  const colNames = headerPart.split(',').map(c => c.trim().replace(/"/g, ''));

  const dataStart = text.indexOf('\n', headerEnd) + 1;
  const dataEnd = text.indexOf('\n\\.', dataStart);
  const dataSection = text.slice(dataStart, dataEnd);
  const lines = dataSection.split('\n').filter(l => l.trim());

  if (lines.length === 0) continue;
  console.log(`${table}: ${lines.length} rows`);

  // Get text column indices
  const { rows: colInfo } = await pool.query(`
    SELECT column_name, data_type FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [table]);

  const textIdx = new Set();
  colInfo.forEach((c, i) => {
    if (['text', 'character varying', 'character'].includes(c.data_type)) textIdx.add(i);
  });

  if (textIdx.size === 0) continue;

  // Truncate & re-insert
  await pool.query(`DELETE FROM public."${table}"`);

  let done = 0;
  const BATCH = 100;
  for (let i = 0; i < lines.length; i += BATCH) {
    const batch = lines.slice(i, i + BATCH);
    const rows = batch.map(line => {
      const cols = line.split('\t');
      return colNames.map((name, ci) => {
        const v = cols[ci] || '\\N';
        if (v === '\\N') return null;
        return textIdx.has(ci) ? fixVal(v) : v;
      });
    });

    const ph = rows.map((_, ri) =>
      '(' + colNames.map((_, ci) => `$${ri * colNames.length + ci + 1}`).join(', ') + ')'
    ).join(', ');
    const flat = rows.flat();

    try {
      await pool.query(
        `INSERT INTO public."${table}" (${colNames.map(c => `"${c}"`).join(', ')}) VALUES ${ph}`,
        flat
      );
      done += batch.length;
    } catch (err) {
      console.error(`  Batch ${i}: ${err.message}`);
    }
  }
  console.log(`  Done: ${done} rows`);
}

// Verify
console.log('\n=== Verify ===');
const { rows: cls } = await pool.query("SELECT name FROM public.classes ORDER BY name LIMIT 15");
for (const r of cls) console.log(`  class: ${r.name}`);

const { rows: subj } = await pool.query("SELECT name FROM public.subjects ORDER BY name LIMIT 5");
for (const r of subj) console.log(`  subject: ${r.name}`);

await pool.end();
