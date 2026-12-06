"use client";

import { useState } from "react";
import { Mic, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DumpPanel } from "./DumpPanel";

/**
 * The brain dump, collapsed to a single line until it is wanted.
 *
 * It used to sit open at the top of the dashboard, which put a large
 * empty text box above the things the screen is actually for. Collapsed
 * it is one slim bar; clicking it opens the panel, and the mic on the
 * bar opens it already listening — so dictating a note on the way out of
 * a call is one tap rather than three.
 */
export function DumpBar() {
  const [open, setOpen] = useState(false);
  const [listenOnOpen, setListenOnOpen] = useState(false);

  if (open) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setListenOnOpen(false);
          }}
          aria-label="Close the dump box"
          className="absolute -top-1 right-0 z-10 flex h-7 w-7 items-center justify-center rounded-full text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-primary)]"
        >
          <X size={14} />
        </button>
        <DumpPanel autoListen={listenOnOpen} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] py-1.5 pr-1.5 pl-4",
        "transition-colors hover:border-[var(--sa-border-strong)]",
      )}
    >
      <Sparkles size={13} className="shrink-0 text-[var(--sa-text-tertiary)]" />

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-w-0 flex-1 truncate py-1 text-left text-[12.5px] text-[var(--sa-text-tertiary)]"
      >
        Tell it what happened today…
      </button>

      <button
        type="button"
        onClick={() => {
          setListenOnOpen(true);
          setOpen(true);
        }}
        aria-label="Dictate an update"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--sa-hover)] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-selected)] hover:text-[var(--sa-accent)]"
      >
        <Mic size={14} />
      </button>
    </div>
  );
}
