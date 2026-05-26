import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ host:'localhost', port:5432, database:'school_hub', user:'postgres', password:'admin' });

// Check raw bytes using encode()
const { rows } = await pool.query("SELECT id, name, encode(name::bytea, 'hex') as hex FROM public.classes ORDER BY name LIMIT 10");
for (const r of rows) {
  console.log(`${r.id} | name="${r.name}" | hex=${r.hex}`);
}

// Check what we get from the DB and how latin1 conversion works
console.log('\n--- Testing latin1→utf8 fix ---');
for (const r of rows) {
  if (r.name) {
    const buf = Buffer.from(r.name, 'latin1');
    const fixed = buf.toString('utf8');
    console.log(`"${r.name}" → latin1 buf: ${buf.toString('hex')} → "${fixed}"`);
    
    // Also try: the current string might already be wrong
    // Try treating each char code directly
    const direct = Buffer.from(r.name.split('').map(c => c.charCodeAt(0) & 0xFF));
    console.log(`  direct char codes: [${r.name.split('').map(c => c.charCodeAt(0)).join(',')}] → hex: ${direct.toString('hex')} → utf8: "${direct.toString('utf8')}"`);
  }
}

await pool.end();
