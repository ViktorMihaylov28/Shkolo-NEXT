import { useState, useRef } from "react";
import { Camera, Loader2, Upload, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  userId: string;
  currentUrl?: string | null;
  onSaved?: (url: string) => void;
  size?: "sm" | "md" | "lg";
}

const SIZE_MAP = { sm: "w-12 h-12", md: "w-20 h-20", lg: "w-28 h-28" };
const ICON_MAP = { sm: "w-5 h-5", md: "w-8 h-8", lg: "w-10 h-10" };

export default function AvatarUpload({ userId, currentUrl, onSaved, size = "md" }: Props) {
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Снимката трябва да е под 5 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!preview) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ avatar_url: preview }).eq("id", userId);
    setSaving(false);
    if (error) {
      toast.error("Грешка при запазване: " + error.message);
    } else {
      toast.success("Снимката е запазена");
      setPreview(null);
      onSaved?.(preview);
    }
  };

  const remove = async () => {
    if (!confirm("Премахване на снимката?")) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
    setSaving(false);
    if (error) {
      toast.error("Грешка: " + error.message);
    } else {
      toast.success("Снимката е премахната");
      onSaved?.("");
    }
  };

  const displayUrl = preview || currentUrl;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`${SIZE_MAP[size]} rounded-full overflow-hidden border-2 border-muted bg-muted/30 flex items-center justify-center shrink-0`}>
        {displayUrl ? (
          <img src={displayUrl} alt="avatar" className="w-full h-full object-cover" />
        ) : (
          <Camera className={`${ICON_MAP[size]} text-muted-foreground`} />
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <div className="flex gap-1 flex-wrap justify-center">
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload className="h-3.5 w-3.5 mr-1" />{currentUrl ? "Смени" : "Добави"}
        </Button>
        {preview && (
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : null}
            Запази
          </Button>
        )}
        {currentUrl && !preview && (
          <Button variant="ghost" size="sm" onClick={remove} disabled={saving}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}
