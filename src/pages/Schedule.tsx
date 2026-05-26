import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Save, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { DAYS_BG, todayDow, todayISO, fetchTeacherScheduleEntries, parseRoomGroup, decodeStudentNumber, getEffectivePeriod, getEffectiveRoom, getWeekDates, formatDateTime } from "@/lib/school";
import { useTimeSlots } from "@/contexts/TimeSlotsContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface SchedItem {
  id: string;
  day_of_week: number;
  period: number;
  room: string | null;
  start_time: string | null;
  end_time: string | null;
  class_id: string;
  subject_id: string;
  teacher_id: string;
  subject: { name: string, color: string } | null;
  teacher: { first_name: string, last_name: string } | null;
  class: { name: string } | null;
  _group?: string;
  _isGroup2?: boolean;
  _g2subject?: { name: string, color: string } | null;
  _g2teacher?: { first_name: string, last_name: string } | null;
  _g1room?: string | null;
  _g2room?: string | null;
}

export default function Schedule() {
  const { user, primaryRole } = useAuth();
  const { slots } = useTimeSlots();
  const [items, setItems] = useState<SchedItem[]>([]);
  const [filteredItems, setFilteredItems] = useState<SchedItem[]>([]);
  const [selectedDay, setSelectedDay] = useState<number | null>(null); // null = цяла седмица
  const [loading, setLoading] = useState(true);
  const [openLessons, setOpenLessons] = useState<Record<string, string>>({}); // schedule_id -> lesson.id
  const [topic, setTopic] = useState("");
  const [activeSched, setActiveSched] = useState<SchedItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Филтриране по избран ден (Правило 2)
  useEffect(() => {
    if (selectedDay === null) {
      setFilteredItems(items);
      return;
    }
    const filtered = items.filter((s) => s.day_of_week === selectedDay);
    setFilteredItems(filtered);
  }, [items, selectedDay]);

  const dow = todayDow();
  const isTeacher = primaryRole === "teacher" || primaryRole === "admin";

  const load = async () => {
    if (!user) return;
    setLoading(true);
    let classIds: string[] = [];

    if (primaryRole === "student") {
      const { data } = await supabase.from("students").select("class_id").eq("user_id", user.id).maybeSingle();
      if (data?.class_id) classIds = [data.class_id];
    } else if (primaryRole === "parent") {
      const { data } = await supabase.from("students").select("class_id").eq("parent_id", user.id);
      classIds = (data ?? []).map((d) => d.class_id).filter(Boolean) as string[];
    } else if (primaryRole === "teacher") {
      const raw = await fetchTeacherScheduleEntries(
        supabase, user.id,
        "id, day_of_week, period, room, start_time, end_time, class_id, subject_id, teacher_id"
      );

      const subjectIds = [...new Set(raw.map((s: any) => s.subject_id))];
      const classIds2 = [...new Set(raw.map((s: any) => s.class_id))];

      // Collect group2 subject_ids too
      for (const s of raw) {
        const g = parseRoomGroup(s.room);
        if (g && g.g2tid === user.id && g.g2sid) subjectIds.push(g.g2sid);
      }

      const { data: subjects } = await supabase.from("subjects").select("id, name, color").in("id", [...new Set(subjectIds)]);
      const { data: classes } = await supabase.from("classes").select("id, name").in("id", classIds2);
      const { data: profiles } = await supabase.from("profiles").select("id, first_name, last_name").eq("id", user.id);

      const subjectMap: Record<string, any> = {};
      (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
      const classMap: Record<string, any> = {};
      (classes ?? []).forEach((c: any) => { classMap[c.id] = c; });

      const enriched = raw.map((s: any) => {
        const g = parseRoomGroup(s.room);
        if (g && g.g2tid === user.id) {
          // Teacher is group2 – override subject
          return {
            ...s,
            subject_id: g.g2sid,
            subject: subjectMap[g.g2sid] ?? null,
            class: classMap[s.class_id] ?? null,
            teacher: profiles?.[0] ? { first_name: profiles[0].first_name, last_name: profiles[0].last_name } : null,
          };
        }
        return {
          ...s,
          subject: subjectMap[s.subject_id] ?? null,
          class: classMap[s.class_id] ?? null,
          teacher: profiles?.[0] ? { first_name: profiles[0].first_name, last_name: profiles[0].last_name } : null,
        };
      });

      setItems(enriched);

      const { data: lessons } = await supabase
        .from("lessons")
        .select("id, schedule_id")
        .eq("teacher_id", user.id)
        .eq("date", todayISO());
      const map: Record<string, string> = {};
      (lessons ?? []).forEach((l: any) => { if (l.schedule_id) map[l.schedule_id] = l.id; });
      setOpenLessons(map);
      setLoading(false);
      return;
    } else {
      const { data } = await supabase.from("classes").select("id");
      classIds = (data ?? []).map((d) => d.id);
    }

    let query = supabase.from("schedule").select(
      "id, day_of_week, period, room, start_time, end_time, class_id, subject_id, teacher_id"
    ).order("day_of_week").order("period");

    if (classIds.length) query = query.in("class_id", classIds);

    const { data } = await query;

    // Get subjects, classes, and teachers separately
    const subjectIds = new Set<string>();
    const teacherIds = new Set<string>();
    const classIds2 = new Set<string>();
    let studentGroup = "";

    if (primaryRole === "student") {
      const { data: sd } = await supabase
        .from("students")
        .select("student_number")
        .eq("user_id", user!.id)
        .maybeSingle();
      studentGroup = decodeStudentNumber(sd?.student_number ?? "").group;
    }

    for (const s of data ?? []) {
      subjectIds.add(s.subject_id);
      teacherIds.add(s.teacher_id);
      classIds2.add(s.class_id);
      const g = parseRoomGroup(s.room);
      if (g) {
        if (g.g2sid) subjectIds.add(g.g2sid);
        if (g.g2tid) teacherIds.add(g.g2tid);
      }
    }

    const [{ data: subjects }, { data: classes }, { data: profiles }] = await Promise.all([
      supabase.from("subjects").select("id, name, color").in("id", [...subjectIds]),
      supabase.from("classes").select("id, name").in("id", [...classIds2]),
      supabase.from("profiles").select("id, first_name, last_name").in("id", [...teacherIds]),
    ]);

    const subjectMap: Record<string, any> = {};
    (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
    const classMap: Record<string, any> = {};
    (classes ?? []).forEach((c: any) => { classMap[c.id] = c; });
    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    const enriched = (data ?? []).map((s: any) => {
      const g = parseRoomGroup(s.room);
      // За ученик – показваме само неговата група
      if (studentGroup && g) {
        const sid = studentGroup === "2" ? g.g2sid : s.subject_id;
        const tid = studentGroup === "2" ? g.g2tid : s.teacher_id;
        return {
          ...s,
          subject_id: sid,
          subject: subjectMap[sid] ?? null,
          class: classMap[s.class_id] ?? null,
          teacher: profileMap[tid] ?? null,
          _group: studentGroup,
        };
      }
      // За родител/други – показваме и двете групи
      if (g) {
        return {
          ...s,
          subject: subjectMap[s.subject_id] ?? null,
          class: classMap[s.class_id] ?? null,
          teacher: profileMap[s.teacher_id] ?? null,
          _g2subject: subjectMap[g.g2sid] ?? null,
          _g2teacher: profileMap[g.g2tid] ?? null,
          _g1room: g.g1room || null,
          _g2room: g.g2room || null,
        };
      }
      return {
        ...s,
        subject: subjectMap[s.subject_id] ?? null,
        class: classMap[s.class_id] ?? null,
        teacher: profileMap[s.teacher_id] ?? null,
      };
    });

    setItems(enriched);
    setLoading(false);
  };
  useEffect(() => { load(); }, [user, primaryRole]);

  const openLessonDialog = (sched: SchedItem) => {
    setActiveSched(sched);
    setTopic("");
    setDialogOpen(true);
  };

  const saveLesson = async () => {
    if (!activeSched || !user || !topic.trim()) {
      toast.error("Въведете тема на урока");
      return;
    }
    const { error } = await supabase.from("lessons").insert({
      teacher_id: user.id,
      class_id: activeSched.class_id,
      subject_id: activeSched.subject_id,
      schedule_id: activeSched.id,
      date: todayISO(),
      period: activeSched.period,
      topic: topic.trim(),
      status: "held",
    });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Часът е маркиран като взет 💾");
      setDialogOpen(false);
      load();
    }
  };

  const periods = [...new Set(filteredItems.map((i) => getEffectivePeriod(i, slots)))].sort((a, b) => a - b);
  const grid: Record<number, Record<number, SchedItem[]>> = {};
  for (const i of filteredItems) {
    const ep = getEffectivePeriod(i, slots);
    grid[i.day_of_week] ??= {};
    grid[i.day_of_week][ep] ??= [];
    grid[i.day_of_week][ep].push(i);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Седмична програма</h1>
        <p className="text-muted-foreground mt-1">
          {isTeacher ? "Натиснете 💾 на час от днес, за да го маркирате като взет и да въвеждате оценки." : "Часове, учители и стаи"}
        </p>
      </div>

      {/* Правило 2: Бутони за дни от седмицата */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button
          variant={selectedDay === null ? "default" : "outline"}
          size="sm"
          onClick={() => setSelectedDay(null)}
        >
          Цяла седмица
        </Button>
        {[1, 2, 3, 4, 5].map((d) => (
          <Button
            key={d}
            variant={selectedDay === d ? "default" : "outline"}
            size="sm"
            onClick={() => setSelectedDay(d)}
            className={d === dow ? "border-primary" : ""}
          >
            {DAYS_BG[d - 1].slice(0, 3)}<br /><span className="text-[10px]">{getWeekDates()[d - 1]?.toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })}</span> {d === dow && "(днес)"}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Разписание</CardTitle>
          <CardDescription>{filteredItems.length} часа седмично</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-64" /> : filteredItems.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">
              {isTeacher ? "Все още нямате часове по програмата. Админът трябва да ги създаде." : "Няма зададено разписание"}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b">
                  <th className="text-left p-3 bg-muted/50 border w-20">Час</th>
                     {[1, 2, 3, 4, 5].map((d) => (
                      <th key={d} className={`text-left p-3 border min-w-[160px] ${d === dow ? "bg-primary/15 text-primary" : "bg-muted/50"}`}>
                        {DAYS_BG[d - 1]}<br /><span className="text-[10px] font-normal">{getWeekDates()[d - 1]?.toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })}</span> {d === dow && "(днес)"}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {periods.map((p) => (
                      <tr key={p} className="border-b hover:bg-muted/30">
                       <td className="p-3 font-medium border">{p}.<div className="text-[10px] text-muted-foreground font-normal">{slots.find((t) => t.period === p)?.start}-{slots.find((t) => t.period === p)?.end}</div></td>
                       {[1, 2, 3, 4, 5].map((d) => {
                        const items = grid[d]?.[p] ?? [];
                        return (
                          <td key={d} className="p-2 border align-top">
                            {items.map((s: SchedItem) => {
                              const sAny = s as any;
                              const hasGroups = sAny._g2subject || sAny._group || (sAny as any)._isGroup2;
                              return (
                                <div
                                  key={s.id}
                                  className={`mb-1 p-2 rounded border text-xs ${s.id === activeSched?.id ? "border-primary bg-primary/10" : "border-border"}`}
                                  onClick={() => openLessonDialog(s)}
                                >
                                  <div className="flex items-center gap-1 mb-1">
                                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.subject?.color }} />
                                    <span className="font-medium">{s.subject?.name}</span>
                                    {sAny._group && (
                                      <span className="ml-1 text-[10px] bg-blue-100 text-blue-700 px-1 rounded">Група {sAny._group}</span>
                                    )}
                                    {(sAny as any)._isGroup2 && (
                                      <span className="ml-1 text-[10px] bg-blue-100 text-blue-700 px-1 rounded">Група 2</span>
                                    )}
                                  </div>
                                  <div className="text-muted-foreground">
                                    {s.class?.name}{!hasGroups && ' (цял клас)'}
                                  </div>
                                  <div className="text-muted-foreground">
                                    {s.teacher
                                      ? <Link to={`/teacher-profile/${s.teacher.id}`} className="hover:underline text-primary" onClick={(e) => e.stopPropagation()}>
                                          {s.teacher.first_name} {s.teacher.last_name}
                                        </Link>
                                      : '—'}
                                    , {getEffectiveRoom(s) || '—'}
                                  </div>
                                  {sAny._g2subject && (
                                    <div className="mt-1 pt-1 border-t text-[11px] text-muted-foreground">
                                      <span className="inline-block h-2 w-2 rounded-full mr-1" style={{ background: sAny._g2subject?.color }} />
                                      Група 2: {sAny._g2subject?.name} – {sAny._g2teacher
                                        ? <Link to={`/teacher-profile/${sAny._g2teacher.id}`} className="hover:underline text-primary" onClick={(e) => e.stopPropagation()}>
                                            {sAny._g2teacher.first_name} {sAny._g2teacher.last_name}
                                          </Link>
                                        : '—'}, {sAny._g2room || '—'}
                                    </div>
                                  )}
                                  {openLessons[s.id] && (
                                    <div className="mt-1">
                                      <Badge>💾 Взет</Badge>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {items.length === 0 && (
                              <div className="text-muted-foreground text-xs italic p-2">—</div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Маркиране на час като взет</DialogTitle>
          <DialogDescription>
            {activeSched?.subject?.name} · {activeSched?.class?.name} · {activeSched ? getEffectivePeriod(activeSched, slots) + '. час' : ''}
          </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Тема на урока</Label>
              <Input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="напр. Квадратни уравнения"
                maxLength={150}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={saveLesson}><Save className="h-4 w-4 mr-2" />Запази 💾</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-md bg-success/20 text-success text-[10px] font-medium">{children}</span>;
}
