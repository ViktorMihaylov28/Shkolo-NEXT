// Оценки — Школо стил с draft режим: всичко се запазва само с floppy бутон
import { useEffect, useMemo, useState } from "react";
import { BookOpen, AlertCircle, CheckCircle2, MessageSquarePlus, Filter, X, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { gradeColor, GRADE_TYPE_LABEL, formatDate, formatDateTime, todayISO, dateToISO, fetchTeacherScheduleEntries, parseRoomGroup } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DatePicker } from "@/components/DatePicker";
import { SaveButton } from "@/components/SaveButton";
import { toast } from "sonner";

// Цветове на бутоните за оценки 2..6 (както в Школо)
const GRADE_BTN: Record<number, string> = {
  2: "bg-grade-fail hover:bg-grade-fail/90 text-white",
  3: "bg-grade-poor hover:bg-grade-poor/90 text-white",
  4: "bg-grade-average hover:bg-grade-average/90 text-white",
  5: "bg-grade-good hover:bg-grade-good/90 text-white",
  6: "bg-grade-excellent hover:bg-grade-excellent/90 text-white",
};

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

interface SchedItem {
  id: string;
  day_of_week: number;
  period: number;
  class_id: string;
  subject_id: string;
  subject: { name: string; color: string } | null;
  class: { name: string } | null;
}

interface StudentRow {
  user_id: string;
  profile: { first_name: string; last_name: string } | null;
  typeDraft?: string;
}

type AttKind = "present" | "absent" | "late";

