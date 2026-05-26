import { useEffect, useState } from "react";
import { Plus, Save, BookOpen, AlertCircle, Filter, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { ABSENCE_TYPE_LABEL, ABSENCE_BADGE, formatDate, formatDateTime, todayISO } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DatePicker } from "@/components/DatePicker";
import { toast } from "sonner";

interface Lesson {
  id: string;
  topic: string;
  date: string;
  period: number;
  class_id: string;
  subject_id: string;
  class: { name: string } | null;
  subject: { name: string; color: string } | null;
}

export default function Absences() {
  const { user, primaryRole } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [todaysLessons, setTodaysLessons] = useState<Lesson[]>([]);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [classStudents, setClassStudents] = useState<any[]>([]);

  // Homeroom teacher info
  const [homeroomClassIds, setHomeroomClassIds] = useState<string[]>([]);

  const canEdit = primaryRole === "teacher" || primaryRole === "admin";
  const canExcuse = primaryRole === "admin"; // admin always can
  const isHomeroomTeacher = homeroomClassIds.length > 0;

  const [filteredRows, setFilteredRows] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);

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

  const load = async () => {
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

    let query = supabase.from("absences").select(
      "id, absence_type, date, period, note, student_id, subject_id, created_at"
    );
    if (visibleStudentIds !== null) {
      if (visibleStudentIds.length === 0) { setRows([]); setFilteredRows([]); setLoading(false); return; }
      query = query.in("student_id", visibleStudentIds);
    }
    const { data } = await query.order("date", { ascending: false });

    // Get subjects and profiles separately
    const subjectIds = [...new Set((data ?? []).map((r: any) => r.subject_id))];
    const studentIds = [...new Set((data ?? []).map((r: any) => r.student_id))];

    const { data: subjects } = await supabase.from("subjects").select("id, name").in("id", subjectIds);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name")
      .in("id", studentIds);

    const subjectMap: Record<string, any> = {};
    (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    const enriched = (data ?? []).map((r: any) => ({
      ...r,
      subject: subjectMap[r.subject_id] ?? null,
      student: profileMap[r.student_id] ?? null,
    }));

    setRows(enriched);
    setLoading(false);

    // Check if current user is a homeroom teacher
    if (user && (primaryRole === "teacher" || primaryRole === "admin")) {
      const { data: myClasses } = await supabase
        .from("classes")
        .select("id")
        .eq("homeroom_teacher_id", user.id);
      setHomeroomClassIds((myClasses ?? []).map((c: any) => c.id));
    }
  };

  useEffect(() => { load(); }, [user]);

  const handleDeleteAbsence = async (absenceId: string) => {
    if (!confirm("Сигурни ли сте, че искате да изтриете това отсъствие?")) return;
    const { error } = await supabase.from("absences").delete().eq("id", absenceId);
    if (error) { toast.error("Грешка: " + error.message); return; }
    toast.success("Отсъствието е изтрито");
    load();
  };

  const handleExcuseAbsence = async (absenceId: string) => {
    const { error } = await supabase.from("absences").update({ absence_type: "excused" }).eq("id", absenceId);
    if (error) { toast.error("Грешка: " + error.message); return; }
    toast.success("Отсъствието е извинено");
    load();
  };

  // Load homeroom students for excuse check
  const [homeroomStudentIds, setHomeroomStudentIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (homeroomClassIds.length === 0) { setHomeroomStudentIds(new Set()); return; }
    (async () => {
      const { data } = await supabase.from("students").select("user_id").in("class_id", homeroomClassIds);
      setHomeroomStudentIds(new Set((data ?? []).map((s: any) => s.user_id)));
    })();
  }, [homeroomClassIds]);

  useEffect(() => {
    if (!canEdit || !user) return;
    supabase
      .from("lessons")
      .select("id, topic, date, period, class_id, subject_id")
      .eq("teacher_id", user.id)
      .eq("date", todayISO())
      .order("period")
      .then(async ({ data }) => {
        // Get subjects and classes separately
        const subjectIds = [...new Set((data ?? []).map((l: any) => l.subject_id))];
        const classIds = [...new Set((data ?? []).map((l: any) => l.class_id))];
        const { data: subjects } = await supabase.from("subjects").select("id, name, color").in("id", subjectIds);
        const { data: classes } = await supabase.from("classes").select("id, name").in("id", classIds);
        const subjectMap: Record<string, any> = {};
        (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
        const classMap: Record<string, any> = {};
        (classes ?? []).forEach((c: any) => { classMap[c.id] = c; });
        const enriched = (data ?? []).map((l: any) => ({
          ...l,
          subject: subjectMap[l.subject_id] ?? null,
          class: classMap[l.class_id] ?? null,
        }));
        setTodaysLessons(enriched as any);
      });
  }, [canEdit, user, open]);

  useEffect(() => {
    if (!activeLesson) { setClassStudents([]); return; }
    (async () => {
      const { data: studs } = await supabase
        .from("students")
        .select("user_id")
        .eq("class_id", activeLesson.class_id);
      
      // Зареди профили отделно
      const userIds = (studs ?? []).map((s: any) => s.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, first_name, last_name")
        .in("id", userIds);
      const profileMap: Record<string, { first_name: string; last_name: string }> = {};
      (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });
      
      const enriched = (studs ?? []).map((s: any) => ({
        ...s,
        profile: profileMap[s.user_id] ?? null,
      }));
      
      setClassStudents(enriched);
    })();
  }, [activeLesson]);

  const visible = primaryRole === "student" ? rows.filter((r) => r.student_id === user?.id) : filteredRows;
  const counts = {
    excused: visible.filter((r) => r.absence_type === "excused").length,
    unexcused: visible.filter((r) => r.absence_type === "unexcused").length,
    late: visible.filter((r) => r.absence_type === "late").length,
  };

  // Променлива за отобразяване на таблицата - използваме filteredRows за админ/учител
  const displayRows = primaryRole === "student" ? rows.filter((r) => r.student_id === user?.id) : filteredRows;

  const handleAdd = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeLesson) {
      toast.error("Първо изберете отворен час");
      return;
    }
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("absences").insert({
      student_id: fd.get("student_id") as string,
      subject_id: activeLesson.subject_id,
      teacher_id: user!.id,
      absence_type: fd.get("absence_type") as any,
      date: activeLesson.date,
      period: activeLesson.period,
      note: (fd.get("note") as string) || null,
      lesson_id: activeLesson.id,
    });
    if (error) toast.error(error.message);
    else { toast.success("Записано"); setOpen(false); load(); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Отсъствия</h1>
        <p className="text-muted-foreground mt-1">История на отсъствия и закъснения</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Извинени</p><p className="text-2xl font-bold text-success">{counts.excused}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Неизвинени</p><p className="text-2xl font-bold text-destructive">{counts.unexcused}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Закъснения</p><p className="text-2xl font-bold text-warning">{counts.late}</p></CardContent></Card>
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

      {canEdit && (
        <Card className="border-primary/30 bg-primary-soft/30">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4" /> Активен час
            </CardTitle>
            <CardDescription>Маркирайте отсъствия само за отворен час от днес.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {todaysLessons.length === 0 ? (
              <Alert><AlertCircle className="h-4 w-4" /><AlertDescription>Няма отворени часове за днес.</AlertDescription></Alert>
            ) : (
              <>
                <Select value={activeLesson?.id ?? ""} onValueChange={(v) => setActiveLesson(todaysLessons.find((l) => l.id === v) ?? null)}>
                  <SelectTrigger><SelectValue placeholder="Изберете отворен час" /></SelectTrigger>
                  <SelectContent>
                    {todaysLessons.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.period}. час · {l.subject?.name} · {l.class?.name} — {l.topic}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Dialog open={open} onOpenChange={setOpen}>
                  <DialogTrigger asChild>
                    <Button disabled={!activeLesson}><Plus className="h-4 w-4 mr-2" />Маркирай отсъствие</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Ново отсъствие</DialogTitle>
                      <DialogDescription>
                        Час: {activeLesson?.subject?.name} · {activeLesson?.class?.name}
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAdd} className="space-y-4">
                      <div className="space-y-2">
                        <Label>Ученик</Label>
                        <Select name="student_id" required>
                          <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                          <SelectContent>
                            {classStudents.map((s) => <SelectItem key={s.user_id} value={s.user_id}>{s.profile?.first_name} {s.profile?.last_name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Тип</Label>
                        <Select name="absence_type" defaultValue="unexcused">
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(ABSENCE_TYPE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Бележка</Label>
                        <Textarea name="note" rows={2} maxLength={300} />
                      </div>
                      <DialogFooter><Button type="submit"><Save className="h-4 w-4 mr-2" />Запази</Button></DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>История</CardTitle><CardDescription>Общо: {displayRows.length}</CardDescription></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-32" /> : displayRows.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">Няма отсъствия 🎉</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canEdit && <TableHead>Ученик</TableHead>}
                    <TableHead>Дата</TableHead>
                    <TableHead>Тип</TableHead>
                    <TableHead>Предмет</TableHead>
                    <TableHead>Час</TableHead>
                    <TableHead className="hidden md:table-cell">Създадено</TableHead>
                    <TableHead>Бележка</TableHead>
                    {(primaryRole === "admin" || (canEdit && isHomeroomTeacher)) && <TableHead className="w-24"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayRows.map((r) => (
                    <TableRow key={r.id}>
                      {canEdit && <TableCell>{r.student?.first_name} {r.student?.last_name}</TableCell>}
                      <TableCell>{formatDate(r.date)}</TableCell>
                      <TableCell><Badge className={ABSENCE_BADGE[r.absence_type]}>{ABSENCE_TYPE_LABEL[r.absence_type]}</Badge></TableCell>
                      <TableCell>{r.subject?.name ?? "—"}</TableCell>
                      <TableCell>{r.period ?? "—"}</TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{formatDateTime(r.created_at)}</TableCell>
                      <TableCell className="text-muted-foreground text-sm max-w-xs truncate">{r.note ?? "—"}</TableCell>
                      <TableCell className="w-24">
                        <div className="flex gap-1">
                          {(primaryRole === "admin" || homeroomStudentIds.has(r.student_id)) && r.absence_type === "unexcused" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-success hover:text-success hover:bg-success/10 h-8 px-2"
                              onClick={() => handleExcuseAbsence(r.id)}
                              title="Извини"
                            >
                              <BookOpen className="h-3.5 w-3.5 mr-1" />Извини
                            </Button>
                          )}
                          {primaryRole === "admin" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 px-2"
                              onClick={() => handleDeleteAbsence(r.id)}
                              title="Изтрий"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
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
