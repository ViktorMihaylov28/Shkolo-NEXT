import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import {
  User, BookOpen, ArrowLeft, Save, Users, Loader2, Plus, Trash2,
  GraduationCap, CalendarDays, ThumbsUp,
} from "lucide-react";
import {
  GRADE_TYPE_LABEL, ABSENCE_TYPE_LABEL, REMARK_TYPE_LABEL,
  ABSENCE_BADGE, REMARK_BADGE, gradeColor, formatDate,
  encodeStudentNumber, decodeStudentNumber, displayStudentNumber,
} from "@/lib/school";

interface Grade {
  id: string; value: number; grade_type: string; date: string;
  subject_id: string; teacher_id: string; note: string | null;
  subjects: { name: string; color: string } | null;
  profiles: { first_name: string; last_name: string } | null;
}

interface Absence {
  id: string; absence_type: string; date: string; period: number | null;
  subject_id: string | null; note: string | null;
  subjects: { name: string; color: string } | null;
  profiles: { first_name: string; last_name: string } | null;
}

interface Remark {
  id: string; remark_type: string; text: string; date: string;
  subject_id: string | null;
  subjects: { name: string; color: string } | null;
  profiles: { first_name: string; last_name: string } | null;
}

const GRADE_TYPES = ["control", "exam", "homework", "oral", "project"];
const ABSENCE_TYPES = ["excused", "unexcused", "late"];
const REMARK_TYPES = ["praise", "warning"];

