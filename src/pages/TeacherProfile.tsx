import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Shield, BookOpen, Calendar, Clock, GraduationCap, Pencil, X, Check, Loader2, Key } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { getProfileMeta, saveProfileMeta } from "@/lib/profileMeta";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { DAYS_BG, getWeekDates, fetchSchoolConfig, USER_TITLE_LABEL, getEffectivePeriod, getEffectiveRoom, fetchTerms, computeWeekParity, getEntryWeeks, entryMatchesWeek } from "@/lib/school";
import { useTimeSlots } from "@/contexts/TimeSlotsContext";
import AvatarUpload from "@/components/AvatarUpload";
import { submitEditRequest } from "@/lib/editRequests";
import type { EditRequest } from "@/lib/editRequests";
import { fetchHorariumOverrides, saveHorariumOverride } from "@/lib/horarium";
import { adminResetUserPassword } from "@/lib/adminClient";
import { ROLE_LABEL, ROLE_COLOR } from "@/lib/constants";

export default function TeacherProfile() {
  const { id } = useParams<{ id: string }>();
  const { user, primaryRole } = useAuth();
  const { slots, raw } = useTimeSlots();
  const [profile, setProfile] = useState<any>(null);
  const [roleHistory, setRoleHistory] = useState<any[]>([]);
  const [homeroomClass, setHomeroomClass] = useState<any>(null);
  const [teacherClasses, setTeacherClasses] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<any[]>([]);
  const [studentCount, setStudentCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [userTitle, setUserTitle] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ first_name: "", middle_name: "", last_name: "", phone: "", email: "" });
  const [termStart, setTermStart] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      const [{ data: prof }, { data: userRoles }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", id).single(),
        supabase.from("user_roles").select("role, created_at").eq("user_id", id),
      ]);
      setProfile(prof);
      setRoleHistory(userRoles ?? []);

      if (prof) {
        const { data: hrClass } = await supabase
          .from("classes")
          .select("id, name, school_year")
          .eq("homeroom_teacher_id", id)
          .maybeSingle();
        setHomeroomClass(hrClass);

        // Fetch schedule — both direct (teacher_id) and group 2 (g2tid in room JSON)
        const { data: allSched } = await supabase
          .from("schedule")
          .select("id, day_of_week, period, room, class_id, subject_id, teacher_id");
        const merged = (allSched ?? []).filter((s: any) => {
          if (s.teacher_id === id) return true;
          try {
            const r = typeof s.room === "string" ? JSON.parse(s.room) : s.room;
            if (r?.type === "group" && r.g2tid === id) return true;
          } catch {}
          return false;
        });
        merged.sort((a: any, b: any) => a.day_of_week - b.day_of_week || a.period - b.period);

        if (merged.length > 0) {
          // Вземаме subject_id-та от entry.subject_id И от room.g2sid за group 2 учители
          const allSubjectIds = new Set<string>();
          for (const s of merged) {
            allSubjectIds.add(s.subject_id);
            try {
              const r = typeof s.room === "string" ? JSON.parse(s.room) : s.room;
              if (r?.type === "group" && r.g2tid === id && r.g2sid) allSubjectIds.add(r.g2sid);
            } catch {}
          }
          const clsIds = [...new Set(merged.map((s: any) => s.class_id))];
          const [{ data: subjects }, { data: classes }] = await Promise.all([
            allSubjectIds.size > 0 ? supabase.from("subjects").select("id, name, color").in("id", [...allSubjectIds]) : Promise.resolve({ data: [] }),
            clsIds.length > 0 ? supabase.from("classes").select("id, name").in("id", clsIds) : Promise.resolve({ data: [] }),
          ]);
          const classMap = new Map((classes ?? []).map((c: any) => [c.id, c.name]));
          const subjectMap = new Map((subjects ?? []).map((s: any) => [s.id, s]));

          // teacherClasses (преподавател по:)
          const classGroups = new Map<string, { name: string; subjectDetails: any[] }>();
          for (const entry of merged) {
            if (!classGroups.has(entry.class_id)) {
              classGroups.set(entry.class_id, { name: classMap.get(entry.class_id) ?? "?", subjectDetails: [] });
            }
            const g = classGroups.get(entry.class_id)!;
            // Ако учителят е Група 2, използваме истинския му предмет (g2sid)
            let actualSubjectId = entry.subject_id;
            try {
              const r = typeof entry.room === "string" ? JSON.parse(entry.room) : entry.room;
              if (r?.type === "group" && r.g2tid === id && r.g2sid) actualSubjectId = r.g2sid;
            } catch {}
            const subj = subjectMap.get(actualSubjectId);
            if (subj && !g.subjectDetails.some((s: any) => s.id === subj.id)) {
              g.subjectDetails.push(subj);
            }
          }
          setTeacherClasses([...classGroups.entries()].map(([cid, data]) => ({ id: cid, ...data })));
          const cids = [...classGroups.keys()];
          if (cids.length > 0) {
            const { data: stCount } = await supabase
              .from("students")
              .select("id", { count: "exact", head: true })
              .in("class_id", cids);
            setStudentCount(stCount?.length ?? 0);
          }

          // schedule grid
          const sMap = subjectMap;
          const cMap2 = classMap;
          setSchedule(merged.map((s: any) => {
            let actualSubjId = s.subject_id;
            try {
              const r = typeof s.room === "string" ? JSON.parse(s.room) : s.room;
              if (r?.type === "group" && r.g2tid === id && r.g2sid) actualSubjId = r.g2sid;
            } catch {}
            return {
              ...s,
              subjects: sMap.get(actualSubjId) ?? null,
              classes: { name: cMap2.get(s.class_id) ?? "?" },
            };
          }));
        }
      }

      // Check for director/deputy title
      try {
        const cfg = await fetchSchoolConfig(supabase);
        if (cfg.directorId === id) setUserTitle("director");
        else if (cfg.deputyDirectorIds?.includes(id)) setUserTitle("deputy_director");
        else setUserTitle(null);
      } catch { setUserTitle(null); }

      // Fetch term start for week parity
      fetchTerms().then(t => { if (t.length > 0 && !termStart) setTermStart(t[0].start_date); });

      setLoading(false);
    })();
  }, [id]);

  const handleEdit = () => {
    const meta = getProfileMeta(id!);
    setEditForm({
      first_name: profile.first_name ?? "",
      middle_name: meta.middle_name ?? "",
      last_name: profile.last_name ?? "",
      phone: meta.phone ?? "",
      email: profile.email ?? "",
    });
    setEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updates: any = {
        first_name: editForm.first_name.trim(),
        last_name: editForm.last_name.trim(),
      };
      if (primaryRole === "admin") updates.email = editForm.email.trim();
      await supabase.from("profiles").update(updates).eq("id", id!);
      saveProfileMeta(id!, {
        middle_name: editForm.middle_name.trim(),
        phone: editForm.phone.trim(),
      });
      setProfile((p: any) => ({ ...p, ...updates }));
      toast.success("Запазено");
      setEditing(false);
    } catch { toast.error("Грешка при запазване"); }
    setSaving(false);
  };

  if (loading) return <div className="space-y-4 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>;
  if (!profile) return <p className="text-center text-muted-foreground py-12">Потребителят не е намерен</p>;

  const meta = getProfileMeta(id!);
  const middleName = meta.middle_name || "—";
  const phone = meta.phone || "—";

  const status = profile.last_sign_in_at ? "active" : (profile.first_name === "[Изтрит]" ? "inactive" : "unconfirmed");
  const statusLabel: Record<string, string> = { active: "Активен", unconfirmed: "Регистриран (непотвърден)", inactive: "Неактивен" };
  const statusColor: Record<string, string> = {
    active: "bg-success text-success-foreground",
    unconfirmed: "bg-warning text-warning-foreground",
    inactive: "bg-destructive text-destructive-foreground",
  };

  const isEven = computeWeekParity(new Date(), termStart ?? undefined);
  const grid: Record<number, Record<number, any[]>> = {};
  for (const s of schedule) {
    if (!entryMatchesWeek(s, isEven)) continue;
    const effP = getEffectivePeriod(s, raw);
    grid[s.day_of_week] ??= {};
    grid[s.day_of_week][effP] ??= [];
    grid[s.day_of_week][effP].push(s);
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <Button variant="ghost" size="sm" asChild>
        <Link to={primaryRole === "admin" ? "/admin/users" : "/schedule"}><ArrowLeft className="h-4 w-4 mr-1" /> Назад</Link>
      </Button>

      {/* ===== 1. ОСНОВНИ ДАННИ ===== */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <AvatarUpload
              userId={id!}
              currentUrl={profile.avatar_url}
              onSaved={(url) => setProfile((p: any) => ({ ...p, avatar_url: url || null }))}
              size="lg"
            />
            <div>
              <CardTitle>Основни данни</CardTitle>
            </div>
          </div>
          {(user?.id === id || primaryRole === "admin") && !editing && (
            <Button variant="ghost" size="sm" onClick={handleEdit}><Pencil className="h-4 w-4 mr-1" /> Редактиране</Button>
          )}
        </CardHeader>
        <CardContent>
          {editing ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
              <div className="space-y-1">
                <Label className="text-xs">Име</Label>
                <Input value={editForm.first_name} onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Презиме</Label>
                <Input value={editForm.middle_name} onChange={(e) => setEditForm({ ...editForm, middle_name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Фамилия</Label>
                <Input value={editForm.last_name} onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Телефон</Label>
                <Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
              </div>
              {primaryRole === "admin" && (
                <div className="space-y-1 col-span-2">
                  <Label className="text-xs">Имейл адрес</Label>
                  <Input value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} type="email" />
                </div>
              )}
              <div className="flex gap-2 col-span-2">
                <Button size="sm" onClick={handleSave} disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                  <Check className="h-4 w-4 mr-1" /> Запази
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  <X className="h-4 w-4 mr-1" /> Отказ
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-4">
              <div>
                <div className="text-xs text-muted-foreground">Име</div>
                <div className="font-medium">{profile.first_name ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Презиме</div>
                <div className="font-medium">{middleName}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Фамилия</div>
                <div className="font-medium">{profile.last_name ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Телефон</div>
                <div className="font-medium">{phone}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Ел. поща</div>
                <div className="font-medium">{profile.email ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Статус</div>
                <Badge className={statusColor[status]}>{statusLabel[status]}</Badge>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Дата на създаване</div>
                <div className="flex items-center gap-1 text-sm">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {profile.created_at
                    ? new Date(profile.created_at).toLocaleDateString("bg-BG", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Класен ръководител</div>
                {homeroomClass
                  ? <Badge variant="secondary">{homeroomClass.name} ({homeroomClass.school_year})</Badge>
                  : <span className="text-sm text-muted-foreground">Няма паралелки</span>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ===== СМЯНА НА ПАРОЛА ===== */}
      {user?.id === id && (
        <PasswordChangeCard />
      )}
      {user?.id !== id && primaryRole === "admin" && (
        <AdminPasswordResetCard userId={id!} userName={`${profile.first_name ?? ""} ${profile.last_name ?? ""}`} />
      )}

      {/* ===== ЗАЯВКА ЗА РЕДАКЦИЯ ===== */}
      {user?.id === id && (
        <EditRequestCard profile={profile} onSubmitted={() => toast.success("Заявката е изпратена за одобрение от администратор")} />
      )}

      {/* ===== 2. РОЛЯ ===== */}
      <Card>
        <CardHeader><CardTitle>Роля</CardTitle></CardHeader>
        <CardContent>
          {userTitle && (
            <div className="flex items-center gap-3 py-1 mb-3">
              <Badge className="bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200">{USER_TITLE_LABEL[userTitle] ?? userTitle}</Badge>
              <span className="text-sm text-muted-foreground">Ръководна длъжност</span>
            </div>
          )}
          {roleHistory.length === 0 ? (
            <p className="text-muted-foreground">Няма зададени роли</p>
          ) : (
            <div className="space-y-2">
              {roleHistory.map((r: any, i: number) => (
                <div key={i} className="flex items-center gap-3 py-1">
                  <Badge className={ROLE_COLOR[r.role]}>{ROLE_LABEL[r.role] ?? r.role}</Badge>
                  <span className="text-sm text-muted-foreground">
                    {r.academic_year ?? (r.created_at ? new Date(r.created_at).getFullYear().toString() : "—")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ===== 3. УЧИТЕЛ ===== */}
      <Card>
        <CardHeader><CardTitle>Учител</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-muted-foreground">Класен ръководител</div>
              <div className="font-medium flex items-center gap-1.5 mt-0.5">
                <GraduationCap className="h-4 w-4 text-muted-foreground" />
                {homeroomClass ? `${homeroomClass.name} (${homeroomClass.school_year})` : "Няма"}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Преподава на</div>
              <div className="font-medium mt-0.5">{teacherClasses.length} паралелки, {studentCount} ученици</div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold mb-3">Преподавател по:</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Клас</TableHead>
                    <TableHead>Предмет</TableHead>
                    <TableHead>Хорариум 1-ви срок</TableHead>
                    <TableHead>Хорариум 2-ри срок</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teacherClasses.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Няма записани часове</TableCell></TableRow>
                  ) : teacherClasses.flatMap((tc) =>
                    tc.subjectDetails.map((subj: any, si: number) => (
                      <TableRow key={`${tc.id}-${subj.id}`}>
                        {si === 0 && (
                          <TableCell rowSpan={tc.subjectDetails.length} className="font-medium align-top">{tc.name}</TableCell>
                        )}
                        <TableCell>
                          <span className="inline-block h-2.5 w-2.5 rounded-full mr-2" style={{ background: subj.color }} />
                          {subj.name}
                        </TableCell>
                        <TableCell>
                            <LessonCount teacherId={id!} classId={tc.id} subjectId={subj.id} term="1" canEdit={primaryRole === "admin"} />
                        </TableCell>
                        <TableCell>
                            <LessonCount teacherId={id!} classId={tc.id} subjectId={subj.id} term="2" canEdit={primaryRole === "admin"} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== 4. РАЗПИСАНИЕ ===== */}
      <Card>
        <CardHeader><CardTitle>Разписание</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[600px]">
              <thead>
                <tr>
                  <th className="text-left p-2 bg-muted/50 border w-16">Час</th>
                  {[1, 2, 3, 4, 5].map((d) => (
                    <th key={d} className="text-left p-2 bg-muted/50 border min-w-[130px]">{DAYS_BG[d - 1]}<br /><span className="text-[10px] font-normal">{getWeekDates()[d - 1]?.toLocaleDateString("bg-BG", { day: "numeric", month: "numeric" })}</span></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((ts) => {
                  return (
                    <tr key={ts.period}>
                      <td className="p-2 border font-semibold bg-muted/20 text-xs align-top">
                        {ts.period}.<span className="block text-[10px] text-muted-foreground font-normal">{ts.start}-{ts.end}</span>
                      </td>
                      {[1, 2, 3, 4, 5].map((d) => {
                        const cell = grid[d]?.[ts.period] ?? [];
                        return (
                          <td key={d} className="p-1 border align-top">
                            {cell.length === 0 ? (
                              <div className="text-muted-foreground text-[10px] italic p-1">—</div>
                            ) : cell.map((s: any) => {
                              const room = (() => {
                                if (!s.room) return "";
                                const r = typeof s.room === "string" ? (() => { try { return JSON.parse(s.room); } catch { return null; } })() : s.room;
                                if (!r) return "";
                                if (r.type === "group") {
                                  const isG2 = r.g2tid === id;
                                  return isG2 ? `Група 2${r.g2room ? ` · ${r.g2room}` : ""}` : `Група 1${r.g1room ? ` · ${r.g1room}` : ""}`;
                                }
                                return r._r ?? "";
                              })();
                              return (
                                <div key={s.id} className="rounded p-1.5 mb-0.5 text-[11px] border-l-4"
                                  style={{ borderLeftColor: s.subjects?.color, background: `${s.subjects?.color}15` }}>
                                   <div className="font-semibold">{s.subjects?.name}{(() => { const ew = getEntryWeeks(s); return ew !== "all" ? ` ${ew === "even" ? "Ч" : "Н"}` : ""; })()}</div>
                                   <div className="text-muted-foreground">{s.classes?.name}{room ? ` · ${room}` : ""}</div>
                                </div>
                              );
                            })}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function EditRequestCard({ profile, onSubmitted }: { profile: any; onSubmitted: () => void }) {
  const meta = getProfileMeta(profile?.id ?? "");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ first_name: "", middle_name: "", last_name: "", phone: "", email: "" });

  useEffect(() => {
    if (profile) {
      setForm({
        first_name: profile.first_name ?? "",
        middle_name: meta.middle_name ?? "",
        last_name: profile.last_name ?? "",
        phone: meta.phone ?? "",
        email: profile.email ?? "",
      });
    }
  }, [profile]);

  const handleSubmit = async () => {
    setSaving(true);
    const req: EditRequest = {
      userId: profile.id,
      firstName: form.first_name.trim(),
      lastName: form.last_name.trim(),
      middleName: form.middle_name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      status: "pending",
      adminNote: "",
      createdAt: new Date().toISOString(),
    };
    try {
      await submitEditRequest(supabase, req);
      onSubmitted();
      setOpen(false);
    } catch { toast.error("Грешка при изпращане"); }
    setSaving(false);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2"><Pencil className="h-5 w-5 text-primary" />Заявка за редакция</CardTitle>
        <Button variant="outline" size="sm" onClick={() => setOpen(!open)}>
          {open ? "Затвори" : "Подай заявка"}
        </Button>
      </CardHeader>
      {open && (
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">Променете желаните полета и изпратете заявката за одобрение от администратор.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div className="space-y-1">
              <Label className="text-xs">Име</Label>
              <Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Презиме</Label>
              <Input value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Фамилия</Label>
              <Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Телефон</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label className="text-xs">Имейл адрес</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <Button size="sm" className="mt-4" onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            <Check className="h-4 w-4 mr-1" /> Изпрати заявка
          </Button>
        </CardContent>
      )}
    </Card>
  );
}

function PasswordChangeCard() {
  const [current, setCurrent] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = async () => {
    if (!current || !newPass || !confirm) { toast.error("Попълнете всички полета"); return; }
    if (newPass.length < 6) { toast.error("Паролата трябва да е поне 6 символа"); return; }
    if (newPass !== confirm) { toast.error("Новата парола не съвпада с потвърждението"); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPass });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Паролата е сменена");
    setCurrent(""); setNewPass(""); setConfirm("");
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Key className="h-5 w-5 text-primary" />Смяна на парола</CardTitle></CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-3 items-end max-w-lg">
          <div className="space-y-1">
            <Label className="text-xs">Текуща парола</Label>
            <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Нова парола</Label>
            <Input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Потвърди новата</Label>
            <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-40" />
          </div>
          <Button size="sm" onClick={handleChange} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            <Key className="h-4 w-4 mr-1" /> Смени
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function AdminPasswordResetCard({ userId, userName }: { userId: string; userName: string }) {
  const [newPass, setNewPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const handleReset = async () => {
    if (!newPass || !confirm) { toast.error("Попълнете всички полета"); return; }
    if (newPass.length < 6) { toast.error("Паролата трябва да е поне 6 символа"); return; }
    if (newPass !== confirm) { toast.error("Паролите не съвпадат"); return; }
    setSaving(true);
    const result = await adminResetUserPassword(userId, newPass);
    setSaving(false);
    if (result.error) { toast.error(result.error); return; }
    toast.success(`Паролата на ${userName} е сменена`);
    setNewPass(""); setConfirm("");
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Key className="h-5 w-5 text-primary" />Смяна на парола на учител</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">Нова парола за <strong>{userName}</strong></p>
        <div className="flex flex-wrap gap-3 items-end max-w-lg">
          <div className="space-y-1">
            <Label className="text-xs">Нова парола</Label>
            <Input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Потвърди новата</Label>
            <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-40" />
          </div>
          <Button size="sm" onClick={handleReset} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            <Key className="h-4 w-4 mr-1" /> Смени паролата
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function LessonCount({ teacherId, classId, subjectId, term, canEdit }: { teacherId: string; classId: string; subjectId: string; term: string; canEdit?: boolean }) {
  const [count, setCount] = useState<number | null>(null);
  const [override, setOverride] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [editVal, setEditVal] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!teacherId || !classId || !subjectId) return;
    const y = new Date().getFullYear();
    const start = term === "1" ? `${y}-09-15` : `${y + 1}-02-01`;
    const end = term === "1" ? `${y + 1}-01-31` : `${y + 1}-06-30`;
    supabase
      .from("lessons")
      .select("id", { count: "exact", head: true })
      .eq("teacher_id", teacherId)
      .eq("class_id", classId)
      .eq("subject_id", subjectId)
      .gte("date", start)
      .lte("date", end)
      .then(({ count: c }) => setCount(c ?? 0));
    fetchHorariumOverrides(supabase).then((entries) => {
      const e = entries.find((x) => x.teacherId === teacherId && x.classId === classId && x.subjectId === subjectId && x.term === term);
      if (e) setOverride(e.value);
    });
  }, [teacherId, classId, subjectId, term]);

  const displayed = override ?? count;

  const handleSave = async () => {
    const v = parseInt(editVal);
    if (isNaN(v) || v < 0) { toast.error("Въведете валидно число"); return; }
    setSaving(true);
    await saveHorariumOverride(supabase, { teacherId, classId, subjectId, term, value: v });
    setOverride(v);
    setEditing(false);
    setSaving(false);
  };

  if (editing) return (
    <span className="inline-flex items-center gap-1">
      <Input type="number" min="0" className="w-16 h-7 text-xs" value={editVal} onChange={(e) => setEditVal(e.target.value)} />
      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={handleSave} disabled={saving}>
        {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
      </Button>
    </span>
  );

  return (
    <span className="text-muted-foreground inline-flex items-center gap-1">
      {displayed !== null ? displayed : "..."}
      {canEdit && (
        <button onClick={() => { setEditVal(String(override ?? count ?? 0)); setEditing(true); }} className="ml-1 text-primary hover:text-primary/70" title="Редактирай">
          <Pencil className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}
