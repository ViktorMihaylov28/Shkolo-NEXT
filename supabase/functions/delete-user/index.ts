import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

serve(async (req) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };

  if (req.method === "OPTIONS") return new Response("ok", { headers });

  try {
    const { userId } = await req.json();
    if (!userId) throw new Error("Missing userId");

    // Check if student
    const { data: stud } = await supabase.from("students").select("user_id").eq("user_id", userId).maybeSingle();
    if (stud) {
      await supabase.from("grades").delete().eq("student_id", userId);
      await supabase.from("absences").delete().eq("student_id", userId);
      await supabase.from("remarks").delete().eq("student_id", userId);
      await supabase.from("homework").delete().eq("student_id", userId);
      await supabase.from("students").delete().eq("user_id", userId);
    }

    // Check if teacher
    const { data: lessons } = await supabase.from("lessons").select("id").eq("teacher_id", userId);
    if (lessons && lessons.length > 0) {
      await supabase.from("schedule").delete().eq("teacher_id", userId);
      await supabase.from("lessons").delete().eq("teacher_id", userId);
    }

    // Delete roles and profile
    await supabase.from("user_roles").delete().eq("user_id", userId);
    await supabase.from("profiles").delete().eq("id", userId);

    // Delete auth user completely
    const { error: authErr } = await supabase.auth.admin.deleteUser(userId);
    if (authErr) throw authErr;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...headers, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      headers: { ...headers, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
