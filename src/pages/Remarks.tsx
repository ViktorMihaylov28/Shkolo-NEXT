// Похвали и забележки — преглед за всички роли
import { useEffect, useState } from "react";
import { ThumbsUp, AlertTriangle, Filter } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { REMARK_BADGE, REMARK_TYPE_LABEL, formatDate, formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/DatePicker";

export default function Remarks() {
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

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);

      let visibleStudentIds: string[] | null = null;
      if (primaryRole === "student") {
        visibleStudentIds = [user!.id];
      } else if (primaryRole === "teacher" && user) {
        const { data: myClasses } = await supabase.from("schedule")
          .select("class_id").eq("teacher_id", user.id);
        const classIds = [...new Set((myClasses ?? []).map((s: any) => s.class_id))];
        if (classIds.length > 0) {
          const { data: theirStudents } = await supabase.from("students")
            .select("user_id").in("class_id", classIds);
          visibleStudentIds = [...new Set((theirStudents ?? []).map((s: any) => s.user_id))];
        } else {
          visibleStudentIds = [];
        }
      } else if (primaryRole === "parent" && user) {
        const { data: kids } = await supabase.from("students")
          .select("user_id").eq("parent_id", user.id);
        visibleStudentIds = [...new Set((kids ?? []).map((s: any) => s.user_id))];
      }

      let query = supabase
        .from("remarks")
        .select(
          "id, text, date, remark_type, student_id, teacher_id, subject_id, created_at"
        );
      if (visibleStudentIds !== null) {
        if (visibleStudentIds.length === 0) { setRows([]); setFilteredRows([]); setLoading(false); return; }
        query = query.in("student_id", visibleStudentIds);
      }
      const { data, error } = await query.order("created_at", { ascending: false });

      if (error) { console.error(error); setRows([]); setLoading(false); return; }

      // Get subjects and profiles separately
      const subjectIds = [...new Set((data ?? []).map((r: any) => r.subject_id))];
      const teacherIds = [...new Set((data ?? []).map((r: any) => r.teacher_id))];
      const studentIds = [...new Set((data ?? []).map((r: any) => r.student_id))];
      const allIds = [...teacherIds, ...studentIds];

      const { data: subjects } = await supabase.from("subjects").select("id, name, color").in("id", subjectIds);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, first_name, last_name")
        .in("id", allIds);

      const subjectMap: Record<string, any> = {};
      (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
      const profileMap: Record<string, any> = {};
      (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

      const enriched = (data ?? []).map((r: any) => ({
        ...r,
        subject: subjectMap[r.subject_id] ?? null,
        teacher: profileMap[r.teacher_id] ?? null,
        student: profileMap[r.student_id] ?? null,
      }));

      setRows(enriched);
      setLoading(false);
    })();
  }, [user]);

  const visible = primaryRole === "student" ? rows.filter((r) => r.student_id === user?.id) : filteredRows;
  const praise = visible.filter((r) => r.remark_type === "praise").length;
  const warning = visible.filter((r) => r.remark_type === "warning").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Отзиви</h1>
        <p className="text-muted-foreground mt-1">Похвали и забележки от учителите</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-success/15 text-success flex items-center justify-center">
              <ThumbsUp className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Похвали</p>
              <p className="text-2xl font-bold text-success">{praise}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-warning/15 text-warning flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Забележки</p>
              <p className="text-2xl font-bold text-warning">{warning}</p>
            </div>
          </CardContent>
        </Card>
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
          <CardTitle>Всички отзиви</CardTitle>
          <CardDescription>Общо: {filteredRows.length}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-32" /> : visible.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">Няма отзиви</p>
          ) : (
            <div className="space-y-3">
              {visible.map((r) => (
                <div key={r.id} className="p-4 rounded-lg border flex gap-3 items-start">
                  <Badge className={REMARK_BADGE[r.remark_type]}>{REMARK_TYPE_LABEL[r.remark_type]}</Badge>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">{r.text}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {primaryRole !== "student" && (
                        <>За: <span className="font-medium">{r.student?.first_name} {r.student?.last_name}</span> · </>
                      )}
                      {r.subject?.name && <>{r.subject.name} · </>}
                      от {r.teacher?.first_name} {r.teacher?.last_name} · {formatDate(r.date)}
                      {r.created_at && <span className="ml-2">· създадено {formatDateTime(r.created_at)}</span>}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
