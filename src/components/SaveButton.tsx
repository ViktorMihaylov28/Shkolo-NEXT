import { useState, ReactNode, ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface SaveButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> {
  onSave: () => Promise<any> | any;
  label?: ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg";
  /** показва full-screen loading overlay при цъкване */
  showOverlay?: boolean;
}

export function SaveButton({
  onSave,
  label = "Запази",
  className,
  size = "md",
  showOverlay = true,
  disabled,
  ...rest
}: SaveButtonProps) {
  const [animate, setAnimate] = useState(false);
  const [busy, setBusy] = useState(false);

  const sizeCls =
    size === "sm" ? "h-8 px-3 text-xs"
    : size === "lg" ? "h-11 px-6 text-base"
    : "h-9 px-4 text-sm";

  const handle = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (busy || disabled) return;
    setAnimate(true);
    setTimeout(() => setAnimate(false), 450);
    setBusy(true);
    try { await onSave(); } finally { setBusy(false); }
  };

  return (
    <>
      <button
        type="button"
        {...rest}
        disabled={disabled || busy}
        onClick={handle}
        className={cn(
          "inline-flex items-center gap-2 rounded-md font-medium transition shadow-sm",
          "bg-primary text-primary-foreground hover:bg-primary/90",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          sizeCls,
          animate && "animate-bounce-forward",
          className
        )}
        title="Запази"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <i className="fa-solid fa-floppy-disk" aria-hidden="true" />
        )}
        <span>{label}</span>
      </button>
      {busy && showOverlay && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/60 backdrop-blur-sm animate-fade-in">
          <div className="flex flex-col items-center gap-3 px-8 py-6 rounded-2xl bg-card border shadow-2xl">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium">Запазване…</p>
          </div>
        </div>
      )}
    </>
  );
}
