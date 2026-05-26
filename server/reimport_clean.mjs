import fs from 'fs';
import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

// Tables with text columns that need encoding fix
const FIX_TABLES = {
  classes: [1],       // name is column index 1 (0=id, 1=name)
  subjects: [1, 2],   // name, color
  profiles: [2, 3, 4], // first_name, last_name, email (email is ASCII so no-op)
  absences: [7],      // note
  grades: [7],        // note
  remarks: [4],       // text
  holidays: [1],      // name
  curriculum_topics: [5, 6], // title, description
  homework: [3, 4],   // title, description
  messages: [3],      // body
  schedule: [4],      // room
  lessons: [4],       // topic
  terms: [1, 2],      // name, type
};

function fixStr(str) {
  if (!str) return str;
  // Check if already clean Cyrillic (contains characters > U+00FF but not in the double-encode pattern)
  const hasHighAscii = [...str].some(c => c.charCodeAt(0) > 0x7F);
  if (hasHighAscii) {
    // Might already be correct UTF-8 → Check if latin1→utf8 produces something different
    const fixed = Buffer.from(str, 'latin1').toString('utf8');
    // If fixed has proper Cyrillic (U+0400-U+04FF), use it
    const hasCyrillic = [...fixed].some(c => {
      const code = c.charCodeAt(0);
      return code >= 0x0400 && code <= 0x04FF;
    });
    if (hasCyrillic) return fixed;
  }
  return str;
}

// Read the raw dump file as latin1 to get raw bytes
const rawBuf = fs.readFileSync('../bazadanni_clean.sql');
const rawContent = rawBuf.toString('latin1');

// For each table with COPY, fix the data
for (const [table, colIndices] of Object.entries(FIX_TABLES)) {
  const pattern = `COPY public.${table}`;
  const idx = rawContent.indexOf(pattern);
  if (idx === -1) { console.log(`Table ${table}: not found in dump`); continue; }

  const start = rawContent.indexOf('\n', idx) + 1;
  const end = rawContent.indexOf('\n\\.\n', start);
  const section = rawContent.slice(start, end);
  const lines = section.split('\n').filter(l => l.trim());

  let fixed = 0;
  const updated = [];

  for (const line of lines) {
    const cols = line.split('\t');
    let changed = false;
    for (const ci of colIndices) {
      if (ci < cols.length && cols[ci] && cols[ci] !== '\\N') {
        const fixedVal = fixStr(cols[ci]);
        if (fixedVal !== cols[ci]) {
          cols[ci] = fixedVal;
          changed = true;
        }
      }
    }
    if (changed) {
      updated.push(cols.join('\t'));
      fixed++;
    }
  }

  console.log(`${table}: fixed ${fixed} rows`);

  if (fixed > 0) {
    // Get the IDs from the current DB to update
    const { rows: dbRows } = await pool.query(`SELECT id, ${colIndices.map(i => `"${Object.keys({})[i] || ''}"`).join(',')} FROM public."${table}"`);
    // Actually let's just read the dump IDs and update
    // Each line in COPY format is: id\tval1\tval2\t...
    for (const line of lines) {
      const cols = line.split('\t');
      const id = cols[0];
      if (!id || id === '\\N') continue;
      const updates = {};
      for (const ci of colIndices) {
        if (ci < cols.length && cols[ci] && cols[ci] !== '\\N') {
          const fixedVal = fixStr(cols[ci]);
          // Get the column name from DB schema
        }
      }
    }
  }
}

// Simpler approach: truncate tables and re-insert clean data
console.log('\n=== Re-importing with encoding fix ===');

for (const [table, colIndices] of Object.entries(FIX_TABLES)) {
  const pattern = `COPY public.${table}`;
  const idx = rawContent.indexOf(pattern);
  if (idx === -1) continue;

  // Get column names from the COPY header
  const headerLine = rawContent.slice(idx, rawContent.indexOf('\n', idx));
  const headerMatch = headerLine.match(/COPY public\.\w+ \((.+)\) FROM stdin/);
  if (!headerMatch) continue;
  const colNames = headerMatch[1].split(',').map(c => c.trim().replace(/"/g, ''));

  const start = rawContent.indexOf('\n', idx) + 1;
  const end = rawContent.indexOf('\n\\.\n', start);
  const section = rawContent.slice(start, end);
  const lines = section.split('\n').filter(l => l.trim());

  // Truncate the table
  await pool.query(`DELETE FROM public."${table}"`);
  console.log(`  Truncated ${table}`);

  // Build clean INSERT statements in batches
  const batchSize = 100;
  for (let i = 0; i < lines.length; i += batchSize) {
    const batch = lines.slice(i, i + batchSize);
    const values = [];
    const params = [];
    let pi = 0;

    for (const line of batch) {
      const cols = line.split('\t');
      const row = [];
      for (let ci = 0; ci < colNames.length; ci++) {
        let val = cols[ci] || '\\N';
        if (val === '\\N') {
          row.push(null);
          params.push(null);
        } else if (colIndices.includes(ci)) {
          const fixed = fixStr(val);
          row.push(fixed);
          params.push(fixed);
        } else {
          row.push(val);
          params.push(val);
        }
      }
      const placeholders = row.map((_, ii) => `$${++pi}`).join(', ');
      values.push(`(${placeholders})`);
    }

    if (values.length > 0) {
      const quotedCols = colNames.map(c => `"${c}"`).join(', ');
      const sql = `INSERT INTO public."${table}" (${quotedCols}) VALUES ${values.join(', ')}`;
      try {
        await pool.query(sql, params);
      } catch (err) {
        console.error(`  Error inserting into ${table} batch: ${err.message}`);
      }
    }
  }
  console.log(`  Inserted ${lines.length} rows into ${table}`);
}

// Verify
console.log('\n=== Verification ===');
const { rows: classes } = await pool.query("SELECT id, name FROM public.classes ORDER BY name LIMIT 10");
for (const r of classes) {
  console.log(`  ${r.name}`);
}

await pool.end();
