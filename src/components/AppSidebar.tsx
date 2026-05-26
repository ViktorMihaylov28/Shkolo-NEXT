import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard, BookOpen, CalendarDays, Calendar, FileText, MessageSquare,
  Users, GraduationCap, BarChart3, ClipboardList, UserCog, ThumbsUp, NotebookPen, CalendarRange, Library,
  UserCheck, ChevronDown, School, ChevronRight, Building2, Home, BookMarked,
  LineChart, Settings, LogOut, Award,
} from "lucide-react";
import { useAuth, AppRole } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { fetchTeacherScheduleEntries, USER_TITLE_LABEL } from "@/lib/school";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
  SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarSeparator,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface NavItem {
  title: string;
  url: string;
  icon: typeof LayoutDashboard;
  roles: AppRole[];
}

const NAV_ITEMS: NavItem[] = [
  { title: "Табло", url: "/", icon: LayoutDashboard, roles: ["admin", "teacher", "parent"] },
  { title: "Начало", url: "/", icon: LayoutDashboard, roles: ["student"] },
  { title: "Оценки", url: "/grades", icon: BookOpen, roles: ["student", "parent"] },
  { title: "Отсъствия", url: "/absences", icon: CalendarDays, roles: ["student", "parent"] },
  { title: "Отзиви", url: "/remarks", icon: ThumbsUp, roles: ["student", "parent"] },
  { title: "Програма", url: "/schedule", icon: Calendar, roles: ["student", "parent"] },
  { title: "Учебна програма", url: "/curriculum", icon: Library, roles: ["student", "parent"] },
  { title: "Теми", url: "/topics", icon: BookOpen, roles: ["student", "parent"] },
  { title: "Домашни", url: "/homework", icon: FileText, roles: ["student", "parent"] },
  { title: "Съобщения", url: "/messages", icon: MessageSquare, roles: ["student", "parent"] },
  { title: "Училище", url: "/school-info", icon: School, roles: ["student", "parent"] },
  { title: "Потребители", url: "/admin/users", icon: Users, roles: ["admin"] },
  { title: "Ученици", url: "/admin/students", icon: GraduationCap, roles: ["admin"] },
  { title: "Класове", url: "/admin/classes", icon: BookOpen, roles: ["admin"] },
  { title: "Предмети", url: "/admin/subjects", icon: ClipboardList, roles: ["admin"] },
  { title: "Програма (по класове)", url: "/admin/schedule", icon: Calendar, roles: ["admin"] },
  { title: "Учебни програми", url: "/admin/curriculum", icon: Library, roles: ["admin"] },
  { title: "Срокове и ваканции", url: "/admin/terms", icon: CalendarRange, roles: ["admin"] },
  { title: "Роли", url: "/admin/roles", icon: UserCog, roles: ["admin"] },
];

interface CollapsibleGroup {
  label: string;
  icon: typeof LayoutDashboard;
  items: { title: string; url: string }[];
}

function NavItemLink({
  icon: Icon, label, to, isActive, collapsed,
}: {
  icon: typeof LayoutDashboard;
  label: string;
  to: string;
  isActive?: boolean;
  collapsed: boolean;
}) {
  return (
    <SidebarMenuButton
      asChild
      isActive={isActive}
      className={`relative ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "hover:bg-sidebar-accent/50"} group`}
    >
      <NavLink to={to} end>
        {isActive && (
          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r-full" />
        )}
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span>{label}</span>}
      </NavLink>
    </SidebarMenuButton>
  );
}

