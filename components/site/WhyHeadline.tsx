"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A headline that lights up line by line as it passes through the view.
 *
 * Lines start dimmed and turn solid in order, tied to scroll position
 * rather than a timer, so reading pace and scroll pace stay together.
 *
 * Reduced motion gets the whole thing lit from the start — the effect
 * is decorative and the words are the point.
 */
export function WhyHeadline({ lines, className }: { lines: string[]; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [lit, setLit] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLit(lines.length);
      return;
    }

    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.max(0, Math.min(1, (vh * 0.9 - r.top) / (r.height + vh * 0.3)));
      setLit(p > 0 ? Math.max(1, Math.ceil(p * lines.length)) : 0);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [lines.length]);

  return (
    <h2
      ref={ref}
      className={cn(
        "st-rw max-w-[1040px] text-[clamp(30px,4.6vw,62px)] leading-[1.05] font-bold tracking-[-0.035em]",
        className,
      )}
    >
      {lines.map((line, i) => (
        <span key={i} className={cn(i < lit && "is-on")}>
          {line}{" "}
        </span>
      ))}
    </h2>
  );
}
