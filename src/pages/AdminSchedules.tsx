import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DAYS_BG, getEffectivePeriod, getEffectiveRoom, getWeekDates, getMondayOfWeek, computeWeekParity, WEEK_PARITY_LABEL, fetchTerms, getEntryWeeks, entryMatchesWeek } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useTimeSlots } from "@/contexts/TimeSlotsContext";

type ViewMode = "class" | "teacher" | "room";

export default function AdminSchedules() {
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

  const [viewMode, setViewMode] = useState<ViewMode>("class");
  const [classes, setClasses] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [rooms, setRooms] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [classesMap, setClassesMap] = useState<Record<string, any>>({});
  const [subjectsMap, setSubjectsMap] = useState<Record<string, any>>({});
  const [teachersMap, setTeachersMap] = useState<Record<string, any>>({});

  useEffect(() => {
    (async () => {
      const [{ data: cls }, { data: subj }, { data: roles }] = await Promise.all([
        supabase.from("classes").select("id, name").order("name"),
        supabase.from("subjects").select("id, name, color").order("name"),
        supabase.from("user_roles").select("user_id").eq("role", "teacher"),
      ]);
      setClasses(cls ?? []);
      setSubjectsMap(Object.fromEntries((subj ?? []).map((s: any) => [s.id, s])));
      const ids = (roles ?? []).map((r) => r.user_id);
      if (ids.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id, first_name, last_name").in("id", ids);
        setTeachers(profs ?? []);
        setTeachersMap(Object.fromEntries((profs ?? []).map((p: any) => [p.id, p])));
      }
      setClassesMap(Object.fromEntries((cls ?? []).map((c: any) => [c.id, c])));

      // Сканираме всички стаи от разписанието
      const { data: all } = await supabase.from("schedule").select("room");
      const roomSet = new Set<string>();
      for (const row of all ?? []) {
        if (!row.room) continue;
        try {
          const p = typeof row.room === "string" ? JSON.parse(row.room) : row.room;
          if (p._r) roomSet.add(p._r);
          if (p.g1room) roomSet.add(p.g1room);
          if (p.g2room) roomSet.add(p.g2room);
        } catch { }
      }
      setRooms([...roomSet].sort());
    })();
  }, []);

  useEffect(() => {
    setSelectedId("");
    setItems([]);
  }, [viewMode]);

  const loadSchedule = async (id: string) => {
    setLoading(true);
    try {
      let query = supabase.from("schedule").select("id, day_of_week, period, room, class_id, subject_id, teacher_id");

      if (viewMode === "class") {
        query = query.eq("class_id", id);
      } else if (viewMode === "teacher") {
        query = query.or(`teacher_id.eq.${id},room.ilike.%${id}%`);
      } else {
        // room: търсим по JSON поле _r, g1room, g2room
        query = query.or(
          `room->>_r.eq.${id},room->>g1room.eq.${id},room->>g2room.eq.${id}`
        );
      }

      const { data, error } = await query.order("day_of_week").order("period");
      if (error) { console.error(error); setLoading(false); return; }

      const enriched = (data ?? []).map((s: any) => ({
        ...s,
        class: classesMap[s.class_id] ?? null,
        subject: subjectsMap[s.subject_id] ?? null,
        teacher: teachersMap[s.teacher_id] ?? null,
        roomData: (() => {
          if (!s.room) return null;
          try { return typeof s.room === "string" ? JSON.parse(s.room) : s.room; } catch { return null; }
        })(),
      }));

      // За teacher mode: добавяме group2 записите като отделни виртуални редове
      if (viewMode === "teacher") {
        const extra: any[] = [];
        for (const e of enriched) {
          const rd = e.roomData;
          if (rd?.type === "group") {
            if (rd.g2tid === id) {
              extra.push({
                ...e,
                subject: subjectsMap[rd.g2sid] ?? null,
                teacher: teachersMap[rd.g2tid] ?? null,
                _isGroup2: true,
              });
            }
          }
        }
        enriched.push(...extra);
      }

      setItems(enriched);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedId) loadSchedule(selectedId);
    else setItems([]);
  }, [selectedId]);

  const grid: Record<number, Record<number, any[]>> = {};
  for (const i of items) {
    const effP = getEffectivePeriod(i, slots);
    grid[i.day_of_week] ??= {};
    grid[i.day_of_week][effP] ??= [];
    grid[i.day_of_week][effP].push(i);
  }

  const selectedLabel =
    viewMode === "class" ? classes.find((c) => c.id === selectedId)?.name
    : viewMode === "teacher" ? teachers.find((t) => t.id === selectedId)?.first_name + " " + teachers.find((t) => t.id === selectedId)?.last_name
    : selectedId;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Разписания</h1>
        <p className="text-muted-foreground mt-1">Преглед на разписание по клас, учител или кабинет</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Изберете преглед</CardTitle>
          <CardDescription>Сменете типа и изберете от списъка</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-3 flex-wrap">
          <Select value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Преглед по" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="class">Клас</SelectItem>
              <SelectItem value="teacher">Учител</SelectItem>
              <SelectItem value="room">Кабинет</SelectItem>
            </SelectContent>
          </Select>

          {viewMode === "class" && (
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="w-64"><SelectValue placeholder="Изберете клас" /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {viewMode === "teacher" && (
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="w-64"><SelectValue placeholder="Изберете учител" /></SelectTrigger>
              <SelectContent>
                {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {viewMode === "room" && (
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="w-64"><SelectValue placeholder="Изберете кабинет" /></SelectTrigger>
              <SelectContent>
                {rooms.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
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

      {selectedId && (
        <Card>
          <CardHeader>
            <CardTitle>Разписание</CardTitle>
            <CardDescription>
              {viewMode === "class" && `Клас: ${selectedLabel}`}
              {viewMode === "teacher" && `Учител: ${selectedLabel}`}
              {viewMode === "room" && `Кабинет: ${selectedLabel}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-64" /> : items.length === 0 ? (
              <p className="text-muted-foreground text-sm">Няма часове за този избор.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[700px]">
                  <thead>
                    <tr>
                      <th className="text-left p-3 bg-muted/50 border w-20">Час</th>
                      {[1, 2, 3, 4, 5].map((d) => (
                        <th key={d} className="text-left p-3 bg-muted/50 border min-w-[200px]">
                          {DAYS_BG[d - 1]}
                          <br /><span className="text-[10px] font-normal">{WEEK_DATES[d - 1].toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PERIODS.map((p) => {
                      const slot = slots.find((s) => s.period === p);
                      return (
                      <tr key={p}>
                        <td className="p-3 border font-semibold bg-muted/20 align-top">
                          {p}.<div className="text-[10px] text-muted-foreground font-normal">{slot?.start}-{slot?.end}</div>
                          {slot && slot.weeks !== "all" && (
                            <span className={`text-[9px] px-1 rounded ${slot.weeks === "even" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                              {slot.weeks === "even" ? "Ч" : "Н"}
                            </span>
                          )}
                        </td>
                        {[1, 2, 3, 4, 5].map((d) => {
                          const cell = grid[d]?.[p] ?? [];
                          return (
                            <td key={d} className="p-2 border align-top">
                              {cell.filter((it: any) => entryMatchesWeek(it, isEven)).map((it: any) => {
                                const ew = getEntryWeeks(it);
                                return (
                                <div key={it.id + (it._isGroup2 ? "-g2" : "")} className="rounded-md p-2 mb-1 text-xs border-l-4"
                                  style={{ borderLeftColor: it.subject?.color || "#888", background: `${it.subject?.color || "#888"}15` }}>
                                  <div className="font-semibold">{it.subject?.name || "—"} {ew !== "all" && <span className={`text-[9px] px-1 rounded ${ew === "even" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>{ew === "even" ? "Ч" : "Н"}</span>}</div>
                                  <div className="text-muted-foreground">
                                    {viewMode !== "teacher" && `${it.teacher?.first_name?.[0]}. ${it.teacher?.last_name}`}
                                    {viewMode === "teacher" && `${it.class?.name || "—"} · ${it.teacher?.first_name?.[0]}. ${it.teacher?.last_name}`}
                                    {it._isGroup2 && " (Група 2)"}
                                  </div>
                                  {getEffectiveRoom(it) && <div className="text-[10px] text-muted-foreground">Каб. {getEffectiveRoom(it)}</div>}
                                  {viewMode === "room" && (
                                    <div className="text-[10px] text-muted-foreground">{it.class?.name || "—"} · ${it.teacher?.first_name?.[0]}. ${it.teacher?.last_name}</div>
                                  )}
                                </div>
                              );})}
                              {cell.filter((it: any) => entryMatchesWeek(it, isEven)).length === 0 && <div className="text-muted-foreground text-xs italic p-2">—</div>}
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
    </div>
  );
}