function CollapsibleNavGroup({
  label, icon: Icon, items, collapsed, location,
}: {
  label: string;
  icon: typeof LayoutDashboard;
  items: { title: string; url: string }[];
  collapsed: boolean;
  location: any;
}) {
  const [open, setOpen] = useState(false);

  if (collapsed) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton asChild>
          <NavLink to={items[0]?.url ?? "#"}>
            <Icon className="h-4 w-4 shrink-0" />
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton className="flex items-center gap-2 w-full group">
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 text-left">{label}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
          >
            <SidebarMenuSub>
              {items.map((item) => {
                const active = location.pathname === item.url;
                return (
                  <SidebarMenuSubItem key={item.url}>
                    <SidebarMenuSubButton asChild isActive={active}>
                      <NavLink
                        to={item.url}
                        end
                        className={`relative ${active ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : ""}`}
                      >
                        {active && (
                          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-primary rounded-r-full" />
                        )}
                        {item.title}
                      </NavLink>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                );
              })}
            </SidebarMenuSub>
          </motion.div>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { user, roles, userTitle, signOut } = useAuth();
  const location = useLocation();
  const [profile, setProfile] = useState<{ first_name: string; last_name: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle()
      .then(({ data }) => setProfile(data));
  }, [user]);

  const isStudent = roles.includes("student");
  const isTeacher = roles.includes("teacher");
  const isAdmin = roles.includes("admin");

  const [teacherClasses, setTeacherClasses] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!(isTeacher || isAdmin) || !user) return;
    (async () => {
      const data = await fetchTeacherScheduleEntries(supabase, user.id, "class_id, classes(name)");
      const seen = new Set<string>();
      const cls: { id: string; name: string }[] = [];
      (data ?? []).forEach((s: any) => {
        if (!seen.has(s.class_id)) {
          seen.add(s.class_id);
          cls.push({ id: s.class_id, name: s.classes?.name ?? "?" });
        }
      });
      cls.sort((a, b) => a.name.localeCompare(b.name));
      setTeacherClasses(cls);
    })();
  }, [isTeacher, isAdmin, user]);

  const visible = NAV_ITEMS.filter((item) => item.roles.some((r) => roles.includes(r)));

  const initials = profile
    ? `${profile.first_name[0] ?? ""}${profile.last_name[0] ?? ""}`.toUpperCase() || "Ш"
    : "Ш";
  const fullName = profile ? `${profile.first_name} ${profile.last_name}`.trim() || user?.email : user?.email;

  // ---- TEACHER/ADMIN SIDEBAR ----
  if (isTeacher || isAdmin) {
    const diaryItems = [
      { title: "Моят час", url: "/my-lesson" },
      ...teacherClasses.map((c) => ({ title: c.name, url: `/class/${c.id}` })),
    ];
    const statsItems = [
      { title: "Мои часове", url: "/teacher/stats" },
      { title: "Училище", url: "/teacher/school-stats" },
      { title: "Паралелки", url: "/teacher/classes-stats" },
      { title: "Учители", url: "/teacher/teachers-stats" },
      { title: "Ученици", url: "/teacher/students-stats" },
    ];
    const adminItems = [
      { title: "Потребители", url: "/admin/users" },
      { title: "Ученици", url: "/admin/students" },
      { title: "Класове", url: "/admin/classes" },
      { title: "Предмети", url: "/admin/subjects" },
      { title: "Програма (по класове)", url: "/admin/schedule" },
      { title: "Разписания", url: "/admin/schedules" },
      { title: "Учебни програми", url: "/admin/curriculum" },
      { title: "Срокове и ваканции", url: "/admin/terms" },
      { title: "Заявки за редакция", url: "/admin/edit-requests" },
      { title: "Роли", url: "/admin/roles" },
      { title: "Училище", url: "/admin/school" },
      { title: "Виж училище", url: "/school-info" },
    ];

    const homeActive = location.pathname === "/";

    return (
      <Sidebar collapsible="icon" className="border-r border-sidebar-border">
        <SidebarHeader className="border-b border-sidebar-border p-4">
          <div className="flex items-center gap-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="h-9 w-9 rounded-lg gradient-primary flex items-center justify-center shrink-0 shadow-md cursor-pointer">
                  <GraduationCap className="h-5 w-5 text-primary-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="font-medium">{fullName}</span>
                    <span className="text-xs text-muted-foreground">{user?.email}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  Изход
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {!collapsed && (
              <div className="flex flex-col">
                <span className="font-bold text-sidebar-foreground leading-tight">Школо</span>
                <span className="text-xs text-muted-foreground">{userTitle ? USER_TITLE_LABEL[userTitle] : isAdmin ? "Администратор" : "Учител"}</span>
              </div>
            )}
          </div>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {/* Начало */}
                <SidebarMenuItem>
                  <NavItemLink icon={LayoutDashboard} label="Начало" to="/" isActive={homeActive} collapsed={collapsed} />
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarSeparator />

          {/* Учебна част */}
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><BookMarked className="h-3.5 w-3.5" /> Учебна част</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                <CollapsibleNavGroup label="Дневник" icon={BookOpen} items={diaryItems} collapsed={collapsed} location={location} />
                <SidebarMenuItem>
                  <NavItemLink icon={Calendar} label="Разписание" to="/schedule" isActive={location.pathname === "/schedule"} collapsed={collapsed} />
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <NavItemLink icon={FileText} label="Моите часове" to="/lessons" isActive={location.pathname === "/lessons"} collapsed={collapsed} />
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarSeparator />

          {/* Анализи */}
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><LineChart className="h-3.5 w-3.5" /> Анализи</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                <CollapsibleNavGroup label="Статистики" icon={BarChart3} items={statsItems} collapsed={collapsed} location={location} />
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarSeparator />

          {/* Администрация */}
          {isAdmin && (
            <SidebarGroup>
              {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><Settings className="h-3.5 w-3.5" /> Администрация</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  <CollapsibleNavGroup label="Администрация" icon={Settings} items={adminItems} collapsed={collapsed} location={location} />
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}

          <SidebarSeparator />

          {/* Профил */}
          {user && (
            <SidebarGroup>
              {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><UserCog className="h-3.5 w-3.5" /> Профил</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <NavItemLink
                      icon={UserCog}
                      label="Моят профил"
                      to={`/teacher-profile/${user.id}`}
                      isActive={location.pathname === `/teacher-profile/${user.id}`}
                      collapsed={collapsed}
                    />
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={signOut}
                    >
                      <button className="flex items-center gap-2 w-full">
                        <LogOut className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>Изход</span>}
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>
      </Sidebar>
    );
  }

  // ---- STUDENT/PARENT SIDEBAR ----
  const diary = visible.filter((i) => ["/grades", "/absences", "/remarks"].includes(i.url));
  const main = visible.filter((i) => !i.url.startsWith("/admin") && (isStudent ? !diary.includes(i) : true));
  const admin = visible.filter((i) => i.url.startsWith("/admin"));

  const renderItem = (item: NavItem) => {
    const active = location.pathname === item.url;
    return (
      <SidebarMenuItem key={item.url}>
        <SidebarMenuButton
          asChild
          isActive={active}
          className={`relative ${active ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "hover:bg-sidebar-accent/50"}`}
        >
          <NavLink to={item.url} end>
            {active && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r-full" />
            )}
            <item.icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{item.title}</span>}
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="h-9 w-9 rounded-lg gradient-primary flex items-center justify-center shrink-0 shadow-md cursor-pointer">
                <GraduationCap className="h-5 w-5 text-primary-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="font-medium">{fullName}</span>
                  <span className="text-xs text-muted-foreground">{user?.email}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive">
                <LogOut className="h-4 w-4 mr-2" />
                Изход
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {!collapsed && (
            <div className="flex flex-col">
              <span className="font-bold text-sidebar-foreground leading-tight">Школо</span>
              <span className="text-xs text-muted-foreground">Учебна платформа</span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        {/* Основни */}
        <SidebarGroup>
          {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><Home className="h-3.5 w-3.5" /> Основни</SidebarGroupLabel>}
          <SidebarGroupContent>
            <SidebarMenu>{main.map(renderItem)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />

        {/* Дневник */}
        {isStudent && diary.length > 0 && (
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><BookMarked className="h-3.5 w-3.5" /> Дневник</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>{diary.map(renderItem)}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Профил */}
        {isStudent && user && (
          <>
            <SidebarSeparator />
            <SidebarGroup>
              {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><UserCog className="h-3.5 w-3.5" /> Профил</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={location.pathname === `/student/${user.id}`}
                      className={`relative ${location.pathname === `/student/${user.id}` ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "hover:bg-sidebar-accent/50"}`}
                    >
                      <NavLink to={`/student/${user.id}`} end>
                        {location.pathname === `/student/${user.id}` && (
                          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r-full" />
                        )}
                        <UserCog className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>Моят профил</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={signOut}
                    >
                      <button className="flex items-center gap-2 w-full">
                        <LogOut className="h-4 w-4 shrink-0" />
                        {!collapsed && <span>Изход</span>}
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}

        {admin.length > 0 && (
          <>
            <SidebarSeparator />
            <SidebarGroup>
              {!collapsed && <SidebarGroupLabel className="flex items-center gap-1.5"><Settings className="h-3.5 w-3.5" /> Администрация</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>{admin.map(renderItem)}</SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
