import { supabase } from "@/integrations/supabase/client";

export async function adminResetUserPassword(userId: string, newPassword: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("admin_set_password", { user_id: userId, new_password: newPassword });
  if (error) return { error: error.message };
  return {};
}
