import fs from 'fs';

const raw = fs.readFileSync('../bazadanni_clean.sql');
const rawLatin1 = raw.toString('latin1');

// Find classes COPY
const clsIdx = rawLatin1.indexOf('COPY public.classes');
const clsStart = rawLatin1.indexOf('\n', clsIdx) + 1;
const clsEnd = rawLatin1.indexOf('\n\\.\n', clsStart);
const clsLines = rawLatin1.slice(clsStart, clsEnd).split('\n').filter(l => l.trim());

for (const line of clsLines) {
  const cols = line.split('\t');
  if (cols.length >= 2) {
    const name = cols[1];
    // Show raw hex bytes of the class name
    const buf = Buffer.from(name, 'latin1');
    console.log(`Raw hex: ${buf.toString('hex').padEnd(20)} | latin1: "${name}" | <-utf8: "${buf.toString('utf8')}"`);
  }
}
