import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { refreshTimeSlots, fetchSchoolConfig } from "@/lib/school";

export type AppRole = "admin" | "teacher" | "parent" | "student";
export type UserTitle = "director" | "deputy_director" | null;

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  primaryRole: AppRole | null;
  userTitle: UserTitle;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ROLE_PRIORITY: AppRole[] = ["admin", "teacher", "parent", "student"];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [userTitle, setUserTitle] = useState<UserTitle>(null);
  const [loading, setLoading] = useState(true);

  const fetchRoles = async (userId: string) => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    setRoles((data?.map((r) => r.role as AppRole)) ?? []);
  };

  const fetchTitle = async (userId: string) => {
    try {
      const cfg = await fetchSchoolConfig(supabase);
      if (cfg.directorId === userId) setUserTitle("director");
      else if (cfg.deputyDirectorIds?.includes(userId)) setUserTitle("deputy_director");
      else setUserTitle(null);
    } catch { setUserTitle(null); }
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        setTimeout(() => { fetchRoles(sess.user.id); fetchTitle(sess.user.id); }, 0);
      } else {
        setRoles([]);
        setUserTitle(null);
      }
    });

    supabase.auth.getSession().then(({ data: { session: sess } }) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        Promise.all([fetchRoles(sess.user.id), fetchTitle(sess.user.id)]).finally(() => setLoading(false));
        refreshTimeSlots();
      } else setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const primaryRole = ROLE_PRIORITY.find((r) => roles.includes(r)) ?? null;

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ session, user, roles, primaryRole, userTitle, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
