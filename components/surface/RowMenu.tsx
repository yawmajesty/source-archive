"use client";

// ─────────────────────────────────────────────────────────────
// The ⋯ menu on a row in a long list.
//
// It used to be an absolutely positioned box inside the row. Every
// panel in this app is `overflow-hidden` so its corners stay rounded,
// which meant the menu on the last few rows of a list was clipped at
// the panel's edge — the entries at the bottom of the Cost Tracker
// could not be edited at all, because Edit was the part cut off.
//
// So the menu is drawn into the document instead, positioned against
// the button it belongs to, and flipped above it when there is no room
// below. Nothing between the row and the page can crop it.
// ─────────────────────────────────────────────────────────────

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

/** Enough room for three items and the padding; only used to pick a side. */
const ROOM_NEEDED = 150;

export function RowMenu({
  open,
  onOpen,
  onClose,
  label = "More for this entry",
  className,
  width = 170,
  children,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  label?: string;
  className?: string;
  /** The menu's minimum width in pixels. */
  width?: number;
  children: React.ReactNode;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [box, setBox] = useState<React.CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setBox(null);
      return;
    }
    const place = () => {
      const r = btn.current?.getBoundingClientRect();
      if (!r) return;
      // Rows draw themselves twice — one layout for a desktop table, one
      // for a phone — with the wrong one hidden by a breakpoint. A hidden
      // element measures zero, and before this check the hidden copy
      // still opened its own menu, pinned to the corner of the screen.
      if (r.width === 0 && r.height === 0) {
        setBox(null);
        return;
      }
      // Anchored by its bottom edge when flipping up, so the menu's own
      // height never has to be measured or guessed.
      const flip = window.innerHeight - r.bottom < ROOM_NEEDED;
      setBox({
        position: "fixed",
        right: Math.max(8, window.innerWidth - r.right),
        ...(flip
          ? { bottom: Math.max(8, window.innerHeight - r.top + 4) }
          : { top: r.bottom + 4 }),
      });
    };
    place();
    // Capture, because the list scrolls inside its own box and a scroll
    // event on it does not bubble to the window.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={onOpen}
        className={cn("text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-primary)]", className)}
      >
        <MoreHorizontal size={15} />
      </button>

      {open &&
        box &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            {/* A plain backdrop rather than a focus trap: this menu holds
                three things and closing it must never be the hard part. */}
            <button
              type="button"
              aria-label="Close the menu"
              onClick={onClose}
              className="fixed inset-0 z-[90] cursor-default"
            />
            <div
              role="menu"
              style={{ ...box, minWidth: width }}
              className="z-[91] overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] py-1 shadow-lg"
            >
              {children}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

export const ROW_MENU_ITEM =
  "block w-full px-3 py-1.5 text-left text-[12.5px] text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)] disabled:opacity-50";
