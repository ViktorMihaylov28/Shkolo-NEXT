import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { getDefaultSlots } from "@/lib/timeSlots";
import { fetchTerms, findActiveTerm, getTimeSlotsForTerm } from "@/lib/school";
import type { TimeSlot } from "@/lib/timeSlots";

// Keep a module-level reference to the first term start for sync week calculation
let _termStart: string | null = null;

function isCurrentWeekEven(): boolean {
  const ref = _termStart ?? "2025-09-15";
  const now = new Date();
  const start = new Date(ref + "T00:00:00");
  const diffMs = now.getTime() - start.getTime();
  const weekNum = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
  return (weekNum + 1) % 2 === 0;
}

function filterByWeek(slots: TimeSlot[]): TimeSlot[] {
  const even = isCurrentWeekEven();
  return slots.filter((s) => s.weeks === "all" || (s.weeks === "even") === even);
}

interface TimeSlotsContextValue {
  slots: TimeSlot[];
  raw: TimeSlot[];
  refresh: () => Promise<void>;
}

const TimeSlotsContext = createContext<TimeSlotsContextValue>({
  slots: getDefaultSlots(),
  raw: getDefaultSlots(),
  refresh: async () => {},
});

export function TimeSlotsProvider({ children }: { children: ReactNode }) {
  const [raw, setRaw] = useState<TimeSlot[]>(getDefaultSlots());
  const [now, setNow] = useState(Date.now());

  const refresh = async () => {
    try {
      const terms = await fetchTerms();
      if (terms.length > 0) _termStart = terms[0].start_date;
      const active = findActiveTerm(terms);
      if (active) setRaw(getTimeSlotsForTerm(active.id));
      else setRaw(getDefaultSlots());
    } catch { /* keep current */ }
  };

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    const handler = () => { refresh(); };
    window.addEventListener("timeslots-updated", handler);
    return () => window.removeEventListener("timeslots-updated", handler);
  }, []);

  // Re-evaluate week parity every 60s (handles midnight crossover)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const filtered = filterByWeek(raw);

  return (
    <TimeSlotsContext.Provider value={{ slots: filtered, raw, refresh }}>
      {children}
    </TimeSlotsContext.Provider>
  );
}

export function useTimeSlots() {
  return useContext(TimeSlotsContext);
}

/** Dispatch this after saving time slots to trigger context refresh */
export function notifyTimeSlotsChanged() {
  window.dispatchEvent(new Event("timeslots-updated"));
}
