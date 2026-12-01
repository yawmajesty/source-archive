"use client";

import { useEffect } from "react";

/**
 * Fades in anything marked `.st-rv` as it comes into view.
 *
 * One observer for the whole page rather than one per component: the
 * stagger has to be worked out across everything arriving together, so
 * that a row of six cards lights up left to right rather than all at
 * once. Elements are unobserved as they fire — the reveal happens once.
 *
 * Mounted once by the page. Section components stay on the server and
 * only need to put `st-rv` on the element they want revealed.
 */
export function RevealRoot() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".st-rv"));

    // Nothing to animate: show everything and stop. Without this the
    // elements would sit at their pre-animation opacity forever.
    if (reduced) {
      targets.forEach((el) => el.classList.add("is-in"));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.left - b.boundingClientRect.left)
          .forEach((e, i) => {
            const el = e.target as HTMLElement;
            el.style.animationDelay = `${i * 110}ms`;
            el.classList.add("is-in");
            io.unobserve(el);
          });
      },
      { threshold: 0 },
    );

    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return null;
}
