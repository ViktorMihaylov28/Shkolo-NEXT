import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export default function TeacherStudentsStats() {
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      // Only show users with role = 'student'
      const { data: validRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "student");
      const validIds = new Set((validRoles ?? []).map((r: any) => r.user_id));

      const { data: studs } = await supabase
        .from("students")
        .select("user_id, class_id, classes(name)");
      const filtered = (studs ?? []).filter((s: any) => validIds.has(s.user_id));
      const ids = [...new Set(filtered.map((s) => s.user_id))];
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, first_name, last_name")
        .in("id", ids);
      const profMap = Object.fromEntries((profs ?? []).map((p) => [p.id, p]));
      setStudents(filtered.map((s) => ({ ...s, profiles: profMap[s.user_id] ?? null })));
      setLoading(false);
    })();
  }, []);

  if (loading) return <Skeleton className="h-64" />;
  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Статистики", href: "/teacher/stats" }, { label: "Ученици" }]} />
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Ученици</h1>
        <p className="text-muted-foreground mt-1">{students.length} души</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {students.map((s) => (
          <Card key={s.user_id}>
            <CardContent className="p-4 flex items-center gap-3">
              <Avatar>
                <AvatarFallback className="bg-primary text-primary-foreground">
                  {(s.profiles?.first_name?.[0] ?? "") + (s.profiles?.last_name?.[0] ?? "")}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">
                  {(s.profiles?.first_name ?? "") + " " + (s.profiles?.last_name ?? "")}
                </p>
                {s.classes && <Badge variant="secondary" className="text-xs">{s.classes.name}</Badge>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
