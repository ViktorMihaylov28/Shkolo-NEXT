import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { BookOpen, MessageSquarePlus, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { parseRoomGroup } from "@/lib/school";
import { gradeColor, formatDate, formatDateTime, todayISO } from "@/lib/school";

const GRADE_BTN: Record<number, string> = {
  2: "bg-red-100 text-red-800 border-red-300 hover:bg-red-200 border",
  3: "bg-orange-100 text-orange-800 border-orange-300 hover:bg-orange-200 border",
  4: "bg-yellow-100 text-yellow-800 border-yellow-300 hover:bg-yellow-200 border",
  5: "bg-green-100 text-green-800 border-green-300 hover:bg-green-200 border",
  6: "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200 border",
};

const GRADE_TYPE_LABEL: Record<string, string> = {
  control: "Контролно",
  exam: "Класна",
  homework: "Домашно",
  oral: "Устно",
  project: "Проект",
};

type AttKind = "present" | "absent" | "late";

export default function ClassView() {
  const { id } = useParams<{ id: string }>();
  const { user, primaryRole } = useAuth();
  const isAdmin = primaryRole === "admin";
  const isReadonly = !isAdmin; // teachers see read-only, admins see editable
  const [className, setClassName] = useState("");
  const [students, setStudents] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [studentGrades, setStudentGrades] = useState<Record<string, any[]>>({});
  const [absenceCount, setAbsenceCount] = useState<Record<string, number>>({});
  const [remarks, setRemarks] = useState<Record<string, any[]>>({});
  const [origAbsences, setOrigAbsences] = useState<Record<string, AttKind>>({});
  const [draftAtt, setDraftAtt] = useState<Record<string, AttKind>>({});
  const [loading, setLoading] = useState(true);
const [remarkOpen, setRemarkOpen] = useState(false);
const [remarkStudent, setRemarkStudent] = useState<any>(null);
const [remarkText, setRemarkText] = useState("");
const [allGrades, setAllGrades] = useState<Record<string, any[]>>({});
const [terms, setTerms] = useState<any[]>([]);

  useEffect(() => {
    if (!id || !user) return;
    (async () => {
      setLoading(true);
      const { data: cls } = await supabase.from("classes").select("name").eq("id", id).single();
      setClassName(cls?.name ?? "?");

      // Load ALL subjects for the class (readonly) or only teacher's subjects (admin edit)
      let allSubjects: any[] = [];
      if (isReadonly) {
        const { data: allSched } = await supabase
          .from("schedule")
          .select("subject_id, subjects(name, color)")
          .eq("class_id", id);
        const seen = new Map<string, any>();
        (allSched ?? []).forEach((s: any) => {
          if (!seen.has(s.subject_id)) seen.set(s.subject_id, s.subjects);
        });
        allSubjects = [...seen.entries()].map(([sid, sub]) => ({ id: sid, ...sub }));
      } else {
        const [{ data: sched }, { data: sched2 }] = await Promise.all([
          supabase.from("schedule").select("subject_id, subjects(name, color)")
            .eq("class_id", id).eq("teacher_id", user.id),
          supabase.from("schedule").select("subject_id, room, subjects(name, color)")
            .eq("class_id", id).like("room", `%g2tid%${user.id}%`),
        ]);
        const unique = new Map<string, any>();
        (sched ?? []).forEach((s: any) => {
          if (!unique.has(s.subject_id)) unique.set(s.subject_id, s.subjects);
        });
        (sched2 ?? []).forEach((s: any) => {
          const g = parseRoomGroup(s.room);
          if (g && g.g2tid === user.id && !unique.has(g.g2sid)) {
            unique.set(g.g2sid, s.subjects);
          }
        });
        allSubjects = [...unique.entries()].map(([sid, sub]) => ({ id: sid, ...sub }));
      }
      setSubjects(allSubjects);
      if (allSubjects.length > 0) setSelectedSubject(allSubjects[0].id);

      // Students
      const { data: studs } = await supabase
        .from("students")
        .select("user_id")
        .eq("class_id", id);
      const studIds = (studs ?? []).map((s: any) => s.user_id);
      const { data: sprofiles } = studIds.length > 0
        ? await supabase.from("profiles").select("id, first_name, last_name").in("id", studIds)
        : { data: [] };
      const sprofileMap: Record<string, any> = {};
      (sprofiles ?? []).forEach((p: any) => { sprofileMap[p.id] = p; });
      setStudents((studs ?? []).map((s: any) => ({
        user_id: s.user_id,
        first_name: sprofileMap[s.user_id]?.first_name ?? "",
        last_name: sprofileMap[s.user_id]?.last_name ?? "",
        typeDraft: "oral",
      })));

      // Load absences summary for all students (readonly)
      if (isReadonly && studIds.length > 0) {
        const { data: abs } = await supabase
          .from("absences")
          .select("student_id, absence_type")
          .in("student_id", studIds);
        const cnt: Record<string, number> = {};
        (abs ?? []).forEach((a: any) => {
          cnt[a.student_id] = (cnt[a.student_id] ?? 0) + 1;
        });
        setAbsenceCount(cnt);

        // Load remarks
        const { data: rem } = await supabase
          .from("remarks")
          .select("student_id, remark_type, text, created_at")
          .in("student_id", studIds)
          .order("created_at", { ascending: false });
        const rMap: Record<string, any[]> = {};
        (rem ?? []).forEach((r: any) => {
          (rMap[r.student_id] ??= []).push(r);
        });
        setRemarks(rMap);
      }

      // Load terms
      if (terms.length === 0) {
        const { data: tms } = await supabase.from("terms").select("*").order("start_date");
        setTerms(tms ?? []);
      }

      setLoading(false);
    })();
  }, [id, user, primaryRole, isReadonly]);

  // Load existing grades when subject changes
  useEffect(() => {
    if (!id || !selectedSubject) return;
    (async () => {
      const { data: gs } = await supabase
        .from("grades")
        .select("id, value, student_id, grade_type, date")
        .eq("subject_id", selectedSubject)
        .in("student_id", students.map((s) => s.user_id))
        .order("date", { ascending: false });
      const gMap: Record<string, any[]> = {};
      const allGMap: Record<string, any[]> = {};
      (gs ?? []).forEach((g: any) => {
        const key = `${selectedSubject}_${g.student_id}`;
        (gMap[key] ??= []).push(g);
        (allGMap[g.student_id] ??= []).push(g);
      });
      setStudentGrades(gMap);
      setAllGrades(allGMap);
    })();
  }, [id, selectedSubject, students]);

  const filteredSubject = subjects.find((s) => s.id === selectedSubject);

  const computeAvg = (grades: any[], draftVal?: number): number => {
    const vals = [...grades.map((g: any) => Number(g.value))];
    if (draftVal !== undefined) vals.push(draftVal);
    if (vals.length === 0) return 0;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  const computeStudentAverages = (studentId: string) => {
    const all = allGrades[studentId] ?? [];
    const overall = computeAvg(all);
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
      term1 = computeAvg(t1Grades);
      term2 = computeAvg(t2Grades);
    }
    const annual = terms.length >= 2 && term1 > 0 && term2 > 0
      ? (term1 + term2) / 2
      : overall;
    return { overall, term1, term2, annual };
  };

  const addGrade = async (studentId: string, value: number) => {
    if (!user || !id || !selectedSubject) return;
    const { error } = await supabase.from("grades").insert({
      student_id: studentId,
      subject_id: selectedSubject,
      teacher_id: user.id,
      value,
      grade_type: "oral",
      date: todayISO(),
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Оценката е запазена");
    const { data: gs } = await supabase
      .from("grades")
      .select("id, value, student_id, grade_type, date")
      .eq("subject_id", selectedSubject)
      .in("student_id", students.map((s) => s.user_id))
      .order("date", { ascending: false });
    const gMap: Record<string, any[]> = {};
    const allGMap: Record<string, any[]> = {};
    (gs ?? []).forEach((g: any) => {
      const key = `${selectedSubject}_${g.student_id}`;
      (gMap[key] ??= []).push(g);
      (allGMap[g.student_id] ??= []).push(g);
    });
    setStudentGrades(gMap);
    setAllGrades(allGMap);
  };

  const toggleAtt = async (studentId: string, kind: AttKind) => {
    if (!user || !id) return;
    const current = draftAtt[studentId] ?? origAbsences[studentId] ?? "present";
    const next = current === kind ? "present" : kind;
    setDraftAtt((p) => ({ ...p, [studentId]: next }));
  };

  const handleRemarkSubmit = async (kind: string) => {
    if (!remarkStudent || !user || !id) return;
    const { error } = await supabase.from("remarks").insert({
      student_id: remarkStudent.user_id,
      teacher_id: user.id,
      remark_type: kind as any,
      text: remarkText,
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Отзивът е запазен");
    setRemarkOpen(false);
    setRemarkStudent(null);
    setRemarkText("");
  };

  if (loading) {
    return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          {isReadonly && <Eye className="h-6 w-6 text-muted-foreground" />}
          Клас {className}
        </h1>
        <p className="text-muted-foreground mt-1">
          {students.length} ученици
          {isReadonly && " · само преглед"}
        </p>
      </div>

      {subjects.length === 0 ? (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {isReadonly ? "Няма предмети в този клас." : "Нямате преподаване в този клас."}
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-primary" />
            <Select value={selectedSubject} onValueChange={setSelectedSubject}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Предмет" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {filteredSubject && (
              <span className="h-3 w-3 rounded-full" style={{ background: filteredSubject.color }} />
            )}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                {filteredSubject?.name}
              </CardTitle>
              <CardDescription>
                {isReadonly ? "Преглед на оценки, отсъствия и отзиви" : `Оценки, присъствие и отзиви · ${formatDate(todayISO())}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {students.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Няма ученици</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="text-left p-2 font-semibold">№</th>
                        <th className="text-left p-2 font-semibold">Ученик</th>
                        {isReadonly ? (
                          <>
                            <th className="text-left p-2 min-w-[200px]">Оценки</th>
                            <th className="text-center p-2 w-[90px]">Ср. успех</th>
                            <th className="text-center p-2 w-20">Отсъствия</th>
                            <th className="text-left p-2 min-w-[160px]">Отзиви</th>
                          </>
                        ) : (
                          <>
                            <th className="text-center p-2 w-28">Присъствие</th>
                            <th className="text-center p-2 w-48">Оценка</th>
                            <th className="text-center p-2 w-[90px]">Ср. успех</th>
                            <th className="text-center p-2 w-16">Отзив</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s, idx) => {
                        const gradeKey = `${selectedSubject}_${s.user_id}`;
                        const gs = studentGrades[gradeKey] ?? [];
                        return (
                          <tr key={s.user_id} className="border-b hover:bg-muted/30">
                            <td className="p-2 text-muted-foreground">{idx + 1}.</td>
                            <td className="p-2 font-medium whitespace-nowrap">{s.first_name} {s.last_name}</td>
                            {isReadonly ? (
                              <>
                                <td className="p-2">
                                  <div className="flex flex-wrap gap-1">
                                    {gs.length === 0 ? (
                                      <span className="text-muted-foreground text-xs">—</span>
                                    ) : gs.slice(0, 8).map((g: any) => (
                                      <Badge key={g.id} className={`${gradeColor(Number(g.value))} font-bold text-xs`} title={g.grade_type ? GRADE_TYPE_LABEL[g.grade_type] || g.grade_type : ""}>
                                        {Number(g.value).toFixed(0)}
                                      </Badge>
                                    ))}
                                  </div>
                                </td>
                                <td className="p-2 text-center">
                                  {(() => {
                                    const avg = computeStudentAverages(s.user_id);
                                    const avgColor = avg.overall >= 5.5 ? "text-green-600" : avg.overall >= 4 ? "text-blue-600" : avg.overall >= 3 ? "text-orange-600" : "text-red-600";
                                    return (
                                      <div className="flex flex-col items-center gap-0.5">
                                        <span className={`text-sm font-bold ${avgColor}`}>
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
                                    );
                                  })()}
                                </td>
                                <td className="p-2 text-center">
                                  <span className={`text-sm font-medium ${(absenceCount[s.user_id] ?? 0) > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                                    {absenceCount[s.user_id] ?? 0}
                                  </span>
                                </td>
                                <td className="p-2">
                                  {(remarks[s.user_id] ?? []).length === 0 ? (
                                    <span className="text-muted-foreground text-xs">—</span>
                                  ) : (
                                    <div className="space-y-1 max-h-20 overflow-y-auto">
                                      {(remarks[s.user_id] ?? []).slice(0, 3).map((r: any, ri: number) => (
                                        <div key={ri} className="text-[11px] leading-tight">
                                          <Badge variant={r.remark_type === "praise" ? "default" : "destructive"} className="text-[9px] px-1 py-0 mr-1">
                                            {r.remark_type === "praise" ? "Похвала" : "Забел."}
                                          </Badge>
                                          {r.text && <span className="text-muted-foreground">{r.text}</span>}
                                          {r.created_at && <span className="text-muted-foreground ml-1">· {formatDateTime(r.created_at)}</span>}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="p-2">
                                  <div className="flex gap-1 justify-center">
                                    {(["present", "absent", "late"] as AttKind[]).map((k) => {
                                      const att = draftAtt[s.user_id] ?? origAbsences[s.user_id] ?? "present";
                                      const lbl = k === "present" ? "Прис" : k === "absent" ? "Отс" : "Закъс";
                                      const cls = att === k
                                        ? (k === "present" ? "bg-success text-success-foreground" : k === "absent" ? "bg-destructive text-destructive-foreground" : "bg-warning text-warning-foreground")
                                        : "bg-muted text-muted-foreground hover:bg-muted/70";
                                      return (
                                        <button
                                          key={k}
                                          onClick={() => toggleAtt(s.user_id, k)}
                                          className={`px-2.5 py-1 rounded text-xs font-medium transition ${cls}`}
                                        >{lbl}</button>
                                      );
                                    })}
                                  </div>
                                </td>
                                <td className="p-2">
                                  <div className="flex items-center gap-2 justify-center">
                                    <div className="flex gap-1">
                                      {[2, 3, 4, 5, 6].map((v) => (
                                        <button
                                          key={v}
                                          disabled={false}
                                          onClick={() => addGrade(s.user_id, v)}
                                          className={`h-8 w-9 rounded font-bold text-sm transition disabled:opacity-40 disabled:cursor-not-allowed ${GRADE_BTN[v]}`}
                                        >{v}</button>
                                      ))}
                                    </div>
                                    <div className="flex flex-wrap gap-1 min-w-[60px]">
                                      {gs.length === 0 ? (
                                        <span className="text-muted-foreground text-xs">—</span>
                                      ) : gs.slice(0, 3).map((g: any) => (
                                        <Badge key={g.id} className={`${gradeColor(Number(g.value))} font-bold text-xs`}>
                                          {Number(g.value).toFixed(0)}
                                        </Badge>
                                      ))}
                                    </div>
                                  </div>
                                </td>
                                <td className="p-2 text-center">
                                  {(() => {
                                    const avg = computeStudentAverages(s.user_id);
                                    const avgColor = avg.overall >= 5.5 ? "text-green-600" : avg.overall >= 4 ? "text-blue-600" : avg.overall >= 3 ? "text-orange-600" : "text-red-600";
                                    return (
                                      <div className="flex flex-col items-center gap-0.5">
                                        <span className={`text-sm font-bold ${avgColor}`}>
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
                                    );
                                  })()}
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
                              </>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={remarkOpen} onOpenChange={(open) => { setRemarkOpen(open); if (!open) { setRemarkStudent(null); setRemarkText(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Отзив за {remarkStudent?.first_name} {remarkStudent?.last_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Textarea
              value={remarkText}
              onChange={(e) => setRemarkText(e.target.value)}
              placeholder="Текст на отзива..."
              rows={3}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => handleRemarkSubmit("praise")}>Похвала</Button>
            <Button variant="outline" onClick={() => handleRemarkSubmit("warning")}>Забележка</Button>
            <Button variant="ghost" onClick={() => { setRemarkOpen(false); setRemarkStudent(null); setRemarkText(""); }}>Отказ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