export default function Grades() {
  const { user, primaryRole } = useAuth();
  const canEdit = primaryRole === "teacher" || primaryRole === "admin";

  // История
  const [grades, setGrades] = useState<any[]>([]);
  const [filteredGrades, setFilteredGrades] = useState<any[]>([]);
  const [filterDate, setFilterDate] = useState<Date | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Учителски workflow
  const [lessonDate, setLessonDate] = useState<Date>(new Date());
  const [daySchedule, setDaySchedule] = useState<SchedItem[]>([]);
  const [dayLessons, setDayLessons] = useState<Lesson[]>([]);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [studentGrades, setStudentGrades] = useState<Record<string, any[]>>({});
  const [origAbsences, setOrigAbsences] = useState<Record<string, AttKind>>({});

  // DRAFTS — нищо не отива в базата докато не се натисне floppy
  const [draftAtt, setDraftAtt] = useState<Record<string, AttKind>>({});
  const [draftGrade, setDraftGrade] = useState<Record<string, { value: number; type: string }>>({});

  // Стартиране на час
  const [pickSchedId, setPickSchedId] = useState<string>("");
  const [availableTopics, setAvailableTopics] = useState<{ id: string; order_no: number; title: string }[]>([]);
  const [pickTopicId, setPickTopicId] = useState<string>("");
  const [customTopic, setCustomTopic] = useState("");

  // Диалог за потвърждение на изтриване
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  // Диалог за отзив
  const [remarkOpen, setRemarkOpen] = useState(false);
  const [remarkStudent, setRemarkStudent] = useState<StudentRow | null>(null);

  // ============== ИСТОРИЯ ==============
  const loadGrades = async () => {
    setLoading(true);

    // Role-based filtering: get all student IDs visible to this user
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
      .from("grades")
      .select("id, value, grade_type, date, note, student_id, subject_id, teacher_id, lesson_id, created_at");
    if (visibleStudentIds !== null) {
      if (visibleStudentIds.length === 0) { setGrades([]); setLoading(false); return; }
      query = query.in("student_id", visibleStudentIds);
    }
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) { toast.error("Грешка: " + error.message); setLoading(false); return; }

    const subjectIds = [...new Set((data ?? []).map((g: any) => g.subject_id))];
    const lessonIds = [...new Set((data ?? []).map((g: any) => g.lesson_id).filter(Boolean))];
    const teacherIds = [...new Set((data ?? []).map((g: any) => g.teacher_id))];
    const studentIds = [...new Set((data ?? []).map((g: any) => g.student_id))];
    const allIds = [...teacherIds, ...studentIds];

    const [{ data: subjects }, { data: lessons }, { data: profiles }] = await Promise.all([
      supabase.from("subjects").select("id, name, color").in("id", subjectIds),
      lessonIds.length > 0
        ? supabase.from("lessons").select("id, date, period, topic").in("id", lessonIds)
        : Promise.resolve({ data: [] as any[] }),
      supabase.from("profiles").select("id, first_name, last_name").in("id", allIds),
    ]);

    const subjMap: Record<string, any> = {}; (subjects ?? []).forEach((s: any) => { subjMap[s.id] = s; });
    const lesMap: Record<string, any> = {}; (lessons ?? []).forEach((l: any) => { lesMap[l.id] = l; });
    const profMap: Record<string, any> = {}; (profiles ?? []).forEach((p: any) => { profMap[p.id] = p; });

    setGrades((data ?? []).map((g: any) => ({
      ...g,
      subject: subjMap[g.subject_id] ?? null,
      lesson: lesMap[g.lesson_id] ?? null,
      teacher: profMap[g.teacher_id] ?? null,
      student: profMap[g.student_id] ?? null,
    })));
    setLoading(false);
  };

  useEffect(() => {
    if (!filterDate) { setFilteredGrades(grades); return; }
    const ds = dateToISO(filterDate);
    setFilteredGrades(grades.filter((g) => g.date === ds));
  }, [grades, filterDate]);

  useEffect(() => { loadGrades(); }, [user]);

  const handleDeleteGrade = async (gradeId: string) => {
    setDeleteConfirmId(gradeId);
  };

  const confirmDeleteGrade = async () => {
    if (!deleteConfirmId) return;
    const { error } = await supabase.from("grades").delete().eq("id", deleteConfirmId);
    if (error) { toast.error("Грешка: " + error.message); setDeleteConfirmId(null); return; }
    toast.success("Оценката е изтрита");
    setDeleteConfirmId(null);
    loadGrades();
  };

  // ============== УЧИТЕЛ: дневна програма за избраната дата ==============
  const dowFromDate = (d: Date) => { const js = d.getDay(); return js === 0 ? 7 : js; };

  const loadTeacherDay = async () => {
    if (!canEdit || !user) return;
    const dow = dowFromDate(lessonDate);
    const dateISO = dateToISO(lessonDate);

    const sched = await fetchTeacherScheduleEntries(
      supabase, user.id,
      "id, day_of_week, period, class_id, subject_id, room",
      dow
    );

    const sIds = [...new Set(sched.map((s: any) => {
      const g = parseRoomGroup(s.room);
      return g && g.g2tid === user.id ? g.g2sid : s.subject_id;
    }))];
    const cIds = [...new Set(sched.map((s: any) => s.class_id))];
    const [{ data: subjs }, { data: cls }] = await Promise.all([
      supabase.from("subjects").select("id, name, color").in("id", [...sIds]),
      supabase.from("classes").select("id, name").in("id", cIds),
    ]);
    const sMap: Record<string, any> = {}; (subjs ?? []).forEach((s: any) => sMap[s.id] = s);
    const cMap: Record<string, any> = {}; (cls ?? []).forEach((c: any) => cMap[c.id] = c);
    setDaySchedule(sched.map((s: any) => {
      const g = parseRoomGroup(s.room);
      const sid = g && g.g2tid === user.id ? g.g2sid : s.subject_id;
      return { ...s, subject_id: sid, subject: sMap[sid] ?? null, class: cMap[s.class_id] ?? null };
    }));

    const { data: les } = await supabase
      .from("lessons")
      .select("id, topic, date, period, class_id, subject_id")
      .eq("teacher_id", user.id)
      .eq("date", dateISO)
      .order("period");
    const lsIds = [...new Set((les ?? []).map((l: any) => l.subject_id))];
    const lcIds = [...new Set((les ?? []).map((l: any) => l.class_id))];
    const [{ data: ls }, { data: lc }] = await Promise.all([
      supabase.from("subjects").select("id, name, color").in("id", lsIds),
      supabase.from("classes").select("id, name").in("id", lcIds),
    ]);
    const lsMap: Record<string, any> = {}; (ls ?? []).forEach((s: any) => lsMap[s.id] = s);
    const lcMap: Record<string, any> = {}; (lc ?? []).forEach((c: any) => lcMap[c.id] = c);
    setDayLessons((les ?? []).map((l: any) => ({ ...l, subject: lsMap[l.subject_id] ?? null, class: lcMap[l.class_id] ?? null })));

    // ако смениш датата – затвори активен час
    setActiveLesson(null);
  };
  useEffect(() => { loadTeacherDay(); }, [canEdit, user, lessonDate]);

  // Зареди ученици и съществуващи оценки/отсъствия за активен час
  useEffect(() => {
    if (!activeLesson) {
      setStudents([]); setStudentGrades({}); setOrigAbsences({});
      setDraftAtt({}); setDraftGrade({});
      return;
    }
    (async () => {
      const { data: studs } = await supabase.from("students").select("user_id").eq("class_id", activeLesson.class_id);
      const uIds = (studs ?? []).map((s: any) => s.user_id);
      const { data: profiles } = await supabase.from("profiles").select("id, first_name, last_name").in("id", uIds);
      const pMap: Record<string, any> = {}; (profiles ?? []).forEach((p: any) => pMap[p.id] = p);
      const sorted = (studs ?? []).map((s: any) => ({ ...s, profile: pMap[s.user_id] ?? null }))
        .sort((a: any, b: any) => (a.profile?.last_name ?? "").localeCompare(b.profile?.last_name ?? "", "bg"));
      setStudents(sorted as any);

      const { data: gs } = await supabase.from("grades").select("id, value, student_id").eq("lesson_id", activeLesson.id);
      const gMap: Record<string, any[]> = {};
      (gs ?? []).forEach((g: any) => { (gMap[g.student_id] ??= []).push(g); });
      setStudentGrades(gMap);

      const { data: abs } = await supabase.from("absences").select("student_id, absence_type").eq("lesson_id", activeLesson.id);
      const aMap: Record<string, AttKind> = {};
      (abs ?? []).forEach((a: any) => { aMap[a.student_id] = a.absence_type === "late" ? "late" : "absent"; });
      setOrigAbsences(aMap);
      setDraftAtt({}); setDraftGrade({});
    })();
  }, [activeLesson]);

  // Налични теми за избран час
  useEffect(() => {
    const sched = daySchedule.find((s) => s.id === pickSchedId);
    if (!sched) { setAvailableTopics([]); setPickTopicId(""); setCustomTopic(""); return; }
    (async () => {
      const { data: tps } = await supabase
        .from("curriculum_topics")
        .select("id, order_no, title")
        .eq("class_id", sched.class_id)
        .eq("subject_id", sched.subject_id)
        .order("order_no");
      const ids = (tps ?? []).map((t: any) => t.id);
      const taken = new Set<string>();
      if (ids.length > 0) {
        const { data: les } = await supabase.from("lessons").select("topic_id").in("topic_id", ids);
        (les ?? []).forEach((l: any) => l.topic_id && taken.add(l.topic_id));
      }
      setAvailableTopics((tps ?? []).filter((t: any) => !taken.has(t.id)));
      setPickTopicId(""); setCustomTopic("");
    })();
  }, [pickSchedId, daySchedule]);

  // ============== ДЕЙСТВИЯ ==============
  const startLesson = async () => {
    const sched = daySchedule.find((s) => s.id === pickSchedId);
    if (!sched || !user) { toast.error("Изберете час"); return; }
    let topicTitle = ""; let topicId: string | null = null;
    if (pickTopicId === "__custom__") {
      topicTitle = customTopic.trim();
      if (!topicTitle) { toast.error("Въведете тема"); return; }
    } else if (pickTopicId) {
      const t = availableTopics.find((x) => x.id === pickTopicId);
      if (!t) { toast.error("Изберете тема"); return; }
      topicTitle = t.title; topicId = t.id;
    } else { toast.error("Изберете тема"); return; }

    const { data, error } = await supabase.from("lessons").insert({
      teacher_id: user.id,
      class_id: sched.class_id,
      subject_id: sched.subject_id,
      schedule_id: sched.id,
      date: dateToISO(lessonDate),
      period: sched.period,
      topic: topicTitle,
      topic_id: topicId,
      status: "held",
    }).select("id, topic, date, period, class_id, subject_id").single();
    if (error) { toast.error(error.message); return; }

    const [{ data: subj }, { data: cl }] = await Promise.all([
      supabase.from("subjects").select("name, color").eq("id", data!.subject_id).single(),
      supabase.from("classes").select("name").eq("id", data!.class_id).single(),
    ]);
    (data as any).subject = subj; (data as any).class = cl;
    toast.success("Часът е започнат");
    setPickSchedId(""); setPickTopicId(""); setCustomTopic("");
    await loadTeacherDay();
    setActiveLesson(data as any);
  };

  // Запази всички промени (оценки + присъствие)
  const saveAll = async () => {
    if (!activeLesson || !user) return;

    // 1) Присъствие — diff с origAbsences
    const allTouched = new Set([...Object.keys(draftAtt), ...Object.keys(origAbsences)]);
    for (const sid of allTouched) {
      const next = draftAtt[sid] ?? (origAbsences[sid] ? origAbsences[sid] : "present");
      const orig = origAbsences[sid] ?? "present";
      if (next === orig) continue;
      // изтрий старо
      await supabase.from("absences").delete().eq("lesson_id", activeLesson.id).eq("student_id", sid);
      if (next !== "present") {
        const dbType = next === "absent" ? "unexcused" : "late";
        const { error } = await supabase.from("absences").insert({
          student_id: sid,
          subject_id: activeLesson.subject_id,
          teacher_id: user.id,
          absence_type: dbType as any,
          date: activeLesson.date,
          period: activeLesson.period,
          lesson_id: activeLesson.id,
        });
        if (error) { toast.error(error.message); return; }
      }
    }

    // 2) Нови оценки от draftGrade
    const gradeRows = Object.entries(draftGrade).map(([sid, g]) => ({
      student_id: sid,
      subject_id: activeLesson.subject_id,
      teacher_id: user.id,
      value: g.value,
      grade_type: g.type as any,
      date: activeLesson.date,
      lesson_id: activeLesson.id,
    }));
    if (gradeRows.length > 0) {
      const { error } = await supabase.from("grades").insert(gradeRows);
      if (error) { toast.error(error.message); return; }
    }

    // Симулиране на 3 секунди loader (по искане – минимална видимост)
    await new Promise((r) => setTimeout(r, 600));

    toast.success("Промените са запазени");
    // презареди
    const { data: gs } = await supabase.from("grades").select("id, value, student_id").eq("lesson_id", activeLesson.id);
    const gMap: Record<string, any[]> = {};
    (gs ?? []).forEach((g: any) => { (gMap[g.student_id] ??= []).push(g); });
    setStudentGrades(gMap);
    const { data: abs } = await supabase.from("absences").select("student_id, absence_type").eq("lesson_id", activeLesson.id);
    const aMap: Record<string, AttKind> = {};
    (abs ?? []).forEach((a: any) => { aMap[a.student_id] = a.absence_type === "late" ? "late" : "absent"; });
    setOrigAbsences(aMap);
    setDraftAtt({}); setDraftGrade({});
    loadGrades();
  };

  // ============== СТУДЕНТСКИ ИЗГЛЕД ==============
  const visibleGrades = primaryRole === "student"
    ? grades.filter((g) => g.student_id === user?.id)
    : filteredGrades;

  const avg = useMemo(() => {
    if (primaryRole !== "student") return null;
    const mine = grades.filter((g) => g.student_id === user?.id);
    if (mine.length === 0) return null;
    return (mine.reduce((s, g) => s + Number(g.value), 0) / mine.length).toFixed(2);
  }, [grades, primaryRole, user]);

  const pendingChanges = Object.keys(draftAtt).length + Object.keys(draftGrade).length;

  // ============== РЕНДЕР ==============
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Оценки</h1>
          <p className="text-muted-foreground mt-1">
            {canEdit ? "Започнете час и попълнете оценки и присъствие" : "Вашите оценки по предмети"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {avg !== null && (
            <Card className="px-6 py-3">
              <div className="text-xs text-muted-foreground">Среден успех</div>
              <div className="text-3xl font-bold text-primary">{avg}</div>
            </Card>
          )}
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <DatePicker date={filterDate} onSelect={setFilterDate} placeholder="Филтрирай по дата" />
            {filterDate && (
              <Button variant="ghost" size="sm" onClick={() => setFilterDate(undefined)} className="h-8 px-2 text-xs">
                Изчисти
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ============== УЧИТЕЛСКИ WORKFLOW ============== */}
      {canEdit && (
        <Card className="border-primary/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" /> Активиране на час
            </CardTitle>
            <CardDescription>
              Изберете дата и час, после изберете тема и натиснете <span className="inline-block">💾</span>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 md:grid-cols-[200px_1fr_1fr_auto] items-end">
              <div className="space-y-1">
                <Label className="text-xs">Дата</Label>
                <DatePicker date={lessonDate} onSelect={(d) => d && setLessonDate(d)} className="w-full" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Час</Label>
                <Select value={pickSchedId} onValueChange={setPickSchedId} disabled={daySchedule.length === 0}>
                  <SelectTrigger>
                    <SelectValue placeholder={daySchedule.length === 0 ? "Няма часове" : "Изберете час..."} />
                  </SelectTrigger>
                  <SelectContent>
                    {daySchedule
                      .filter((s) => !dayLessons.find((l) => l.period === s.period && l.class_id === s.class_id))
                      .map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.period}. час · {s.subject?.name} · {s.class?.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Тема (от програмата)</Label>
                <Select value={pickTopicId} onValueChange={setPickTopicId} disabled={!pickSchedId}>
                  <SelectTrigger>
                    <SelectValue placeholder={!pickSchedId ? "Първо изберете час" : "Изберете тема..."} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTopics.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.order_no}. {t.title}</SelectItem>
                    ))}
                    <SelectItem value="__custom__">✏️ Друга тема (свободен текст)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <SaveButton
                onSave={startLesson}
                disabled={!pickSchedId || !pickTopicId}
                label="Започни час"
                size="lg"
              />
              {pickTopicId === "__custom__" && (
                <div className="md:col-span-4 space-y-1">
                  <Label className="text-xs">Свободен текст за тема</Label>
                  <Input
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="напр. Повторение"
                    maxLength={200}
                    autoFocus
                  />
                </div>
              )}
            </div>

            {dayLessons.length === 0 && daySchedule.length === 0 && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>На избраната дата нямате часове по програма.</AlertDescription>
              </Alert>
            )}

            {dayLessons.length > 0 && (
              <div className="space-y-2 pt-2 border-t">
                <Label className="text-xs">Отворени часове на {formatDate(dateToISO(lessonDate))}</Label>
                <div className="flex flex-wrap gap-2">
                  {dayLessons.map((l) => (
                    <Button
                      key={l.id}
                      variant={activeLesson?.id === l.id ? "default" : "secondary"}
                      size="sm"
                      onClick={() => setActiveLesson(l)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      {l.period}. {l.subject?.name} · {l.class?.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ============== ШКОЛО ТАБЛИЦА ============== */}
      {canEdit && activeLesson && (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-lg flex items-center gap-2 flex-wrap">
                <span>{activeLesson.subject?.name} · {activeLesson.class?.name} · {activeLesson.period}. час</span>
                <Badge variant="secondary" className="text-[10px]">{formatDate(activeLesson.date)}</Badge>
              </CardTitle>
              <CardDescription className="mt-1">
                Тема: „{activeLesson.topic}" · {students.length} ученици
                {pendingChanges > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 text-warning font-medium">
                    · {pendingChanges} незапазени промени
                  </span>
                )}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <SaveButton onSave={saveAll} disabled={pendingChanges === 0} label="Запази промените" />
              <Button variant="outline" size="sm" onClick={() => setActiveLesson(null)} title="Затвори часа">
                <X className="h-4 w-4 mr-1" /> Затвори
              </Button>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {students.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                В този клас няма записани ученици.
              </p>
            ) : (
              <table className="w-full text-sm border-collapse min-w-[900px]">
                <thead className="bg-muted/50 border-y">
                  <tr>
                    <th className="text-left p-2 w-10">№</th>
                    <th className="text-left p-2 min-w-[200px]">Ученик</th>
                    <th className="text-center p-2 w-32">Отсъствие</th>
                    <th className="text-left p-2 min-w-[140px]">Текущи оценки</th>
                    <th className="text-center p-2 w-[280px]">Постави оценка</th>
                    <th className="text-left p-2 w-[140px]">Тип</th>
                    <th className="text-center p-2 w-20">Отзив</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Оценка за всички */}
                  <tr className="bg-primary/10 border-b font-medium">
                    <td colSpan={4} className="p-2 text-center text-primary">Оценка за всички</td>
                    <td className="p-2">
                      <div className="flex gap-1 justify-center">
                        {[2, 3, 4, 5, 6].map((v) => (
                          <button
                            key={v}
                            onClick={async () => {
                               if (!activeLesson || !user) { toast.error("Няма активен час"); return; }
                               const rows = students.map((s) => ({
                                 student_id: s.user_id,
                                 subject_id: activeLesson.subject_id,
                                 teacher_id: user.id,
                                 value: v,
                                 grade_type: s.typeDraft ?? "oral",
                                 date: activeLesson.date,
                                 lesson_id: activeLesson.id,
                               }));
                               const { error } = await supabase.from("grades").insert(rows);
                               if (error) { toast.error(error.message); return; }
                               toast.success("Оценките са запазени за всички");
                               const { data: gs } = await supabase.from("grades").select("id, value, student_id").eq("lesson_id", activeLesson.id);
                               const gMap: Record<string, any[]> = {};
                               (gs ?? []).forEach((g: any) => { (gMap[g.student_id] ??= []).push(g); });
                               setStudentGrades(gMap);
                             }}
                            className={`h-8 w-9 rounded font-bold text-sm ${GRADE_BTN[v]}`}
                          >{v}</button>
                        ))}
                      </div>
                    </td>
                    <td colSpan={2}></td>
                  </tr>

                  {students.map((s, idx) => {
                    const att = draftAtt[s.user_id] ?? origAbsences[s.user_id] ?? "present";
                    const present = att === "present";
                    const gs = studentGrades[s.user_id] ?? [];
                    const drg = draftGrade[s.user_id];
                    const localType = s.typeDraft ?? "oral";
                    return (
                      <tr key={s.user_id} className="border-b hover:bg-muted/30">
                        <td className="p-2 text-muted-foreground">{idx + 1}.</td>
                        <td className="p-2 font-medium">
                          {s.profile?.first_name} {s.profile?.last_name}
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1 justify-center">
                            {(["present", "absent", "late"] as AttKind[]).map((k) => {
                              const lbl = k === "present" ? "Прис" : k === "absent" ? "Отс" : "Закъс";
                              const cls = att === k
                                ? (k === "present" ? "bg-success text-success-foreground" : k === "absent" ? "bg-destructive text-destructive-foreground" : "bg-warning text-warning-foreground")
                                : "bg-muted text-muted-foreground hover:bg-muted/70";
                              return (
                                <button
                                  key={k}
                                  onClick={() => setDraftAtt((p) => ({ ...p, [s.user_id]: k }))}
                                  className={`px-2 py-1 rounded text-xs font-medium transition ${cls}`}
                                >{lbl}</button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-1">
                            {gs.length === 0 ? (
                              <span className="text-muted-foreground text-xs">—</span>
                            ) : gs.map((g) => (
                              <Badge key={g.id} className={`${gradeColor(Number(g.value))} font-bold`}>
                                {Number(g.value).toFixed(0)}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="p-2">
                           <div className="flex gap-1 justify-center items-center">
                             {[2, 3, 4, 5, 6].map((v) => {
                               const sel = drg?.value === v;
                               return (
                                  <button
                                    key={v}
                                    onClick={async () => {
                                      if (!activeLesson || !user) { toast.error("Няма активен час"); return; }
                                      const { error } = await supabase.from("grades").insert({
                                        student_id: s.user_id,
                                        subject_id: activeLesson.subject_id,
                                        teacher_id: user.id,
                                        value: v,
                                        grade_type: localType as any,
                                        date: activeLesson.date,
                                        lesson_id: activeLesson.id,
                                      });
                                      if (error) { toast.error(error.message); return; }
                                      toast.success("Оценката е запазена");
                                      // презареди текущите оценки
                                      const { data: gs } = await supabase.from("grades").select("id, value, student_id").eq("lesson_id", activeLesson.id);
                                      const gMap: Record<string, any[]> = {};
                                      (gs ?? []).forEach((g: any) => { (gMap[g.student_id] ??= []).push(g); });
                                      setStudentGrades(gMap);
                                    }}
                                    className={`h-8 w-9 rounded font-bold text-sm transition ${GRADE_BTN[v]} ${sel ? "ring-2 ring-offset-1 ring-primary" : ""}`}
                                    title={`Постави ${v}`}
                                  >{v}</button>
                               );
                             })}
                             {drg && (
                               <button
                                 onClick={() => setDraftGrade((p) => { const n = { ...p }; delete n[s.user_id]; return n; })}
                                 className="ml-1 text-muted-foreground hover:text-destructive"
                                 title="Откажи"
                               ><X className="h-4 w-4" /></button>
                             )}
                           </div>
                         </td>
                        <td className="p-2">
                          <Select
                            value={localType}
                            onValueChange={(v) => {
                              setStudents((prev) => prev.map((x) => x.user_id === s.user_id ? { ...x, typeDraft: v } : x));
                              setDraftGrade((p) => p[s.user_id] ? { ...p, [s.user_id]: { ...p[s.user_id], type: v } } : p);
                            }}
                          >
                            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {Object.entries(GRADE_TYPE_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-2 text-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => { setRemarkStudent(s); setRemarkOpen(true); }}
                            title="Отзив"
                          >
                            <MessageSquarePlus className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {/* ============== ИСТОРИЯ ============== */}
      <Card>
        <CardHeader>
          <CardTitle>История</CardTitle>
          <CardDescription>Общо: {visibleGrades.length}</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : visibleGrades.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">Няма оценки за показване</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canEdit && <TableHead>Ученик</TableHead>}
                    <TableHead>Предмет</TableHead>
                    <TableHead>Оценка</TableHead>
                    <TableHead>Тип</TableHead>
                    <TableHead>Дата на час</TableHead>
                    <TableHead>Дата на въвеждане</TableHead>
                    <TableHead>Учител</TableHead>
                    {primaryRole === "admin" && <TableHead className="w-16"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleGrades.map((g) => (
                    <TableRow key={g.id}>
                      {canEdit && <TableCell>{g.student?.first_name} {g.student?.last_name}</TableCell>}
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.subject?.color }} />
                          {g.subject?.name}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={`${gradeColor(Number(g.value))} font-bold text-base px-3`}>
                          {Number(g.value).toFixed(2)}
                        </Badge>
                      </TableCell>
                      <TableCell>{GRADE_TYPE_LABEL[g.grade_type]}</TableCell>
                      <TableCell>{formatDate(g.lesson?.date ?? g.date)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDateTime(g.created_at)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {g.teacher?.first_name} {g.teacher?.last_name}
                      </TableCell>
                      {primaryRole === "admin" && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => handleDeleteGrade(g.id)}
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

      {/* ============== ДИАЛОГ: ПОТВЪРЖДЕНИЕ ЗА ИЗТРИВАНЕ ============== */}
      <AlertDialog open={!!deleteConfirmId} onOpenChange={(v) => { if (!v) setDeleteConfirmId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Изтриване на оценка</AlertDialogTitle>
            <AlertDialogDescription>
              Сигурни ли сте, че искате да изтриете тази оценка? Това действие е необратимо.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отказ</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteGrade}>Изтрий</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ============== ДИАЛОГ: ОТЗИВ ============== */}
      <RemarkDialog
        open={remarkOpen}
        onOpenChange={(v) => { setRemarkOpen(v); if (!v) setRemarkStudent(null); }}
        student={remarkStudent}
        onSubmit={async (kind, text) => {
          if (!activeLesson || !remarkStudent) return;
          const { error } = await supabase.from("remarks").insert({
            student_id: remarkStudent.user_id,
            teacher_id: user!.id,
            subject_id: activeLesson.subject_id,
            lesson_id: activeLesson.id,
            remark_type: kind === "praise" || kind === "active" || kind === "homework_done" ? "praise" : "warning",
            text: `${REMARK_KIND_LABEL[kind]}${text ? ": " + text : ""}`,
            date: activeLesson.date,
          });
          if (error) { toast.error(error.message); return; }
          toast.success("Записано");
          setRemarkOpen(false);
          setRemarkStudent(null);
        }}
      />
    </div>
  );
}

// ============== Видове отзиви с FA икони ==============
type RemarkKind =
  | "praise" | "active" | "homework_done"
  | "warning" | "talking" | "phone" | "no_homework" | "late" | "disrespect";

const REMARK_KIND_LABEL: Record<RemarkKind, string> = {
  praise: "Похвала",
  active: "Активност в час",
  homework_done: "Перфектно домашно",
  warning: "Забележка",
  talking: "Говори в час",
  phone: "Използва телефон",
  no_homework: "Без домашно",
  late: "Закъснение",
  disrespect: "Неуважение",
};

const REMARK_KIND_ICON: Record<RemarkKind, string> = {
  praise: "fa-solid fa-thumbs-up",
  active: "fa-solid fa-hand",
  homework_done: "fa-solid fa-circle-check",
  warning: "fa-solid fa-triangle-exclamation",
  talking: "fa-solid fa-comments",
  phone: "fa-solid fa-mobile-screen",
  no_homework: "fa-solid fa-file-circle-xmark",
  late: "fa-solid fa-clock",
  disrespect: "fa-solid fa-face-angry",
};

const REMARK_KIND_COLOR: Record<RemarkKind, string> = {
  praise: "bg-success/15 text-success border-success/30 hover:bg-success/25",
  active: "bg-success/15 text-success border-success/30 hover:bg-success/25",
  homework_done: "bg-success/15 text-success border-success/30 hover:bg-success/25",
  warning: "bg-warning/15 text-warning border-warning/30 hover:bg-warning/25",
  talking: "bg-warning/15 text-warning border-warning/30 hover:bg-warning/25",
  phone: "bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/25",
  no_homework: "bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/25",
  late: "bg-warning/15 text-warning border-warning/30 hover:bg-warning/25",
  disrespect: "bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/25",
};

function RemarkDialog({
  open, onOpenChange, student, onSubmit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student: StudentRow | null;
  onSubmit: (kind: RemarkKind, text: string) => Promise<void>;
}) {
  const [kind, setKind] = useState<RemarkKind>("praise");
  const [text, setText] = useState("");
  useEffect(() => { if (open) { setKind("praise"); setText(""); } }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Отзив</DialogTitle>
          <DialogDescription>
            {student?.profile?.first_name} {student?.profile?.last_name}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Label>Вид отзив</Label>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(REMARK_KIND_LABEL) as RemarkKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`flex flex-col items-center gap-1 p-3 rounded-lg border transition text-xs font-medium ${REMARK_KIND_COLOR[k]} ${kind === k ? "ring-2 ring-primary" : ""}`}
              >
                <i className={`${REMARK_KIND_ICON[k]} text-lg`} aria-hidden="true" />
                <span>{REMARK_KIND_LABEL[k]}</span>
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <Label>Бележка (по желание)</Label>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={500} placeholder="Допълнителни детайли…" />
          </div>
        </div>
        <DialogFooter>
          <SaveButton onSave={() => onSubmit(kind, text)} label="Запази" />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
