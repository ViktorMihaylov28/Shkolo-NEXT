import { useEffect, useMemo, useState } from "react";
import { Save, X, MessageSquarePlus, Laptop, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { todayISO, gradeColor, formatDate, formatDateTime, fetchTeacherScheduleEntries, parseRoomGroup, teacherGroupInSchedule, decodeStudentNumber } from "@/lib/school";
import { useTimeSlots } from "@/contexts/TimeSlotsContext";

const GRADE_BTN: Record<number, string> = {
  2: "bg-red-100 text-red-800 border-red-300 hover:bg-red-200 border",
  3: "bg-orange-100 text-orange-800 border-orange-300 hover:bg-orange-200 border",
  4: "bg-yellow-100 text-yellow-800 border-yellow-300 hover:bg-yellow-200 border",
  5: "bg-green-100 text-green-800 border-green-300 hover:bg-green-200 border",
  6: "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200 border",
};

const LESSON_TYPE_LABEL: Record<string, string> = {
  nz: "НЗ — Нови знания",
  upr: "УПР — Упражнение",
  pk: "ПК — Проверка и контрол",
  os: "ОС — Обобщение и систематизация",
  k: "К — Комбиниран",
  d: "Д — Друг",
};

const GRADE_TYPE_LABEL: Record<string, string> = {
  control: "Контролно",
  exam: "Класна",
  homework: "Домашно",
  oral: "Устно",
  project: "Проект",
};

type AttKind = "present" | "absent" | "late";

export default function MyLesson() {
  const { user } = useAuth();
  const { slots } = useTimeSlots();
  const [teacherProfile, setTeacherProfile] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [daySchedule, setDaySchedule] = useState<any[]>([]);
  const [pickSchedId, setPickSchedId] = useState<string>("");
  const [held, setHeld] = useState(false);
  const [educationType, setEducationType] = useState<"present" | "online">("present");
  const [lessonType, setLessonType] = useState("nz");
  const [pickTopicId, setPickTopicId] = useState<string>("__custom__");
  const [customTopic, setCustomTopic] = useState("");
  const [homeworkText, setHomeworkText] = useState("");
  const [homeworkDueDate, setHomeworkDueDate] = useState("");
  const [homeworkFileName, setHomeworkFileName] = useState("");
  const [students, setStudents] = useState<any[]>([]);
  const [studentGrades, setStudentGrades] = useState<Record<string, any[]>>({});
  const [draftAtt, setDraftAtt] = useState<Record<string, AttKind>>({});
  const [origAbsences, setOrigAbsences] = useState<Record<string, AttKind>>({});
  const [draftGrade, setDraftGrade] = useState<Record<string, { value: number; type: string }>>({});
  const [availableTopics, setAvailableTopics] = useState<any[]>([]);
  const [activeLesson, setActiveLesson] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [remarkOpen, setRemarkOpen] = useState(false);
  const [remarkStudent, setRemarkStudent] = useState<any>(null);
  const [remarkText, setRemarkText] = useState("");
  // Среден успех
  const [allGrades, setAllGrades] = useState<Record<string, any[]>>({}); // student_id → grades[]
  const [terms, setTerms] = useState<any[]>([]);

  // Load teacher profile
  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).single()
      .then(({ data }) => setTeacherProfile(data));
  }, [user]);

  // Load schedule for selected date
  useEffect(() => {
    if (!user || !selectedDate) return;
    const d = new Date(selectedDate + "T12:00:00");
    const dow = d.getDay() === 0 ? 7 : d.getDay();
    setPickSchedId("");
    setActiveLesson(null);
    setStudents([]);
    setStudentGrades({});
    setOrigAbsences({});
    setDraftAtt({});
    setDraftGrade({});
    setAvailableTopics([]);
    setHeld(false);

    const loadSched = async () => {
      const raw = await fetchTeacherScheduleEntries(
        supabase, user.id,
        "id, period, class_id, subject_id, room, classes(name), subjects(name, color)",
        dow
      );

      // За group2 записи – преопределяме subject_id и subjects с група 2
      const augmented = await Promise.all(raw.map(async (entry: any) => {
        const g = parseRoomGroup(entry.room);
        if (g && g.g2tid === user.id) {
          const { data: g2subj } = await supabase
            .from("subjects")
            .select("name, color")
            .eq("id", g.g2sid)
            .single();
          return {
            ...entry,
            subject_id: g.g2sid,
            subjects: g2subj ?? { name: "?", color: "#ccc" },
            _isGroup2: true as const,
          };
        }
        return { ...entry, _isGroup2: false as const };
      }));

      setDaySchedule(augmented);
    };
    loadSched();
  }, [user, selectedDate]);

  // When schedule entry selected, load students + topics + existing lesson
  useEffect(() => {
    if (!pickSchedId || !user) return;
    const sched = daySchedule.find((s) => s.id === pickSchedId);
    if (!sched) return;
    loadLessonData(sched);
  }, [pickSchedId]);

  const loadLessonData = async (sched: any) => {
    setLoading(true);
    try {
      // Check if lesson already exists (група 2 има собствен урок с различен teacher_id)
      const { data: existing } = await supabase
        .from("lessons")
        .select("*")
        .eq("schedule_id", sched.id)
        .eq("teacher_id", user.id)
        .eq("date", selectedDate)
        .limit(1);
      const lesson = existing?.[0] ?? null;
      setActiveLesson(lesson);

      if (lesson) {
        const notes = lesson.notes ? JSON.parse(lesson.notes) : {};
        setHeld(lesson.status === "held");
        setEducationType(notes.educationType ?? "present");
        setLessonType(notes.lessonType ?? "nz");
        setPickTopicId(lesson.topic_id ?? "__custom__");
        setCustomTopic(lesson.topic_id ? "" : lesson.topic);
        setHomeworkText(notes.homeworkText ?? "");
        setHomeworkDueDate(notes.homeworkDueDate ?? "");
        setHomeworkFileName(notes.homeworkFileName ?? "");
      } else {
        setHeld(false);
        setEducationType("present");
        setLessonType("nz");
        setPickTopicId("__custom__");
        setCustomTopic("");
        setHomeworkText("");
        setHomeworkDueDate("");
        setHomeworkFileName("");
      }

      // Load students
      const { data: studs } = await supabase
        .from("students")
        .select("user_id, student_number")
        .eq("class_id", sched.class_id);
      let studIds = (studs ?? []).map((s: any) => s.user_id);

      // Ако записът е с групи – филтрираме само учениците от съответната група
      const tGroup = teacherGroupInSchedule(sched, user!.id);
      if (tGroup) {
        const groupStuds = (studs ?? []).filter((s: any) => {
          return decodeStudentNumber(s.student_number ?? "").group === tGroup;
        });
        studIds = groupStuds.map((s: any) => s.user_id);
      }

      const { data: sprofiles } = studIds.length > 0
        ? await supabase.from("profiles").select("id, first_name, last_name").in("id", studIds)
        : { data: [] };
      const sprofileMap: Record<string, any> = {};
      (sprofiles ?? []).forEach((p: any) => { sprofileMap[p.id] = p; });
      const sList = (studs ?? []).map((s: any) => ({
        user_id: s.user_id,
        first_name: sprofileMap[s.user_id]?.first_name ?? "",
        last_name: sprofileMap[s.user_id]?.last_name ?? "",
        typeDraft: "oral",
      }));
      setStudents(sList);
      setDraftGrade({});
      setDraftAtt({});

      // Load ALL grades for this subject+students (term and overall averages)
      const { data: allG } = await supabase
        .from("grades")
        .select("id, value, student_id, date")
        .eq("subject_id", sched.subject_id)
        .in("student_id", studIds)
        .order("created_at");
      const allGMap: Record<string, any[]> = {};
      (allG ?? []).forEach((g: any) => { (allGMap[g.student_id] ??= []).push(g); });
      setAllGrades(allGMap);

      // Load terms for term-based averaging
      if (terms.length === 0) {
        const { data: tms } = await supabase.from("terms").select("*").order("start_date");
        setTerms(tms ?? []);
      }

      // Load existing lesson grades
      const gid = lesson?.id;
      if (gid) {
        const { data: gs } = await supabase
          .from("grades")
          .select("id, value, student_id")
          .eq("lesson_id", gid);
        const gMap: Record<string, any[]> = {};
        (gs ?? []).forEach((g: any) => { (gMap[g.student_id] ??= []).push(g); });
        setStudentGrades(gMap);

        // Load existing absences
        const { data: abs } = await supabase
          .from("absences")
          .select("student_id, absence_type")
          .eq("lesson_id", gid);
        const aMap: Record<string, AttKind> = {};
        (abs ?? []).forEach((a: any) => { aMap[a.student_id] = a.absence_type === "late" ? "late" : "absent"; });
        setOrigAbsences(aMap);
      } else {
        setStudentGrades({});
        setOrigAbsences({});
      }

      // Load curriculum topics
      const { data: tps } = await supabase
        .from("curriculum_topics")
        .select("id, order_no, title")
        .eq("class_id", sched.class_id)
        .eq("subject_id", sched.subject_id)
        .order("order_no");

      if (tps && tps.length > 0) {
        const ids = tps.map((t: any) => t.id);
        let lesQuery = supabase
          .from("lessons")
          .select("topic_id, date")
          .in("topic_id", ids)
          .order("date", { ascending: false });
        if (lesson?.id) lesQuery = lesQuery.neq("id", lesson.id);
        const { data: les } = await lesQuery;

        const takenMap: Record<string, number> = {};
        (les ?? []).forEach((l: any, i: number) => {
          if (!takenMap[l.topic_id]) takenMap[l.topic_id] = i + 1;
        });

        // Last 5 unique taken topic_ids
        const last5 = new Set(Object.keys(takenMap).slice(0, 5));

        setAvailableTopics(tps.map((t: any) => ({
          ...t,
          taken: takenMap[t.id] != null,
          last5: last5.has(t.id),
        })));
      } else {
        setAvailableTopics([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredTopics = useMemo(() => {
    return availableTopics.filter((t) => !t.taken || t.last5);
  }, [availableTopics]);

  const pendingChanges = Object.keys(draftAtt).length + Object.keys(draftGrade).length;

  // Пресмята среден успех за ученик (с опция за включване на draft оценка)
  const computeAvg = (grades: any[], draftVal?: number): number => {
    const vals = [...grades.map((g: any) => Number(g.value))];
    if (draftVal !== undefined) vals.push(draftVal);
    if (vals.length === 0) return 0;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  const computeStudentAverages = (studentId: string) => {
    const all = allGrades[studentId] ?? [];
    const drg = draftGrade[studentId];
    const draftVal = drg?.value;

    const overall = computeAvg(all, draftVal);

    // Term averages
    let term1 = 0, term2 = 0;
    if (terms.length >= 2) {
      const t1Start = new Date(terms[0].start_date);
      const t1End = new Date(terms[0].end_date);
      const t2Start = new Date(terms[1].start_date);
      const t2End = new Date(terms[1].end_date);
      const t1Grades = all.filter((g: any) => {
        const d = new Date(g.date);
        return d >= t1Start && d <= t1End;
      });
      const t2Grades = all.filter((g: any) => {
        const d = new Date(g.date);
        return d >= t2Start && d <= t2End;
      });
      term1 = computeAvg(t1Grades, draftVal && (!all.some((g: any) => {
        const d = new Date(g.date);
        return d >= t1Start && d <= t1End;
      })) ? draftVal : undefined);
      term2 = computeAvg(t2Grades, draftVal && (!all.some((g: any) => {
        const d = new Date(g.date);
        return d >= t2Start && d <= t2End;
      })) ? draftVal : undefined);
    }
    // Annual = average of all grades (or weighted by term if terms exist)
    const annual = terms.length >= 2 && term1 > 0 && term2 > 0
      ? (term1 + term2) / 2
      : overall;

    return { overall, term1, term2, annual };
  };

  const sched = daySchedule.find((s) => s.id === pickSchedId);
  const subjectName = sched?.subjects?.name ?? "";
  const className = sched?.classes?.name ?? "";

  const handleSave = async () => {
    if (!user || !sched) { toast.error("Изберете час от разписанието"); return; }
    setSaving(true);
    try {
      let topicTitle = "";
      let topicId: string | null = null;
      if (pickTopicId === "__custom__") {
        topicTitle = customTopic.trim();
        if (!topicTitle && held) { toast.error("Въведете тема"); setSaving(false); return; }
      } else if (pickTopicId) {
        const t = availableTopics.find((x) => x.id === pickTopicId);
        if (t) { topicTitle = t.title; topicId = t.id; }
      }

      const notes = JSON.stringify({
        educationType,
        lessonType,
        homeworkText: homeworkText.trim(),
        homeworkDueDate,
        homeworkFileName,
      });

      let lessonId = activeLesson?.id;

      if (!activeLesson) {
        const { data, error } = await supabase.from("lessons").insert({
          teacher_id: user.id,
          class_id: sched.class_id,
          subject_id: sched.subject_id,
          schedule_id: sched.id,
          date: selectedDate,
          period: sched.period,
          topic: topicTitle || "Час",
          topic_id: topicId,
          status: held ? "held" : "planned",
          notes,
        }).select("id").single();
        if (error) { toast.error(error.message); setSaving(false); return; }
        lessonId = data.id;
        setActiveLesson({ id: data.id, topic: topicTitle || "Час", ...sched });
      } else {
        const { error } = await supabase.from("lessons").update({
          topic: topicTitle || activeLesson.topic,
          topic_id: topicId,
          status: held ? "held" : "planned",
          notes,
        }).eq("id", activeLesson.id);
        if (error) { toast.error(error.message); setSaving(false); return; }
      }

      // Save attendance
      if (lessonId) {
        const allTouched = new Set([...Object.keys(draftAtt), ...Object.keys(origAbsences)]);
        for (const sid of allTouched) {
          const next = draftAtt[sid] ?? (origAbsences[sid] ?? "present");
          const orig = origAbsences[sid] ?? "present";
          if (next === orig) continue;
          await supabase.from("absences").delete().eq("lesson_id", lessonId).eq("student_id", sid);
          if (next !== "present") {
            const dbType = next === "absent" ? "unexcused" : "late";
            await supabase.from("absences").insert({
              student_id: sid,
              subject_id: sched.subject_id,
              teacher_id: user.id,
              absence_type: dbType as any,
              date: selectedDate,
              period: sched.period,
              lesson_id: lessonId,
            });
          }
        }

        // Save new grades
        const gradeRows = Object.entries(draftGrade).map(([sid, g]) => ({
          student_id: sid,
          subject_id: sched.subject_id,
          teacher_id: user.id,
          value: g.value,
          grade_type: g.type as any,
          date: selectedDate,
          lesson_id: lessonId,
        }));
        if (gradeRows.length > 0) {
          const { error } = await supabase.from("grades").insert(gradeRows);
          if (error) { toast.error(error.message); setSaving(false); return; }
        }
      }

      // Reload
      setActiveLesson((prev: any) => prev ? { ...prev, topic: topicTitle || prev.topic, status: held ? "held" : "planned" } : prev);
      const { data: gs } = await supabase.from("grades").select("id, value, student_id").eq("lesson_id", lessonId);
      const gMap: Record<string, any[]> = {};
      (gs ?? []).forEach((g: any) => { (gMap[g.student_id] ??= []).push(g); });
      setStudentGrades(gMap);
      const { data: abs } = await supabase.from("absences").select("student_id, absence_type").eq("lesson_id", lessonId);
      const aMap: Record<string, AttKind> = {};
      (abs ?? []).forEach((a: any) => { aMap[a.student_id] = a.absence_type === "late" ? "late" : "absent"; });
      setOrigAbsences(aMap);
      setDraftAtt({});
      setDraftGrade({});

      toast.success("Промените са запазени");
    } finally {
      setSaving(false);
    }
  };

  const handleRemarkSubmit = async (kind: string, text: string) => {
    if (!remarkStudent || !activeLesson || !user) return;
    const { error } = await supabase.from("remarks").insert({
      student_id: remarkStudent.user_id,
      teacher_id: user.id,
      lesson_id: activeLesson.id,
      remark_type: kind as any,
      text,
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Отзивът е запазен");
    setRemarkOpen(false);
    setRemarkStudent(null);
    setRemarkText("");
  };

  const fieldsDisabled = !held || !pickSchedId;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Моят час
            {teacherProfile && (
              <span className="text-muted-foreground font-normal text-2xl ml-2">
                · {teacherProfile.first_name} {teacherProfile.last_name}
              </span>
            )}
          </h1>
          <p className="text-muted-foreground mt-1">Управление на часа</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Дата</Label>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-44"
            />
          </div>
          <Button onClick={handleSave} disabled={!pickSchedId || saving} className="mt-5">
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Запази промените
          </Button>
        </div>
      </div>

      {/* Schedule selector */}
      <Card>
        <CardContent className="pt-6">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Изберете час от разписанието за {formatDate(selectedDate)}</Label>
            <Select value={pickSchedId} onValueChange={setPickSchedId}>
              <SelectTrigger className="w-full max-w-xl">
                <SelectValue placeholder="Изберете час" />
              </SelectTrigger>
              <SelectContent>
                {daySchedule.length === 0 && (
                  <SelectItem value="__none__" disabled>Няма часове за този ден</SelectItem>
                )}
                {daySchedule.map((s) => {
                  const slot = slots.find((t) => t.period === s.period);
                  const g = teacherGroupInSchedule(s, user!.id);
                  const groupLabel = g ? ` · Група ${g}` : "";
                  return (
                    <SelectItem key={s.id} value={s.id}>
                      Час {s.period} / {slot?.start ?? ""} – {s.classes?.name} · {s.subjects?.name}{groupLabel}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Warning */}
      <Alert className="border-yellow-300 bg-yellow-50 text-yellow-800">
        <AlertCircle className="h-4 w-4 text-yellow-600" />
        <AlertDescription className="font-medium">
          Промените се запазват само след натискане на "Запази промените". Не затваряйте страницата преди това.
        </AlertDescription>
      </Alert>

      {/* Held slider + locked section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Настройки на часа</CardTitle>
          <CardDescription>Маркирайте часа като взет, за да отключите настройките</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Slider */}
          <div className="flex items-center gap-4 pb-4 border-b">
            <Label htmlFor="held-switch" className="text-base font-semibold cursor-pointer">
              Маркирай часа като взет
            </Label>
            <Switch
              id="held-switch"
              checked={held}
              onCheckedChange={setHeld}
            />
            <Badge variant={held ? "default" : "secondary"} className="text-xs">
              {held ? "Часът е взет" : "Не е взет"}
            </Badge>
          </div>

          {/* Education type */}
          <div className="space-y-2">
            <Label>Вид обучение</Label>
            <div className="flex items-center gap-3">
              <Select
                value={educationType}
                onValueChange={(v: "present" | "online") => setEducationType(v)}
                disabled={fieldsDisabled}
              >
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="present">Присъствено</SelectItem>
                  <SelectItem value="online">Онлайн</SelectItem>
                </SelectContent>
              </Select>
              {educationType === "online" && (
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground bg-muted px-3 py-1.5 rounded-md">
                  <Laptop className="h-4 w-4" />
                  <span>Онлайн час</span>
                </div>
              )}
            </div>
          </div>

          {/* Topic */}
          <div className="space-y-2">
            <Label>Тема на часа</Label>
            <Select
              value={pickTopicId}
              onValueChange={(v) => { setPickTopicId(v); if (v !== "__custom__") setCustomTopic(""); }}
              disabled={fieldsDisabled}
            >
              <SelectTrigger className="w-full max-w-xl">
                <SelectValue placeholder="Изберете тема" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {filteredTopics.map((t) => (
                  <SelectItem key={t.id} value={t.id} className={t.taken ? "bg-green-50 data-[highlighted]:bg-green-100" : ""}>
                    <span className="flex items-center gap-2">
                      {t.taken && <span className="text-green-600 text-xs">✓</span>}
                      {t.order_no}. {t.title}
                    </span>
                  </SelectItem>
                ))}
                <SelectItem value="__custom__">✏️ Друга тема (свободен текст)</SelectItem>
              </SelectContent>
            </Select>
            {pickTopicId === "__custom__" && (
              <Input
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Въведете тема..."
                maxLength={200}
                disabled={fieldsDisabled}
                className="max-w-xl mt-2"
              />
            )}
          </div>

          {/* Lesson type */}
          <div className="space-y-2">
            <Label>Вид на урока</Label>
            <Select value={lessonType} onValueChange={setLessonType} disabled={fieldsDisabled}>
              <SelectTrigger className="w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(LESSON_TYPE_LABEL).map(([k, l]) => (
                  <SelectItem key={k} value={k}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Homework */}
          <div className="space-y-3 border-t pt-4">
            <Label className="text-base font-semibold">Домашна работа</Label>
            <Textarea
              value={homeworkText}
              onChange={(e) => setHomeworkText(e.target.value)}
              placeholder="Описание на домашната работа..."
              rows={2}
              disabled={fieldsDisabled}
              className="max-w-xl"
            />
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1">
                <Label className="text-xs">Дата за предаване</Label>
                <Input
                  type="date"
                  value={homeworkDueDate}
                  onChange={(e) => setHomeworkDueDate(e.target.value)}
                  disabled={fieldsDisabled}
                  className="w-44"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Прикачен файл</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setHomeworkFileName(file.name);
                    }}
                    disabled={fieldsDisabled}
                    className="w-60"
                  />
                  {homeworkFileName && (
                    <Badge variant="secondary" className="text-xs">{homeworkFileName}</Badge>
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Student table */}
      {pickSchedId && (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-lg flex items-center gap-2 flex-wrap">
                <span>{subjectName} · {className} · Час {sched?.period}</span>
                {sched && teacherGroupInSchedule(sched, user!.id) && (
                  <Badge>Група {teacherGroupInSchedule(sched, user!.id)}</Badge>
                )}
                <Badge variant="secondary" className="text-[10px]">{formatDate(selectedDate)}</Badge>
                {activeLesson?.created_at && <span className="text-[10px] text-muted-foreground ml-2">· създадено {formatDateTime(activeLesson.created_at)}</span>}
              </CardTitle>
              <CardDescription className="mt-1">
                {students.length} ученици
                {pendingChanges > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 text-warning font-medium">
                    · {pendingChanges} незапазени промени
                  </span>
                )}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : students.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">Няма ученици в този клас</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="text-left p-2 font-semibold">№</th>
                      <th className="text-left p-2 font-semibold">Ученик</th>
                      <th className="text-center p-2 w-32">Отсъствие</th>
                      <th className="text-left p-2 min-w-[140px]">Текущи оценки</th>
                      <th className="text-center p-2 w-[90px]">Ср. успех</th>
                      <th className="text-center p-2 w-[280px]">Постави оценка</th>
                      <th className="text-left p-2 w-[140px]">Тип</th>
                      <th className="text-center p-2 w-20">Отзив</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Bulk grade row */}
                    <tr className="bg-primary/10 border-b font-medium">
                      <td colSpan={5} className="p-2 text-center text-primary">Оценка за всички</td>
                      <td className="p-2">
                        <div className="flex gap-1 justify-center">
                          {[2, 3, 4, 5, 6].map((v) => (
                            <button
                              key={v}
                              disabled={fieldsDisabled}
                              onClick={() => {
                                if (students.length === 0) { toast.error("Няма ученици"); return; }
                                const next: Record<string, { value: number; type: string }> = {};
                                students.forEach((s) => { next[s.user_id] = { value: v, type: s.typeDraft ?? "oral" }; });
                                setDraftGrade((p) => ({ ...p, ...next }));
                                toast.success(`Оценка ${v} за всички`);
                              }}
                              className={`h-8 w-9 rounded font-bold text-sm disabled:opacity-40 disabled:cursor-not-allowed ${GRADE_BTN[v]}`}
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
                      const avg = computeStudentAverages(s.user_id);
                      const avgColor = avg.overall >= 5.5 ? "text-green-600" : avg.overall >= 4 ? "text-blue-600" : avg.overall >= 3 ? "text-orange-600" : "text-red-600";
                      return (
                        <tr key={s.user_id} className="border-b hover:bg-muted/30">
                          <td className="p-2 text-muted-foreground">{idx + 1}.</td>
                          <td className="p-2 font-medium whitespace-nowrap">{s.first_name} {s.last_name}</td>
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
                                    disabled={fieldsDisabled}
                                    onClick={() => setDraftAtt((p) => ({ ...p, [s.user_id]: att === k ? "present" : k }))}
                                    className={`px-2.5 py-1 rounded text-xs font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${cls}`}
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
                                <div key={g.id} className="relative group">
                                  <Badge className={`${gradeColor(Number(g.value))} font-bold pr-1`}>
                                    {Number(g.value).toFixed(0)}
                                    <button
                                      onClick={async () => {
                                        await supabase.from("grades").delete().eq("id", g.id);
                                        // Reload all grades after delete
                                        const { data: fresh } = await supabase
                                          .from("grades")
                                          .select("id, value, student_id, date")
                                          .eq("subject_id", sched?.subject_id)
                                          .in("student_id", students.map(x => x.user_id))
                                          .order("created_at");
                                        const gMap: Record<string, any[]> = {};
                                        (fresh ?? []).forEach((gx: any) => { (gMap[gx.student_id] ??= []).push(gx); });
                                        setAllGrades(gMap);
                                        const { data: freshL } = await supabase.from("grades").select("id, value, student_id").eq("lesson_id", activeLesson?.id);
                                        const lMap: Record<string, any[]> = {};
                                        (freshL ?? []).forEach((gx: any) => { (lMap[gx.student_id] ??= []).push(gx); });
                                        setStudentGrades(lMap);
                                      }}
                                      className="ml-0.5 opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity"
                                      title="Изтрий оценката"
                                    ><X className="h-3 w-3" /></button>
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="p-2 text-center">
                            <div className="flex flex-col items-center gap-0.5">
                              <span className={`text-base font-bold ${avgColor}`}>
                                {avg.overall > 0 ? avg.overall.toFixed(2) : "—"}
                              </span>
                              {terms.length >= 2 && (
                                <div className="flex gap-1 text-[9px] text-muted-foreground">
                                  {avg.term1 > 0 && <span>С1:{avg.term1.toFixed(2)}</span>}
                                  {avg.term2 > 0 && <span>С2:{avg.term2.toFixed(2)}</span>}
                                  {avg.annual > 0 && <span>Г:{avg.annual.toFixed(2)}</span>}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="p-2">
                            <div className="flex gap-1 justify-center items-center">
                              {[2, 3, 4, 5, 6].map((v) => {
                                const sel = drg?.value === v;
                                return (
                                  <button
                                    key={v}
                                    disabled={fieldsDisabled}
                                    onClick={() => {
                                      if (drg?.value === v) {
                                        setDraftGrade((p) => { const n = { ...p }; delete n[s.user_id]; return n; });
                                      } else {
                                        setDraftGrade((p) => ({ ...p, [s.user_id]: { value: v, type: localType } }));
                                      }
                                    }}
                                    className={`h-8 w-9 rounded font-bold text-sm transition disabled:opacity-40 disabled:cursor-not-allowed ${GRADE_BTN[v]} ${sel ? "ring-2 ring-offset-1 ring-primary" : ""}`}
                                    title={sel ? "Откажи" : `Постави ${v}`}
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
                              disabled={fieldsDisabled}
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
                              disabled={fieldsDisabled}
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
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Remark dialog */}
      <Dialog open={remarkOpen} onOpenChange={(open) => { setRemarkOpen(open); if (!open) { setRemarkStudent(null); setRemarkText(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Отзив за {remarkStudent?.first_name} {remarkStudent?.last_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => handleRemarkSubmit("praise", remarkText)}>Похвала</Button>
              <Button variant="outline" size="sm" onClick={() => handleRemarkSubmit("warning", remarkText)}>Забележка</Button>
            </div>
            <Textarea
              value={remarkText}
              onChange={(e) => setRemarkText(e.target.value)}
              placeholder="Въведете текст на отзива..."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setRemarkOpen(false); setRemarkStudent(null); setRemarkText(""); }}>Отказ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
