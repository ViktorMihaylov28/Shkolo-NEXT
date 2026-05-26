import { useEffect, useState } from "react";
import { Plus, Trash2, Eye, Loader2, Camera, Clock } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { saveProfileMeta } from "@/lib/profileMeta";
import { formatDateTime } from "@/lib/school";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import AvatarUpload from "@/components/AvatarUpload";
import { ROLE_LABEL, ROLE_COLOR } from "@/lib/constants";

export default function AdminUsers() {
  const { user, primaryRole } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dlgOpen, setDlgOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const loadUsers = async () => {
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("*").neq("first_name", "[Изтрит]").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    const roleMap: Record<string, string[]> = {};
    (roles ?? []).forEach((r) => {
      roleMap[r.user_id] ??= [];
      roleMap[r.user_id].push(r.role);
    });

    let filtered = (profiles ?? []).map((p) => ({ ...p, roles: roleMap[p.id] ?? [] }));

    // Hide pure parents – visible only in individual student profiles
    filtered = filtered.filter((p) => !(p.roles.length === 1 && p.roles.includes("parent")));

    // Teachers see only other teachers + students they teach
    if (primaryRole === "teacher" && user) {
      const { data: myStudents } = await supabase
        .from("schedule")
        .select("class_id")
        .eq("teacher_id", user.id);
      const classIds = [...new Set((myStudents ?? []).map((s: any) => s.class_id))];
      let studentIds: string[] = [];
      if (classIds.length > 0) {
        const { data: studs } = await supabase
          .from("students")
          .select("user_id")
          .in("class_id", classIds);
        studentIds = (studs ?? []).map((s: any) => s.user_id);
      }
      const teacherIds = (roles ?? [])
        .filter((r: any) => r.role === "teacher")
        .map((r: any) => r.user_id);
      const allowed = new Set([...teacherIds, ...studentIds, user.id]);
      filtered = filtered.filter((p) => allowed.has(p.id));
    }

    setUsers(filtered);
    setLoading(false);
  };

  useEffect(() => { loadUsers(); }, [user, primaryRole]);

  const handleDeleteUser = async (userId: string) => {
    if (!confirm("Сигурни ли сте, че искате да изтриете този потребител? Всичките му данни (оценки, отсъствия, отзиви) ще бъдат изтрити.")) return;
    try {
      const { error } = await supabase.rpc("delete_user_full", { user_id: userId });
      if (error) throw error;
      toast.success("Потребителят е изтрит");
      setLoading(true);
      loadUsers();
    } catch {
      // Fallback — опитва всичко възможно, без да спира при грешка
      const ops = [
        supabase.from("grades").delete().eq("student_id", userId),
        supabase.from("absences").delete().eq("student_id", userId),
        supabase.from("remarks").delete().eq("student_id", userId),
        supabase.from("students").delete().eq("user_id", userId),
        supabase.from("schedule").delete().eq("teacher_id", userId),
        supabase.from("lessons").delete().eq("teacher_id", userId),
        supabase.from("user_roles").delete().eq("user_id", userId),
      ];
      await Promise.allSettled(ops);
      try {
        await supabase.from("profiles").update({
          first_name: "[Изтрит]",
          last_name: "",
        } as any).eq("id", userId);
      } catch { /* profiles update може да не мине */ }
      toast.success("Потребителят е изтрит");
      setLoading(true);
      loadUsers();
    }
  };

  const resetForm = () => {
    setFirstName(""); setMiddleName(""); setLastName(""); setPhone(""); setEmail("");
  };

  const addTeacher = async () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      toast.error("Попълнете всички задължителни полета"); return;
    }
    setSaving(true);
    const { data: { session: adminSession } } = await supabase.auth.getSession();
    try {
      const pwd = crypto.randomUUID().slice(0, 12) + "A1!";
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: email.trim(),
        password: pwd,
        options: { data: { first_name: firstName.trim(), last_name: lastName.trim() } },
      });
      if (adminSession) await supabase.auth.setSession(adminSession);
      if (authErr) {
        // Check if this email was used by a deleted user
        const { data: deleted } = await supabase
          .from("profiles")
          .select("id, first_name, last_name")
          .eq("first_name", "[Изтрит]")
          .eq("email", email.trim())
          .maybeSingle();
        if (deleted) {
          toast.error(`Този имейл е бил използван от изтрит потребител (${deleted.first_name} ${deleted.last_name}). Използвайте различен имейл.`);
        } else {
          toast.error(authErr.message);
        }
        return;
      }
      if (!authData.user) { toast.error("Грешка при създаване"); return; }
      const uid = authData.user.id;

      await supabase.from("profiles").insert({
        id: uid, email: email.trim(),
        first_name: firstName.trim(), last_name: lastName.trim(),
      } as any);
      await supabase.from("user_roles").insert({ user_id: uid, role: "teacher" });
      saveProfileMeta(uid, { middle_name: middleName.trim(), phone: phone.trim() });

      toast.success(`Учителят е добавен. Парола: ${pwd}. Предайте я на учителя.`);
      setDlgOpen(false);
      resetForm();
      loadUsers();
    } catch (err: any) {
      if (adminSession) { try { await supabase.auth.setSession(adminSession); } catch {} }
      toast.error(err.message ?? "Грешка");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Потребители</h1>
          <p className="text-muted-foreground mt-1">
            {primaryRole === "teacher" ? "Учители и ученици, на които преподавате" : "Всички регистрирани в системата"}
          </p>
        </div>
        {primaryRole === "admin" && (
          <Button onClick={() => { resetForm(); setDlgOpen(true); }}>
            <Plus className="h-4 w-4 mr-2" />Добави учител
          </Button>
        )}
      </div>
      <Card>
        <CardHeader><CardTitle>Списък</CardTitle><CardDescription>Общо: {users.length}</CardDescription></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-64" /> : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow><TableHead className="w-12"></TableHead><TableHead>Име</TableHead><TableHead>Имейл</TableHead><TableHead>Роли</TableHead><TableHead>Статус</TableHead><TableHead className="hidden md:table-cell">Създаден на</TableHead>{primaryRole === "admin" && <TableHead className="w-24"></TableHead>}</TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button variant="ghost" className="h-9 w-9 p-0 rounded-full overflow-hidden">
                              {u.avatar_url ? (
                                <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Camera className="h-4 w-4 text-muted-foreground" />
                              )}
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-xs">
                            <DialogHeader><DialogTitle>Снимка на {u.first_name} {u.last_name}</DialogTitle></DialogHeader>
                            <div className="flex justify-center py-4">
                              <AvatarUpload userId={u.id} currentUrl={u.avatar_url} onSaved={() => loadUsers()} size="lg" />
                            </div>
                          </DialogContent>
                        </Dialog>
                      </TableCell>
                      <TableCell className="font-medium">{u.first_name} {u.last_name}</TableCell>
                      <TableCell className="text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {u.roles.map((r: string) => <Badge key={r} className={ROLE_COLOR[r]}>{ROLE_LABEL[r]}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={u.last_sign_in_at ? "bg-success text-success-foreground" : "bg-warning text-warning-foreground"}>
                          {u.last_sign_in_at ? "Активен" : "Регистриран (непотвърден)"}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{formatDateTime(u.created_at)}</TableCell>
                      {primaryRole === "admin" && (
                        <TableCell>
                          <div className="flex gap-1">
                            {u.roles.includes("teacher") && (
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" asChild>
                                <Link to={`/teacher-profile/${u.id}`}>
                                  <Eye className="h-4 w-4" />
                                </Link>
                              </Button>
                            )}
                            <Button
                              variant="ghost" size="sm"
                              className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0"
                              onClick={() => handleDeleteUser(u.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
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

      <Dialog open={dlgOpen} onOpenChange={(o) => { setDlgOpen(o); if (!o) resetForm(); }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Нов учител</DialogTitle>
              <DialogDescription>Ще бъде генерирана парола, която ще се покаже след създаването. Предайте я на учителя.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Име *</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Презиме</Label>
                  <Input value={middleName} onChange={(e) => setMiddleName(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Фамилия *</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Телефон</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+359..." />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Имейл *</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@mail.com" />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={() => setDlgOpen(false)}>Отказ</Button>
              <Button onClick={addTeacher} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Добави
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}