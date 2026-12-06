"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PanelLeft } from "lucide-react";

// ─────────────────────────────────────────────────────────────
// Sidebar and page.
//
// The old portal was a centred max-w-4xl column, which left ~480px of dead
// space per side on a wide display and put navigation in a pill row that had
// already run out of room at six items. The left gutter carries navigation,
// which is what every serious workspace tool does with it.
//
// There was a third zone on the right as well. Every screen now carries its
// own second column — Updates and Coming up on the overview, Updates and
// feedback and Dates on a style — which is where the handoff puts them, so a
// floating rail could only hold a second copy of what was already on the
// page. The toggle in the top bar now does what the handoff says it does and
// collapses the sidebar.
//
// Each zone scrolls independently: only the centre scrolls in normal use, so
// a long comment thread never pushes the product grid.
// ─────────────────────────────────────────────────────────────

const SIDEBAR_KEY = "portal-sidebar";

export function useSidebar(): [boolean, () => void] {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const stored = window.localStorage.getItem(SIDEBAR_KEY);
    if (stored !== null) { setOpen(stored === "open"); return; }
    // Narrow windows start collapsed to the icon rail, which the CSS
    // already draws at 60px. Below 719px there is no sidebar at all and
    // the bottom tab bar takes over, so this only matters in between.
    setOpen(window.innerWidth >= 1100);
  }, []);

  return [
    open,
    () =>
      setOpen((prev) => {
        const next = !prev;
        window.localStorage.setItem(SIDEBAR_KEY, next ? "open" : "closed");
        return next;
      }),
  ];
}

export function PortalShell({
  topbar,
  left,
  tabbar,
  sidebarOpen,
  children,
}: {
  topbar: ReactNode;
  left: ReactNode;
  tabbar?: ReactNode;
  sidebarOpen: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="portal-app"
      data-left={sidebarOpen ? "full" : "icons"}
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" }}
    >
      <div className="portal-topbar mac-toolbar hairline-b flex items-center gap-3 px-3">{topbar}</div>
      <aside className="portal-left mac-sidebar hairline-r px-2 py-3">{left}</aside>
      <main className="portal-center">
        <div className="portal-center-inner px-4 py-4 sm:px-6 sm:py-5">{children}</div>
      </main>
      {tabbar ? <nav className="portal-tabbar mac-toolbar hairline-t items-center justify-around">{tabbar}</nav> : null}
    </div>
  );
}

export function SidebarToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-label={open ? "Collapse the sidebar" : "Expand the sidebar"}
      title={open ? "Collapse the sidebar" : "Expand the sidebar"}
      className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[6.5px] transition-colors"
      style={{ color: open ? "var(--accent)" : "var(--label-2)", background: open ? "var(--fill)" : "transparent" }}
    >
      <PanelLeft size={15} strokeWidth={1.6} />
    </button>
  );
}

// Section heading used throughout both rails.
export function RailSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-[.04em]" style={{ color: "var(--label-3)" }}>
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}
