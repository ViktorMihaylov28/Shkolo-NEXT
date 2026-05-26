import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SCHOOL_CFG_ID, formatDateTime } from "@/lib/school";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

export default function AdminSubjects() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);

  const load = async () => {
    const { data } = await supabase.from("subjects").select("*").order("name");
    setRows((data ?? []).filter((r) => r.id !== SCHOOL_CFG_ID));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("subjects").insert({
      name: fd.get("name") as string,
      code: (fd.get("code") as string) || null,
      color: (fd.get("color") as string) || "#3b82f6",
    });
    if (error) toast.error(error.message);
    else { toast.success("Предметът е добавен"); setOpen(false); load(); }
  };

  const update = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editItem) return;
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("subjects").update({
      name: fd.get("name") as string,
      code: (fd.get("code") as string) || null,
      color: (fd.get("color") as string) || "#3b82f6",
    }).eq("id", editItem.id);
    if (error) toast.error(error.message);
    else { toast.success("Предметът е редактиран"); setEditItem(null); load(); }
  };

  const deleteSubject = async (id: string, name: string) => {
    if (!confirm(`Сигурни ли сте, че искате да изтриете предмет "${name}"?`)) return;
    const { error } = await supabase.from("subjects").delete().eq("id", id);
    if (error) { toast.error("Грешка: " + error.message); return; }
    toast.success(`Предмет "${name}" е изтрит`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Предмети</h1>
          <p className="text-muted-foreground mt-1">Каталог на учебни предмети</p>
        </div>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditItem(null); }}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Нов предмет</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Добавяне</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div className="space-y-2"><Label>Име</Label><Input name="name" required maxLength={80} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label>Код</Label><Input name="code" maxLength={30} /></div>
                <div className="space-y-2"><Label>Цвят</Label><Input name="color" type="color" defaultValue="#3b82f6" /></div>
              </div>
              <DialogFooter><Button type="submit">Запази</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <Card>
        <CardHeader><CardTitle>Списък</CardTitle><CardDescription>Общо: {rows.length}</CardDescription></CardHeader>
        <CardContent>
          {loading ? <Skeleton className="h-32" /> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {rows.map((s) => (
                <div key={s.id} className="flex items-center gap-3 p-3 rounded-lg border">
                  <span className="h-8 w-8 rounded-md shrink-0" style={{background: s.color}} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{s.name}</p>
                    {s.code && <p className="text-xs text-muted-foreground">{s.code}</p>}
                    {s.created_at && <p className="text-[10px] text-muted-foreground mt-0.5"><Clock className="h-3 w-3 inline mr-0.5" />{formatDateTime(s.created_at)}</p>}
                  </div>
                  <Button
                    variant="ghost" size="sm"
                    className="h-8 w-8 p-0 shrink-0"
                    onClick={() => setEditItem(s)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost" size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0 shrink-0"
                    onClick={() => deleteSubject(s.id, s.name)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Редактиране */}
      <Dialog open={!!editItem} onOpenChange={(v) => { if (!v) setEditItem(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Редактиране</DialogTitle></DialogHeader>
          <form onSubmit={update} className="space-y-4">
            <div className="space-y-2">
              <Label>Име</Label>
              <Input name="name" required maxLength={80} defaultValue={editItem?.name ?? ""} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Код</Label>
                <Input name="code" maxLength={30} defaultValue={editItem?.code ?? ""} />
              </div>
              <div className="space-y-2">
                <Label>Цвят</Label>
                <Input name="color" type="color" defaultValue={editItem?.color ?? "#3b82f6"} />
              </div>
            </div>
            <DialogFooter><Button type="submit">Запази</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
