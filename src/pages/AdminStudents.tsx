import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Loader2, User, Users, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { encodeStudentNumber, decodeStudentNumber, displayStudentNumber, formatDateTime } from "@/lib/school";

export default function AdminStudents() {
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dlgOpen, setDlgOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [classes, setClasses] = useState<any[]>([]);

  // Form state
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [classId, setClassId] = useState("");
  const [educationForm, setEducationForm] = useState("дневна");
  const [speciality, setSpeciality] = useState("");
  const [groupName, setGroupName] = useState("__none__");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [parentEmail, setParentEmail] = useState("");

  const loadData = async () => {
    setLoading(true);
    const [studs, cls, roles, parentRoles] = await Promise.all([
      supabase.from("students").select("*, classes(name)").order("user_id"),
      supabase.from("classes").select("id, name, school_year").order("name"),
      supabase.from("user_roles").select("user_id").eq("role", "student"),
      supabase.from("user_roles").select("user_id").eq("role", "parent"),
    ]);

    const studentUserIds = new Set((roles.data ?? []).map((r: any) => r.user_id));
    const parentUserIds = new Set((parentRoles.data ?? []).map((r: any) => r.user_id));

    const studsData = (studs.data ?? []).filter((s: any) =>
      studentUserIds.has(s.user_id) && !parentUserIds.has(s.user_id)
    );

    // Fetch profiles separately (avoid join issues)
    const userIds = studsData.map((s: any) => s.user_id);
    const { data: profiles } = userIds.length > 0
      ? await supabase.from("profiles").select("id, first_name, last_name, email, created_at").in("id", userIds)
      : { data: [] };
    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    setStudents(studsData
      .filter((s: any) => profileMap[s.user_id]?.first_name !== "[Изтрит]")
      .map((s: any) => ({ ...s, profile: profileMap[s.user_id] ?? null })));
    setClasses(cls.data ?? []);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return students;
    const q = search.toLowerCase();
    return students.filter((s) =>
      (s.profile?.first_name + " " + s.profile?.last_name).toLowerCase().includes(q) ||
      s.profile?.email?.toLowerCase().includes(q) ||
      s.classes?.name?.toLowerCase().includes(q)
    );
  }, [students, search]);

  const resetForm = () => {
    setFirstName(""); setMiddleName(""); setLastName(""); setPhone(""); setEmail("");
    setGender(""); setBirthDate(""); setBirthPlace("");
    setClassId(""); setEducationForm("дневна"); setSpeciality("");
    setGroupName("__none__");
    setParentName(""); setParentPhone(""); setParentEmail("");
  };

  const addStudent = async () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !classId) {
      toast.error("Попълнете задължителните полета: Име, Фамилия, Имейл, Паралелка"); return;
    }
    setSaving(true);
    // Запази сесията на админа преди signUp (предотвратява пренасочване)
    const { data: { session: adminSession } } = await supabase.auth.getSession();

    try {
      const generatedPassword = Math.random().toString(36).slice(-10) + "A1!";
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: email.trim(),
        password: generatedPassword,
        options: { data: { first_name: firstName.trim(), last_name: lastName.trim() } },
      });

      // Възстанови сесията на админа
      if (adminSession) {
        await supabase.auth.setSession(adminSession);
      }

      if (authErr) {
        const { data: deleted } = await supabase
          .from("profiles")
          .select("id, first_name, last_name")
          .eq("first_name", "[Изтрит]")
          .eq("email", email.trim())
          .maybeSingle();
        if (deleted) {
          toast.error(`Този имейл е бил използван от изтрит ученик. Използвайте различен имейл.`);
        } else {
          toast.error(authErr.message);
        }
        return;
      }
      if (!authData.user) { toast.error("Грешка при създаване на потребител"); return; }
      const userId = authData.user.id;

      // Create profile
      await supabase.from("profiles").insert({
        id: userId, email: email.trim(),
        first_name: firstName.trim(), last_name: lastName.trim(),
      } as any);

      // Assign student role
      await supabase.from("user_roles").insert({ user_id: userId, role: "student" });

      // Re-number all students in class alphabetically (preserve group suffix)
      const { data: allInClass } = await supabase
        .from("students")
        .select("user_id, student_number")
        .eq("class_id", classId);

      const groupMap: Record<string, string> = {};
      (allInClass ?? []).forEach((s: any) => {
        groupMap[s.user_id] = decodeStudentNumber(s.student_number ?? "").group;
      });
      groupMap[userId] = groupName;

      const allIds = (allInClass ?? []).map((e: any) => e.user_id);
      let allProfiles: any[] = [];
      if (allIds.length > 0) {
        const { data: p } = await supabase.from("profiles").select("id, first_name, last_name").in("id", allIds);
        allProfiles = p ?? [];
      }
      allProfiles.sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`, "bg"));
      for (let i = 0; i < allProfiles.length; i++) {
        const num = String(i + 1).padStart(2, "0");
        const g = groupMap[allProfiles[i].id] || "";
        await supabase.from("students").update({ student_number: encodeStudentNumber(num, g) }).eq("user_id", allProfiles[i].id);
      }
      const idx = allProfiles.findIndex((p: any) => p.id === userId);
      const studentNumber = idx >= 0 ? encodeStudentNumber(String(idx + 1).padStart(2, "0"), groupName) : encodeStudentNumber("01", groupName);

      // Create student record
      await supabase.from("students").insert({
        user_id: userId, class_id: classId, student_number: studentNumber,
      });

      // Handle parent
      if (parentEmail.trim()) {
        let parentId: string | null = null;
        // Try to find existing parent by email
        const { data: existingParent } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", parentEmail.trim())
          .neq("first_name", "[Изтрит]")
          .maybeSingle();
        if (existingParent) {
          parentId = existingParent.id;
        } else {
          const { data: parentAuth } = await supabase.auth.signUp({
            email: parentEmail.trim(),
            password: crypto.randomUUID().slice(0, 12) + "A1!",
          });
          if (adminSession) await supabase.auth.setSession(adminSession);
          if (parentAuth?.user) {
            parentId = parentAuth.user.id;
            await supabase.from("profiles").insert({ id: parentId, email: parentEmail.trim(), first_name: parentName.trim() || null } as any);
            await supabase.from("user_roles").insert({ user_id: parentId, role: "parent" });
          }
        }
        if (parentId) {
          await supabase.from("students").update({ parent_id: parentId }).eq("user_id", userId);
        }
      }

      toast.success(`Ученикът е добавен! Номер: ${studentNumber}. Парола: ${generatedPassword}. Предайте я на ученика.`);
      setDlgOpen(false);
      resetForm();
      loadData();
    } catch (err: any) {
      // Опитай да възстановиш сесията и при грешка
      if (adminSession) {
        try { await supabase.auth.setSession(adminSession); } catch {}
      }
      toast.error(err.message ?? "Грешка");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudent = async (userId: string) => {
    if (!confirm("Сигурни ли сте, че искате да изтриете този ученик?")) return;
    try {
      const { error } = await supabase.rpc("delete_user_full", { user_id: userId });
      if (error) throw error;
      toast.success("Ученикът е изтрит");
      loadData();
    } catch {
      const ops = [
        supabase.from("grades").delete().eq("student_id", userId),
        supabase.from("absences").delete().eq("student_id", userId),
        supabase.from("remarks").delete().eq("student_id", userId),
        supabase.from("students").delete().eq("user_id", userId),
        supabase.from("user_roles").delete().eq("user_id", userId),
      ];
      await Promise.allSettled(ops);
      try {
        await supabase.from("profiles").update({
          first_name: "[Изтрит]", last_name: "",
        } as any).eq("id", userId);
      } catch { /* ok */ }
      toast.success("Ученикът е изтрит");
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-7 w-7 text-primary" />
            Ученици
          </h1>
          <p className="text-muted-foreground mt-1">Управление на учениците</p>
        </div>
        <Button onClick={() => { resetForm(); setDlgOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />
          Добави ученик
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4 flex-wrap">
            <CardTitle className="text-base">Списък</CardTitle>
            <CardDescription>{students.length} ученици</CardDescription>
            <div className="relative ml-auto w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Търси..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-9" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-64" /> : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>№</TableHead>
                    <TableHead>Име</TableHead>
                    <TableHead>Имейл</TableHead>
                    <TableHead>Клас</TableHead>
                    <TableHead>Номер</TableHead>
                    <TableHead className="hidden md:table-cell">Създаден на</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((s: any, idx: number) => (
                    <TableRow key={s.user_id}>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell className="font-medium">{s.profile?.first_name} {s.profile?.last_name}</TableCell>
                      <TableCell className="text-muted-foreground">{s.profile?.email}</TableCell>
                      <TableCell><Badge variant="secondary">{s.classes?.name}</Badge></TableCell>
                      <TableCell>{displayStudentNumber(s.student_number ?? "—")}</TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{s.profile?.created_at ? formatDateTime(s.profile.created_at) : "—"}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" asChild>
                            <Link to={`/admin/student/${s.user_id}`}>Профил</Link>
                          </Button>
                          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0" onClick={() => handleDeleteStudent(s.user_id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Student Dialog */}
      <Dialog open={dlgOpen} onOpenChange={setDlgOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><User className="h-5 w-5" /> Нов ученик</DialogTitle>
            <DialogDescription>Ще бъде генерирана парола, която ще се покаже след създаването. Предайте я на ученика.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div>
              <h3 className="font-semibold text-sm text-primary flex items-center gap-1.5 mb-3"><User className="h-3.5 w-3.5" /> Основни данни</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1"><Label className="text-xs">Име *</Label><Input value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Презиме</Label><Input value={middleName} onChange={(e) => setMiddleName(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Фамилия *</Label><Input value={lastName} onChange={(e) => setLastName(e.target.value)} /></div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm text-primary mb-3">Контактни данни</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Телефон</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+359..." /></div>
                <div className="space-y-1"><Label className="text-xs">Имейл адрес *</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@mail.com" /></div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm text-primary mb-3">Лични данни</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Пол</Label>
                  <Select value={gender} onValueChange={setGender}>
                    <SelectTrigger><SelectValue placeholder="Изберете" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Мъж</SelectItem>
                      <SelectItem value="female">Жена</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label className="text-xs">Дата на раждане</Label><Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Място на раждане</Label><Input value={birthPlace} onChange={(e) => setBirthPlace(e.target.value)} /></div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm text-primary mb-3">Учебни данни</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Паралелка *</Label>
                  <Select value={classId} onValueChange={setClassId}>
                    <SelectTrigger><SelectValue placeholder="Изберете" /></SelectTrigger>
                    <SelectContent>
                      {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} ({c.school_year})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Форма на обучение</Label>
                  <Select value={educationForm} onValueChange={setEducationForm}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="дневна">Дневна</SelectItem>
                      <SelectItem value="дуална">Дуална</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Специалност</Label><Input value={speciality} onChange={(e) => setSpeciality(e.target.value)} /></div>
                <div className="space-y-1">
                  <Label className="text-xs">Група</Label>
                  <Select value={groupName} onValueChange={setGroupName}>
                    <SelectTrigger><SelectValue placeholder="Няма" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Няма</SelectItem>
                      <SelectItem value="1">Група 1</SelectItem>
                      <SelectItem value="2">Група 2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm text-primary mb-3">Данни за родителя (по желание)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1"><Label className="text-xs">Име на родител</Label><Input value={parentName} onChange={(e) => setParentName(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Телефон на родител</Label><Input value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Имейл на родител</Label><Input type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} /></div>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setDlgOpen(false)}>Отказ</Button>
            <Button onClick={addStudent} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Добави
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}