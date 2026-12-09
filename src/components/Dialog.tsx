"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

/** Form dialog: a centered card on desktop, a bottom sheet on phones. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="dialog">
      <div className="dialog-backdrop" onClick={onClose} />
      <div className="dialog-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center gap-2 mb-4">
          <h2 className="display text-2xl flex-1">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
