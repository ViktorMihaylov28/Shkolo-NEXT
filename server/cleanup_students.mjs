// Clean up: remove teacher/admin entries from students table
// Also check for orphaned student data

import pg from "pg";
const { Pool } = pg;
const pool = new Pool({ host:"localhost", port:5432, database:"school_hub", user:"postgres", password:"admin" });

// Find non-students in students table
const { rows } = await pool.query(`
  SELECT s.user_id, p.first_name, p.last_name,
         (SELECT string_agg(role::text, ',') FROM public.user_roles WHERE user_id = s.user_id) as roles
  FROM public.students s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = s.user_id AND role = 'student')
  ORDER BY p.last_name
`);

if (rows.length === 0) {
  console.log("No invalid entries found. Students table is clean.");
  await pool.end();
  process.exit(0);
}

console.log(`Found ${rows.length} non-students in students table.`);
for (const r of rows) {
  console.log(`  ${r.first_name} ${r.last_name} - roles: ${r.roles}`);
}

// Check if any have student-associated data
const ids = rows.map(r => r.user_id);
const { rows: grades } = await pool.query(
  "SELECT DISTINCT student_id FROM public.grades WHERE student_id = ANY($1)", [ids]
);
const { rows: absences } = await pool.query(
  "SELECT DISTINCT student_id FROM public.absences WHERE student_id = ANY($1)", [ids]
);
const { rows: remarks } = await pool.query(
  "SELECT DISTINCT student_id FROM public.remarks WHERE student_id = ANY($1)", [ids]
);
const { rows: submissions } = await pool.query(
  "SELECT DISTINCT student_id FROM public.homework_submissions WHERE student_id = ANY($1)", [ids]
);

const affectedIds = new Set([
  ...grades.map(r => r.student_id),
  ...absences.map(r => r.student_id),
  ...remarks.map(r => r.student_id),
  ...submissions.map(r => r.student_id),
]);

if (affectedIds.size > 0) {
  console.log(`\nWARNING: ${affectedIds.size} non-students have student data (grades/absences/remarks).`);
  console.log("Deleting student data for these users too...");
  const affIds = [...affectedIds];
  await pool.query("DELETE FROM public.grades WHERE student_id = ANY($1)", [affIds]);
  await pool.query("DELETE FROM public.absences WHERE student_id = ANY($1)", [affIds]);
  await pool.query("DELETE FROM public.remarks WHERE student_id = ANY($1)", [affIds]);
  await pool.query("DELETE FROM public.homework_submissions WHERE student_id = ANY($1)", [affIds]);
  console.log("Student data deleted.");
}

// Remove from students table
const { rowCount } = await pool.query(
  "DELETE FROM public.students WHERE user_id = ANY($1)", [ids]
);
console.log(`Removed ${rowCount} rows from students table.`);

// Fix student numbers for remaining students (re-number alphabetically)
const { rows: classes } = await pool.query("SELECT id FROM public.classes ORDER BY name");
for (const cls of classes) {
  const { rows: studs } = await pool.query(`
    SELECT s.user_id, p.last_name, p.first_name, s.student_number
    FROM public.students s
    JOIN public.profiles p ON p.id = s.user_id
    WHERE s.class_id = $1
    ORDER BY p.last_name, p.first_name
  `, [cls.id]);
  
  for (let i = 0; i < studs.length; i++) {
    const newNum = String(i + 1).padStart(2, "0");
    // Preserve group suffix if present
    const groupMatch = (studs[i].student_number || "").match(/-([12])$/);
    const groupSuffix = groupMatch ? `-${groupMatch[1]}` : "";
    const newStudentNumber = newNum + groupSuffix;
    if (studs[i].student_number !== newStudentNumber) {
      await pool.query("UPDATE public.students SET student_number = $1 WHERE user_id = $2", 
        [newStudentNumber, studs[i].user_id]);
    }
  }
}
console.log("Student numbers re-ordered alphabetically.");

await pool.end();
console.log("\nDone!");
