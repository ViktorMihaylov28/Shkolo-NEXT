// Дневник на проведените часове — само за учители и админ
import { useEffect, useState } from "react";
import { Filter, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/DatePicker";
import { toast } from "sonner";

export default function Lessons() {
  const { user, primaryRole } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [filteredRows, setFilteredRows] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Филтриране по избрана дата
  useEffect(() => {
    if (!selectedDate) {
      setFilteredRows(rows);
      return;
    }
    const dateStr = selectedDate.toISOString().split("T")[0];
    const filtered = rows.filter((r: any) => r.date === dateStr);
    setFilteredRows(filtered);
  }, [rows, selectedDate]);

  const handleDeleteLesson = async (lessonId: string) => {
    if (!confirm("Сигурни ли сте, че искате да изтриете този час? Свързаните оценки и отсъствия ще бъдат изтрити.")) return;
    await Promise.all([
      supabase.from("absences").delete().eq("lesson_id", lessonId),
      supabase.from("grades").delete().eq("lesson_id", lessonId),
    ]);
    const { error } = await supabase.from("lessons").delete().eq("id", lessonId);
    if (error) { toast.error(error.message); return; }
    toast.success("Часът е изтрит");
    loadLessons();
  };

  useEffect(() => {
    if (!user) return;
    loadLessons();
  }, [user, primaryRole]);

  const loadLessons = async () => {
    let q = supabase
      .from("lessons")
      .select(
        "id, date, period, topic, status, teacher_id, class_id, subject_id"
      )
      .order("date", { ascending: false })
      .order("period");
    if (primaryRole === "teacher") q = q.eq("teacher_id", user!.id);
    const { data, error } = await q;

    if (error) { console.error(error); setRows([]); setLoading(false); return; }

    const classIds = [...new Set((data ?? []).map((l: any) => l.class_id))];
    const subjectIds = [...new Set((data ?? []).map((l: any) => l.subject_id))];
    const teacherIds = [...new Set((data ?? []).map((l: any) => l.teacher_id))];

    const { data: classes } = await supabase.from("classes").select("id, name").in("id", classIds);
    const { data: subjects } = await supabase.from("subjects").select("id, name, color").in("id", subjectIds);
    const { data: profiles } = await supabase.from("profiles").select("id, first_name, last_name").in("id", teacherIds);

    const classMap: Record<string, any> = {};
    (classes ?? []).forEach((c: any) => { classMap[c.id] = c; });
    const subjectMap: Record<string, any> = {};
    (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    const enriched = (data ?? []).map((l: any) => ({
      ...l,
      class: classMap[l.class_id] ?? null,
      subject: subjectMap[l.subject_id] ?? null,
      teacher: profileMap[l.teacher_id] ?? null,
    }));

    setRows(enriched);
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Дневник на часовете</h1>
        <p className="text-muted-foreground mt-1">История на проведените учебни часове</p>
      </div>

      <div className="flex items-center gap-3">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <DatePicker
          date={selectedDate}
          onSelect={setSelectedDate}
          placeholder="Филтрирай по дата"
        />
        {selectedDate && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedDate(undefined)}
            className="h-8 px-2 text-xs"
          >
            Изчисти
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Проведени часове</CardTitle>
          <CardDescription>Общо: {filteredRows.length}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-64" /> : filteredRows.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">
              Няма проведени часове. Идете в „Програма" и натиснете 💾 на час.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Дата</TableHead>
                    <TableHead>Час</TableHead>
                    <TableHead>Предмет</TableHead>
                    <TableHead>Клас</TableHead>
                    <TableHead>Тема</TableHead>
                    {primaryRole === "admin" && <TableHead>Учител</TableHead>}
                    <TableHead>Статус</TableHead>
                    {primaryRole === "admin" && <TableHead className="w-16"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{formatDate(r.date)}</TableCell>
                      <TableCell>{r.period}.</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.subject?.color }} />
                          {r.subject?.name}
                        </div>
                      </TableCell>
                      <TableCell>{r.class?.name}</TableCell>
                      <TableCell className="font-medium">{r.topic}</TableCell>
                      {primaryRole === "admin" && (
                        <TableCell className="text-muted-foreground">
                          {r.teacher?.first_name} {r.teacher?.last_name}
                        </TableCell>
                      )}
                      <TableCell>
                        <Badge className={r.status === "held" ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}>
                          {r.status === "held" ? "Взет" : "Планиран"}
                        </Badge>
                      </TableCell>
                      {primaryRole === "admin" && (
                        <TableCell>
                          <Button
                            variant="ghost" size="sm"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0"
                            onClick={() => handleDeleteLesson(r.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
