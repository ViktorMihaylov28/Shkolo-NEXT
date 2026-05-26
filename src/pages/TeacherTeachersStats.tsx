import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

export default function TeacherTeachersStats() {
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data: roles } = await supabase.from("user_roles").select("user_id").eq("role", "teacher");
      const ids = (roles ?? []).map((r: any) => r.user_id);
      if (ids.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id, first_name, last_name").in("id", ids).order("first_name");
        setTeachers(profs ?? []);
      }
      setLoading(false);
    })();
  }, []);

  if (loading) return <Skeleton className="h-64" />;
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold tracking-tight">Учители</h1><p className="text-muted-foreground mt-1">{teachers.length} души</p></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {teachers.map((t) => (
          <Card key={t.id}>
            <CardContent className="p-4 flex items-center gap-3">
              <Avatar><AvatarFallback className="bg-primary text-primary-foreground">{t.first_name?.[0]}{t.last_name?.[0]}</AvatarFallback></Avatar>
              <div><p className="font-medium">{t.first_name} {t.last_name}</p></div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
