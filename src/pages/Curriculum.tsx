// Учебна програма за ученици/родители: списък теми, взетите в зелено
import { useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { formatDate } from "@/lib/school";
import { toast } from "sonner";

interface Topic {
  id: string;
  order_no: number;
  title: string;
  description: string | null;
  taken?: { date: string; period: number } | null;
}

export default function Curriculum() {
  const { user, primaryRole } = useAuth();
  const [classId, setClassId] = useState<string>("");
  const [className, setClassName] = useState<string>("");
  const [subjects, setSubjects] = useState<any[]>([]);
  const [subjectId, setSubjectId] = useState<string>("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(false);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const isStudentOrParent = primaryRole === "student" || primaryRole === "parent";

  // Намери класа на ученика (или дете на родителя)
  useEffect(() => {
    if (!user) return;
    (async () => {
      if (isStudentOrParent) {
        let q = supabase.from("students").select("class_id").limit(1);
        if (primaryRole === "student") q = q.eq("user_id", user.id);
        else if (primaryRole === "parent") q = q.eq("parent_id", user.id);
        const { data } = await q;
        const row: any = data?.[0];
        if (row?.class_id) {
          setClassId(row.class_id);
          const { data: classData } = await supabase.from("classes").select("name").eq("id", row.class_id).single();
          setClassName(classData?.name ?? "");
        }
      } else {
        // Teacher/admin: load all classes for manual selection
        const { data: cls } = await supabase.from("classes").select("id, name, school_year").order("name");
        setAllClasses(cls ?? []);
      }
    })();
  }, [user, primaryRole, isStudentOrParent]);

  // Заредим списъка с предмети, които имат теми за този клас
  useEffect(() => {
    if (!classId) return;
    (async () => {
      const { data } = await supabase
        .from("curriculum_topics")
        .select("subject_id")
        .eq("class_id", classId);
      const ids = [...new Set((data ?? []).map((r: any) => r.subject_id))];
      if (ids.length > 0) {
        const { data: subs } = await supabase.from("subjects").select("id, name, color").in("id", ids);
        (subs ?? []).sort((a: any, b: any) => a.name.localeCompare(b.name, "bg"));
        setSubjects(subs ?? []);
        if ((subs ?? []).length > 0 && !subjectId) setSubjectId(subs![0].id);
      } else {
        setSubjects([]);
      }
    })();
  }, [classId]);

  // Заредим темите + кои са взети
  useEffect(() => {
    if (!classId || !subjectId) { setTopics([]); return; }
    (async () => {
      setLoading(true);
      const { data: tps, error } = await supabase
        .from("curriculum_topics")
        .select("id, order_no, title, description")
        .eq("class_id", classId)
        .eq("subject_id", subjectId)
        .order("order_no");
      if (error) { toast.error(error.message); setLoading(false); return; }

      const ids = (tps ?? []).map((t: any) => t.id);
      const taken: Record<string, { date: string; period: number }> = {};
      if (ids.length > 0) {
        const { data: les } = await supabase
          .from("lessons")
          .select("topic_id, date, period")
          .in("topic_id", ids);
        (les ?? []).forEach((l: any) => {
          if (!taken[l.topic_id] || l.date < taken[l.topic_id].date) {
            taken[l.topic_id] = { date: l.date, period: l.period };
          }
        });
      }
      setTopics((tps ?? []).map((t: any) => ({ ...t, taken: taken[t.id] ?? null })));
      setLoading(false);
    })();
  }, [classId, subjectId]);

  const takenCount = topics.filter((t) => t.taken).length;
  const progress = topics.length === 0 ? 0 : Math.round((takenCount / topics.length) * 100);
  const subjectName = useMemo(() => subjects.find((s) => s.id === subjectId)?.name, [subjects, subjectId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Учебна програма</h1>
        <p className="text-muted-foreground mt-1">
          Темите за цялата година. Взетите се отбелязват в зелено.
          {className && ` · Клас ${className}`}
        </p>
      </div>

      {!classId ? (
        isStudentOrParent ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">Нямате присвоен клас.</CardContent></Card>
        ) : (
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2 max-w-xs">
                <Label>Изберете клас</Label>
                <Select value="" onValueChange={(v) => { setClassId(v); setClassName(allClasses.find((c) => c.id === v)?.name ?? ""); }}>
                  <SelectTrigger><SelectValue placeholder="Клас" /></SelectTrigger>
                  <SelectContent>
                    {allClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        )
      ) : subjects.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Все още няма въведени учебни програми за вашия клас.</CardContent></Card>
      ) : (
        <>
          <Card>
            <CardContent className="pt-6 flex flex-wrap items-end gap-4">
              <div className="space-y-1 flex-1 min-w-[200px]">
                <Label className="text-xs">Предмет</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                          {s.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 min-w-[200px]">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-muted-foreground">Прогрес</span>
                  <span className="font-medium">{takenCount} / {topics.length} ({progress}%)</span>
                </div>
                <Progress value={progress} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary" />
                {subjectName}
              </CardTitle>
              <CardDescription>{topics.length} теми общо</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
              ) : topics.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">Няма теми</p>
              ) : (
                <div className="space-y-1">
                  {topics.map((t) => (
                    <div
                      key={t.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border transition ${
                        t.taken
                          ? "bg-success/15 border-success/50"
                          : "bg-card hover:bg-muted/30 border-border"
                      }`}
                    >
                      <div className="text-xs font-bold text-muted-foreground w-8 pt-0.5">{t.order_no}.</div>
                      <div className="flex-1 min-w-0">
                        <div className={`font-medium ${t.taken ? "text-success-foreground" : ""}`}>
                          {t.title}
                        </div>
                        {t.description && (
                          <div className="text-xs text-muted-foreground mt-0.5">{t.description}</div>
                        )}
                      </div>
                      {t.taken ? (
                        <Badge className="bg-success text-success-foreground shrink-0">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          {formatDate(t.taken.date)}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="shrink-0">Предстои</Badge>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
