import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

export default function TeacherSchoolStats() {
  const [stats, setStats] = useState<any>(null);
  useEffect(() => {
    Promise.all([
      supabase.from("grades").select("value"),
      supabase.from("absences").select("absence_type"),
      supabase.from("lessons").select("id", { count: "exact", head: true }),
      supabase.from("students").select("user_id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
    ]).then(([grades, abs, lessons, students, profiles]) => {
      const values = (grades.data ?? []).map((g: any) => Number(g.value));
      setStats({
        avg: values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : "—",
        gradesCount: values.length,
        absences: abs.data?.length ?? 0,
        lessons: lessons.count ?? 0,
        students: students.count ?? 0,
        users: profiles.count ?? 0,
      });
    });
  }, []);

  if (!stats) return <div className="grid grid-cols-3 gap-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>;
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold tracking-tight">Училищна статистика</h1></div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardHeader><CardTitle>Среден успех</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{stats.avg}</p><p className="text-xs text-muted-foreground">{stats.gradesCount} оценки</p></CardContent></Card>
        <Card><CardHeader><CardTitle>Отсъствия</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{stats.absences}</p></CardContent></Card>
        <Card><CardHeader><CardTitle>Проведени часове</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{stats.lessons}</p></CardContent></Card>
        <Card><CardHeader><CardTitle>Ученици</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{stats.students}</p></CardContent></Card>
        <Card><CardHeader><CardTitle>Потребители</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{stats.users}</p></CardContent></Card>
      </div>
    </div>
  );
}
