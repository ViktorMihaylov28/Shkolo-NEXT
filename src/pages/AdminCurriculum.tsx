// Админ: учебни програми (теми) по клас + предмет за цялата учебна година
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Save, Pencil, ArrowUp, ArrowDown, BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { formatDate } from "@/lib/school";

interface Topic {
  id: string;
  order_no: number;
  title: string;
  description: string | null;
  taken?: { date: string; period: number } | null;
}

export default function AdminCurriculum() {
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(false);

  // Dialog
  const [dlgOpen, setDlgOpen] = useState(false);
  const [editing, setEditing] = useState<Topic | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    supabase.from("classes").select("id, name").order("name").then(({ data }) => setClasses(data ?? []));
    supabase.from("subjects").select("id, name, color").order("name").then(({ data }) => setSubjects(data ?? []));
  }, []);

  const load = async () => {
    if (!classId || !subjectId) { setTopics([]); return; }
    setLoading(true);
    const { data: tps, error } = await supabase
      .from("curriculum_topics")
      .select("id, order_no, title, description")
      .eq("class_id", classId)
      .eq("subject_id", subjectId)
      .order("order_no");
    if (error) { toast.error(error.message); setLoading(false); return; }

    // Маркирай взетите теми (има lesson с topic_id)
    const ids = (tps ?? []).map((t) => t.id);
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
  };

  useEffect(() => { load(); }, [classId, subjectId]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setDlgOpen(true);
  };

  const openEdit = (t: Topic) => {
    setEditing(t);
    setTitle(t.title);
    setDescription(t.description ?? "");
    setDlgOpen(true);
  };

  const save = async () => {
    if (!title.trim()) { toast.error("Въведете заглавие"); return; }
    if (editing) {
      const { error } = await supabase
        .from("curriculum_topics")
        .update({ title: title.trim(), description: description.trim() || null })
        .eq("id", editing.id);
      if (error) { toast.error(error.message); return; }
    } else {
      const nextOrder = (topics[topics.length - 1]?.order_no ?? 0) + 1;
      const { error } = await supabase.from("curriculum_topics").insert({
        class_id: classId,
        subject_id: subjectId,
        order_no: nextOrder,
        title: title.trim(),
        description: description.trim() || null,
      });
      if (error) { toast.error(error.message); return; }
    }
    toast.success("Запазено 💾");
    setDlgOpen(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Изтриване на тема?")) return;
    const { error } = await supabase.from("curriculum_topics").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Изтрито"); load(); }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const a = topics[idx], b = topics[idx + dir];
    if (!a || !b) return;
    await supabase.from("curriculum_topics").update({ order_no: b.order_no }).eq("id", a.id);
    await supabase.from("curriculum_topics").update({ order_no: a.order_no }).eq("id", b.id);
    load();
  };

  const className = useMemo(() => classes.find((c) => c.id === classId)?.name, [classes, classId]);
  const subjectName = useMemo(() => subjects.find((s) => s.id === subjectId)?.name, [subjects, subjectId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Учебни програми</h1>
        <p className="text-muted-foreground mt-1">Списък теми за цялата учебна година по клас и предмет</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Изберете клас и предмет</CardTitle>
          <CardDescription>След избор можете да добавяте, редактирате и подреждате теми</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Клас</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Клас" /></SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Предмет</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="w-56"><SelectValue placeholder="Предмет" /></SelectTrigger>
              <SelectContent>
                {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={openNew} disabled={!classId || !subjectId}>
            <Plus className="h-4 w-4 mr-2" />Нова тема
          </Button>
        </CardContent>
      </Card>

      {classId && subjectId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              {subjectName} · {className}
            </CardTitle>
            <CardDescription>
              {topics.length} теми · {topics.filter((t) => t.taken).length} взети
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : topics.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">Все още няма теми. Добавете първата.</p>
            ) : (
              <div className="space-y-1">
                {topics.map((t, idx) => (
                  <div
                    key={t.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border transition ${
                      t.taken ? "bg-success/10 border-success/40" : "bg-card hover:bg-muted/30"
                    }`}
                  >
                    <div className="text-xs font-bold text-muted-foreground w-8 pt-1">{t.order_no}.</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">{t.title}</div>
                      {t.description && <div className="text-xs text-muted-foreground mt-0.5">{t.description}</div>}
                      {t.taken && (
                        <Badge className="mt-1 bg-success text-success-foreground text-xs">
                          ✓ Взета на {formatDate(t.taken.date)} · {t.taken.period}. час
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={idx === 0} onClick={() => move(idx, -1)}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={idx === topics.length - 1} onClick={() => move(idx, 1)}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(t)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => remove(t.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={dlgOpen} onOpenChange={setDlgOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Редакция на тема" : "Нова тема"}</DialogTitle>
            <DialogDescription>{subjectName} · {className}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Заглавие *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus />
            </div>
            <div className="space-y-2">
              <Label>Описание (по желание)</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDlgOpen(false)}>Отказ</Button>
            <Button onClick={save}><Save className="h-4 w-4 mr-2" />Запази 💾</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
