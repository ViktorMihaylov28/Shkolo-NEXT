// Админ: учебни срокове, ваканции и часове за всеки срок
import { useEffect, useState } from "react";
import { Plus, Trash2, Save, Clock, ArrowUp, ArrowDown, Calendar, History } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, formatDateTime, getTimeSlotsForTerm, clearTermsCache, refreshTimeSlots } from "@/lib/school";
import { getDefaultSlots, saveTimeSlots, deleteTimeSlots } from "@/lib/timeSlots";
import type { TimeSlot } from "@/lib/timeSlots";
import { notifyTimeSlotsChanged } from "@/contexts/TimeSlotsContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

export default function AdminTerms() {
  const [terms, setTerms] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [tOpen, setTOpen] = useState(false);
  const [hOpen, setHOpen] = useState(false);
  const [slotTerm, setSlotTerm] = useState<any | null>(null);
  const [slots, setSlots] = useState<TimeSlot[]>([]);

  const loadAll = async () => {
    const [t, h] = await Promise.all([
      supabase.from("terms").select("*").order("start_date"),
      supabase.from("holidays").select("*").order("start_date"),
    ]);
    setTerms(t.data ?? []);
    setHolidays(h.data ?? []);
  };
  useEffect(() => { loadAll(); }, []);

  const addTerm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("terms").insert({
      name: fd.get("name") as string,
      school_year: (fd.get("year") as string) || "2025/2026",
      start_date: fd.get("start") as string,
      end_date: fd.get("end") as string,
    });
    if (error) toast.error(error.message);
    else { clearTermsCache(); toast.success("Срокът е добавен"); setTOpen(false); loadAll(); }
  };

  const addHoliday = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase.from("holidays").insert({
      name: fd.get("name") as string,
      start_date: fd.get("start") as string,
      end_date: fd.get("end") as string,
    });
    if (error) toast.error(error.message);
    else { toast.success("Ваканцията е добавена"); setHOpen(false); loadAll(); }
  };

  const del = async (table: "terms" | "holidays", id: string) => {
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) toast.error(error.message);
    else { clearTermsCache(); toast.success("Изтрито"); loadAll(); }
    if (table === "terms") deleteTimeSlots(id);
  };

  const openSlots = (term: any) => {
    setSlotTerm(term);
    setSlots(getTimeSlotsForTerm(term.id));
  };

  const addSlot = () => {
    const maxP = slots.length > 0 ? Math.max(...slots.map((s) => s.period)) : 0;
    const last = slots[slots.length - 1];
    const newStart = last ? incrementTime(last.end, 10) : "08:00";
    const newEnd = incrementTime(newStart, 40);
    setSlots([...slots, { period: maxP + 1, start: newStart, end: newEnd, weeks: "all" }]);
  };

  const removeSlot = (i: number) => {
    setSlots(slots.filter((_, idx) => idx !== i));
  };

  const moveSlot = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= slots.length) return;
    const copy = [...slots];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setSlots(copy);
  };

  const updateSlot = (i: number, field: keyof TimeSlot, value: string | number) => {
    const copy = [...slots];
    (copy[i] as any)[field] = value;
    setSlots(copy);
  };

  const saveSlots = () => {
    if (!slotTerm) return;
    // Validate
    for (const s of slots) {
      if (!s.start || !s.end) { toast.error("Попълнете начален и краен час за всички редове"); return; }
      if (s.start >= s.end) { toast.error(`Час ${s.period}: началото трябва да е преди края`); return; }
    }
    saveTimeSlots(slotTerm.id, slots);
    refreshTimeSlots();
    notifyTimeSlotsChanged();
    toast.success("Часовете са запазени за срок \"" + slotTerm.name + "\"");
    setSlotTerm(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Срокове и ваканции</h1>
        <p className="text-muted-foreground mt-1">Календар на учебната година + часове за всеки срок</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Учебни срокове</CardTitle>
            <CardDescription>Първи срок, втори срок и др. За всеки срок може да определите кои часове по кое време са.</CardDescription>
          </div>
          <Dialog open={tOpen} onOpenChange={setTOpen}>
            <DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-1" />Нов срок</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Нов срок</DialogTitle></DialogHeader>
              <form onSubmit={addTerm} className="space-y-4">
                <div className="space-y-2"><Label>Име</Label><Input name="name" required maxLength={50} placeholder="Първи срок" /></div>
                <div className="space-y-2"><Label>Учебна година</Label><Input name="year" defaultValue="2025/2026" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2"><Label>Начало</Label><Input name="start" type="date" required /></div>
                  <div className="space-y-2"><Label>Край</Label><Input name="end" type="date" required /></div>
                </div>
                <DialogFooter><Button type="submit"><Save className="h-4 w-4 mr-2" />Запази</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="space-y-3">
          {terms.length === 0 ? <p className="text-muted-foreground text-sm">Няма срокове.</p> : (
            <Table>
                <TableHeader><TableRow><TableHead>Име</TableHead><TableHead>Година</TableHead><TableHead>От</TableHead><TableHead>До</TableHead><TableHead className="hidden md:table-cell">Създадено</TableHead><TableHead>Часове</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {terms.map((t) => {
                  const tSlots = getTimeSlotsForTerm(t.id);
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.name}</TableCell>
                      <TableCell>{t.school_year}</TableCell>
                      <TableCell>{formatDate(t.start_date)}</TableCell>
                      <TableCell>{formatDate(t.end_date)}</TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{t.created_at ? formatDateTime(t.created_at) : "—"}</TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => openSlots(t)}>
                          <Clock className="h-4 w-4 mr-1" />{tSlots.length} ч.
                        </Button>
                      </TableCell>
                      <TableCell><Button size="icon" variant="ghost" onClick={() => del("terms", t.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Time slots editor dialog */}
      <Dialog open={!!slotTerm} onOpenChange={(o) => { if (!o) setSlotTerm(null); }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Часове за „{slotTerm?.name}“</DialogTitle>
            <CardDescription>Определете номера на часа, начален и краен час. Може да добавяте всякакви номера (0, -1, 1, 2, ...).</CardDescription>
          </DialogHeader>
            {slots.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Няма дефинирани часове за този срок. Натиснете „+ Добави час".</p>
          ) : (
            <>
              {slots.length > 8 && <p className="text-xs text-destructive font-medium mb-2">Максимум 8 часа на ден поради ограничение на базата данни.</p>}
              <div className="space-y-2 max-h-80 overflow-y-auto">
              {slots.map((s, i) => (
                <div key={i} className="flex items-center gap-2 p-2 rounded-lg border bg-card">
                  <div className="flex flex-col gap-0.5">
                    <Button size="icon" variant="ghost" className="h-5 w-5" onClick={() => moveSlot(i, -1)} disabled={i === 0}><ArrowUp className="h-3 w-3" /></Button>
                    <Button size="icon" variant="ghost" className="h-5 w-5" onClick={() => moveSlot(i, 1)} disabled={i === slots.length - 1}><ArrowDown className="h-3 w-3" /></Button>
                  </div>
                  <div className="flex items-center gap-1">
                    <Label className="text-xs w-6 text-right">№</Label>
                    <Input className="w-16 h-8 text-sm" type="number" value={s.period} onChange={(e) => { const v = parseInt(e.target.value); if (!isNaN(v)) updateSlot(i, "period", v); }} />
                  </div>
                  <div className="flex items-center gap-1">
                    <Label className="text-xs">От</Label>
                    <Input className="w-20 h-8 text-sm" type="time" value={s.start} onChange={(e) => updateSlot(i, "start", e.target.value)} />
                  </div>
                  <div className="flex items-center gap-1">
                    <Label className="text-xs">До</Label>
                    <Input className="w-20 h-8 text-sm" type="time" value={s.end} onChange={(e) => updateSlot(i, "end", e.target.value)} />
                  </div>
                  <Select value={s.weeks} onValueChange={(v: "all" | "even" | "odd") => updateSlot(i, "weeks", v)}>
                    <SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all"><Calendar className="h-3 w-3 inline mr-1" />Всяка</SelectItem>
                      <SelectItem value="even">Четна</SelectItem>
                      <SelectItem value="odd">Нечетна</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button size="icon" variant="ghost" onClick={() => removeSlot(i)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              ))}
              </div>
            </>
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={addSlot}><Plus className="h-4 w-4 mr-1" />Добави час</Button>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSlotTerm(null)}>Отказ</Button>
            <Button onClick={saveSlots}><Save className="h-4 w-4 mr-2" />Запази часовете</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Ваканции и празници</CardTitle>
            <CardDescription>Дни без учебни занятия</CardDescription>
          </div>
          <Dialog open={hOpen} onOpenChange={setHOpen}>
            <DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-1" />Нова ваканция</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Нова ваканция</DialogTitle></DialogHeader>
              <form onSubmit={addHoliday} className="space-y-4">
                <div className="space-y-2"><Label>Име</Label><Input name="name" required maxLength={80} placeholder="Коледна ваканция" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2"><Label>От</Label><Input name="start" type="date" required /></div>
                  <div className="space-y-2"><Label>До</Label><Input name="end" type="date" required /></div>
                </div>
                <DialogFooter><Button type="submit"><Save className="h-4 w-4 mr-2" />Запази</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {holidays.length === 0 ? <p className="text-muted-foreground text-sm">Няма ваканции.</p> : (
            <Table>
                <TableHeader><TableRow><TableHead>Име</TableHead><TableHead>От</TableHead><TableHead>До</TableHead><TableHead className="hidden md:table-cell">Създадено</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {holidays.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="font-medium">{h.name}</TableCell>
                    <TableCell>{formatDate(h.start_date)}</TableCell>
                    <TableCell>{formatDate(h.end_date)}</TableCell>
                    <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{h.created_at ? formatDateTime(h.created_at) : "—"}</TableCell>
                    <TableCell><Button size="icon" variant="ghost" onClick={() => del("holidays", h.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function incrementTime(t: string, minutes: number): string {
  const [h, m] = t.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}
