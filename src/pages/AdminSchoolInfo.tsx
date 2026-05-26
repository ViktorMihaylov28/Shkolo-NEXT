import { useEffect, useState } from "react";
import { Save, Loader2, Building2, MapPin, Phone, Globe, Mail, Banknote, UserCog, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SchoolConfig, fetchSchoolConfig, saveSchoolConfig, SCHOOL_CFG_ID } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export default function AdminSchoolInfo() {
  const [cfg, setCfg] = useState<SchoolConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profiles, setProfiles] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const c = await fetchSchoolConfig(supabase);
      setCfg(c);
      const { data } = await supabase.from("profiles").select("id, first_name, last_name").neq("first_name", "[Изтрит]").order("first_name");
      setProfiles(data ?? []);
      setLoading(false);
    })();
  }, []);

  const update = (key: keyof SchoolConfig, value: any) => {
    if (!cfg) return;
    setCfg({ ...cfg, [key]: value });
  };

  const addDeputy = (id: string) => {
    if (!cfg || cfg.deputyDirectorIds.includes(id)) return;
    update("deputyDirectorIds", [...cfg.deputyDirectorIds, id]);
  };

  const removeDeputy = (id: string) => {
    if (!cfg) return;
    update("deputyDirectorIds", cfg.deputyDirectorIds.filter((d) => d !== id));
  };

  const handleSave = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      const payload = { type: "school_cfg", ...cfg };
      const { error: err } = await supabase.from("subjects").upsert({
        id: SCHOOL_CFG_ID,
        name: JSON.stringify(payload),
        code: "__school_cfg__",
        color: "#888",
      }, { onConflict: "id" });
      if (err) toast.error("Грешка: " + (err.message || JSON.stringify(err)));
      else toast.success("Информацията е запазена");
    } catch (e: any) {
      toast.error("Грешка: " + (e?.message || String(e)));
    }
    setSaving(false);
  };

  if (loading) return <div className="space-y-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            <Building2 className="h-7 w-7 text-primary" />
            Училище
          </h1>
          <p className="text-muted-foreground mt-1">Редакция на училищна информация и ръководство</p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          Запази
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />Обща информация</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label className="text-xs">Пълно (официално) име</Label>
            <Input value={cfg?.fullName ?? ""} onChange={(e) => update("fullName", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Кратко име</Label>
            <Input value={cfg?.shortName ?? ""} onChange={(e) => update("shortName", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Вид</Label>
            <Input value={cfg?.kind ?? ""} onChange={(e) => update("kind", e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs flex items-center gap-1"><MapPin className="h-3 w-3" />Адрес</Label>
            <Input value={cfg?.address ?? ""} onChange={(e) => update("address", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Phone className="h-5 w-5" />Контакти</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label className="text-xs flex items-center gap-1"><Phone className="h-3 w-3" />Телефон</Label>
            <Input value={cfg?.phone ?? ""} onChange={(e) => update("phone", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs flex items-center gap-1"><Globe className="h-3 w-3" />Уеб сайт</Label>
            <Input value={cfg?.website ?? ""} onChange={(e) => update("website", e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs flex items-center gap-1"><Mail className="h-3 w-3" />Ел. поща</Label>
            <Input value={cfg?.email ?? ""} onChange={(e) => update("email", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Banknote className="h-5 w-5" />Банкова сметка</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">IBAN</Label>
            <Input value={cfg?.iban ?? ""} onChange={(e) => update("iban", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">BIC</Label>
            <Input value={cfg?.bic ?? ""} onChange={(e) => update("bic", e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Банка</Label>
            <Input value={cfg?.bank ?? ""} onChange={(e) => update("bank", e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserCog className="h-5 w-5" />Ръководство</CardTitle><CardDescription>Изберете директор и заместник-директори</CardDescription></CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label className="text-xs">Директор</Label>
            <div className="flex gap-2">
              <Select value={cfg?.directorId ?? ""} onValueChange={(v) => { update("directorId", v || null); const p = profiles.find((pr) => pr.id === v); update("directorName", p ? `${p.first_name} ${p.last_name}` : ""); }}>
                <SelectTrigger className="flex-1"><SelectValue placeholder="Изберете директор" /></SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.first_name} {p.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input className="w-48" value={cfg?.directorName ?? ""} onChange={(e) => update("directorName", e.target.value)} placeholder="Име за показване" />
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Заместник-директори</Label>
            <div className="flex gap-2">
              <Select onValueChange={addDeputy}>
                <SelectTrigger className="flex-1"><SelectValue placeholder="Добави заместник-директор" /></SelectTrigger>
                <SelectContent>
                  {profiles.filter((p) => !cfg?.deputyDirectorIds.includes(p.id)).map((p) => <SelectItem key={p.id} value={p.id}>{p.first_name} {p.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {cfg?.deputyDirectorIds.map((id) => {
                const p = profiles.find((pr) => pr.id === id);
                return (
                  <Badge key={id} variant="secondary" className="flex items-center gap-1 text-sm px-3 py-1.5">
                    {p ? `${p.first_name} ${p.last_name}` : id}
                    <button onClick={() => removeDeputy(id)} className="ml-1 hover:text-destructive"><Trash2 className="h-3 w-3" /></button>
                  </Badge>
                );
              })}
              {(!cfg?.deputyDirectorIds || cfg.deputyDirectorIds.length === 0) && <span className="text-sm text-muted-foreground">Няма избрани</span>}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