function AddGradeDialog({
  subjects, studentId, currentUserId, onAdd, allowedSubjectIds,
}: {
  subjects: { id: string; name: string }[];
  studentId: string; currentUserId: string;
  onAdd: () => void;
  allowedSubjectIds?: string[] | null;
}) {
  const filtered = allowedSubjectIds ? subjects.filter((s) => allowedSubjectIds.includes(s.id)) : subjects;
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [value, setValue] = useState("");
  const [gradeType, setGradeType] = useState("control");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!subjectId || !value) { toast.error("Изберете предмет и въведете оценка"); return; }
    const num = Number(value);
    if (num < 2 || num > 6 || !Number.isInteger(num)) { toast.error("Оценката трябва да е цяло число от 2 до 6"); return; }
    setAdding(true);
    const { error } = await supabase.from("grades").insert({
      student_id: studentId, subject_id: subjectId, teacher_id: currentUserId,
      value: num, grade_type: gradeType, date,
    });
    setAdding(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Оценката е добавена");
    setOpen(false);
    setSubjectId(""); setValue(""); setGradeType("control");
    onAdd();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Добави оценка</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавяне на оценка</DialogTitle>
          <DialogDescription>Попълнете данните за новата оценка</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Предмет</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger><SelectValue placeholder="Изберете предмет" /></SelectTrigger>
              <SelectContent>
                {filtered.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Оценка (2-6)</Label>
              <Select value={value} onValueChange={setValue}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {[2, 3, 4, 5, 6].map((v) => <SelectItem key={v} value={String(v)}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Тип</Label>
              <Select value={gradeType} onValueChange={setGradeType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {GRADE_TYPES.map((t) => <SelectItem key={t} value={t}>{GRADE_TYPE_LABEL[t]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Дата</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Отказ</Button>
          <Button onClick={handleAdd} disabled={adding}>
            {adding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Добави
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddAbsenceDialog({
  subjects, studentId, currentUserId, onAdd, allowedSubjectIds,
}: {
  subjects: { id: string; name: string }[];
  studentId: string; currentUserId: string;
  onAdd: () => void;
  allowedSubjectIds?: string[] | null;
}) {
  const filtered = allowedSubjectIds ? subjects.filter((s) => allowedSubjectIds.includes(s.id)) : subjects;
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [absenceType, setAbsenceType] = useState("unexcused");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [period, setPeriod] = useState("");
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!subjectId) { toast.error("Изберете предмет"); return; }
    setAdding(true);
    const { error } = await supabase.from("absences").insert({
      student_id: studentId, subject_id: subjectId, teacher_id: currentUserId,
      absence_type: absenceType, date, period: period ? Number(period) : null,
    });
    setAdding(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Отсъствието е добавено");
    setOpen(false);
    setSubjectId(""); setAbsenceType("unexcused"); setPeriod("");
    onAdd();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Добави отсъствие</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавяне на отсъствие</DialogTitle>
          <DialogDescription>Попълнете данните за новото отсъствие</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Предмет</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger><SelectValue placeholder="Изберете предмет" /></SelectTrigger>
              <SelectContent>
                {filtered.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Тип</Label>
              <Select value={absenceType} onValueChange={setAbsenceType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ABSENCE_TYPES.map((t) => <SelectItem key={t} value={t}>{ABSENCE_TYPE_LABEL[t]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Час (пореден номер)</Label>
              <Input type="number" min={1} max={10} value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="—" />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Дата</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Отказ</Button>
          <Button onClick={handleAdd} disabled={adding}>
            {adding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Добави
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddRemarkDialog({
  subjects, studentId, currentUserId, onAdd, allowedSubjectIds,
}: {
  subjects: { id: string; name: string }[];
  studentId: string; currentUserId: string;
  onAdd: () => void;
  allowedSubjectIds?: string[] | null;
}) {
  const filtered = allowedSubjectIds ? subjects.filter((s) => allowedSubjectIds.includes(s.id)) : subjects;
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [remarkType, setRemarkType] = useState("praise");
  const [text, setText] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!subjectId) { toast.error("Изберете предмет"); return; }
    if (!text.trim()) { toast.error("Въведете текст"); return; }
    setAdding(true);
    const { error } = await supabase.from("remarks").insert({
      student_id: studentId, subject_id: subjectId, teacher_id: currentUserId,
      remark_type: remarkType, text: text.trim(), date,
    });
    setAdding(false);
    if (error) { toast.error(error.message); return; }
    toast.success(remarkType === "praise" ? "Похвалата е добавена" : "Забележката е добавена");
    setOpen(false);
    setSubjectId(""); setRemarkType("praise"); setText("");
    onAdd();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="h-4 w-4 mr-1" /> Добави</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Добавяне на отзив</DialogTitle>
          <DialogDescription>Попълнете данните за новия отзив</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Предмет</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger><SelectValue placeholder="Изберете предмет" /></SelectTrigger>
              <SelectContent>
                {filtered.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Тип</Label>
              <Select value={remarkType} onValueChange={setRemarkType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REMARK_TYPES.map((t) => <SelectItem key={t} value={t}>{REMARK_TYPE_LABEL[t]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Дата</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Текст</Label>
            <textarea
              className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              value={text} onChange={(e) => setText(e.target.value)}
              placeholder="Описание на отзива..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Отказ</Button>
          <Button onClick={handleAdd} disabled={adding}>
            {adding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Добави
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminStudentEdit() {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser, primaryRole } = useAuth();
  const isAdmin = primaryRole === "admin";

  // Profile state
  const [profile, setProfile] = useState<any>(null);
  const [studentData, setStudentData] = useState<any>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form state
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [classId, setClassId] = useState("");
  const [studentNumber, setStudentNumber] = useState("");
  const [educationForm, setEducationForm] = useState("дневна");
  const [speciality, setSpeciality] = useState("");
  const [groupName, setGroupName] = useState("__none__");
  const [parentName, setParentName] = useState("");
  const [parentEmail, setParentEmail] = useState("");

  // Data section state
  const [subjects, setSubjects] = useState<{ id: string; name: string }[]>([]);
  const [addableSubjectIds, setAddableSubjectIds] = useState<string[] | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [remarks, setRemarks] = useState<Remark[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const loadStudentData = useCallback(async () => {
    if (!id) return;
    setDataLoading(true);

    const { data: allSubjects } = await supabase.from("subjects").select("id, name").order("name");
    setSubjects(allSubjects ?? []);

    // Load grades with subject & teacher names
    const { data: gradeData } = await supabase
      .from("grades")
      .select("id, value, grade_type, date, subject_id, teacher_id, note, subjects(name, color), profiles!grades_teacher_id_fkey(first_name, last_name)")
      .eq("student_id", id)
      .order("date", { ascending: false });
    setGrades((gradeData ?? []) as unknown as Grade[]);

    // Load absences
    const { data: absData } = await supabase
      .from("absences")
      .select("id, absence_type, date, period, subject_id, note, subjects(name, color), profiles!absences_teacher_id_fkey(first_name, last_name)")
      .eq("student_id", id)
      .order("date", { ascending: false });
    setAbsences((absData ?? []) as unknown as Absence[]);

    // Load remarks
    const { data: remData } = await supabase
      .from("remarks")
      .select("id, remark_type, text, date, subject_id, subjects(name, color), profiles!remarks_teacher_id_fkey(first_name, last_name)")
      .eq("student_id", id)
      .order("date", { ascending: false });
    setRemarks((remData ?? []) as unknown as Remark[]);

    setDataLoading(false);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      const [{ data: prof }, { data: stud }, { data: cls }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", id).single(),
        supabase.from("students").select("*, classes(name)").eq("user_id", id).maybeSingle(),
        supabase.from("classes").select("id, name, school_year").order("name"),
      ]);
      setProfile(prof);
      setStudentData(stud);
      setClasses(cls ?? []);

      if (prof) {
        setFirstName(prof.first_name ?? "");
        setMiddleName(prof.middle_name ?? "");
        setLastName(prof.last_name ?? "");
      }
      if (stud) {
        setClassId(stud.class_id ?? "");
        setStudentNumber(stud.student_number ?? "");
        setEducationForm(stud.education_form ?? "дневна");
        setSpeciality(stud.speciality ?? "");
        setGroupName(decodeStudentNumber(stud.student_number ?? "").group || "__none__");
        if (stud.parent_id) {
          const { data: parentProf } = await supabase.from("profiles").select("first_name, email").eq("id", stud.parent_id).single();
          if (parentProf) {
            setParentName(parentProf.first_name ?? "");
            setParentEmail(parentProf.email ?? "");
          }
        }
      }

      setLoading(false);
    })();
  }, [id]);

  // Load teacher's addable subjects once student class is known
  useEffect(() => {
    if (!isAdmin && currentUser && studentData?.class_id) {
      (async () => {
        const { data: ts } = await supabase
          .from("teacher_subjects")
          .select("subject_id")
          .eq("teacher_id", currentUser.id)
          .eq("class_id", studentData.class_id);
        const ids = [...new Set((ts ?? []).map((t: any) => t.subject_id))];
        setAddableSubjectIds(ids);
      })();
    } else {
      setAddableSubjectIds(null);
    }
  }, [isAdmin, currentUser, studentData?.class_id]);

  // Load student data (grades, absences, remarks)
  useEffect(() => {
    loadStudentData();
  }, [loadStudentData]);

  const save = async () => {
    if (!id) return;
    setSaving(true);
    try {
      const { error: profErr } = await supabase.from("profiles").update({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
      } as any).eq("id", id);
      if (profErr) { toast.error(profErr.message); setSaving(false); return; }

      if (studentData) {
        await supabase.from("students").update({
          class_id: classId,
          student_number: encodeStudentNumber(studentNumber, groupName),
        }).eq("user_id", id);
      }

      if (studentData?.parent_id) {
        const parentUpd: Record<string, any> = {};
        if (parentName.trim()) parentUpd.first_name = parentName.trim();
        if (parentEmail.trim()) parentUpd.email = parentEmail.trim();
        if (Object.keys(parentUpd).length > 0) {
          await supabase.from("profiles").update(parentUpd as any).eq("id", studentData.parent_id);
        }
      }

      toast.success("Промените са запазени");
    } finally {
      setSaving(false);
    }
  };

  const deleteGrade = async (gradeId: string) => {
    const { error } = await supabase.from("grades").delete().eq("id", gradeId);
    if (error) { toast.error(error.message); return; }
    toast.success("Оценката е изтрита");
    loadStudentData();
  };

  const deleteAbsence = async (absenceId: string) => {
    const { error } = await supabase.from("absences").delete().eq("id", absenceId);
    if (error) { toast.error(error.message); return; }
    toast.success("Отсъствието е изтрито");
    loadStudentData();
  };

  const deleteRemark = async (remarkId: string) => {
    const { error } = await supabase.from("remarks").delete().eq("id", remarkId);
    if (error) { toast.error(error.message); return; }
    toast.success("Отзивът е изтрит");
    loadStudentData();
  };

  if (loading) return <div className="space-y-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (!profile) return <p className="text-center text-muted-foreground py-12">Потребителят не е намерен</p>;

  const fullName = `${profile.first_name ?? ""} ${profile.middle_name ?? ""} ${profile.last_name ?? ""}`.trim() || "Без име";

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <Breadcrumbs items={[
        { label: "Администрация", href: "/admin/users" },
        { label: "Ученици", href: "/admin/students" },
        { label: fullName },
      ]} />

      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/admin/students"><ArrowLeft className="h-4 w-4 mr-1" /> Назад</Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">Профил на ученик</h1>
          <p className="text-sm text-muted-foreground">{fullName} · {studentData?.classes?.name ?? "—"}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            {isAdmin ? "Администратор" : "Учител"}
          </Badge>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Запази
          </Button>
        </div>
      </div>

      {/* Profile data cards */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-4 w-4 text-primary" /> Основни данни
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Име</Label>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Презиме</Label>
              <Input value={middleName} onChange={(e) => setMiddleName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Фамилия</Label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-primary" /> Данни за ученика
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Паралелка</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Номер (в паралелката)</Label>
              <Input value={displayStudentNumber(studentNumber)} onChange={(e) => setStudentNumber(e.target.value)} />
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
            <div className="space-y-1">
              <Label className="text-xs">Специалност</Label>
              <Input value={speciality} onChange={(e) => setSpeciality(e.target.value)} placeholder="—" />
            </div>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" /> Данни за родителя
          </CardTitle>
        </CardHeader>
        <CardContent>
          {studentData?.parent_id ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Име</Label>
                <Input value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="—" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Имейл</Label>
                <Input value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="—" />
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Няма регистриран родител</p>
          )}
        </CardContent>
      </Card>

      {/* ===== GRADES SECTION ===== */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" /> Оценки
            </CardTitle>
            <CardDescription>Преглед и управление на оценките</CardDescription>
          </div>
          <AddGradeDialog subjects={subjects} studentId={id!} currentUserId={currentUser!.id} onAdd={loadStudentData} allowedSubjectIds={addableSubjectIds} />
        </CardHeader>
        <CardContent>
          {dataLoading ? (
            <Skeleton className="h-32" />
          ) : grades.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Няма добавени оценки</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Предмет</TableHead>
                  <TableHead>Оценка</TableHead>
                  <TableHead>Тип</TableHead>
                  <TableHead>Дата</TableHead>
                  <TableHead>Учител</TableHead>
                  {isAdmin && <TableHead className="w-16" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence>
                  {grades.map((g) => (
                    <motion.tr
                      key={g.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="border-b transition-colors hover:bg-muted/50"
                    >
                      <TableCell className="font-medium">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.subjects?.color ?? "#888" }} />
                          {g.subjects?.name ?? "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className={gradeColor(g.value) + " inline-flex items-center justify-center h-7 w-7 rounded-md text-xs font-bold"}>
                          {g.value}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{GRADE_TYPE_LABEL[g.grade_type] ?? g.grade_type}</TableCell>
                      <TableCell>{g.date ? formatDate(g.date) : "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {g.profiles ? `${g.profiles.first_name} ${g.profiles.last_name}` : "—"}
                      </TableCell>
                      {isAdmin && (
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteGrade(g.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ===== ABSENCES SECTION ===== */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-destructive" /> Отсъствия
            </CardTitle>
            <CardDescription>Преглед и управление на отсъствията</CardDescription>
          </div>
          <AddAbsenceDialog subjects={subjects} studentId={id!} currentUserId={currentUser!.id} onAdd={loadStudentData} allowedSubjectIds={addableSubjectIds} />
        </CardHeader>
        <CardContent>
          {dataLoading ? (
            <Skeleton className="h-32" />
          ) : absences.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Няма добавени отсъствия</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Предмет</TableHead>
                  <TableHead>Тип</TableHead>
                  <TableHead>Дата</TableHead>
                  <TableHead>Час</TableHead>
                  <TableHead>Учител</TableHead>
                  {isAdmin && <TableHead className="w-16" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence>
                  {absences.map((a) => (
                    <motion.tr
                      key={a.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="border-b transition-colors hover:bg-muted/50"
                    >
                      <TableCell className="font-medium">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.subjects?.color ?? "#888" }} />
                          {a.subjects?.name ?? "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge className={ABSENCE_BADGE[a.absence_type] ?? ""}>
                          {ABSENCE_TYPE_LABEL[a.absence_type] ?? a.absence_type}
                        </Badge>
                      </TableCell>
                      <TableCell>{a.date ? formatDate(a.date) : "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{a.period ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.profiles ? `${a.profiles.first_name} ${a.profiles.last_name}` : "—"}
                      </TableCell>
                      {isAdmin && (
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteAbsence(a.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ===== REMARKS SECTION ===== */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <ThumbsUp className="h-4 w-4 text-success" /> Похвали и забележки
            </CardTitle>
            <CardDescription>Преглед и управление на отзивите</CardDescription>
          </div>
          <AddRemarkDialog subjects={subjects} studentId={id!} currentUserId={currentUser!.id} onAdd={loadStudentData} allowedSubjectIds={addableSubjectIds} />
        </CardHeader>
        <CardContent>
          {dataLoading ? (
            <Skeleton className="h-32" />
          ) : remarks.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Няма добавени отзиви</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Предмет</TableHead>
                  <TableHead>Тип</TableHead>
                  <TableHead>Текст</TableHead>
                  <TableHead>Дата</TableHead>
                  <TableHead>Учител</TableHead>
                  {isAdmin && <TableHead className="w-16" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence>
                  {remarks.map((r) => (
                    <motion.tr
                      key={r.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="border-b transition-colors hover:bg-muted/50"
                    >
                      <TableCell className="font-medium">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.subjects?.color ?? "#888" }} />
                          {r.subjects?.name ?? "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge className={REMARK_BADGE[r.remark_type] ?? ""}>
                          {REMARK_TYPE_LABEL[r.remark_type] ?? r.remark_type}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">{r.text}</TableCell>
                      <TableCell>{r.date ? formatDate(r.date) : "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {r.profiles ? `${r.profiles.first_name} ${r.profiles.last_name}` : "—"}
                      </TableCell>
                      {isAdmin && (
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteRemark(r.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
