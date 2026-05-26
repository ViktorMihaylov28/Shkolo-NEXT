import { ReactNode, useEffect, useState, useCallback } from "react";
import { LogOut, Bell, GraduationCap, MessageSquare } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABEL } from "@/lib/constants";

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, primaryRole, signOut } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<{ first_name: string; last_name: string } | null>(null);
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState<any[]>([]);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const { count } = await supabase.from("messages").select("id", { count: "exact", head: true })
      .eq("recipient_id", user.id).is("read_at", null);
    setUnread(count ?? 0);
    const { data } = await supabase.from("messages").select(`
      id, body, created_at, sender_id,
      sender:profiles!sender_id(first_name, last_name)
    `)
      .eq("recipient_id", user.id).is("read_at", null)
      .order("created_at", { ascending: false }).limit(5);
    if (data) setNotifications(data);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle()
      .then(({ data }) => setProfile(data));
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [user, fetchNotifications]);

  const markReadAndGo = async (msgId: string) => {
    await supabase.from("messages").update({ read_at: new Date().toISOString() }).eq("id", msgId);
    fetchNotifications();
    navigate("/messages");
  };

  const initials = profile
    ? `${profile.first_name[0] ?? ""}${profile.last_name[0] ?? ""}`.toUpperCase() || "У"
    : "У";
  const fullName = profile ? `${profile.first_name} ${profile.last_name}`.trim() || user?.email : user?.email;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-muted/30">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top bar */}
          <header
            className="h-16 border-b bg-background/95 backdrop-blur sticky top-0 z-10 flex items-center justify-between px-4 md:px-6"
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger />
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "linear-gradient(135deg, #dbb075, #d29948)" }}>
                  <GraduationCap className="h-4 w-4 text-white" />
                </div>
                <span className="text-lg font-semibold tracking-tight" style={{ color: "#686868" }}>Школо</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right mr-1">
                <p className="text-sm font-medium leading-none">{fullName}</p>
                {primaryRole && (
                  <p className="text-xs text-muted-foreground mt-0.5">{ROLE_LABEL[primaryRole]}</p>
                )}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative">
                    <Bell className="h-5 w-5" style={{ color: "#d29948" }} />
                    {unread > 0 && (
                      <Badge variant="destructive" className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px]">
                        {unread}
                      </Badge>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 max-h-96 overflow-y-auto">
                  <DropdownMenuLabel>
                    <div className="flex items-center justify-between">
                      <span>Нотификации</span>
                      {unread > 0 && <span className="text-xs text-muted-foreground">{unread} нови</span>}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {notifications.length === 0 ? (
                    <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                      Няма нови нотификации
                    </div>
                  ) : notifications.map((n) => (
                    <DropdownMenuItem key={n.id} className="cursor-pointer py-3 px-3 items-start" onClick={() => markReadAndGo(n.id)}>
                      <div className="flex gap-3 w-full min-w-0">
                        <Avatar className="h-8 w-8 mt-0.5 shrink-0">
                          <AvatarFallback className="text-xs bg-primary/10 text-primary">
                            {(n.sender?.first_name?.[0] || '') + (n.sender?.last_name?.[0] || '')}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">
                            {n.sender?.first_name} {n.sender?.last_name}
                          </p>
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                            {n.body}
                          </p>
                          <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                            {new Date(n.created_at).toLocaleString("bg-BG")}
                          </p>
                        </div>
                      </div>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/messages")} className="cursor-pointer justify-center text-sm text-primary font-medium">
                    <MessageSquare className="h-4 w-4 mr-2" />
                    Всички съобщения
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-9 px-2">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary text-primary-foreground text-sm font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span className="font-medium">{fullName}</span>
                      <span className="text-xs text-muted-foreground">{user?.email}</span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut} className="cursor-pointer">
                    <LogOut className="h-4 w-4 mr-2" />
                    Изход
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Main */}
          <main className="flex-1 p-4 md:p-6 lg:p-8">{children}</main>

          {/* Footer */}
          <footer className="border-t py-4 px-6 text-center text-xs text-muted-foreground">
            <i className="fa fa-graduation-cap" style={{ color: "#d29948", marginRight: 6 }}></i>
            &copy; {new Date().getFullYear()} Школо. Училищна система за управление.
          </footer>
        </div>
      </div>
    </SidebarProvider>
  );
}
