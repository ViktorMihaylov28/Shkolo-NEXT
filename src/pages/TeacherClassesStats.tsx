import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

export default function TeacherClassesStats() {
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("classes").select("id, name, school_year").order("name");
      if (data) {
        const enriched = await Promise.all(data.map(async (c) => {
          const { count: students } = await supabase.from("students").select("id", { count: "exact", head: true }).eq("class_id", c.id);
          return { ...c, students: students ?? 0 };
        }));
        setClasses(enriched);
      }
      setLoading(false);
    })();
  }, []);

  if (loading) return <div className="grid grid-cols-3 gap-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>;
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold tracking-tight">Паралелки</h1><p className="text-muted-foreground mt-1">{classes.length} класа</p></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {classes.map((c) => (
          <Link key={c.id} to={`/class/${c.id}`}>
            <Card className="hover:shadow-elegant transition-shadow cursor-pointer h-full">
              <CardHeader>
                <CardTitle>{c.name}</CardTitle>
                <CardDescription>{c.school_year}</CardDescription>
              </CardHeader>
              <CardContent>
                <Badge variant="secondary">{c.students} ученици</Badge>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
