import fs from 'fs';
import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

const raw = fs.readFileSync(new URL('../bazadanni.sql', import.meta.url));
const content = raw.toString('latin1');

function fixVal(v) {
  if (!v || v === '\\N') return null;
  const fixed = Buffer.from(v, 'latin1').toString('utf8');
  return fixed !== v ? fixed : null;
}

async function processTable(table, textColNames) {
  const pattern = `COPY public.${table} (`;
  const idx = content.indexOf(pattern);
  if (idx === -1) return;

  const headerEnd = content.indexOf(' FROM stdin;', idx);
  const headerPart = content.slice(idx + pattern.length - 1, headerEnd);
  const colNames = headerPart.replace(/^\(|\)$/g, '').split(',').map(c => c.trim().replace(/"/g, ''));
  const colToIdx = Object.fromEntries(colNames.map((c, i) => [c, i]));

  const dataStart = content.indexOf('\n', headerEnd) + 1;
  const dataEnd = content.indexOf('\n\\.', dataStart);
  const lines = content.slice(dataStart, dataEnd).split('\n').filter(l => l.trim());
  if (lines.length === 0) return;

  const idCol = colNames.includes('id') ? 'id' : (colNames.includes('user_id') ? 'user_id' : null);
  if (!idCol) return;
  const idIdx = colToIdx[idCol];

  // Build column name → index map for text columns using COPY header
  const textColMap = {};
  for (const colName of textColNames) {
    if (colToIdx[colName] !== undefined) {
      textColMap[colName] = colToIdx[colName];
    }
  }

  let fixed = 0;
  let errors = 0;
  for (const line of lines) {
    const cols = line.split('\t');
    const idVal = cols[idIdx];
    if (!idVal || idVal === '\\N') continue;

    const updates = {};
    for (const [col, ci] of Object.entries(textColMap)) {
      const rawVal = cols[ci];
      if (!rawVal || rawVal === '\\N') continue;
      const f = fixVal(rawVal);
      if (f !== null) updates[col] = f;
    }

    if (Object.keys(updates).length === 0) continue;

    const setClauses = Object.keys(updates).map((k, i) => `"${k}" = $${i + 1}`).join(', ');
    const vals = Object.values(updates);
    vals.push(idVal);

    try {
      const r = await pool.query(
        `UPDATE public."${table}" SET ${setClauses} WHERE "${idCol}" = $${vals.length}`,
        vals
      );
      if (r.rowCount > 0) fixed++; else errors++;
    } catch (e) {
      errors++;
    }
  }

  console.log(`${table}: ${fixed} rows fixed, ${errors} errors`);
}

// Text columns maps: table → [columnName, ...]
const tables = {
  classes: ['name'],
  subjects: ['name', 'color'],
  profiles: ['first_name', 'last_name', 'email'],
  terms: ['name'],
  holidays: ['name'],
  schedule: ['room'],
  lessons: ['topic'],
  grades: ['note'],
  absences: ['note'],
  remarks: ['text'],
  curriculum_topics: ['title', 'description'],
  homework: ['title', 'description'],
  messages: ['body'],
};

async function main() {
  for (const [table, cols] of Object.entries(tables)) {
    await processTable(table, cols);
  }

  console.log('\n=== Verify ===');
  const { rows: cls } = await pool.query("SELECT name FROM public.classes ORDER BY name LIMIT 15");
  for (const r of cls) console.log(`  class: ${r.name}`);
  const { rows: subj } = await pool.query("SELECT name FROM public.subjects ORDER BY name LIMIT 5");
  for (const r of subj) console.log(`  subject: ${r.name}`);

  await pool.end();
}

main().catch(console.error);
