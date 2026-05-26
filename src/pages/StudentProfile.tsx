import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate, formatDateTime } from "@/lib/school";
import { User, ShieldCheck, CalendarDays, Clock, Palette, Mail, Phone, MapPin } from "lucide-react";

export default function StudentProfile() {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser, primaryRole } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [studentData, setStudentData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [bwDiary, setBwDiary] = useState(false);
  const [lang, setLang] = useState("bg");

  const isOwn = currentUser?.id === id;
  const canViewAdmin = primaryRole === "admin";

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      const [{ data: prof }, { data: stud }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", id).single(),
        supabase.from("students").select("*, classes(name, school_year)").eq("user_id", id).maybeSingle(),
      ]);
      setProfile(prof);
      setStudentData(stud);
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <div className="space-y-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (!profile) return <p className="text-center text-muted-foreground py-12">Потребителят не е намерен</p>;

  const fullName = `${profile.first_name ?? ""} ${profile.middle_name ?? ""} ${profile.last_name ?? ""}`.trim() || "Без име";

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-2xl font-bold shrink-0">
          {profile.first_name?.[0]}{profile.last_name?.[0]}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-3xl font-bold tracking-tight truncate">{fullName}</h1>
          <p className="text-muted-foreground">
            {studentData?.classes?.name ? `${studentData.classes.name} клас` : "Ученик"} · {profile.email}
          </p>
        </div>
        {canViewAdmin && (
          <Button variant="outline" onClick={() => navigate(`/admin/student/${id}`)}>
            <ShieldCheck className="h-4 w-4 mr-2" />
            Административен профил
          </Button>
        )}
      </div>

      {/* Основни данни */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            Основни данни
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Име</span>
              <p className="font-medium">{profile.first_name ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Презиме</span>
              <p className="font-medium">{profile.middle_name ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Фамилия</span>
              <p className="font-medium">{profile.last_name ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" /> Телефон</span>
              <p className="font-medium">{profile.phone ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="h-3 w-3" /> Имейл адрес</span>
              <p className="font-medium">{profile.email ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Потребителско име</span>
              <p className="font-medium">{profile.username ?? profile.email?.split("@")[0] ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground flex items-center gap-1"> Пол</span>
              <p className="font-medium">
                {profile.gender === "male" ? "Мъж" : profile.gender === "female" ? "Жена" : "—"}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Дата на раждане</span>
              <p className="font-medium">{profile.birth_date ? formatDate(profile.birth_date) : "—"}</p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <span className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="h-3 w-3" /> Място на раждане</span>
              <p className="font-medium">{profile.birth_place ?? "—"}</p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Създаден на</span>
              <p className="font-medium">{profile.created_at ? formatDateTime(profile.created_at) : "—"}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Последни влизания */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Последни влизания
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {profile.last_sign_in_at
              ? `Последно влизане: ${formatDate(profile.last_sign_in_at)}`
              : "Няма данни за влизания"}
          </p>
        </CardContent>
      </Card>

      {/* Системни настройки */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            Системни настройки
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="bw-diary" className="font-medium">Черно-бял дневник</Label>
              <p className="text-xs text-muted-foreground">Премахва цветовете от дневника</p>
            </div>
            <Switch id="bw-diary" checked={bwDiary} onCheckedChange={setBwDiary} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor="lang" className="font-medium">Настройка на езика</Label>
              <p className="text-xs text-muted-foreground">Език на интерфейса</p>
            </div>
            <Select value={lang} onValueChange={setLang}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bg">Български</SelectItem>
                <SelectItem value="en">English</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
