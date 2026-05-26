// Класове + назначаване на ученици в клас + класен
import { useEffect, useState } from "react";
import { Plus, Users, GraduationCap, Trash2, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface Klass { id: string; name: string; school_year: string; homeroom_teacher_id: string | null; }
interface StudentEntry { user_id: string; class_id: string | null; profile: { first_name: string; last_name: string; email: string } | null; }

export default function AdminClasses() {
  const [klasses, setKlasses] = useState<Klass[]>([]);
  const [studentsAll, setStudentsAll] = useState<StudentEntry[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [manageClass, setManageClass] = useState<Klass | null>(null);
  const [homeroomDlg, setHomeroomDlg] = useState<Klass | null>(null);
  const [homeroomTeacherId, setHomeroomTeacherId] = useState("");

  const load = async () => {
    setLoading(true);
    const [{ data: cls }, { data: studs }, { data: roles }, { data: parentRoles }] = await Promise.all([
      supabase.from("classes").select("*").order("name"),
      supabase.from("students").select("user_id, class_id"),
      supabase.from("user_roles").select("user_id").eq("role", "student"),
      supabase.from("user_roles").select("user_id").eq("role", "parent"),
    ]);

    const studentUserIds = new Set((roles ?? []).map((r: any) => r.user_id));
    const parentUserIds = new Set((parentRoles ?? []).map((r: any) => r.user_id));
    const validStuds = (studs ?? []).filter((s: any) => studentUserIds.has(s.user_id) && !parentUserIds.has(s.user_id));
    const userIds = [...new Set(validStuds.map((s: any) => s.user_id))];
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name, email")
      .in("id", userIds);

    const profileMap: Record<string, { first_name: string; last_name: string; email: string }> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    const enriched = validStuds.map((s: any) => ({
      ...s,
      profile: profileMap[s.user_id] ?? null,
    }));

    // Load teachers for homeroom assignment
    const { data: tRoles } = await supabase.from("user_roles").select("user_id").eq("role", "teacher");
    const tIds = [...new Set((tRoles ?? []).map((r: any) => r.user_id))];
    const { data: tProfiles } = await supabase.from("profiles").select("id, first_name, last_name").in("id", tIds).neq("first_name", "[Изтрит]");
    setTeachers(tProfiles ?? []);

    setKlasses(cls ?? []);
    setStudentsAll(enriched);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("classes").insert({
      name: fd.get("name") as string,
      school_year: (fd.get("year") as string) || "2025/2026",
    });
    if (error) toast.error(error.message);
    else { toast.success("Класът е създаден"); setOpen(false); load(); }
  };

  const assignStudent = async (userId: string, classId: string | null) => {
    const { error } = await supabase.from("students").update({ class_id: classId }).eq("user_id", userId);
    if (error) { toast.error(error.message); return; }
    toast.success(classId ? "Ученикът е назначен" : "Ученикът е премахнат");
    load();
  };

  const deleteClass = async (id: string, name: string) => {
    if (!confirm(`Сигурни ли сте, че искате да изтриете клас ${name}? Учениците ще бъдат премахнати от класа.`)) return;
    const { error } = await supabase.from("students").update({ class_id: null }).eq("class_id", id);
    if (error) { toast.error(error.message); return; }
    const { error: delErr } = await supabase.from("classes").delete().eq("id", id);
    if (delErr) { toast.error(delErr.message); return; }
    toast.success(`Клас ${name} е изтрит`);
    load();
  };

  const setHomeroom = async () => {
    if (!homeroomDlg) return;
    const { error } = await supabase.from("classes").update({ homeroom_teacher_id: homeroomTeacherId || null }).eq("id", homeroomDlg.id);
    if (error) { toast.error(error.message); return; }
    toast.success(homeroomTeacherId ? "Класният ръководител е назначен" : "Класният ръководител е премахнат");
    setHomeroomDlg(null);
    load();
  };

  const studentsByClass = (classId: string) => studentsAll.filter((s) => s.class_id === classId);
  const unassigned = studentsAll.filter((s) => !s.class_id);
  const teacherName = (id: string | null) => {
    if (!id) return "—";
    const t = teachers.find((t) => t.id === id);
    return t ? `${t.first_name} ${t.last_name}` : "—";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Класове</h1>
          <p className="text-muted-foreground mt-1">Управление на класовете, ученици и класни ръководители</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Нов клас</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Създаване на клас</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div className="space-y-2"><Label>Име (напр. 8А)</Label><Input name="name" required maxLength={20} /></div>
              <div className="space-y-2"><Label>Учебна година</Label><Input name="year" defaultValue="2025/2026" /></div>
              <DialogFooter><Button type="submit">Създай</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader><CardTitle>Списък класове</CardTitle><CardDescription>Общо: {klasses.length}</CardDescription></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-32" /> : (
            <Table>
              <TableHeader>
                  <TableRow>
                    <TableHead>Клас</TableHead>
                    <TableHead>Учебна година</TableHead>
                    <TableHead>Класен</TableHead>
                    <TableHead>Ученици</TableHead>
                    <TableHead className="hidden md:table-cell">Създаден на</TableHead>
                    <TableHead className="text-right">Действия</TableHead>
                  </TableRow>
              </TableHeader>
              <TableBody>
                {klasses.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell>{k.school_year}</TableCell>
                    <TableCell>
                      {teacherName(k.homeroom_teacher_id) === "—" ? (
                        <span className="text-muted-foreground text-sm">—</span>
                      ) : (
                        <Badge variant="secondary" className="text-xs">{teacherName(k.homeroom_teacher_id)}</Badge>
                      )}
                    </TableCell>
                    <TableCell><Badge variant="secondary">{studentsByClass(k.id).length}</Badge></TableCell>
                    <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{k.created_at ? formatDateTime(k.created_at) : "—"}</TableCell>
                    <TableCell className="text-right flex gap-1 justify-end">
                      <Button size="sm" variant="outline" onClick={() => { setHomeroomDlg(k); setHomeroomTeacherId(k.homeroom_teacher_id ?? ""); }}>
                        <GraduationCap className="h-3.5 w-3.5 mr-1" />Класен
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setManageClass(k)}>
                        <Users className="h-3.5 w-3.5 mr-1" />Ученици
                      </Button>
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => deleteClass(k.id, k.name)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Диалог за класен */}
      <Dialog open={!!homeroomDlg} onOpenChange={(o) => !o && setHomeroomDlg(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Класен ръководител</DialogTitle>
            <DialogDescription>Назначете класен ръководител за {homeroomDlg?.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label>Учител</Label>
            <Select value={homeroomTeacherId} onValueChange={setHomeroomTeacherId}>
              <SelectTrigger><SelectValue placeholder="Избери учител" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Без класен —</SelectItem>
                {teachers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setHomeroomDlg(null)}>Отказ</Button>
            <Button onClick={setHomeroom}>Запази</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Диалог за управление на ученици в клас */}
      <Dialog open={!!manageClass} onOpenChange={(o) => !o && setManageClass(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Ученици в клас {manageClass?.name}</DialogTitle>
            <DialogDescription>Запиши или премахни ученици</DialogDescription>
          </DialogHeader>

          {manageClass && (
            <div className="space-y-4 max-h-[60vh] overflow-y-auto">
              <div>
                <Label className="text-xs">В класа ({studentsByClass(manageClass.id).length})</Label>
                <div className="space-y-1 mt-2">
                  {studentsByClass(manageClass.id).length === 0 ? (
                    <p className="text-sm text-muted-foreground">Няма записани ученици</p>
                  ) : (
                    studentsByClass(manageClass.id).map((s) => (
                      <div key={s.user_id} className="flex items-center justify-between p-2 rounded border">
                        <span className="text-sm">{s.profile?.first_name} {s.profile?.last_name} <span className="text-muted-foreground">· {s.profile?.email}</span></span>
                        <Button size="sm" variant="ghost" onClick={() => assignStudent(s.user_id, null)}>Премахни</Button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <Label className="text-xs">Незаписани ученици ({unassigned.length})</Label>
                <Select onValueChange={(v) => assignStudent(v, manageClass.id)}>
                  <SelectTrigger className="mt-2"><SelectValue placeholder="Избери ученик за добавяне" /></SelectTrigger>
                  <SelectContent>
                    {unassigned.length === 0 ? (
                      <SelectItem value="__none" disabled>Няма незаписани ученици</SelectItem>
                    ) : (
                      unassigned.map((s) => (
                        <SelectItem key={s.user_id} value={s.user_id}>
                          {s.profile?.first_name} {s.profile?.last_name} · {s.profile?.email}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs text-muted-foreground">
                  За да преместиш ученик от друг клас — първо го премахни оттам, после го добави тук.
                </Label>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
