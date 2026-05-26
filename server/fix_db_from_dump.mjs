import fs from 'fs';
import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

// Read dump file as RAW bytes → latin1 preserves every byte as a char
const raw = fs.readFileSync('../bazadanni_clean.sql');
const text = raw.toString('latin1');

function fixVal(v) {
  if (!v || v === '\\N') return null;
  return Buffer.from(v, 'latin1').toString('utf8');
}

// Manually process each COPY section from the raw text
// Find all COPY...FROM stdin; sections with their boundaries
const tables = ['profiles', 'classes', 'subjects', 'grades', 'absences', 'remarks',
  'holidays', 'curriculum_topics', 'homework', 'messages', 'schedule', 'lessons', 'terms'];

for (const table of tables) {
  const pattern = `COPY public.${table} (`;
  const idx = text.indexOf(pattern);
  if (idx === -1) { console.log(`${table}: NOT FOUND`); continue; }

  // Extract column names from header
  const headerEnd = text.indexOf(' FROM stdin;', idx);
  const headerPart = text.slice(idx + pattern.length - 1, headerEnd);
  const colNames = headerPart.split(',').map(c => c.trim().replace(/"/g, ''));

  const dataStart = text.indexOf('\n', headerEnd) + 1;
  const dataEnd = text.indexOf('\n\\.', dataStart);
  const dataSection = text.slice(dataStart, dataEnd);
  const lines = dataSection.split('\n').filter(l => l.trim());

  console.log(`${table}: ${lines.length} rows, cols: ${colNames.join(', ')}`);

  // Determine which columns are text type and need fixing
  // We'll fix ALL string-type columns
  const { rows: colInfo } = await pool.query(`
    SELECT column_name, data_type FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = $1
    ORDER BY ordinal_position`, [table]);
  
  const textColIndices = colInfo
    .map((c, i) => ({ name: c.column_name, type: c.data_type, idx: i }))
    .filter(c => c.type === 'text' || c.type === 'character varying' || c.type === 'character')
    .map(c => c.idx);

  if (textColIndices.length === 0) continue;

  // Truncate and re-insert
  await pool.query(`DELETE FROM public."${table}"`);

  let inserted = 0;
  const batchSize = 50;
  for (let i = 0; i < lines.length; i += batchSize) {
    const batch = lines.slice(i, i + batchSize);
    const rows_data = batch.map(line => {
      const cols = line.split('\t');
      return colNames.map((name, ci) => {
        const rawVal = cols[ci] || '\\N';
        if (rawVal === '\\N') return null;
        if (textColIndices.includes(ci)) return fixVal(rawVal);
        return rawVal;
      });
    });

    // Build INSERT
    const ph = rows_data.map((_, ri) =>
      '(' + colNames.map((_, ci) => `$${ri * colNames.length + ci + 1}`).join(', ') + ')'
    ).join(', ');
    const flat = rows_data.flat();

    const sql = `INSERT INTO public."${table}" (${colNames.map(c => `"${c}"`).join(', ')}) VALUES ${ph}`;
    try {
      await pool.query(sql, flat);
      inserted += batch.length;
    } catch (err) {
      console.error(`  Error at row ${i}: ${err.message}`);
    }
  }
  console.log(`  Inserted ${inserted} rows`);
}

// Verify
console.log('\n=== Verification ===');
const { rows: cls } = await pool.query("SELECT name FROM public.classes ORDER BY name LIMIT 10");
for (const r of cls) console.log(`  ${r.name}`);

const { rows: subj } = await pool.query("SELECT name FROM public.subjects ORDER BY name LIMIT 5");
for (const r of subj) console.log(`  ${r.name}`);

await pool.end();
