// Помощни функции и константи на български
import { getTimeSlots, getDefaultSlots } from "./timeSlots";
import { supabase } from "@/integrations/supabase/client";
import { GRADE_TYPE_LABEL, ABSENCE_TYPE_LABEL, ABSENCE_BADGE, REMARK_TYPE_LABEL, REMARK_BADGE, DAYS_BG, USER_TITLE_LABEL } from "./constants";

export let TIME_SLOTS = getDefaultSlots();

export function getTimeSlotsForTerm(termId: string | undefined): typeof TIME_SLOTS {
  if (!termId) return TIME_SLOTS;
  return getTimeSlots(termId);
}

// ─── Определяне на активен срок по дата ────────────

let _cachedTerms: any[] | null = null;

export async function fetchTerms(): Promise<any[]> {
  if (_cachedTerms) return _cachedTerms;
  const { data } = await supabase.from("terms").select("*").order("start_date");
  _cachedTerms = data ?? [];
  return _cachedTerms;
}

export function clearTermsCache(): void {
  _cachedTerms = null;
}

export function findActiveTerm(terms: any[]): any | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const t of terms) {
    const start = new Date(t.start_date + "T00:00:00");
    const end = new Date(t.end_date + "T00:00:00");
    if (today >= start && today <= end) return t;
  }
  return terms.length > 0 ? terms[terms.length - 1] : null;
}

export async function getCurrentTimeSlots(): Promise<typeof TIME_SLOTS> {
  const terms = await fetchTerms();
  const active = findActiveTerm(terms);
  if (!active) return TIME_SLOTS;
  return getTimeSlots(active.id);
}

/** Зарежда и кешира всички данни за часове – вика се при стартиране на app-а */
export async function refreshTimeSlots(): Promise<void> {
  try {
    const slots = await getCurrentTimeSlots();
    TIME_SLOTS = slots;
  } catch (e) { console.error("refreshTimeSlots error:", e); }
}

/** Определя дали текущата седмица е четна спрямо началото на първия срок */
export async function isEvenWeek(): Promise<boolean> {
  const terms = await fetchTerms();
  if (terms.length === 0) return false;
  const start = new Date(terms[0].start_date + "T00:00:00");
  const now = new Date();
  const diffMs = now.getTime() - start.getTime();
  const weekNum = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
  return (weekNum + 1) % 2 === 0;
}

export function gradeColor(value: number): string {
  if (value >= 5.5) return "bg-grade-excellent text-white";
  if (value >= 4.5) return "bg-grade-good text-white";
  if (value >= 3.5) return "bg-grade-average text-white";
  if (value >= 2.5) return "bg-grade-poor text-white";
  return "bg-grade-fail text-white";
}

// Re-exported from centralized constants to maintain backward compatibility
export { GRADE_TYPE_LABEL, ABSENCE_TYPE_LABEL, ABSENCE_BADGE, REMARK_TYPE_LABEL, REMARK_BADGE, DAYS_BG, USER_TITLE_LABEL } from "./constants";

// Безопасен парсинг на YYYY-MM-DD — без UTC изместване
function parseLocalDate(d: string | Date): Date {
  if (d instanceof Date) return d;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(d);
}

