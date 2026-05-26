import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ROLES, ROLE_LABEL } from "@/lib/constants";

export default function AdminRoles() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("*").neq("first_name", "[Изтрит]").order("first_name"),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    const roleMap: Record<string, string[]> = {};
    (roles ?? []).forEach((r) => {
      roleMap[r.user_id] ??= [];
      roleMap[r.user_id].push(r.role);
    });
    setUsers((profiles ?? []).map((p) => ({ ...p, roles: roleMap[p.id] ?? [] })));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const toggle = async (userId: string, role: string, has: boolean) => {
    if (has) {
      const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role as any);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: role as any });
      if (error) return toast.error(error.message);
    }
    toast.success("Ролята е обновена");
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Роли и права</h1>
        <p className="text-muted-foreground mt-1">Назначаване на роли на потребителите</p>
      </div>
      <Card>
        <CardHeader><CardTitle>Управление</CardTitle><CardDescription>Кликнете върху роля, за да я добавите/премахнете</CardDescription></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-64" /> : (
            <div className="space-y-2">
              {users.map((u) => (
                <div key={u.id} className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg border">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">{u.first_name} {u.last_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{u.email} {u.created_at && <span className="ml-2">· {formatDateTime(u.created_at)}</span>}</p>
                  </div>
                  <div className="flex gap-1 flex-wrap">
                    {ROLES.map((r) => {
                      const has = u.roles.includes(r);
                      return (
                        <Button key={r} size="sm" variant={has ? "default" : "outline"} onClick={() => toggle(u.id, r, has)}>
                          {ROLE_LABEL[r]}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
