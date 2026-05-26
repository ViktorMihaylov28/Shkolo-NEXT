import fs from 'fs';

const content = fs.readFileSync('../bazadanni_clean.sql', 'utf8');
const idx = content.indexOf('COPY public.classes');
if (idx >= 0) {
  const start = content.indexOf('\n', idx) + 1;
  const end = content.indexOf('\n\\.\n', start);
  const firstLine = content.slice(start, end).split('\n')[0];
  const cols = firstLine.split('\t');
  console.log('Class name:', cols[1]);
  const buf = Buffer.from(cols[1], 'utf8');
  console.log('Hex:', buf.toString('hex'));
  
  // Try different decoding
  console.log('Try latin1 decode:', Buffer.from(cols[1], 'latin1').toString('utf8'));
  
  // Extract raw bytes from file for this class name
  const rawBuffer = fs.readFileSync('../bazadanni_clean.sql');
  const rawStr = rawBuffer.toString('latin1');
  const rawIdx = rawStr.indexOf('COPY public.classes');
  const rawStart = rawStr.indexOf('\n', rawIdx) + 1;
  const rawEnd = rawStr.indexOf('\n\\.\n', rawStart);
  const rawFirstLine = rawStr.slice(rawStart, rawEnd).split('\n')[0];
  const rawCols = rawFirstLine.split('\t');
  console.log('\nRaw latin1 class:', rawCols[1]);
  const rawBuf = Buffer.from(rawCols[1], 'latin1');
  console.log('Raw hex:', rawBuf.toString('hex'));
  console.log('Try utf8 decode of raw:', rawBuf.toString('utf8'));
}

// Also check subjects
const subIdx = content.indexOf('COPY public.subjects');
if (subIdx >= 0) {
  const start = content.indexOf('\n', subIdx) + 1;
  const end = content.indexOf('\n\\.\n', start);
  const firstLine = content.slice(start, end).split('\n')[0];
  const cols = firstLine.split('\t');
  console.log('\nSubject:', cols[1]);
  
  const rawStr = fs.readFileSync('../bazadanni_clean.sql', 'latin1');
  const rawIdx = rawStr.indexOf('COPY public.subjects');
  const rawStart = rawStr.indexOf('\n', rawIdx) + 1;
  const rawEnd = rawStr.indexOf('\n\\.\n', rawStart);
  const rawFirstLine = rawStr.slice(rawStart, rawEnd).split('\n')[0];
  const rawCols = rawFirstLine.split('\t');
  console.log('Raw latin1 subject:', rawCols[1]);
  const rawBuf = Buffer.from(rawCols[1], 'latin1');
  console.log('Try utf8 decode:', rawBuf.toString('utf8'));
  // Try win1251
  try {
    const { TextDecoder } = require('util');
    const decoder = new TextDecoder('windows-1251');
    console.log('Try win1251:', decoder.decode(rawBuf));
  } catch {}
}