export function formatDate(d: string | Date): string {
  return parseLocalDate(d).toLocaleDateString("bg-BG", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(d: string | Date): string {
  return parseLocalDate(d).toLocaleString("bg-BG", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Връща ден от седмицата 1..7 (понеделник=1, неделя=7)
export function todayDow(): number {
  const js = new Date().getDay(); // 0=неделя
  return js === 0 ? 7 : js;
}

// Локална дата (Bulgaria) във формат YYYY-MM-DD — без timezone отместване
export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Безопасно превръща Date в YYYY-MM-DD без UTC отместване
export function dateToISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseRoomRaw(room: any): any {
  if (!room) return null;
  if (typeof room === "object") return room;
  try { return JSON.parse(room); } catch { return null; }
}

/** Парсва room JSON – връща група обект или null */
export function parseRoomGroup(room: any): { type: "group"; g1room: string | null; g2sid: string; g2tid: string; g2room: string | null } | null {
  const p = parseRoomRaw(room);
  return p?.type === "group" ? p : null;
}

/** Извлича slot_index от room JSON – кой пореден час е (0-базиран) */
export function parseRoomSlotIndex(room: any): number | null {
  const p = parseRoomRaw(room);
  if (p && typeof p._si === "number") return p._si;
  return null;
}

/** Извлича week parity от room JSON */
export function getEntryWeeks(entry: { room: any }): "all" | "even" | "odd" {
  const p = parseRoomRaw(entry.room);
  if (p && p._w && ["all", "even", "odd"].includes(p._w)) return p._w;
  return "all";
}

/** Проверява дали entry трябва да се показва в седмица с дадена четност */
export function entryMatchesWeek(entry: { room: any }, weekIsEven: boolean): boolean {
  const w = getEntryWeeks(entry);
  return w === "all" || (w === "even") === weekIsEven;
}

/** Опакова room + slot_index + weeks в JSON */
export function encodeRoom(room: any, slotIndex: number, weeks?: string): string {
  if (slotIndex < 0) return typeof room === "string" ? room : (room ? JSON.stringify(room) : "");
  const obj: Record<string, any> = { _si: slotIndex };
  if (weeks && weeks !== "all") obj._w = weeks;
  if (room) {
    const existing = typeof room === "string" ? (() => { try { return JSON.parse(room); } catch { return null; } })() : room;
    if (typeof existing === "object" && existing !== null) {
      existing._si = slotIndex;
      if (weeks && weeks !== "all") existing._w = weeks;
      else delete existing._w;
      return JSON.stringify(existing);
    }
    obj._r = room;
  }
  return JSON.stringify(obj);
}

/** Връща реалния период от даден schedule запис – от slot_index + slots, или от period колоната */
export function getEffectivePeriod(entry: { period: number; room: any }, slots: { period: number }[]): number {
  const si = parseRoomSlotIndex(entry.room);
  if (si != null && si >= 0 && si < slots.length) return slots[si].period;
  // fallback: direct period mapping (slot index = period - 1)
  const idx = entry.period - 1;
  if (idx >= 0 && idx < slots.length) return slots[idx].period;
  return entry.period;
}

/** Връща реалната стая от даден schedule запис */
export function getEffectiveRoom(entry: { room: any }): string | null {
  const p = parseRoomRaw(entry.room);
  if (p && typeof p === "object") {
    if (p._r) return p._r;
    if (p.g1room) return p.g1room;
    if (p.type === "group") return p.g1room ?? p.g2room ?? null;
    return null;
  }
  return entry.room ?? null;
}

/* ───── Групи в student_number (формат "NN-G") ───── */

/** Кодира номер и група в student_number */
export function encodeStudentNumber(num: string, group: string): string {
  const g = group === "1" || group === "2" ? group : "";
  return g ? `${num}-${g}` : num;
}

/** Декодира student_number – връща { number, group } */
export function decodeStudentNumber(sn: string): { number: string; group: string } {
  const m = /^(\d{2})-([12])$/.exec(sn);
  if (m) return { number: m[1], group: m[2] };
  return { number: sn.replace(/-.*$/, ""), group: "" };
}

/** Показва student_number без група */
export function displayStudentNumber(sn: string): string {
  return decodeStudentNumber(sn).number;
}

/** Определя дали учител е група 1 или група 2 в даден schedule запис */
export function teacherGroupInSchedule(entry: any, teacherId: string): string | null {
  if (entry.teacher_id === teacherId) return "1";
  const g = parseRoomGroup(entry.room);
  if (g && g.g2tid === teacherId) return "2";
  return null;
}

/**
 * Зарежда всички schedule записи за учител – както като teacher_id, така и като g2tid в room JSON.
 * Връща обединен масив (без дубликати), сортиран по period.
 */
export async function fetchTeacherScheduleEntries(
  supabase: any,
  userId: string,
  select: string,
  dayOfWeek?: number
): Promise<any[]> {
  const qb = (q: any) => {
    if (dayOfWeek !== undefined) q = q.eq("day_of_week", dayOfWeek);
    return q.order("period");
  };

  const [byCol, byRoom] = await Promise.all([
    qb(supabase.from("schedule").select(select).eq("teacher_id", userId)),
    qb(supabase.from("schedule").select(select).like("room", `%g2tid%${userId}%`)),
  ]);

  const colData: any[] = byCol.data ?? [];
  const roomData: any[] = byRoom.data ?? [];

  const seen = new Set(colData.map((r: any) => r.id));
  for (const r of roomData) {
    if (!seen.has(r.id)) {
      seen.add(r.id);
      colData.push(r);
    }
  }
  colData.sort((a: any, b: any) => (a.period ?? 0) - (b.period ?? 0));
  return colData;
}

// ─── Школо конфигурация ──────────────────────────────────────────
export const SCHOOL_CFG_ID = "00000000-0000-0000-0000-000000000001";

export interface SchoolConfig {
  fullName: string;
  shortName: string;
  kind: string;
  city: string;
  address: string;
  phone: string;
  website: string;
  email: string;
  directorName: string;
  directorId: string | null;
  deputyDirectorIds: string[];
  iban: string;
  bank: string;
  bic: string;
}

const DEFAULT_SCHOOL: SchoolConfig = {
  fullName: 'Професионална гимназия по икономика и технологии "Д-р Иван Богоров"',
  shortName: 'ПГИТ "Д-р Иван Богоров"',
  kind: "Професионална гимназия",
  city: "Варна",
  address: 'Варна, ж.к. Младост, ул. "Васил Чекаларов"',
  phone: "+35952747830",
  website: "http://pgi-varna.com",
  email: "info-400044@edu.mon.bg",
  directorName: "",
  directorId: null,
  deputyDirectorIds: [],
  iban: "BG51CECB97903124161200",
  bank: "Централна кооперативна банка АД",
  bic: "CECBBGSF",
};

export async function fetchSchoolConfig(supabase: any): Promise<SchoolConfig> {
  try {
    const { data } = await supabase.from("subjects").select("name").eq("id", SCHOOL_CFG_ID).maybeSingle();
    if (data?.name) {
      const raw = data.name;
      if (typeof raw === "object" && raw !== null) {
        // Already parsed object (legacy format)
        if (raw.type === "school_cfg") return { ...DEFAULT_SCHOOL, ...raw };
        return { ...DEFAULT_SCHOOL };
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed.type === "school_cfg") return { ...DEFAULT_SCHOOL, ...parsed };
      } catch {
        // invalid JSON — fallback to default
      }
    }
  } catch (e) { console.error("fetchSchoolConfig error:", e); }
  return { ...DEFAULT_SCHOOL };
}

export async function saveSchoolConfig(supabase: any, cfg: SchoolConfig): Promise<boolean> {
  try {
    const payload = { type: "school_cfg", ...cfg };
    const { error } = await supabase.from("subjects").upsert({
      id: SCHOOL_CFG_ID,
      name: JSON.stringify(payload),
      code: "__school_cfg__",
      color: "#888",
    }, { onConflict: "id" });
    return !error;
  } catch (e) { console.error("saveSchoolConfig error:", e); return false; }
}

// USER_TITLE_LABEL is now re-exported from ./constants

/** Намира понеделника на същата седмица като дадената дата */
export function getMondayOfWeek(date: Date = new Date()): Date {
  const d = new Date(date);
  const day = d.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Връща [пн, вт, ср, чт, пт] за дадена седмица (по подразбиране – текущата) */
export function getWeekDates(monday?: Date): Date[] {
  const mon = monday ?? getMondayOfWeek();
  return [0, 1, 2, 3, 4].map(i => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    return d;
  });
}

/** Определя дали дадена дата попада в четна (true) или нечетна (false) седмица спрямо началото на първия срок */
export function computeWeekParity(date: Date, termStartDate?: string): boolean {
  const ref = termStartDate ?? "2025-09-15";
  const start = new Date(ref + "T00:00:00");
  const diffMs = date.getTime() - start.getTime();
  const weekNum = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
  return (weekNum + 1) % 2 === 0;
}

export const WEEK_PARITY_LABEL: Record<string, string> = {
  even: "Четна седмица",
  odd: "Нечетна седмица",
};
