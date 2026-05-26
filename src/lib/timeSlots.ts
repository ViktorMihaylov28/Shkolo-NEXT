export interface TimeSlot {
  period: number;
  start: string;
  end: string;
  weeks: "all" | "even" | "odd";
}

const STORAGE_KEY = "sh_time_slots";

const DEFAULT_SLOTS: TimeSlot[] = [
  { period: 1, start: "08:00", end: "08:40", weeks: "all" },
  { period: 2, start: "08:50", end: "09:30", weeks: "all" },
  { period: 3, start: "09:40", end: "10:20", weeks: "all" },
  { period: 4, start: "10:40", end: "11:20", weeks: "all" },
  { period: 5, start: "11:30", end: "12:10", weeks: "all" },
  { period: 6, start: "12:20", end: "13:00", weeks: "all" },
  { period: 7, start: "13:10", end: "13:50", weeks: "all" },
  { period: 8, start: "14:00", end: "14:40", weeks: "all" },
];

export function getDefaultSlots(): TimeSlot[] {
  return DEFAULT_SLOTS;
}

export function getTimeSlots(termId: string): TimeSlot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SLOTS;
    const all = JSON.parse(raw) as Record<string, TimeSlot[]>;
    const slots = all[termId];
    if (!slots) return DEFAULT_SLOTS;
    return slots.map((s) => ({ ...s, weeks: s.weeks ?? "all" }));
  } catch {
    return DEFAULT_SLOTS;
  }
}

export function saveTimeSlots(termId: string, slots: TimeSlot[]): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all: Record<string, TimeSlot[]> = raw ? JSON.parse(raw) : {};
    all[termId] = slots;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* localStorage full or blocked */ }
}

export function deleteTimeSlots(termId: string): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const all = JSON.parse(raw) as Record<string, TimeSlot[]>;
    delete all[termId];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch { /* ok */ }
}
