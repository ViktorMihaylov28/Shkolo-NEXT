import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  BookOpen, CalendarDays, TrendingUp, ThumbsUp, ClipboardCheck,
  Users, GraduationCap, BarChart3, ChevronUp, ChevronDown, Minus, ClipboardList,
  FileText, MessageSquare, AlertTriangle, ArrowRight, School, Calendar,
  UserCog, Library, Clock, Award, Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { fetchSchoolConfig, type SchoolConfig } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/Breadcrumbs";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: typeof BookOpen;
  description?: string;
  to?: string;
  accent?: string;
  delay?: number;
}

function StatCard({ title, value, icon: Icon, description, to, accent = "text-primary", delay = 0 }: StatCardProps) {
  const inner = (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
    >
      <Card className="hover:shadow-elegant transition-all duration-300 border-border/60 h-full cursor-pointer group hover:-translate-y-0.5">
        <CardContent className="p-5">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-muted-foreground">{title}</p>
              <p className="text-3xl font-bold tracking-tight">{value}</p>
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
            <div className={`h-10 w-10 rounded-xl bg-primary-soft flex items-center justify-center ${accent} group-hover:scale-110 transition-transform`}>
              <Icon className="h-5 w-5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

function RankChange({ change }: { change: "up" | "down" | "same" | null }) {
  if (change === "up") return <ChevronUp className="h-5 w-5 text-success" />;
  if (change === "down") return <ChevronDown className="h-5 w-5 text-destructive" />;
  return <Minus className="h-5 w-5 text-muted-foreground" />;
}

interface QuickAction {
  label: string;
  icon: typeof BookOpen;
  to: string;
  color: string;
}

function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Zap className="h-4 w-4 text-warning" />
          Бързи действия
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {actions.map((action) => (
          <Link
            key={action.to}
            to={action.to}
            className="flex items-center gap-2.5 p-3 rounded-lg border border-border/60 hover:border-primary/40 hover:bg-primary-soft/40 transition-all group"
          >
            <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${action.color}`}>
              <action.icon className="h-4 w-4" />
            </div>
            <span className="text-sm font-medium flex-1">{action.label}</span>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { user, primaryRole } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [studentData, setStudentData] = useState<any>(null);
  const [schoolYears, setSchoolYears] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>("");
  const [ranksCache, setRanksCache] = useState<Record<string, { rank: number; total: number }>>({});
  const [topSubjects, setTopSubjects] = useState<any[]>([]);
  const [showStats, setShowStats] = useState(true);
  const [homeroomTeacher, setHomeroomTeacher] = useState<{ first_name: string; last_name: string } | null>(null);
  const [profile, setProfile] = useState<{ first_name: string; last_name: string } | null>(null);
  const [todaySchedule, setTodaySchedule] = useState<any[]>([]);
  const [nextLesson, setNextLesson] = useState<any>(null);
  const [schoolCfg, setSchoolCfg] = useState<SchoolConfig | null>(null);

  const parentMeetingsCount = 0;

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle()
      .then(({ data }) => setProfile(data));
    fetchSchoolConfig(supabase).then(setSchoolCfg);

    if (primaryRole === "student") {
      (async () => {
        const { data: stud } = await supabase
          .from("students")
          .select("class_id, classes(id, name, school_year)")
          .eq("user_id", user.id)
          .maybeSingle();
        setStudentData(stud);

        if (stud) {
          if (stud.class_id) {
            const { data: clsFull } = await supabase
              .from("classes")
              .select("homeroom_teacher_id")
              .eq("id", stud.class_id)
              .maybeSingle();
            if (clsFull?.homeroom_teacher_id) {
              const { data: ht } = await supabase
                .from("profiles")
                .select("first_name, last_name")
                .eq("id", clsFull.homeroom_teacher_id)
                .maybeSingle();
              setHomeroomTeacher(ht);
            }
          }

          const { data: allClasses } = await supabase
            .from("students")
            .select("classes(school_year)")
            .eq("user_id", user.id);
          const years = [...new Set((allClasses ?? []).map((s: any) => s.classes?.school_year).filter(Boolean))] as string[];
          setSchoolYears(years);
          setSelectedYear(stud.classes?.school_year ?? years[0] ?? "");

          const { data: grades } = await supabase
            .from("grades")
            .select("value, subject_id, grade_type")
            .eq("student_id", user.id);
          const values = (grades ?? []).map((g) => Number(g.value));
          const avg = values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : "0.00";
          const controlCount = (grades ?? []).filter((g) => g.grade_type === "control").length;

          const { data: absences } = await supabase
            .from("absences")
            .select("absence_type")
            .eq("student_id", user.id);
          const absCount = (absences ?? []).filter((a) => a.absence_type !== "late").length;
          const lateCount = (absences ?? []).filter((a) => a.absence_type === "late").length;
          const weightedAbs = (absCount + lateCount / 2).toFixed(2);

          const { count: remarksCount } = await supabase
            .from("remarks")
            .select("id", { count: "exact", head: true })
            .eq("student_id", user.id);

          const subjMap: Record<string, { sum: number; count: number; name?: string }> = {};
          (grades ?? []).forEach((g: any) => {
            if (!subjMap[g.subject_id]) subjMap[g.subject_id] = { sum: 0, count: 0 };
            subjMap[g.subject_id].sum += Number(g.value);
            subjMap[g.subject_id].count += 1;
          });
          const subjAvgs = Object.entries(subjMap)
            .map(([id, data]) => ({ subject_id: id, avg: data.sum / data.count }))
            .sort((a, b) => b.avg - a.avg)
            .slice(0, 4);

          if (subjAvgs.length > 0) {
            const ids = subjAvgs.map((s) => s.subject_id);
            const { data: subs } = await supabase.from("subjects").select("id, name, color").in("id", ids);
            const subMap = Object.fromEntries((subs ?? []).map((s: any) => [s.id, s]));
            setTopSubjects(subjAvgs.map((s) => ({ ...s, name: subMap[s.subject_id]?.name ?? "?", color: subMap[s.subject_id]?.color ?? "#888" })));
          } else {
            setTopSubjects([]);
          }

          setStats({
            avg,
            gradesCount: values.length,
            absences: absences?.length ?? 0,
            weightedAbs,
            remarksCount: remarksCount ?? 0,
            controlCount,
            unexcused: (absences ?? []).filter((a) => a.absence_type === "unexcused").length,
            late: lateCount,
          });

          if (stud.class_id) {
            const { data: classStudents } = await supabase
              .from("students")
              .select("user_id")
              .eq("class_id", stud.class_id);

            if (classStudents && classStudents.length > 0) {
              const allIds = classStudents.map((s: any) => s.user_id);
              const { data: allGrades } = await supabase
                .from("grades")
                .select("student_id, value")
                .in("student_id", allIds);

              const gpaMap: Record<string, number> = {};
              const countMap: Record<string, number> = {};
              (allGrades ?? []).forEach((g: any) => {
                gpaMap[g.student_id] = (gpaMap[g.student_id] ?? 0) + Number(g.value);
                countMap[g.student_id] = (countMap[g.student_id] ?? 0) + 1;
              });
              const classRanks = allIds
                .map((sid: string) => ({ sid, gpa: countMap[sid] ? gpaMap[sid] / countMap[sid] : 0 }))
                .sort((a, b) => b.gpa - a.gpa);
              const myIdx = classRanks.findIndex((r: any) => r.sid === user.id);
              const classRank = myIdx + 1;
              const classTotal = classRanks.length;

              const clsName = stud.classes?.name ?? "";
              const gradeLevel = clsName.match(/^\d+/)?.[0];
              let yearRank = classRank, yearTotal = classTotal;

              if (gradeLevel) {
                const { data: yearClasses } = await supabase
                  .from("classes")
                  .select("id")
                  .like("name", `${gradeLevel}%`);
                const yearClassIds = (yearClasses ?? []).map((c: any) => c.id);
                if (yearClassIds.length > 0) {
                  const { data: yearStudents } = await supabase
                    .from("students")
                    .select("user_id")
                    .in("class_id", yearClassIds);
                  const yearIds = [...new Set((yearStudents ?? []).map((s: any) => s.user_id))];
                  if (yearIds.length > 0) {
                    const { data: yearG } = await supabase
                      .from("grades")
                      .select("student_id, value")
                      .in("student_id", yearIds);
                    const yGpaMap: Record<string, number> = {};
                    const yCountMap: Record<string, number> = {};
                    (yearG ?? []).forEach((g: any) => {
                      yGpaMap[g.student_id] = (yGpaMap[g.student_id] ?? 0) + Number(g.value);
                      yCountMap[g.student_id] = (yCountMap[g.student_id] ?? 0) + 1;
                    });
                    const yearRanks = yearIds
                      .map((sid: string) => ({ sid, gpa: yCountMap[sid] ? yGpaMap[sid] / yCountMap[sid] : 0 }))
                      .sort((a, b) => b.gpa - a.gpa);
                    yearRank = yearRanks.findIndex((r: any) => r.sid === user.id) + 1;
                    yearTotal = yearRanks.length;
                  }
                }
              }

              const { data: allStuds } = await supabase.from("students").select("user_id");
              const schoolIds = [...new Set((allStuds ?? []).map((s: any) => s.user_id))];
              let schoolRank = classRank, schoolTotal = classTotal;
              if (schoolIds.length > 0) {
                const { data: schoolG } = await supabase
                  .from("grades")
                  .select("student_id, value")
                  .in("student_id", schoolIds);
                const sGpaMap: Record<string, number> = {};
                const sCountMap: Record<string, number> = {};
                (schoolG ?? []).forEach((g: any) => {
                  sGpaMap[g.student_id] = (sGpaMap[g.student_id] ?? 0) + Number(g.value);
                  sCountMap[g.student_id] = (sCountMap[g.student_id] ?? 0) + 1;
                });
                const schoolRanks = schoolIds
                  .map((sid: string) => ({ sid, gpa: sCountMap[sid] ? sGpaMap[sid] / sCountMap[sid] : 0 }))
                  .sort((a, b) => b.gpa - a.gpa);
                schoolRank = schoolRanks.findIndex((r: any) => r.sid === user.id) + 1;
                schoolTotal = schoolRanks.length;
              }

              const weekKey = `rank_cache_${user.id}_${getWeekNumber()}`;
              const prev = JSON.parse(localStorage.getItem(weekKey) ?? "null");
              const changes = {
                class: prev ? (classRank < prev.class ? "up" : classRank > prev.class ? "down" : "same") : null,
                year: prev ? (yearRank < prev.year ? "up" : yearRank > prev.year ? "down" : "same") : null,
                school: prev ? (schoolRank < prev.school ? "up" : schoolRank > prev.school ? "down" : "same") : null,
              };

              localStorage.setItem(weekKey, JSON.stringify({ class: classRank, year: yearRank, school: schoolRank }));

              setRanksCache({
                class: { rank: classRank, total: classTotal, change: changes.class },
                year: { rank: yearRank, total: yearTotal, change: changes.year },
                school: { rank: schoolRank, total: schoolTotal, change: changes.school },
              });
            }
          }
        }

        setLoading(false);
      })();
    } else if (primaryRole === "teacher") {
      (async () => {
        // Get student IDs visible to this teacher
        const { data: myClasses } = await supabase.from("schedule")
          .select("class_id").eq("teacher_id", user.id);
        const classIds = [...new Set((myClasses ?? []).map((s: any) => s.class_id))];
        let visibleStudentIds: string[] = [];
        if (classIds.length > 0) {
          const { data: theirStudents } = await supabase.from("students")
            .select("user_id").in("class_id", classIds);
          visibleStudentIds = [...new Set((theirStudents ?? []).map((s: any) => s.user_id))];
        }
        let gradesQuery = supabase.from("grades").select("value");
        let absencesQuery = supabase.from("absences").select("absence_type");
        let remarksQuery = supabase.from("remarks").select("remark_type");
        let studentsQuery = supabase.from("students").select("user_id", { count: "exact", head: true });
        if (visibleStudentIds.length > 0) {
          gradesQuery = gradesQuery.in("student_id", visibleStudentIds);
          absencesQuery = absencesQuery.in("student_id", visibleStudentIds);
          remarksQuery = remarksQuery.in("student_id", visibleStudentIds);
          studentsQuery = studentsQuery.in("user_id", visibleStudentIds);
        } else {
          // No students → return empty (teacher has no classes assigned)
          gradesQuery = gradesQuery.in("student_id", ["00000000-0000-0000-0000-000000000000"]);
          absencesQuery = absencesQuery.in("student_id", ["00000000-0000-0000-0000-000000000000"]);
          remarksQuery = remarksQuery.in("student_id", ["00000000-0000-0000-0000-000000000000"]);
          studentsQuery = studentsQuery.in("user_id", ["00000000-0000-0000-0000-000000000000"]);
        }
        const [grades, abs, hw, lessons, remarks, students] = await Promise.all([
          gradesQuery,
          absencesQuery,
          supabase.from("homework").select("id", { count: "exact", head: true }).eq("teacher_id", user.id),
          supabase.from("lessons").select("id", { count: "exact", head: true }).eq("teacher_id", user.id),
          remarksQuery,
          studentsQuery,
        ]);
        const values = (grades.data ?? []).map((g) => Number(g.value));
        const avg = values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : "—";
        setStats({
          avg, gradesCount: values.length,
          absences: abs.data?.length ?? 0,
          unexcused: abs.data?.filter((a) => a.absence_type === "unexcused").length ?? 0,
          myHomework: hw.count ?? 0,
          myLessons: lessons.count ?? 0,
          praise: (remarks.data ?? []).filter((r) => r.remark_type === "praise").length,
          warning: (remarks.data ?? []).filter((r) => r.remark_type === "warning").length,
          totalStudents: students.count ?? 0,
        });
        setLoading(false);
      })();
    } else if (primaryRole === "parent") {
      (async () => {
        const { data: kids } = await supabase.from("students").select("user_id").eq("parent_id", user.id);
        const kidIds = (kids ?? []).map((k) => k.user_id);
        if (kidIds.length === 0) {
          setStats({ children: 0, avg: "—", absences: 0, praise: 0, warning: 0 });
        } else {
          const [grades, abs, remarks] = await Promise.all([
            supabase.from("grades").select("value").in("student_id", kidIds),
            supabase.from("absences").select("id", { count: "exact", head: true }).in("student_id", kidIds),
            supabase.from("remarks").select("remark_type").in("student_id", kidIds),
          ]);
          const values = (grades.data ?? []).map((g) => Number(g.value));
          const avg = values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : "—";
          setStats({
            children: kidIds.length, avg,
            absences: abs.count ?? 0,
            praise: (remarks.data ?? []).filter((r) => r.remark_type === "praise").length,
            warning: (remarks.data ?? []).filter((r) => r.remark_type === "warning").length,
          });
        }
        setLoading(false);
      })();
    } else if (primaryRole === "admin") {
      (async () => {
        const [users, classes, subjects, lessons, schools] = await Promise.all([
          supabase.from("profiles").select("id", { count: "exact", head: true }),
          supabase.from("classes").select("id", { count: "exact", head: true }),
          supabase.from("subjects").select("id", { count: "exact", head: true }),
          supabase.from("lessons").select("id", { count: "exact", head: true }),
          supabase.from("students").select("user_id", { count: "exact", head: true }),
        ]);
        setStats({
          users: users.count ?? 0,
          classes: classes.count ?? 0,
          subjects: subjects.count ?? 0,
          lessons: lessons.count ?? 0,
          students: schools.count ?? 0,
        });
        setLoading(false);
      })();
    }
  }, [user, primaryRole]);

  const firstName = profile?.first_name;
  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Добро утро";
    if (h < 18) return "Добър ден";
    return "Добър вечер";
  })();

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32" />)}
        </div>
      </div>
    );
  }

  // ===== STUDENT VIEW =====
  if (primaryRole === "student") {
    const clsName = studentData?.classes?.name ?? "";
    const studentQuickActions: QuickAction[] = [
      { label: "Моите оценки", icon: BookOpen, to: "/grades", color: "bg-blue-100 text-blue-600" },
      { label: "Разписание", icon: Calendar, to: "/schedule", color: "bg-emerald-100 text-emerald-600" },
      { label: "Отсъствия", icon: CalendarDays, to: "/absences", color: "bg-orange-100 text-orange-600" },
      { label: "Моят профил", icon: UserCog, to: `/student/${user?.id}`, color: "bg-purple-100 text-purple-600" },
    ];

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
        <Breadcrumbs items={[{ label: "Табло" }]} />

        {/* Welcome header */}
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary via-primary/90 to-primary/70 p-6 md:p-8">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2" />
          <div className="relative">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-white">
                  {greeting}{firstName ? `, ${firstName}` : ""}! 👋
                </h1>
                <p className="text-primary-foreground/80 mt-1 text-lg">
                  {clsName} клас • {schoolCfg?.shortName ?? schoolCfg?.fullName ?? "Училище"}
                </p>
                {homeroomTeacher && (
                  <p className="text-primary-foreground/60 text-sm mt-1">
                    Класен ръководител: {homeroomTeacher.first_name} {homeroomTeacher.last_name}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-4">
                <Select value={selectedYear} onValueChange={setSelectedYear}>
                  <SelectTrigger className="w-44 bg-white/15 border-white/20 text-white placeholder:text-white/50">
                    <SelectValue placeholder="Учебна година" />
                  </SelectTrigger>
                  <SelectContent>
                    {schoolYears.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        {/* Stats grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
        >
          <StatCard title="Оценки" value={stats?.gradesCount ?? 0} icon={BookOpen} to="/grades" delay={0.1} />
          <StatCard title="Отсъствия" value={stats?.weightedAbs ?? "0.00"} icon={CalendarDays} description={`${stats?.unexcused ?? 0} неизв. · ${stats?.late ?? 0} закъс.`} to="/absences" delay={0.15} />
          <StatCard title="Отзиви" value={stats?.remarksCount ?? 0} icon={ThumbsUp} to="/remarks" accent="text-success" delay={0.2} />
          <StatCard title="Контролни" value={stats?.controlCount ?? 0} icon={ClipboardCheck} to="/grades" accent="text-warning" delay={0.25} />
          <StatCard title="Родителски" value={parentMeetingsCount} icon={Users} to="/messages" accent="text-muted-foreground" delay={0.3} />
        </motion.div>

        {/* GPA + Quick Actions row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* GPA card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-1"
          >
            <Card className="bg-gradient-to-br from-primary/5 via-primary/5 to-primary/10 border-primary/20 h-full">
              <CardContent className="p-6 flex flex-col items-center justify-center text-center h-full">
                <Award className="h-10 w-10 text-primary mb-3" />
                <p className="text-sm font-medium text-muted-foreground">УСПЕХ</p>
                <p className="text-5xl sm:text-6xl font-black tracking-tight text-primary mt-1">
                  {stats?.avg ?? "0.00"}
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  от {stats?.gradesCount ?? 0} оценки
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => navigate("/grades")}
                >
                  <BarChart3 className="h-4 w-4 mr-2" />
                  Детайли
                </Button>
              </CardContent>
            </Card>
          </motion.div>

          {/* Quick Actions */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="lg:col-span-2"
          >
            <QuickActions actions={studentQuickActions} />
          </motion.div>
        </div>

        {/* Rankings + Top subjects */}
        {showStats && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="space-y-6"
          >
            {ranksCache.class && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-primary" />
                    Класация
                  </CardTitle>
                  <CardDescription>Място по успех спрямо другите ученици</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                      <div className="flex-1">
                        <p className="text-xs text-muted-foreground font-medium">Място в класа</p>
                        <p className="text-2xl font-bold">
                          {ranksCache.class.rank}<span className="text-base text-muted-foreground font-normal">/{ranksCache.class.total}</span>
                        </p>
                      </div>
                      <RankChange change={ranksCache.class.change as any} />
                    </div>
                    <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                      <div className="flex-1">
                        <p className="text-xs text-muted-foreground font-medium">Място във випуска</p>
                        <p className="text-2xl font-bold">
                          {ranksCache.year.rank}<span className="text-base text-muted-foreground font-normal">/{ranksCache.year.total}</span>
                        </p>
                      </div>
                      <RankChange change={ranksCache.year.change as any} />
                    </div>
                    <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                      <div className="flex-1">
                        <p className="text-xs text-muted-foreground font-medium">Място в училището</p>
                        <p className="text-2xl font-bold">
                          {ranksCache.school.rank}<span className="text-base text-muted-foreground font-normal">/{ranksCache.school.total}</span>
                        </p>
                      </div>
                      <RankChange change={ranksCache.school.change as any} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {topSubjects.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Най-висок успех по предмети</CardTitle>
                  <CardDescription>Твоите най-силни предмета</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {topSubjects.map((s) => {
                      const pct = (s.avg / 6) * 100;
                      return (
                        <div key={s.subject_id} className="p-4 rounded-lg border bg-card space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-medium flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full" style={{ background: s.color }} />
                              {s.name}
                            </span>
                            <span className="text-lg font-bold">{s.avg.toFixed(2)}</span>
                          </div>
                          <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, background: s.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </motion.div>
        )}

        {/* Toggle stats */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            className="flex-1 h-12 text-base font-semibold"
            onClick={() => navigate("/grades")}
          >
            <BarChart3 className="h-5 w-5 mr-2" />
            Виж всички статистики
          </Button>
          <Button
            variant="outline"
            className="flex-1 h-12 text-base font-semibold"
            onClick={() => setShowStats(!showStats)}
          >
            {showStats ? "Скрии статистиките" : "Покажи статистиките"}
          </Button>
        </div>
      </motion.div>
    );
  }

  // ===== TEACHER VIEW =====
  if (primaryRole === "teacher") {
    const teacherQuickActions: QuickAction[] = [
      { label: "Дневник", icon: BookOpen, to: "/my-lesson", color: "bg-blue-100 text-blue-600" },
      { label: "Разписание", icon: Calendar, to: "/schedule", color: "bg-emerald-100 text-emerald-600" },
      { label: "Статистики", icon: BarChart3, to: "/teacher/stats", color: "bg-purple-100 text-purple-600" },
      { label: "Моят профил", icon: UserCog, to: `/teacher-profile/${user?.id}`, color: "bg-orange-100 text-orange-600" },
    ];

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
        <Breadcrumbs items={[{ label: "Табло" }]} />

        {/* Welcome header */}
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary via-primary/90 to-primary/70 p-6 md:p-8">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2" />
          <div className="relative">
            <h1 className="text-2xl md:text-3xl font-bold text-white">
              {greeting}{firstName ? `, ${firstName}` : ""}! 👋
            </h1>
            <p className="text-primary-foreground/80 mt-1">Учител • {schoolCfg?.shortName ?? schoolCfg?.fullName ?? "Училище"}</p>
          </div>
        </div>

        {stats && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <StatCard title="Среден успех (училище)" value={stats.avg} icon={TrendingUp} description={`${stats.gradesCount} оценки общо`} to="/grades" delay={0.1} />
              <StatCard title="Отсъствия (училище)" value={stats.absences} icon={CalendarDays} description={`${stats.unexcused} неизвинени`} to="/absences" delay={0.15} />
              <StatCard title="Похвали" value={stats.praise} icon={ThumbsUp} to="/remarks" accent="text-success" delay={0.2} />
              <StatCard title="Забележки" value={stats.warning} icon={AlertTriangle} to="/remarks" accent="text-warning" delay={0.25} />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <StatCard title="Мои проведени часове" value={stats.myLessons} icon={BookOpen} to="/lessons" delay={0.2} />
              <StatCard title="Мои домашни" value={stats.myHomework} icon={FileText} to="/homework" delay={0.25} />
              <StatCard title="Ученици в системата" value={stats.totalStudents} icon={Users} to="/teacher/stats" delay={0.3} />
            </motion.div>
          </>
        )}

        <QuickActions actions={teacherQuickActions} />
      </motion.div>
    );
  }

  // ===== PARENT VIEW =====
  if (primaryRole === "parent") {
    const parentQuickActions: QuickAction[] = [
      { label: "Оценки", icon: BookOpen, to: "/grades", color: "bg-blue-100 text-blue-600" },
      { label: "Разписание", icon: Calendar, to: "/schedule", color: "bg-emerald-100 text-emerald-600" },
      { label: "Отсъствия", icon: CalendarDays, to: "/absences", color: "bg-orange-100 text-orange-600" },
      { label: "Съобщения", icon: MessageSquare, to: "/messages", color: "bg-purple-100 text-purple-600" },
    ];

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
        <Breadcrumbs items={[{ label: "Табло" }]} />

        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary via-primary/90 to-primary/70 p-6 md:p-8">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2" />
          <div className="relative">
            <h1 className="text-2xl md:text-3xl font-bold text-white">
              {greeting}{firstName ? `, ${firstName}` : ""}! 👋
            </h1>
            <p className="text-primary-foreground/80 mt-1">Родител • {schoolCfg?.shortName ?? schoolCfg?.fullName ?? "Училище"}</p>
          </div>
        </div>

        {stats && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <StatCard title="Деца" value={stats.children} icon={Users} delay={0.1} />
            <StatCard title="Среден успех" value={stats.avg} icon={TrendingUp} to="/grades" delay={0.15} />
            <StatCard title="Отсъствия" value={stats.absences} icon={CalendarDays} to="/absences" delay={0.2} />
            <StatCard title="Похвали / забележки" value={`${stats.praise} / ${stats.warning}`} icon={ThumbsUp} to="/remarks" delay={0.25} />
          </motion.div>
        )}

        <QuickActions actions={parentQuickActions} />
      </motion.div>
    );
  }

  // ===== ADMIN VIEW =====
  if (primaryRole === "admin") {
    const adminQuickActions: QuickAction[] = [
      { label: "Потребители", icon: Users, to: "/admin/users", color: "bg-blue-100 text-blue-600" },
      { label: "Класове", icon: GraduationCap, to: "/admin/classes", color: "bg-emerald-100 text-emerald-600" },
      { label: "Разписание", icon: Calendar, to: "/admin/schedule", color: "bg-purple-100 text-purple-600" },
      { label: "Предмети", icon: ClipboardList, to: "/admin/subjects", color: "bg-orange-100 text-orange-600" },
      { label: "Заявки", icon: MessageSquare, to: "/admin/edit-requests", color: "bg-rose-100 text-rose-600" },
      { label: "Училище", icon: School, to: "/admin/school", color: "bg-cyan-100 text-cyan-600" },
    ];

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
        <Breadcrumbs items={[{ label: "Табло" }]} />

        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary via-primary/90 to-primary/70 p-6 md:p-8">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2" />
          <div className="relative">
            <h1 className="text-2xl md:text-3xl font-bold text-white">
              {greeting}{firstName ? `, ${firstName}` : ""}! 👋
            </h1>
            <p className="text-primary-foreground/80 mt-1">Администратор • {schoolCfg?.shortName ?? schoolCfg?.fullName ?? "Училище"}</p>
          </div>
        </div>

        {stats && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <StatCard title="Потребители" value={stats.users} icon={Users} to="/admin/users" delay={0.1} />
              <StatCard title="Класове" value={stats.classes} icon={GraduationCap} to="/admin/classes" delay={0.15} />
              <StatCard title="Предмети" value={stats.subjects} icon={ClipboardList} to="/admin/subjects" delay={0.2} />
              <StatCard title="Проведени часове" value={stats.lessons} icon={BookOpen} to="/lessons" delay={0.25} />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <StatCard title="Ученици" value={stats.students} icon={GraduationCap} to="/admin/students" delay={0.3} />
              <StatCard title="Активност" value="—" icon={TrendingUp} delay={0.35} />
            </motion.div>
          </>
        )}

        <QuickActions actions={adminQuickActions} />
      </motion.div>
    );
  }

  // ===== FALLBACK =====
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Табло" }]} />
      <Card>
        <CardContent className="p-12 text-center">
          <GraduationCap className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold">Добре дошли в Школо</h2>
          <p className="text-muted-foreground mt-2">Изберете раздел от страничното меню, за да започнете.</p>
        </CardContent>
      </Card>
    </div>
  );
}

function getWeekNumber(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const diff = now.getTime() - start.getTime();
  return Math.ceil(diff / (7 * 24 * 60 * 60 * 1000));
}
