import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Loader2, GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const signInSchema = z.object({
  email: z.string().trim().email("Невалиден имейл").max(255),
  password: z.string().min(6, "Минимум 6 символа").max(72),
});

const signUpSchema = signInSchema.extend({
  firstName: z.string().trim().min(1, "Задължително").max(50),
  lastName: z.string().trim().min(1, "Задължително").max(50),
  role: z.enum(["student", "teacher", "parent"]),
});

export default function Auth() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  if (loading) return null;
  if (session) return <Navigate to="/" replace />;

  const handleSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = signInSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
    if (!parsed.success) { toast.error(parsed.error.errors[0].message); return; }
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
    setSubmitting(false);
    if (error) { toast.error(error.message === "Invalid login credentials" ? "Грешен имейл или парола" : error.message); }
    else { toast.success("Успешен вход"); navigate("/"); }
  };

  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = signUpSchema.safeParse({
      email: fd.get("email"), password: fd.get("password"),
      firstName: fd.get("firstName"), lastName: fd.get("lastName"), role: fd.get("role"),
    });
    if (!parsed.success) { toast.error(parsed.error.errors[0].message); return; }
    setSubmitting(true);
    const { data: authData, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { emailRedirectTo: `${window.location.origin}/`, data: { first_name: parsed.data.firstName, last_name: parsed.data.lastName, role: parsed.data.role } },
    });
    if (error) {
      setSubmitting(false);
      if (error.message.includes("already registered")) toast.error("Този имейл вече е регистриран.");
      else if ((error as any).status === 422) toast.error("Грешка при регистрация. Проверете дали паролата е минимум 6 символа.");
      else toast.error(error.message);
      return;
    }
    if (authData?.user) {
      if (!authData.session && parsed.data.password) {
        const { data: sData } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
        if (sData?.session) await supabase.auth.setSession(sData.session);
      }
      await supabase.from("profiles").insert({ id: authData.user.id, email: parsed.data.email, first_name: parsed.data.firstName, last_name: parsed.data.lastName } as any);
      await supabase.from("user_roles").upsert({ user_id: authData.user.id, role: parsed.data.role }, { onConflict: "user_id,role" });
    }
    setSubmitting(false);
    toast.success("Регистрацията е успешна! Проверете имейла си.");
  };

  const handleResetPassword = async () => {
    const email = (document.getElementById("si-email") as HTMLInputElement)?.value;
    if (!email) { toast.error("Въведете имейл първо"); return; }
    setResetLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth` });
    setResetLoading(false);
    if (error) toast.error(error.message.includes("rate_limit") ? "Изчакайте малко преди нов опит" : "Грешка при изпращане.");
    else toast.success("Линк за възстановяване е изпратен на имейла ви");
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "linear-gradient(135deg, #fbfafa 0%, #f5f0ea 100%)" }}>
      <header className="px-6 py-4 border-b border-[#e8e0d5] bg-white">
        <div className="flex items-center gap-3">
          <div className="w-[42px] h-[42px] rounded-xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #dbb075, #d29948)" }}>
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <h1 className="m-0 text-[26px] text-[#686868] font-light">Школо</h1>
        </div>
      </header>

      <section className="py-9 px-6 text-center" style={{ background: "#fbfafa" }}>
        <div className="flex items-center justify-center gap-3">
          <i className="fa fa-sign-in text-[28px] text-[#d29948]" />
          <h2 className="m-0 text-[28px] text-[#686868] font-light">Вход в системата</h2>
        </div>
        <p className="text-[#a0a0a0] text-[15px] mt-2 mb-0">
          Влезте с вашия акаунт или създайте нов профил
        </p>
      </section>

      <section className="flex-1 flex items-center justify-center p-12">
        <Card className="w-full max-w-[520px] border-[#e8e0d5]" style={{ boxShadow: "0 8px 40px rgba(0,0,0,0.08)" }}>
          <CardHeader className="text-center border-b border-[#f0ebe4] px-7 py-6">
            <CardTitle className="text-[#686868] font-light text-2xl">Добре дошли</CardTitle>
            <CardDescription className="text-[#a0a0a0] text-sm">Влезте или създайте нов профил</CardDescription>
          </CardHeader>
          <CardContent className="p-7">
            <Tabs defaultValue="signin" className="w-full">
              <TabsList className="grid grid-cols-2 w-full mb-8 bg-[#f5f0ea] h-12">
                <TabsTrigger value="signin" className="text-base">Вход</TabsTrigger>
                <TabsTrigger value="signup" className="text-base">Регистрация</TabsTrigger>
              </TabsList>

              <TabsContent value="signin">
                <form onSubmit={handleSignIn} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="si-email" className="text-[#686868] font-normal text-[15px]">Имейл</Label>
                    <Input id="si-email" name="email" type="email" required autoComplete="email" className="h-12 text-base border-[#d99c4e]" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="si-password" className="text-[#686868] font-normal text-[15px]">Парола</Label>
                    <Input id="si-password" name="password" type="password" required autoComplete="current-password" className="h-12 text-base border-[#d99c4e]" />
                  </div>
                  <div className="text-right">
                    <button type="button" onClick={handleResetPassword} disabled={resetLoading} className="text-sm underline hover:no-underline text-[#a5732a] bg-transparent border-none cursor-pointer p-0">
                      <i className="fa fa-lock mr-1.5" />
                      {resetLoading ? "Изпращане..." : "Забравена парола?"}
                    </button>
                  </div>
                  <Button type="submit" disabled={submitting} className="w-full h-12 text-base font-semibold text-white border-none" style={{ background: "linear-gradient(135deg, #dbb075, #d29948)" }}>
                    {submitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <i className="fa fa-sign-in mr-2" />}
                    ВХОД
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form onSubmit={handleSignUp} className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="su-fn" className="text-[#686868] font-normal text-[15px]">Име</Label>
                      <Input id="su-fn" name="firstName" required className="h-12 text-base border-[#d99c4e]" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="su-ln" className="text-[#686868] font-normal text-[15px]">Фамилия</Label>
                      <Input id="su-ln" name="lastName" required className="h-12 text-base border-[#d99c4e]" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="su-email" className="text-[#686868] font-normal text-[15px]">Имейл</Label>
                    <Input id="su-email" name="email" type="email" required autoComplete="email" className="h-12 text-base border-[#d99c4e]" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="su-password" className="text-[#686868] font-normal text-[15px]">Парола</Label>
                    <Input id="su-password" name="password" type="password" required minLength={6} autoComplete="new-password" className="h-12 text-base border-[#d99c4e]" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="su-role" className="text-[#686868] font-normal text-[15px]">Роля</Label>
                    <Select name="role" defaultValue="student">
                      <SelectTrigger id="su-role" className="h-12 text-base border-[#d99c4e]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="student">Ученик</SelectItem>
                        <SelectItem value="parent">Родител</SelectItem>
                        <SelectItem value="teacher">Учител</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit" disabled={submitting} className="w-full h-12 text-base font-semibold text-white border-none" style={{ background: "linear-gradient(135deg, #dbb075, #d29948)" }}>
                    {submitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <i className="fa fa-user-plus mr-2" />}
                    СЪЗДАЙ ПРОФИЛ
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </section>

      <footer className="p-6 border-t border-[#e8e0d5] bg-white">
        <div className="text-center text-[#a0a0a0] text-[13px]">
          <i className="fa fa-graduation-cap text-[#d29948] mr-1.5" />
          &copy; {new Date().getFullYear()} Школо. Училищна система за управление.
        </div>
      </footer>
    </div>
  );
}
