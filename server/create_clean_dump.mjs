import fs from 'fs';

const raw = fs.readFileSync('../bazadanni_clean.sql');
const text = raw.toString('latin1');

const FIX_COLS = {
  profiles: [2, 3, 4], classes: [1], subjects: [1, 2],
  absences: [7], grades: [7], remarks: [4], holidays: [1],
  curriculum_topics: [5, 6], homework: [3, 4], messages: [3],
  schedule: [4], lessons: [4], terms: [1, 2],
};

// Find all COPY sections with their positions
const sections = [];
for (const [table, cols] of Object.entries(FIX_COLS)) {
  const pattern = `COPY public.${table}`;
  const idx = text.indexOf(pattern);
  if (idx === -1) continue;
  const start = text.indexOf('\n', idx) + 1;
  const end = text.indexOf('\n\\.\n', start);
  sections.push({ table, cols, start, end, length: end - start });
}

// Sort by position descending to process from end to start
sections.sort((a, b) => b.start - a.start);

let result = text;
for (const { table, cols, start, end } of sections) {
  const section = result.slice(start, end);
  const lines = section.split('\n').filter(l => l.trim());
  const fixed = lines.map(line => {
    const parts = line.split('\t');
    let changed = false;
    for (const ci of cols) {
      if (parts[ci] && parts[ci] !== '\\N') {
        const f = Buffer.from(parts[ci], 'latin1').toString('utf8');
        if (f !== parts[ci]) { parts[ci] = f; changed = true; }
      }
    }
    return changed ? parts.join('\t') : line;
  });
  result = result.slice(0, start) + fixed.join('\n') + result.slice(end);
  console.log(`Fixed ${table}: ${lines.length} rows`);
}

fs.writeFileSync('../bazadanni_clean.sql', result, 'utf8');
console.log('Done. Clean dump written.');
