"use client";

import { useEffect, type ReactNode } from "react";

/** Slide-up panel for phones. Desktop layouts should hide it (it carries lg:hidden). */
export function BottomSheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div className={`sheet lg:hidden ${open ? "is-open" : ""}`} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={label}>
        <div className="sheet-handle" aria-hidden />
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
