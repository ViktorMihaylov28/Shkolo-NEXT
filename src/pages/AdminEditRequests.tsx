import { useEffect, useState } from "react";
import { Check, X, Loader2, Clock, MessageSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { fetchEditRequests, saveEditRequests } from "@/lib/editRequests";
import type { EditRequest } from "@/lib/editRequests";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export default function AdminEditRequests() {
  const { user, primaryRole } = useAuth();
  const [requests, setRequests] = useState<EditRequest[]>([]);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [approveNote, setApproveNote] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const reqs = await fetchEditRequests(supabase);
    setRequests(reqs.filter((r) => r.status === "pending"));
    const userIds = reqs.map((r) => r.userId);
    if (userIds.length > 0) {
      const { data } = await supabase.from("profiles").select("id, first_name, last_name, email").in("id", userIds);
      const map: Record<string, any> = {};
      (data ?? []).forEach((p: any) => { map[p.id] = p; });
      setProfiles(map);
    }
    setLoading(false);
  };

  useEffect(() => { if (primaryRole === "admin") load(); }, [primaryRole]);

  const handleApprove = async (req: EditRequest) => {
    setBusyId(req.userId);
    await supabase.from("profiles").update({
      ...(req.firstName ? { first_name: req.firstName } : {}),
      ...(req.lastName ? { last_name: req.lastName } : {}),
      ...(req.email ? { email: req.email } : {}),
    } as any).eq("id", req.userId);
    const meta = getProfileMeta(req.userId);
    meta.middle_name = req.middleName || "";
    meta.phone = req.phone || "";
    localStorage.setItem(`profile_meta_${req.userId}`, JSON.stringify(meta));
    req.status = "approved";
    req.adminNote = approveNote[req.userId] || "";
    const all = await fetchEditRequests(supabase);
    const idx = all.findIndex((r) => r.userId === req.userId && r.status === "pending");
    if (idx >= 0) all[idx] = req;
    else all.push(req);
    await saveEditRequests(supabase, all);
    toast.success("Заявката е одобрена");
    setBusyId(null);
    load();
  };

  const handleReject = async (req: EditRequest) => {
    setBusyId(req.userId);
    req.status = "rejected";
    req.adminNote = approveNote[req.userId] || "";
    const all = await fetchEditRequests(supabase);
    const idx = all.findIndex((r) => r.userId === req.userId && r.status === "pending");
    if (idx >= 0) all[idx] = req;
    else all.push(req);
    await saveEditRequests(supabase, all);
    toast.success("Заявката е отхвърлена");
    setBusyId(null);
    load();
  };

  if (primaryRole !== "admin") return <p className="text-center text-muted-foreground py-12">Само администратори</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Заявки за редакция</h1>
        <p className="text-muted-foreground mt-1">Учителите могат да подават заявки за промяна на данните си. Одобрете или отхвърлете.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Чакащи заявки</CardTitle><CardDescription>{requests.length} неприключени</CardDescription></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-32" /> : requests.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">Няма чакащи заявки</p>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => {
                const p = profiles[req.userId];
                return (
                  <div key={req.userId} className="p-4 rounded-lg border space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{p?.first_name ?? "?"} {p?.last_name ?? "?"}</p>
                        <p className="text-xs text-muted-foreground">{p?.email}</p>
                      </div>
                      <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" />{new Date(req.createdAt).toLocaleDateString("bg-BG")}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                      <div><span className="text-muted-foreground">Име:</span> {req.firstName || "—"}</div>
                      <div><span className="text-muted-foreground">Презиме:</span> {req.middleName || "—"}</div>
                      <div><span className="text-muted-foreground">Фамилия:</span> {req.lastName || "—"}</div>
                      <div><span className="text-muted-foreground">Телефон:</span> {req.phone || "—"}</div>
                      <div className="col-span-2"><span className="text-muted-foreground">Имейл:</span> {req.email || "—"}</div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs flex items-center gap-1"><MessageSquare className="h-3 w-3" /> Бележка (по желание)</Label>
                      <Input value={approveNote[req.userId] ?? ""} onChange={(e) => setApproveNote({ ...approveNote, [req.userId]: e.target.value })} placeholder="..." className="text-sm" />
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleApprove(req)} disabled={busyId === req.userId}>
                        {busyId === req.userId ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                        Одобри
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleReject(req)} disabled={busyId === req.userId}>
                        <X className="h-4 w-4 mr-1" /> Отхвърли
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function getProfileMeta(userId: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(`profile_meta_${userId}`) ?? "{}");
  } catch { return {}; }
}
