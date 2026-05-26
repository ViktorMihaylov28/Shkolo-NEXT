export interface EditRequest {
  userId: string;
  firstName: string;
  lastName: string;
  middleName: string;
  phone: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  adminNote: string;
  createdAt: string;
}

const REQ_ID = "00000000-0000-0000-0000-000000000002";

export async function fetchEditRequests(supabase: any): Promise<EditRequest[]> {
  const { data } = await supabase.from("subjects").select("name").eq("id", REQ_ID).maybeSingle();
  if (!data?.name) return [];
  try {
    const parsed = JSON.parse(data.name);
    return (parsed.requests ?? []) as EditRequest[];
  } catch { return []; }
}

export async function saveEditRequests(supabase: any, requests: EditRequest[]): Promise<void> {
  await supabase.from("subjects").upsert({
    id: REQ_ID,
    name: JSON.stringify({ type: "edit_requests", requests }),
    code: "__edit_requests__",
    color: "#888",
  }, { onConflict: "id" });
}

export async function submitEditRequest(supabase: any, req: EditRequest): Promise<void> {
  const existing = await fetchEditRequests(supabase);
  const idx = existing.findIndex((r) => r.userId === req.userId && r.status === "pending");
  if (idx >= 0) existing[idx] = req;
  else existing.push(req);
  await saveEditRequests(supabase, existing);
}
