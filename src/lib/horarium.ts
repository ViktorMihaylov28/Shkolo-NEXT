const HORARIUM_ID = "00000000-0000-0000-0000-000000000003";

export interface HorariumEntry {
  teacherId: string;
  classId: string;
  subjectId: string;
  term: string;
  value: number;
}

export async function fetchHorariumOverrides(supabase: any): Promise<HorariumEntry[]> {
  const { data } = await supabase.from("subjects").select("name").eq("id", HORARIUM_ID).maybeSingle();
  if (!data?.name) return [];
  try {
    const parsed = JSON.parse(data.name);
    return (parsed.entries ?? []) as HorariumEntry[];
  } catch { return []; }
}

export async function saveHorariumOverride(supabase: any, entry: HorariumEntry): Promise<void> {
  const existing = await fetchHorariumOverrides(supabase);
  const idx = existing.findIndex(
    (e) => e.teacherId === entry.teacherId && e.classId === entry.classId && e.subjectId === entry.subjectId && e.term === entry.term
  );
  if (entry.value <= 0) {
    if (idx >= 0) existing.splice(idx, 1);
  } else {
    if (idx >= 0) existing[idx] = entry;
    else existing.push(entry);
  }
  await supabase.from("subjects").upsert({
    id: HORARIUM_ID,
    name: JSON.stringify({ type: "horarium", entries: existing }),
    code: "__horarium__",
    color: "#888",
  }, { onConflict: "id" });
}
