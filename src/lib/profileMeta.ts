// Local metadata store for extra profile fields not available in Supabase profiles table
// Data stored in localStorage, keyed by user id

export interface ProfileMeta {
  middle_name: string;
  phone: string;
}

function storageKey(userId: string): string {
  return `sh_profile_meta_${userId}`;
}

export function getProfileMeta(userId: string): ProfileMeta {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return { middle_name: "", phone: "" };
    const parsed = JSON.parse(raw);
    return {
      middle_name: parsed.middle_name ?? "",
      phone: parsed.phone ?? "",
    };
  } catch {
    return { middle_name: "", phone: "" };
  }
}

export function saveProfileMeta(userId: string, meta: Partial<ProfileMeta>): void {
  const existing = getProfileMeta(userId);
  const updated = { ...existing, ...meta };
  localStorage.setItem(storageKey(userId), JSON.stringify(updated));
}
