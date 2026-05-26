import pg from "pg";
const { Pool } = pg;
const pool = new Pool({ host:"localhost", port:5432, database:"school_hub", user:"postgres", password:"admin" });

// Find students who do NOT have the 'student' role
const { rows } = await pool.query(`
  SELECT s.user_id, p.first_name, p.last_name, 
         (SELECT string_agg(role::text, ',') FROM public.user_roles WHERE user_id = s.user_id) as roles
  FROM public.students s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = s.user_id AND role = 'student')
  ORDER BY p.last_name
`);
console.log("=== Users IN students table WITHOUT 'student' role (should be removed from students) ===");
for (const r of rows) console.log(`  ${r.first_name} ${r.last_name} - roles: ${r.roles}`);
console.log(`Total: ${rows.length}\n`);

// Find students who also have teacher/admin role
const { rows: r2 } = await pool.query(`
  SELECT s.user_id, p.first_name, p.last_name,
         (SELECT string_agg(role::text, ',') FROM public.user_roles WHERE user_id = s.user_id) as roles
  FROM public.students s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = s.user_id AND role IN ('teacher', 'admin'))
  ORDER BY p.last_name
`);
console.log("=== Students who also have teacher/admin role ===");
for (const r of r2) console.log(`  ${r.first_name} ${r.last_name} - roles: ${r.roles}`);
console.log(`Total: ${r2.length}`);

await pool.end();
