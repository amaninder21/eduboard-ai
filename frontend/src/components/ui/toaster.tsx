"use client";
import { useToast } from "@/hooks/use-toast";
export function Toaster() {
  const { toasts } = useToast();
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map(({ id, title, description, variant }) => (
        <div key={id} className={`pointer-events-auto px-4 py-3 rounded-xl border shadow-md text-sm max-w-sm animate-fade-in ${variant === "destructive" ? "bg-destructive text-white border-destructive/30" : "bg-card border text-foreground"}`}>
          {title && <p className="font-medium">{title}</p>}
          {description && <p className={title ? "text-xs opacity-80 mt-0.5" : ""}>{description}</p>}
        </div>
      ))}
    </div>
  );
}
