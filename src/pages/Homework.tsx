// Домашни — създаване от учители, преглед и предаване от ученици
import { useEffect, useState } from "react";
import { Plus, CheckCircle2, Clock, Save, Filter } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { DatePicker } from "@/components/DatePicker";
import { toast } from "sonner";

export default function Homework() {
  const { user, primaryRole } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [filteredItems, setFilteredItems] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, any>>({});
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);

  // Филтриране по избрана дата (по due_date)
  useEffect(() => {
    if (!selectedDate) {
      setFilteredItems(items);
      return;
    }
    const dateStr = selectedDate.toISOString().split("T")[0];
    const filtered = items.filter((hw: any) => {
      const dueDate = new Date(hw.due_date).toISOString().split("T")[0];
      return dueDate === dateStr;
    });
    setFilteredItems(filtered);
  }, [items, selectedDate]);

  const canCreate = primaryRole === "teacher" || primaryRole === "admin";

  const load = async () => {
    setLoading(true);

    let classFilter: string | undefined;
    if (user && primaryRole === "student") {
      const { data: stud } = await supabase.from("students").select("class_id").eq("user_id", user.id).maybeSingle();
      classFilter = stud?.class_id;
    }

    let query = supabase.from("homework").select(
      "id, title, description, due_date, attachment_url, class_id, teacher_id, subject_id, created_at"
    );
    if (classFilter) {
      query = query.eq("class_id", classFilter);
    }
    const { data, error } = await query.order("due_date", { ascending: true });
    if (error) toast.error(error.message);

    // Get subjects, classes, and profiles separately
    const subjectIds = [...new Set((data ?? []).map((h: any) => h.subject_id))];
    const classIds = [...new Set((data ?? []).map((h: any) => h.class_id))];
    const teacherIds = [...new Set((data ?? []).map((h: any) => h.teacher_id))];

    const { data: subjects } = await supabase.from("subjects").select("id, name, color").in("id", subjectIds);
    const { data: classes } = await supabase.from("classes").select("id, name").in("id", classIds);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name")
      .in("id", teacherIds);

    const subjectMap: Record<string, any> = {};
    (subjects ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
    const classMap: Record<string, any> = {};
    (classes ?? []).forEach((c: any) => { classMap[c.id] = c; });
    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    const enriched = (data ?? []).map((h: any) => ({
      ...h,
      subject: subjectMap[h.subject_id] ?? null,
      class: classMap[h.class_id] ?? null,
      teacher: profileMap[h.teacher_id] ?? null,
    }));

    setItems(enriched);

    if (user && primaryRole === "student") {
      const { data: subs } = await supabase.from("homework_submissions").select("*").eq("student_id", user.id);
      const map: Record<string, any> = {};
      (subs ?? []).forEach((s) => { map[s.homework_id] = s; });
      setSubmissions(map);
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [user, primaryRole]);

  useEffect(() => {
    if (!canCreate) return;
    supabase.from("classes").select("id, name").order("name").then(({ data }) => setClasses(data ?? []));
    supabase.from("subjects").select("id, name").order("name").then(({ data }) => setSubjects(data ?? []));
  }, [canCreate]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("homework").insert({
      title: fd.get("title") as string,
      description: (fd.get("description") as string) || null,
      class_id: fd.get("class_id") as string,
      subject_id: fd.get("subject_id") as string,
      teacher_id: user!.id,
      due_date: new Date(fd.get("due_date") as string).toISOString(),
    });
    if (error) toast.error(error.message);
    else { toast.success("Домашното е създадено 💾"); setOpen(false); load(); }
  };

  const markDone = async (homeworkId: string) => {
    const { error } = await supabase.from("homework_submissions").upsert({
      homework_id: homeworkId,
      student_id: user!.id,
      status: "submitted",
      submitted_at: new Date().toISOString(),
    }, { onConflict: "homework_id,student_id" });
    if (error) toast.error(error.message);
    else { toast.success("Маркирано като предадено"); load(); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Домашни работи</h1>
          <p className="text-muted-foreground mt-1">Задачи и крайни срокове</p>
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
        {canCreate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Ново домашно</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Създаване на задача</DialogTitle></DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-2"><Label>Заглавие</Label><Input name="title" required maxLength={150} /></div>
                <div className="space-y-2"><Label>Описание</Label><Textarea name="description" rows={4} maxLength={2000} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Клас</Label>
                    <Select name="class_id" required>
                      <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                      <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Предмет</Label>
                    <Select name="subject_id" required>
                      <SelectTrigger><SelectValue placeholder="Избери" /></SelectTrigger>
                      <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2"><Label>Краен срок</Label><Input name="due_date" type="datetime-local" required /></div>
                <DialogFooter><Button type="submit"><Save className="h-4 w-4 mr-2" />Създай 💾</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : filteredItems.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Няма зададени домашни</CardContent></Card>
      ) : (
        <div className="grid gap-4">
          {filteredItems.map((hw) => {
            const sub = submissions[hw.id];
            const overdue = new Date(hw.due_date) < new Date();
            const done = sub?.status === "submitted" || sub?.status === "graded";
            return (
              <Card key={hw.id} className={done ? "opacity-70" : ""}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: hw.subject?.color }} />
                        <span className="text-xs text-muted-foreground">{hw.subject?.name} · {hw.class?.name}</span>
                      </div>
                      <CardTitle className="text-xl">{hw.title}</CardTitle>
                      {hw.description && <CardDescription className="mt-2">{hw.description}</CardDescription>}
                    </div>
                    {primaryRole === "student" && (
                      done
                        ? <Badge className="bg-success text-success-foreground"><CheckCircle2 className="h-3 w-3 mr-1" />Предадено</Badge>
                        : overdue
                          ? <Badge variant="destructive">Просрочено</Badge>
                          : <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" />Чакащо</Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-sm text-muted-foreground">
                    Срок: <span className={overdue && !done ? "text-destructive font-medium" : "font-medium text-foreground"}>{formatDateTime(hw.due_date)}</span>
                    <span className="ml-3">· {hw.teacher?.first_name ? `${hw.teacher.first_name[0]}.` : ""} {hw.teacher?.last_name ?? ""}</span>
                    {hw.created_at && <span className="ml-3">· създадено {formatDateTime(hw.created_at)}</span>}
                  </div>
                  {primaryRole === "student" && !done && (
                    <Button size="sm" onClick={() => markDone(hw.id)}>Маркирай като готово</Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
