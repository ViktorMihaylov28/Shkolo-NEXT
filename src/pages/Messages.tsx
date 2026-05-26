import { useEffect, useState, useRef } from "react";
import { Send } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export default function Messages() {
  const { user, primaryRole } = useAuth();
  const [contacts, setContacts] = useState<any[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [thread, setThread] = useState<any[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const loadContacts = async () => {
      // Get role-based contact IDs
      let allowedIds: string[] = [];
      if (primaryRole === "admin") {
        const { data } = await supabase.from("profiles")
          .select("id").neq("id", user.id).neq("first_name", "[Изтрит]");
        allowedIds = (data ?? []).map((p: any) => p.id);
      } else {
        // Get target roles based on current user's role
        let targetRoles: string[] = [];
        if (primaryRole === "student") {
          targetRoles = ["teacher", "admin"];
        } else if (primaryRole === "teacher") {
          // Teachers see: students they teach + other teachers + admin
          const { data: myClasses } = await supabase.from("schedule")
            .select("class_id").eq("teacher_id", user.id);
          const classIds = [...new Set((myClasses ?? []).map((s: any) => s.class_id))];
          const { data: theirStudents } = classIds.length
            ? await supabase.from("students").select("user_id").in("class_id", classIds)
            : { data: [] };
          const studentIds = (theirStudents ?? []).map((s: any) => s.user_id);
          // Get teachers + admins
          const { data: teacherAdminIds } = await supabase.from("user_roles")
            .select("user_id").in("role", ["teacher", "admin"]);
          const teacherAdminUserIds = (teacherAdminIds ?? []).map((r: any) => r.user_id);
          allowedIds = [...new Set([...studentIds, ...teacherAdminUserIds])];
        } else {
          // parent: show teachers + admin
          targetRoles = ["teacher", "admin"];
        }
        if (targetRoles.length > 0) {
          const { data: roleIds } = await supabase.from("user_roles")
            .select("user_id").in("role", targetRoles);
          allowedIds = [...new Set((roleIds ?? []).map((r: any) => r.user_id))];
        }
      }
      // Fetch profiles for allowed IDs
      if (allowedIds.length > 0) {
        const { data } = await supabase.from("profiles")
          .select("id, first_name, last_name, email")
          .in("id", allowedIds).neq("first_name", "[Изтрит]")
          .order("first_name");
        setContacts(data ?? []);
      } else {
        setContacts([]);
      }
      setLoading(false);
    };
    loadContacts();
  }, [user, primaryRole]);

  useEffect(() => {
    if (!user || !active) { setThread([]); return; }
    const load = async () => {
      const { data } = await supabase.from("messages").select("*")
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${active}),and(sender_id.eq.${active},recipient_id.eq.${user.id})`)
        .order("created_at");
      setThread(data ?? []);
      // mark unread as read
      await supabase.from("messages").update({ read_at: new Date().toISOString() })
        .eq("recipient_id", user.id).eq("sender_id", active).is("read_at", null);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    };
    load();
    // Poll for new messages every 5s (realtime not available locally)
    const interval = setInterval(async () => {
      const { data } = await supabase.from("messages").select("*")
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${active}),and(sender_id.eq.${active},recipient_id.eq.${user.id})`)
        .order("created_at");
      if (data) {
        setThread((prev) => {
          if (prev.length !== data.length || data.some((m: any, i: number) => m.id !== prev[i]?.id)) {
            // mark new messages as read
            supabase.from("messages").update({ read_at: new Date().toISOString() })
              .eq("recipient_id", user.id).eq("sender_id", active).is("read_at", null).then();
            setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
            return data;
          }
          return prev;
        });
      }
    }, 5000);
    return () => { clearInterval(interval); };
  }, [user, active]);

  const send = async () => {
    if (!body.trim() || !active || !user) return;
    if (body.length > 2000) { toast.error("Съобщението е твърде дълго"); return; }
    const { error } = await supabase.from("messages").insert({
      sender_id: user.id, recipient_id: active, body: body.trim(),
    });
    if (error) toast.error(error.message);
    else setBody("");
  };

  const activeContact = contacts.find((c) => c.id === active);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Съобщения</h1>
        <p className="text-muted-foreground mt-1">Чат с учители, ученици и родители</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 h-[600px]">
        <Card className="overflow-hidden flex flex-col">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base">Контакти</CardTitle>
          </CardHeader>
          <div className="flex-1 overflow-y-auto p-2">
            {loading ? <div className="space-y-2 p-2">{Array.from({length:5}).map((_,i)=><Skeleton key={i} className="h-12" />)}</div> :
              <Select value={active ?? ""} onValueChange={setActive}>
                <SelectTrigger className="mb-2"><SelectValue placeholder="Избери получател" /></SelectTrigger>
                <SelectContent>
                  {contacts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
            <div className="space-y-1 mt-2">
              {contacts.slice(0, 20).map((c) => (
                <button key={c.id} onClick={() => setActive(c.id)}
                  className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors ${active === c.id ? "bg-primary-soft" : "hover:bg-muted"}`}>
                  <Avatar className="h-8 w-8"><AvatarFallback className="text-xs bg-primary/10 text-primary">{c.first_name?.[0]}{c.last_name?.[0]}</AvatarFallback></Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{c.first_name} {c.last_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{c.email}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </Card>

        <Card className="flex flex-col overflow-hidden">
          {activeContact ? (
            <>
              <CardHeader className="border-b py-3">
                <CardTitle className="text-base">{activeContact.first_name} {activeContact.last_name}</CardTitle>
              </CardHeader>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/20">
                {thread.length === 0 ? (
                  <p className="text-center text-muted-foreground text-sm py-12">Няма съобщения. Започнете разговор!</p>
                ) : thread.map((m) => {
                  const mine = m.sender_id === user!.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${mine ? "bg-primary text-primary-foreground" : "bg-card border"}`}>
                        <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
                        <p className={`text-[10px] mt-1 ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{formatDateTime(m.created_at)}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
              <CardContent className="border-t p-3">
                <div className="flex gap-2">
                  <Textarea value={body} onChange={(e) => setBody(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                    placeholder="Напишете съобщение…" rows={1} className="resize-none min-h-[40px]" maxLength={2000} />
                  <Button onClick={send} size="icon"><Send className="h-4 w-4" /></Button>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="flex-1 flex items-center justify-center text-muted-foreground">
              Изберете контакт, за да започнете разговор
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
