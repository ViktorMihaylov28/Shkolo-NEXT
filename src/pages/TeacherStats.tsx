// Учителска статистика — за цялата гимназия
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function TeacherStats() {
  const { user } = useAuth();
  const [overall, setOverall] = useState<any>(null);
  const [byClass, setByClass] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      // Цялото училище
      const [grades, abs, remarks, classes] = await Promise.all([
        supabase.from("grades").select("value, student_id"),
        supabase.from("absences").select("absence_type, student_id"),
        supabase.from("remarks").select("remark_type, student_id"),
        supabase.from("classes").select("id, name").order("name"),
      ]);
      const values = (grades.data ?? []).map((g) => Number(g.value));
      const overallAvg = values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : "—";
      setOverall({
        avg: overallAvg,
        gradesCount: values.length,
        absences: abs.data?.length ?? 0,
        unexcused: abs.data?.filter((a) => a.absence_type === "unexcused").length ?? 0,
        praise: remarks.data?.filter((r) => r.remark_type === "praise").length ?? 0,
        warning: remarks.data?.filter((r) => r.remark_type === "warning").length ?? 0,
      });

      // По класове
      const result: any[] = [];
      for (const c of classes.data ?? []) {
        const { data: studs } = await supabase.from("students").select("user_id").eq("class_id", c.id);
        const ids = (studs ?? []).map((s) => s.user_id);
        if (ids.length === 0) {
          result.push({ ...c, students: 0, avg: "—", absences: 0 });
          continue;
        }
        const [g, a] = await Promise.all([
          supabase.from("grades").select("value").in("student_id", ids),
          supabase.from("absences").select("id").in("student_id", ids),
        ]);
        const vals = (g.data ?? []).map((x) => Number(x.value));
        const avg = vals.length ? (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : "—";
        result.push({ ...c, students: ids.length, avg, absences: a.data?.length ?? 0 });
      }
      setByClass(result);
      setLoading(false);
    })();
  }, [user]);

  if (loading) return <Skeleton className="h-64" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Статистика на училището</h1>
        <p className="text-muted-foreground mt-1">Агрегирани показатели за цялата гимназия</p>
      </div>

      {overall && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatBox label="Среден успех" value={overall.avg} accent="text-primary" />
          <StatBox label="Оценки" value={overall.gradesCount} />
          <StatBox label="Отсъствия" value={overall.absences} />
          <StatBox label="Неизвинени" value={overall.unexcused} accent="text-destructive" />
          <StatBox label="Похвали" value={overall.praise} accent="text-success" />
          <StatBox label="Забележки" value={overall.warning} accent="text-warning" />
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>По класове</CardTitle>
          <CardDescription>Преглед на всеки клас</CardDescription>
        </CardHeader>
        <CardContent>
          {byClass.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8">Няма данни</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Клас</TableHead>
                  <TableHead>Ученици</TableHead>
                  <TableHead>Среден успех</TableHead>
                  <TableHead>Отсъствия</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byClass.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{c.students}</TableCell>
                    <TableCell className="font-bold text-primary">{c.avg}</TableCell>
                    <TableCell>{c.absences}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatBox({ label, value, accent = "text-foreground" }: { label: string; value: string | number; accent?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-2xl font-bold ${accent}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
