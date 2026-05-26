// Админ: изграждане на седмична програма за избран клас
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Save, Users, UserCheck, Pencil, Eye, Wrench, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DAYS_BG, encodeRoom, getEffectivePeriod, getEffectiveRoom, getWeekDates, getMondayOfWeek, computeWeekParity, WEEK_PARITY_LABEL, fetchTerms, getEntryWeeks, entryMatchesWeek } from "@/lib/school";
import { formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useTimeSlots } from "@/contexts/TimeSlotsContext";

export default function AdminSchedule() {
  const { raw: slots } = useTimeSlots();
  const [weekMonday, setWeekMonday] = useState(() => getMondayOfWeek());
  const [termStart, setTermStart] = useState<string | null>(null);

  useEffect(() => { fetchTerms().then(t => { if (t.length > 0) setTermStart(t[0].start_date); }); }, []);

  const isEven = computeWeekParity(weekMonday, termStart ?? undefined);
  const PERIODS = slots.map((s) => s.period);
  const WEEK_DATES = getWeekDates(weekMonday);

  const prevWeek = () => setWeekMonday(d => { const prev = new Date(d); prev.setDate(prev.getDate() - 7); return prev; });
  const nextWeek = () => setWeekMonday(d => { const next = new Date(d); next.setDate(next.getDate() + 7); return next; });
  const thisWeek = () => setWeekMonday(getMondayOfWeek());
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [classId, setClassId] = useState<string>("");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Форма за добавяне
  const [dlgOpen, setDlgOpen] = useState(false);
  const [day, setDay] = useState<string>("1");
  const [period, setPeriod] = useState<string>("1");
  const [subjectId, setSubjectId] = useState<string>("");
  const [teacherId, setTeacherId] = useState<string>("");
  const [room, setRoom] = useState<string>("");
  
  // Правило 3 и 4: Поддръжка на групи
  const [scheduleType, setScheduleType] = useState<"whole" | "groups">("whole");
  const [group1SubjectId, setGroup1SubjectId] = useState<string>("");
  const [group1TeacherId, setGroup1TeacherId] = useState<string>("");
  const [group1Room, setGroup1Room] = useState<string>("");
  const [group2SubjectId, setGroup2SubjectId] = useState<string>("");
  const [group2TeacherId, setGroup2TeacherId] = useState<string>("");
  const [group2Room, setGroup2Room] = useState<string>("");
  const [editItem, setEditItem] = useState<any>(null); // null = нов час, обект = редактиране
  const [detailItem, setDetailItem] = useState<{ item: any; groupNum: number | null } | null>(null); // null=затворен, groupNum=1|2|null за група
  const [entryWeeks, setEntryWeeks] = useState<"all" | "even" | "odd">("all");
  const [editGroupNumber, setEditGroupNumber] = useState<1 | 2 | null>(null);

  useEffect(() => {
    supabase.from("classes").select("id, name").order("name").then(({ data }) => setClasses(data ?? []));
    supabase.from("subjects").select("id, name, color").order("name").then(({ data }) => setSubjects(data ?? []));
    // teachers = всички с роля teacher
    (async () => {
      const { data: roles } = await supabase.from("user_roles").select("user_id").eq("role", "teacher");
      const ids = (roles ?? []).map((r) => r.user_id);
      if (ids.length === 0) { setTeachers([]); return; }
      const { data: profs } = await supabase.from("profiles").select("id, first_name, last_name").in("id", ids);
      setTeachers(profs ?? []);
    })();
  }, []);

  const loadSchedule = async (cid: string) => {
    setLoading(true);
    const { data, error } = await supabase
      .from("schedule")
      .select(
        "id, day_of_week, period, room, class_id, subject_id, teacher_id"
      )
      .eq("class_id", cid)
      .order("day_of_week").order("period");

    if (error) { toast.error(error.message); setLoading(false); return; }

    // Collect all subject and teacher IDs (including group2 from room JSON)
    const subjectIds = new Set<string>();
    const teacherIds = new Set<string>();

    const parseRoom = (room: string | null): any => {
      if (!room) return null;
      try { const p = JSON.parse(room); return p && p.type === "group" ? p : null; } catch { return null; }
    };

    for (const s of data ?? []) {
      subjectIds.add(s.subject_id);
      teacherIds.add(s.teacher_id);
      const g = parseRoom(s.room);
      if (g) {
        if (g.g2sid) subjectIds.add(g.g2sid);
        if (g.g2tid) teacherIds.add(g.g2tid);
      }
    }

    const [{ data: subjects }, { data: profiles }] = await Promise.all([
      subjectIds.size > 0
        ? supabase.from("subjects").select("id, name, color").in("id", [...subjectIds])
        : Promise.resolve({ data: [] }),
      teacherIds.size > 0
        ? supabase.from("profiles").select("id, first_name, last_name").in("id", [...teacherIds])
        : Promise.resolve({ data: [] }),
    ]);

    const subjectMap: Record<string, any> = {};
    (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    const enriched = (data ?? []).map((s: any) => {
      const g = parseRoom(s.room);
      return {
        ...s,
        subject: subjectMap[s.subject_id] ?? null,
        teacher: profileMap[s.teacher_id] ?? null,
        groupData: g ? {
          g2subject: subjectMap[g.g2sid] ?? null,
          g2teacher: profileMap[g.g2tid] ?? null,
          g1room: g.g1room || null,
          g2room: g.g2room || null,
        } : null,
      };
    });

    setItems(enriched as any);
    setLoading(false);
  };

  useEffect(() => { if (classId) loadSchedule(classId); else setItems([]); }, [classId]);

  const slotIdx = (p: number) => { const i = slots.findIndex((s) => s.period === p); return i >= 0 ? i : 0; };
  // Максимален period, който да търсим (достатъчно за ~30 часа на ден).
  // След като махнете schedule_period_check, period може да е произволно число.
  const MAX_PERIOD_SLOTS = 30;
  // Намира свободен DB period за даден (class, day)
  const findFreePeriod = async (classId: string, dayOfWeek: number): Promise<number> => {
    const { data } = await supabase
      .from("schedule")
      .select("period")
      .eq("class_id", classId)
      .eq("day_of_week", dayOfWeek);
    const used = new Set((data ?? []).map(r => r.period));
    for (let p = 1; p <= MAX_PERIOD_SLOTS; p++) {
      if (!used.has(p)) return p;
    }
    return -1;
  };

  // Правило 1: Проверка за конфликт на учител
  const checkTeacherConflict = async (teacherId: string, dayOfWeek: number, periodNum: number, excludeId?: string): Promise<string | null> => {
    const { data, error } = await supabase
      .from("schedule")
      .select("id, day_of_week, period, teacher_id, class_id, room")
      .eq("teacher_id", teacherId)
      .eq("day_of_week", dayOfWeek);

    if (error) return null;

    const entries = excludeId ? (data ?? []).filter((s: any) => s.id !== excludeId) : (data ?? []);

    for (const entry of entries) {
      const effectivePeriod = getEffectivePeriod(entry as any, slots);
      if (effectivePeriod === periodNum) {
        const teacher = teachers.find((t) => t.id === teacherId);
        const teacherName = teacher ? `${teacher.first_name} ${teacher.last_name}` : 'Учителят';
        const dayName = `${DAYS_BG[dayOfWeek - 1]} (${getWeekDates()[dayOfWeek - 1]?.toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })})`;
        const timeSlot = slots.find((t) => t.period === periodNum);
        const timeStr = timeSlot ? `${timeSlot.start}-${timeSlot.end}` : `${periodNum}. час`;
        const { data: classData } = await supabase.from("classes").select("name").eq("id", entry.class_id).single();
        return `${teacherName} вече е зает в ${dayName} от ${timeStr} (${classData?.name || 'друг клас'})`;
      }
    }
    return null;
  };

  const addSlot = async () => {
    if (!classId) { toast.error("Изберете клас"); return; }
    
    const dayOfWeek = Number(day);
    const periodNum = Number(period);
    
    const manualUpsert = async (row: Record<string, any>) => {
      const actualPeriod = row.period;
      const si = slotIdx(actualPeriod);
      // _si (индекс в списъка с time slots) определя визуалната позиция.
      // DB period колоната е просто уникален номер 1–8 за (class, day), без обща връзка с _si.
      row.room = encodeRoom(row.room ?? null, si, entryWeeks);

      if (editItem) {
        // Edit: само subject_id, teacher_id, room
        const { error } = await supabase.from("schedule").update({
          subject_id: row.subject_id,
          teacher_id: row.teacher_id,
          room: row.room,
        }).eq("id", editItem.id);
        return error;
      }
      // Търсим по ЕФЕКТИВЕН период (от _si), не по DB period колона
      const { data: allDay } = await supabase
        .from("schedule")
        .select("id, period, room")
        .eq("class_id", row.class_id)
        .eq("day_of_week", row.day_of_week);
      const match = (allDay ?? []).find((e: any) => getEffectivePeriod(e as any, slots) === actualPeriod);
      if (match) {
        const { error } = await supabase.from("schedule").update({
          subject_id: row.subject_id,
          teacher_id: row.teacher_id,
          room: row.room,
        }).eq("id", match.id);
        return error;
      }
      // Нов час: намираме свободен DB period 1–8 за (class, day)
      const freeP = await findFreePeriod(row.class_id, row.day_of_week);
      if (freeP === -1) {
        return { message: "Няма свободни места за този ден (максимум 8 часа)" };
      }
      row.period = freeP;
      const { error } = await supabase.from("schedule").insert(row);
      return error;
    };

    if (scheduleType === "whole") {
      if (!subjectId || !teacherId) { toast.error("Попълнете всички задължителни полета"); return; }
      
      const conflict = await checkTeacherConflict(teacherId, dayOfWeek, periodNum, editItem?.id);
      if (conflict) { toast.error(conflict); return; }
      
      const err = await manualUpsert({
        class_id: classId, subject_id: subjectId, teacher_id: teacherId,
        day_of_week: dayOfWeek, period: periodNum, room: room || null,
      });
      if (err) {
        console.error("manualUpsert err:", err);
        toast.error(err?.message || JSON.stringify(err));
        return;
      }
      
      await supabase.from("teacher_subjects").upsert({
        teacher_id: teacherId, subject_id: subjectId, class_id: classId,
      }, { onConflict: "teacher_id,subject_id,class_id" });
      
      toast.success(editItem ? "Часът е редактиран 💾" : "Часът е добавен 💾");
      setDlgOpen(false);
      resetForm();
      loadSchedule(classId);
    } else {
      // Правило 3: Групи – съхраняваме и двете групи в един ред (room = JSON)
      if (!group1SubjectId || !group1TeacherId || !group2SubjectId || !group2TeacherId) {
        toast.error("Попълнете всички полета");
        return;
      }
      
      // При редакция на конкретна група – проверяваме само нея
      if (!editGroupNumber || editGroupNumber === 1) {
        const conflict1 = await checkTeacherConflict(group1TeacherId, dayOfWeek, periodNum, editItem?.id);
        if (conflict1) { toast.error(`Група 1: ${conflict1}`); return; }
      }
      if (!editGroupNumber || editGroupNumber === 2) {
        const conflict2 = await checkTeacherConflict(group2TeacherId, dayOfWeek, periodNum, editItem?.id);
        if (conflict2) { toast.error(`Група 2: ${conflict2}`); return; }
      }

      if (group1TeacherId === group2TeacherId) {
        toast.error("Един учител не може да води и двете групи едновременно");
        return;
      }
      
      // Сканираме room JSON на съществуващи часове за group2 конфликти
      const { data: allDaySlots } = await supabase
        .from("schedule")
        .select("id, room, period, day_of_week")
        .eq("day_of_week", dayOfWeek);

      for (const slot of (allDaySlots ?? [])) {
        if (!slot.room || (editItem && slot.id === editItem.id)) continue;
        const effectiveP = getEffectivePeriod(slot as any, slots);
        if (effectiveP !== periodNum) continue;
        try {
          const parsed = JSON.parse(slot.room);
          if (parsed?.type === "group") {
            if (!editGroupNumber || editGroupNumber === 1) {
              if (parsed.g2tid === group1TeacherId) {
                const t = teachers.find(tc => tc.id === group1TeacherId);
                toast.error(`Група 1: ${t?.first_name} ${t?.last_name} вече е Група 2 в друг клас в този час`);
                return;
              }
            }
            if (!editGroupNumber || editGroupNumber === 2) {
              if (parsed.g2tid === group2TeacherId) {
                const t = teachers.find(tc => tc.id === group2TeacherId);
                toast.error(`Група 2: ${t?.first_name} ${t?.last_name} вече е Група 2 в друг клас в този час`);
                return;
              }
            }
          }
        } catch { }
      }
      
      // Един ред с group2 данни в JSON полето room
      const roomJson = JSON.stringify({
        type: "group",
        g1room: group1Room || null,
        g2sid: group2SubjectId,
        g2tid: group2TeacherId,
        g2room: group2Room || null,
      });
      
      const err = await manualUpsert({
        class_id: classId, subject_id: group1SubjectId, teacher_id: group1TeacherId,
        day_of_week: dayOfWeek, period: periodNum, room: roomJson,
      });
      if (err) {
        console.error("manualUpsert err:", err);
        toast.error(err?.message || JSON.stringify(err));
        return;
      }
      
      await supabase.from("teacher_subjects").upsert([
        { teacher_id: group1TeacherId, subject_id: group1SubjectId, class_id: classId },
        { teacher_id: group2TeacherId, subject_id: group2SubjectId, class_id: classId }
      ], { onConflict: "teacher_id,subject_id,class_id" });
      
      toast.success(editItem ? "Часът е редактиран 💾" : "Часът с групи е добавен 💾");
      setDlgOpen(false);
      resetForm();
      loadSchedule(classId);
    }
  };

  const resetForm = () => {
    setDay("1");
    setPeriod("1");
    setSubjectId("");
    setTeacherId("");
    setRoom("");
    setScheduleType("whole");
    setGroup1SubjectId("");
    setGroup1TeacherId("");
    setGroup1Room("");
    setGroup2SubjectId("");
    setGroup2TeacherId("");
    setGroup2Room("");
    setEntryWeeks("all");
    setEditGroupNumber(null);
    setEditItem(null);
  };

  const removeSlot = async (id: string) => {
    const { error } = await supabase.from("schedule").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Изтрито"); loadSchedule(classId); setDetailItem(null); }
  };

  const openDetail = (item: any, groupNum: number | null = null) => setDetailItem({ item, groupNum });

  const startEdit = (item: any, groupNum?: number | null) => {
    setDetailItem(null);
    setEditGroupNumber(groupNum && [1, 2].includes(groupNum) ? groupNum as 1 | 2 : null);
    setEntryWeeks(getEntryWeeks(item));
    if (item.groupData) {
      setScheduleType("groups");
      setDay(String(item.day_of_week));
      setPeriod(String(getEffectivePeriod(item, slots)));
      setGroup1SubjectId(item.subject_id);
      setGroup1TeacherId(item.teacher_id);
      setGroup1Room(item.groupData.g1room || "");
      setGroup2SubjectId(item.groupData.g2subject?.id || "");
      setGroup2TeacherId(item.groupData.g2teacher?.id || "");
      setGroup2Room(item.groupData.g2room || "");
    } else {
      setScheduleType("whole");
      setDay(String(item.day_of_week));
      setPeriod(String(getEffectivePeriod(item, slots)));
      setSubjectId(item.subject_id);
      setTeacherId(item.teacher_id);
      setRoom(getEffectiveRoom(item) || "");
    }
    setEditItem(item);
    setDlgOpen(true);
  };

  const grid: Record<number, Record<number, any[]>> = {};
  for (const i of items) {
    const effP = getEffectivePeriod(i, slots);
    grid[i.day_of_week] ??= {};
    grid[i.day_of_week][effP] ??= [];
    grid[i.day_of_week][effP].push(i);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Програма по класове</h1>
        <p className="text-muted-foreground mt-1">Създаване и редакция на седмично разписание</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Изберете клас</CardTitle>
          <CardDescription>След избор ще можете да добавяте часове</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-3 flex-wrap">
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="w-64"><SelectValue placeholder="Изберете клас (напр. 8А)" /></SelectTrigger>
            <SelectContent>
              {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>

          <Dialog open={dlgOpen} onOpenChange={(open) => { setDlgOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button disabled={!classId}><Plus className="h-4 w-4 mr-2" />Добави час</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>{editItem ? "Редактиране на час" : "Нов час"}</DialogTitle>
                <DialogDescription>{editItem ? "Променете данните и запазете" : "Изберете тип на часа и попълнете данните"}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Ден</Label>
                    <Select value={day} onValueChange={setDay}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5].map((d) => <SelectItem key={d} value={String(d)}>{DAYS_BG[d - 1]} ({getWeekDates()[d - 1]?.toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Учебен час</Label>
                    <Select value={period} onValueChange={setPeriod}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PERIODS.map((p) => {
                          const slot = slots.find((t) => t.period === p);
                          return (
                            <SelectItem key={p} value={String(p)}>
                              {slot?.period ?? p}. ({slot ? `${slot.start}-${slot.end}` : ''})
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Правило 3: Избор на тип */}
                <div className="space-y-2">
                  <Label>Тип на часа</Label>
                  <Select value={scheduleType} onValueChange={(v: "whole" | "groups") => setScheduleType(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="whole"><Users className="h-4 w-4 inline mr-2" />Цял клас</SelectItem>
                      <SelectItem value="groups"><UserCheck className="h-4 w-4 inline mr-2" />Групи (Група 1 и Група 2)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {scheduleType === "whole" ? (
                  // Цял клас
                  <div className="space-y-4 border p-4 rounded-lg">
                    <h4 className="font-medium">Цял клас</h4>
                    <div className="space-y-2">
                      <Label>Предмет</Label>
                      <Select value={subjectId} onValueChange={setSubjectId}>
                        <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                        <SelectContent>
                          {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Учител</Label>
                      <Select value={teacherId} onValueChange={setTeacherId}>
                        <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                        <SelectContent>
                          {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Стая</Label>
                      <Input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="напр. 201" maxLength={20} />
                    </div>
                    <div className="space-y-2">
                      <Label>Седмици</Label>
                      <Select value={entryWeeks} onValueChange={(v: "all" | "even" | "odd") => setEntryWeeks(v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Всяка седмица</SelectItem>
                          <SelectItem value="even">Само четна седмица</SelectItem>
                          <SelectItem value="odd">Само нечетна седмица</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : (
                  // Групи
                  <div className="space-y-4">
                    {(!editGroupNumber || editGroupNumber === 1) && (
                      <div className="border p-4 rounded-lg space-y-4">
                        <h4 className="font-medium text-blue-600">Група 1</h4>
                        <div className="space-y-2">
                          <Label>Предмет</Label>
                          <Select value={group1SubjectId} onValueChange={setGroup1SubjectId}>
                            <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                            <SelectContent>
                              {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Учител</Label>
                          <Select value={group1TeacherId} onValueChange={setGroup1TeacherId}>
                            <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                            <SelectContent>
                              {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Стая</Label>
                          <Input value={group1Room} onChange={(e) => setGroup1Room(e.target.value)} placeholder="напр. 201" maxLength={20} />
                        </div>
                      </div>
                    )}

                    {(!editGroupNumber || editGroupNumber === 2) && (
                      <div className="border p-4 rounded-lg space-y-4">
                        <h4 className="font-medium text-green-600">Група 2</h4>
                        <div className="space-y-2">
                          <Label>Предмет</Label>
                          <Select value={group2SubjectId} onValueChange={setGroup2SubjectId}>
                            <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                            <SelectContent>
                              {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Учител</Label>
                          <Select value={group2TeacherId} onValueChange={setGroup2TeacherId}>
                            <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                            <SelectContent>
                              {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Стая</Label>
                          <Input value={group2Room} onChange={(e) => setGroup2Room(e.target.value)} placeholder="напр. 202" maxLength={20} />
                        </div>
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label>Седмици</Label>
                      <Select value={entryWeeks} onValueChange={(v: "all" | "even" | "odd") => setEntryWeeks(v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Всяка седмица</SelectItem>
                          <SelectItem value="even">Само четна седмица</SelectItem>
                          <SelectItem value="odd">Само нечетна седмица</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button onClick={addSlot}><Save className="h-4 w-4 mr-2" />Запази 💾</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      {/* Навигация по седмици */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={prevWeek}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="sm" onClick={nextWeek}><ChevronRight className="h-4 w-4" /></Button>
              <Button variant="ghost" size="sm" onClick={thisWeek}>Тази седмица</Button>
            </div>
            <div className="text-sm font-medium">
              {WEEK_DATES[0].toLocaleDateString("bg-BG", { day: "numeric", month: "long" })} – {WEEK_DATES[4].toLocaleDateString("bg-BG", { day: "numeric", month: "long", year: "numeric" })}
            </div>
            <Badge variant="outline" className={`text-xs px-3 py-1 ${isEven ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
              {isEven ? WEEK_PARITY_LABEL.even : WEEK_PARITY_LABEL.odd}
            </Badge>
          </div>
          <div className="flex gap-3 mt-2 text-[11px] text-muted-foreground">
            {[0, 1, 2, 3, 4].map(i => (
              <span key={i}>{DAYS_BG[i]}: {WEEK_DATES[i].toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })}</span>
            ))}
          </div>
        </CardContent>
      </Card>

      {classId && (
        <Card>
          <CardHeader>
            <CardTitle>Разписание</CardTitle>
            <CardDescription>Клас: {classes.find((c) => c.id === classId)?.name}</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-64" /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[700px]">
                  <thead>
                    <tr>
                      <th className="text-left p-3 bg-muted/50 border w-20">Час</th>
                      {[1, 2, 3, 4, 5].map((d) => (
                        <th key={d} className="text-left p-3 bg-muted/50 border min-w-[200px]">{DAYS_BG[d - 1]}<br /><span className="text-[10px] font-normal">{WEEK_DATES[d - 1].toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })}</span></th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PERIODS.map((p) => {
                      const slot = slots.find((s) => s.period === p);
                      return (
                        <tr key={p}>
                          <td className="p-3 border font-semibold bg-muted/20">
                            {slot?.period ?? p}.
                            <div className="text-[10px] text-muted-foreground font-normal">
                              {slot?.start}-{slot?.end}
                            </div>
                            {slot && slot.weeks !== "all" && (
                              <span className={`text-[9px] px-1 rounded ${slot.weeks === "even" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                                {slot.weeks === "even" ? "Ч" : "Н"}
                              </span>
                            )}
                          </td>
                          {[1, 2, 3, 4, 5].map((d) => {
                            const cell = grid[d]?.[p] ?? [];
                            const filteredCell = cell.filter((it: any) => entryMatchesWeek(it, isEven));
                            return (
                              <td key={d} className="p-2 border align-top">
                                  {filteredCell.map((it) => {
                                    const ew = getEntryWeeks(it);
                                    if (it.groupData) {
                                      return (
                                        <div key={it.id} className="space-y-1">
                                          <div className="rounded-md p-2 text-xs border-l-4 group cursor-pointer" style={{ borderLeftColor: it.subject?.color, background: `${it.subject?.color}15` }} onClick={() => openDetail(it, 1)}>
                                            <div className="font-semibold flex items-center justify-between">
                                              <span>Група 1: {it.subject?.name} {ew !== "all" && <span className={`text-[9px] px-1 rounded ${ew === "even" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>{ew === "even" ? "Ч" : "Н"}</span>}</span>
                                              <Button variant="ghost" size="icon" className="h-5 w-5 opacity-0 group-hover:opacity-100 text-destructive" onClick={(e) => { e.stopPropagation(); removeSlot(it.id); }}>
                                                <Trash2 className="h-3 w-3" />
                                              </Button>
                                            </div>
                                            <div className="text-muted-foreground">
                                              {it.teacher?.first_name?.[0]}. {it.teacher?.last_name}
                                              {it.groupData.g1room && ` · ${it.groupData.g1room}`}
                                            </div>
                                          </div>
                                          <div className="rounded-md p-2 text-xs border-l-4 group cursor-pointer" style={{ borderLeftColor: it.groupData.g2subject?.color, background: `${it.groupData.g2subject?.color}15` }} onClick={() => openDetail(it, 2)}>
                                            <div className="font-semibold flex items-center justify-between">
                                              <span>Група 2: {it.groupData.g2subject?.name} {ew !== "all" && <span className={`text-[9px] px-1 rounded ${ew === "even" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>{ew === "even" ? "Ч" : "Н"}</span>}</span>
                                            </div>
                                            <div className="text-muted-foreground">
                                              {it.groupData.g2teacher?.first_name?.[0]}. {it.groupData.g2teacher?.last_name}
                                              {it.groupData.g2room && ` · ${it.groupData.g2room}`}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    }
                                    return (
                                      <div key={it.id} className="rounded-md p-2 mb-1 text-xs border-l-4 group cursor-pointer" style={{ borderLeftColor: it.subject?.color, background: `${it.subject?.color}15` }} onClick={() => openDetail(it)}>
                                        <div className="font-semibold flex items-center justify-between">
                                          <span>{it.subject?.name} {ew !== "all" && <span className={`text-[9px] px-1 rounded ${ew === "even" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>{ew === "even" ? "Ч" : "Н"}</span>}</span>
                                          <Button variant="ghost" size="icon" className="h-5 w-5 opacity-0 group-hover:opacity-100 text-destructive" onClick={(e) => { e.stopPropagation(); removeSlot(it.id); }}>
                                            <Trash2 className="h-3 w-3" />
                                          </Button>
                                        </div>
                                        <div className="text-muted-foreground">
                                          {it.teacher?.first_name?.[0]}. {it.teacher?.last_name}
                                          {getEffectiveRoom(it) && ` · ${getEffectiveRoom(it)}`}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground mt-1">Цял клас</div>
                                      </div>
                                    );
                                  })}
                                {filteredCell.length === 0 && (
                                  <div className="text-muted-foreground text-xs italic p-2">—</div>
                                )}
                              </td>
                            );
                          })}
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
      {/* Детайлен преглед */}
      <Dialog open={!!detailItem} onOpenChange={(o) => { if (!o) setDetailItem(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Информация за часа</DialogTitle>
          </DialogHeader>
          {detailItem && (() => {
            const it = detailItem.item;
            const gn = detailItem.groupNum;
            const isGroup = gn === 1 || gn === 2;
            const subject = isGroup && gn === 2 ? it.groupData?.g2subject : it.subject;
            const teacher = isGroup && gn === 2 ? it.groupData?.g2teacher : it.teacher;
            const room = isGroup ? (gn === 2 ? it.groupData?.g2room : it.groupData?.g1room) : getEffectiveRoom(it);
            const effP = getEffectivePeriod(it, slots);
            const dbP = it.period;
            const periodMismatch = effP !== dbP;
            return (
              <div className="space-y-3 text-sm">
                <div><span className="font-medium">Паралелка:</span> {classes.find((c) => c.id === it.class_id)?.name}</div>
                <div><span className="font-medium">Предмет:</span> {subject?.name}</div>
                <div><span className="font-medium">Учител:</span> {teacher?.first_name} {teacher?.last_name}</div>
                <div><span className="font-medium">Група:</span> {
                  isGroup ? `Група ${gn}` : (
                    it.groupData ? 'Група 1 + Група 2' : 'Обща група за цялата паралелка'
                  )
                }</div>
                <div><span className="font-medium">Ден:</span> {DAYS_BG[it.day_of_week - 1]} ({getWeekDates()[it.day_of_week - 1]?.toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })})</div>
                <div><span className="font-medium">Час:</span> {effP}. ({slots.find((t) => t.period === effP)?.start}-{slots.find((t) => t.period === effP)?.end})</div>
                {periodMismatch && (
                  <div className="text-destructive text-xs font-medium">⚠️ period в базата = {dbP}, трябва да е {effP}</div>
                )}
                <div><span className="font-medium">Седмици:</span> {(() => { const ew = getEntryWeeks(it); return ew === "all" ? "Всяка седмица" : ew === "even" ? "Само четна" : "Само нечетна"; })()}</div>
                <div><span className="font-medium">Помещение:</span> {room || '—'}</div>
                {it.created_at && <div><span className="font-medium">Създаден на:</span> {formatDateTime(it.created_at)}</div>}
              </div>
            );
          })()}
          <DialogFooter className="gap-2">
            {detailItem && (() => { const it = detailItem.item;
              // Бутонът е видим само ако period-ът не съвпада с _si (stale)
              const effP = getEffectivePeriod(it, slots);
              // С новия подход period е просто уникален номер 1–8, няма нужда да съвпада с effP.
              // Оставяме бутона само за ръчно преназначаване при проблем.
              return effP !== it.period ? (
              <Button size="sm" variant="outline" className="text-amber-600 border-amber-300" onClick={async () => {
                const freeP = await findFreePeriod(it.class_id, it.day_of_week);
                if (freeP === -1) { toast.error("Няма свободен period за този ден"); return; }
                const { error } = await supabase.from("schedule").update({ period: freeP }).eq("id", it.id);
                if (error) { toast.error(error.message); return; }
                toast.success("Периодът е оправен ✅");
                setDetailItem(null);
                loadSchedule(classId);
              }}><Wrench className="h-4 w-4 mr-1" />Поправи периода</Button>
            ) : null; })()}
            <Button variant="destructive" size="sm" onClick={() => { if (detailItem) removeSlot(detailItem.item.id); }}>
              <Trash2 className="h-4 w-4 mr-1" />Изтрий
            </Button>
            <Button size="sm" onClick={() => { if (detailItem) startEdit(detailItem.item, detailItem.groupNum); }}>
              <Pencil className="h-4 w-4 mr-1" />Редактирай
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
