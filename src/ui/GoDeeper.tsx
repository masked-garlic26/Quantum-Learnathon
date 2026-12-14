import { useEffect, type ReactNode } from "react";
import { Button } from "./Button";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  children: ReactNode;
};

/**
 * "Go deeper": a quiet text link at the bottom right that opens a side panel
 * with the maths and proper terms. Closed by default; Escape closes it.
 * Film mode never opens it.
 */
export function GoDeeper({ open, onOpenChange, title = "Go deeper", children }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <>
      <Button quiet className="deeper-link" onClick={() => onOpenChange(!open)}>
        Go deeper
      </Button>
      <aside className={"deeper" + (open ? " deeper--open" : "")} aria-hidden={!open} aria-label={title}>
        <Button quiet className="deeper__close" onClick={() => onOpenChange(false)}>
          Close
        </Button>
        <h2>{title}</h2>
        {children}
      </aside>
    </>
  );
}
