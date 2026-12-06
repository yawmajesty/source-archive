"use client";

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Clock, Sun, Moon, ChevronLeft } from "lucide-react";
import { MoodboardCanvas } from "./moodboard/MoodboardCanvas";
import { getOrCreateBoard, listLinkableProducts } from "./moodboard-actions";
import type { MoodboardItem, MoodboardLink } from "@/lib/moodboard";
import type { Client, Contract, PortalFile, AgencySettings, SavedInvoice } from "@/lib/data";
import { logPortalVisit, updateVisitDuration } from "./actions";
import { Overview } from "./screens/Overview";
import { Approvals } from "./screens/Approvals";
import { ProductPage } from "./screens/ProductPage";
import { Invoices } from "./screens/Invoices";
import { Files } from "./screens/Files";
import { Contracts } from "./screens/Contracts";
import { References } from "./screens/References";
import { BriefProduct } from "./screens/BriefProduct";
import { Collection, type CollectionTab } from "./screens/Collection";
import { ProductPreview } from "./screens/ProductPreview";
import {
  approvalItems,
  attentionItems,
  decidedItems,
  pendingApprovals,
  upcomingItems,
  type AttentionItem,
} from "./shell/attention";
import { PortalShell, SidebarToggle, useSidebar } from "./shell/PortalShell";
import { Card, PageHead } from "./shell/Primitives";
import { StageSelector } from "@/app/(app)/products/[id]/StageSelector";
import {
  LeftRail,
  type PortalRoute,
  MobileTabBar,
  TopbarMenu,
} from "./shell/Rails";
import { Sun as SunIcon, Moon as MoonIcon, Search } from "lucide-react";
import type { PortalProject, PortalProduct } from "./page";
import { imageUrl as sizedImage } from "@/lib/image-url";
import type { ClientTechPack } from "./techpack-actions";

/**
 * Whether there is room for a dialog over the page.
 *
 * On a phone a preview is the product page with less room, so
 * the card opens the page instead, which is what the handoff says.
 */
function useRoomForPreview(): boolean {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return wide;
}

function usePortalTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("sa-theme");
    const isDark = saved === "dark" || document.documentElement.classList.contains("dark");
    setDark(isDark);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("sa-theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("sa-theme", "light");
    }
  }

  return { dark, toggle };
}

// ── Types ────────────────────────────────────────────────────
type Tab = "overview" | "sampling" | "projects" | "moodboard" | "newproduct" | "files" | "contracts" | "references";

interface Props {
  client: Client;
  locked: boolean;
  projects: PortalProject[];
  contracts: Contract[];
  files: PortalFile[];
  agencySettings: AgencySettings;
  isAgency: boolean;
  canChangeStage?: boolean;
  savedInvoices: SavedInvoice[];
  techpacks: ClientTechPack[];
}

function relativeTime(dateStr: string): string {
  const now = new Date();
  const ms = now.getTime() - new Date(dateStr).getTime();
  const h = ms / 3600000;
  const d = ms / 86400000;
  if (h < 24) return "Today";
  if (d < 7) return `${Math.floor(d)} days ago`;
  if (d < 14) return "1 week ago";
  return new Date(dateStr).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// ── Brand lockup (icon + wordmark, with graceful fallbacks) ──
function AgencyBrand({ settings, compact }: { settings: AgencySettings; compact?: boolean }) {
  const iconSize = compact ? 24 : 28;
  const title = settings.site_title || "Source[Archive]";
  return (
    <div className="flex items-center gap-2">
      {settings.icon_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={sizedImage(settings.icon_url, 48, { resize: "contain" })} alt="" style={{ height: iconSize, width: iconSize, objectFit: "contain" }} />
      ) : (
        <div
          className="flex items-center justify-center rounded-lg text-white text-[13px] font-bold"
          style={{ height: iconSize, width: iconSize, background: "var(--portal-brand)" }}
        >
          {title[0]?.toUpperCase() ?? "K"}
        </div>
      )}
      {settings.wordmark_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={sizedImage(settings.wordmark_url, 180, { resize: "contain" })} alt={title} style={{ height: iconSize - 6, maxWidth: 160, objectFit: "contain" }} />
      ) : (
        <span className="text-[15px] font-semibold" style={{ color: "var(--portal-text-primary)" }}>{title}</span>
      )}
    </div>
  );
}

// ── Locked gate ──────────────────────────────────────────────
function PortalGate({ client, agencySettings }: { client: Client; agencySettings: AgencySettings }) {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--portal-bg)", fontFamily: "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif" }}>
      <header className="flex items-center justify-between px-8 py-5" style={{ borderBottom: "1px solid var(--portal-border)", background: "var(--portal-nav-bg)" }}>
        <AgencyBrand settings={agencySettings} />
        <span className="text-[13px]" style={{ color: "var(--portal-text-secondary)" }}>{client.name}</span>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-20">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center gap-6 text-center max-w-md"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl" style={{ background: "var(--portal-surface)", border: "1px solid var(--portal-border)" }}>
            <Clock size={36} strokeWidth={1.2} style={{ color: "var(--portal-text-muted)" }} />
          </div>
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight" style={{ color: "var(--portal-text-primary)" }}>Your portal is being prepared</h1>
            <p className="mt-2 text-[16px] leading-relaxed" style={{ color: "var(--portal-text-secondary)" }}>We&apos;ll notify you when your products are ready to review.</p>
          </div>
          <p className="text-[13px]" style={{ color: "var(--portal-text-muted)" }}>Questions? Reach out to your account manager.</p>
        </motion.div>
      </div>
    </div>
  );
}

// ── ProjectsTable ────────────────────────────────────────────
type SortKey = "stage" | "moq" | "sample_due" | "delivery";

function getSampleDue(product: PortalProduct): string | null {
  const now = new Date();
  const upcoming = product.milestones
    .filter((m) => !m.completed_at && new Date(m.due_date) >= now)
    .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
  return upcoming[0]?.due_date ?? null;
}

function getDelivery(product: PortalProduct, projectTarget: string): string {
  const last = [...product.milestones].sort(
    (a, b) => new Date(b.due_date).getTime() - new Date(a.due_date).getTime()
  )[0];
  return last?.due_date ?? projectTarget;
}

// ── Visit tracking ───────────────────────────────────────────
function usePortalVisitTracker(clientId: string, tab: Tab, enabled: boolean) {
  const visitIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const sessionKey = `portal-session-${clientId}`;
    let sessionId = sessionStorage.getItem(sessionKey);
    if (!sessionId) {
      sessionId = (window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      sessionStorage.setItem(sessionKey, sessionId);
    }

    let cancelled = false;

    async function closePrevious() {
      const prevId = visitIdRef.current;
      if (!prevId) return;
      const duration = Date.now() - startedAtRef.current;
      visitIdRef.current = null;
      await updateVisitDuration(prevId, duration);
    }

    async function startNew() {
      startedAtRef.current = Date.now();
      const newId = await logPortalVisit({ client_id: clientId, session_id: sessionId!, path: tab });
      if (!cancelled) visitIdRef.current = newId;
    }

    closePrevious().then(startNew);

    function handleVisibility() {
      if (document.visibilityState === "hidden") closePrevious();
    }
    window.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", closePrevious);

    return () => {
      cancelled = true;
      window.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", closePrevious);
      closePrevious();
    };
  }, [clientId, tab, enabled]);
}

// ── Main portal ──────────────────────────────────────────────
export function PortalClient({ client, locked, projects, contracts, files, agencySettings, isAgency, canChangeStage, savedInvoices, techpacks }: Props) {
  const [route, setRoute] = useState<PortalRoute>("overview");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [tab, setTab] = useState<CollectionTab>("gallery");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<PortalProduct | null>(null);
  const [openInvoiceRound, setOpenInvoiceRound] = useState<number | null>(null);
  const { dark, toggle } = usePortalTheme();
  const roomForPreview = useRoomForPreview();
  const [sidebarOpen, toggleSidebar] = useSidebar();

  usePortalVisitTracker(client.id, route as Tab, !locked && !isAgency);

  const attention = useMemo(
    () => attentionItems(projects, savedInvoices, techpacks),
    [projects, savedInvoices, techpacks],
  );
  // The sidebar badge counts approvals, not payments — an unpaid invoice
  // is on the overview's Needs you list but it is not an approval.
  const approvals = useMemo(() => approvalItems(attention), [attention]);
  const pending = useMemo(() => pendingApprovals(projects), [projects]);
  const decided = useMemo(() => decidedItems(projects, techpacks), [projects, techpacks]);
  const upcoming = useMemo(() => upcomingItems(projects), [projects]);
  const activity = useMemo(
    () =>
      projects
        .flatMap((proj) => proj.products.flatMap((prod) => prod.updates.map((u) => ({ ...u, productName: prod.name }))))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [projects],
  );

  const openProduct = useCallback(
    (productId: string) => {
      for (const proj of projects) {
        const found = proj.products.find((prod) => prod.id === productId);
        if (found) { setSelectedProduct(found); return; }
      }
    },
    [projects],
  );

  // Pressing the button on a Needs you or Approvals row should land on
  // the thing itself, not on the section that contains it. A client who
  // presses Pay now and arrives at a list of invoices has been given
  // another decision instead of the one they just made.
  const actOn = (item: AttentionItem) => {
    if (item.kind === "invoice") {
      const invoice = savedInvoices.find((i) => i.id === item.invoiceId);
      setOpenInvoiceRound(invoice ? invoice.round : null);
      setSelectedProduct(null);
      setSelectedProjectId(null);
      setRoute("sampling");
      return;
    }
    if (item.productId) openProduct(item.productId);
  };

  if (locked) return <PortalGate client={client} agencySettings={agencySettings} />;


  // Landing on Collections without having picked one used to show
  // every style from every collection under the heading "All
  // collections", which is not a collection and has no season, no
  // dates and no status to put in the header.
  const openProject =
    projects.find((p) => p.id === selectedProjectId) ??
    [...projects].sort((a, b) => b.products.length - a.products.length)[0] ??
    null;

  const previewProducts = openProject?.products ?? [];
  const previewIndex = previewProducts.findIndex((p) => p.id === previewId);
  const previewProduct = previewIndex >= 0 ? previewProducts[previewIndex] : null;

  const openStyle = (product: PortalProduct) => {
    if (roomForPreview) setPreviewId(product.id);
    else setSelectedProduct(product);
  };

  const ROUTE_TITLE: Record<PortalRoute, string> = {
    overview: "Overview",
    approvals: "Approvals",
    sampling: "Invoices",
    projects: "Collections",
    files: "Files",
    contracts: "Contracts",
    moodboard: "Moodboard",
    newproduct: "Brief a product",
    references: "References",
  };

  const goTo = (r: PortalRoute) => {
    setRoute(r);
    setSelectedProduct(null);
    if (r !== "projects") setSelectedProjectId(null);
  };

  const topbar = (
    <>
      {/* On a phone the menu takes the logo's place — it's where people
          already look, and unlike the tab bar it can't be hidden by a
          stylesheet mistake. */}
      <TopbarMenu route={route} setRoute={goTo} attentionCount={approvals.length} />

      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className="hidden h-[22px] w-[22px] items-center justify-center rounded-[6px] text-[11px] font-bold text-white select-none md:flex"
          style={{ background: "var(--accent)" }}
        >
          {client.logo_initial}
        </div>
        <span className="truncate text-[13px] font-semibold tight" style={{ color: "var(--label)" }}>{client.name}</span>
      </div>

      {/* breadcrumb — dropped on a phone, where the tab bar already names the route */}
      <span className="hidden shrink-0 text-[13px] sm:inline" style={{ color: "var(--label-3)" }}>/</span>
      <span className="hidden shrink-0 truncate text-[13px] sm:inline" style={{ color: "var(--label-2)" }}>
        {/* On a collection or a style the crumb names the collection, not
            the word "Collections" — the sidebar already says which section
            you are in, and the crumb is the only place the collection's
            name appears in the chrome. */}
        {(route === "projects" || selectedProduct) && openProject
          ? openProject.name
          : ROUTE_TITLE[route]}
      </span>

      <div className="min-w-0 flex-1" />

      <button className="mac-button hidden shrink-0 items-center gap-1.5 sm:flex" style={{ color: "var(--label-2)" }}>
        <Search size={13} strokeWidth={1.6} />
        <span className="text-[11.5px]">Search</span>
        <span className="tnum text-[10.5px]" style={{ color: "var(--label-3)" }}>⌘K</span>
      </button>

      <button
        onClick={toggle}
        aria-label="Toggle theme"
        className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[6.5px]"
        style={{ color: "var(--label-2)" }}
      >
        {dark ? <SunIcon size={15} strokeWidth={1.6} /> : <MoonIcon size={15} strokeWidth={1.6} />}
      </button>
      <SidebarToggle open={sidebarOpen} onToggle={toggleSidebar} />
    </>
  );

  const siblings = selectedProduct
    ? (projects.find((p) => p.products.some((x) => x.id === selectedProduct.id))?.products ?? [])
    : [];

  // The product context sits ABOVE the nav rather than replacing it.
  // Swapping the whole rail out stranded people: opening a product hid
  // Invoices, Files, Moodboard and everything else, and the only way out
  // was a button labelled "Back to collection".
  const productContext = selectedProduct ? (
    <>
      <button className="mac-nav-item w-full" onClick={() => setSelectedProduct(null)}>
        <ChevronLeft size={15} strokeWidth={1.6} />
        <span className="rail-label flex-1 text-left">Back</span>
      </button>
      {siblings.length > 1 && (
        <>
          <div className="mac-nav-group">In this collection</div>
          {siblings.map((sib) => (
            <button
              key={sib.id}
              className="mac-nav-item w-full"
              data-active={sib.id === selectedProduct.id}
              onClick={() => setSelectedProduct(sib)}
              title={sib.name}
            >
              <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: "var(--accent)" }} />
              <span className="rail-label flex-1 truncate text-left">{sib.name}</span>
            </button>
          ))}
        </>
      )}
    </>
  ) : null;

  const left = (
    <LeftRail
      header={productContext}
      route={route}
      setRoute={(r) => {
        setRoute(r);
        // Choosing a section means leaving the product. Without this the
        // route changed underneath an open product and every section's
        // content stayed hidden behind its `!selectedProduct` guard — the
        // menus looked dead.
        setSelectedProduct(null);
        if (r !== "projects") setSelectedProjectId(null);
      }}
      projects={projects}
      attentionCount={approvals.length}
      agencySettings={agencySettings}
      onSelectProject={(id) => { setSelectedProduct(null); setSelectedProjectId(id); }}
      selectedProjectId={selectedProduct ? null : selectedProjectId}
    />
  );

  return (
    <>
      <PortalShell
        topbar={topbar}
        left={left}
        sidebarOpen={sidebarOpen}
        tabbar={
          <MobileTabBar
            route={route}
            setRoute={(r) => {
              setRoute(r);
              setSelectedProduct(null);
              if (r !== "projects") setSelectedProjectId(null);
            }}
            attentionCount={approvals.length}
          />
        }
      >
        {selectedProduct && (
          <ProductPage
            // Remount per product. This component seeds media, updates, stage
            // and more from props, and React only runs a useState initialiser
            // on mount — without a key, switching products in the left rail
            // kept the previous product's photos, notes and stage on screen.
            key={selectedProduct.id}
            product={selectedProduct}
            siblings={siblings}
            collectionName={
              projects.find((p) => p.products.some((x) => x.id === selectedProduct.id))?.name ??
              "this collection"
            }
            client={client}
            agencyLabel={agencySettings.site_title || "us"}
            files={files}
            packs={techpacks}
            stageSelector={
              isAgency && canChangeStage ? (
                <StageSelector
                  key={selectedProduct.id}
                  productId={selectedProduct.id}
                  stage={selectedProduct.stage}
                  canChange
                  needsDesign={selectedProduct.needs_design}
                  needsTechpack={selectedProduct.needs_techpack}
                />
              ) : undefined
            }
            onOpenSibling={setSelectedProduct}
          />
        )}

        {!selectedProduct && route === "overview" && (
          <Overview
            projects={projects}
            invoices={savedInvoices}
            attention={attention}
            upcoming={upcoming}
            updates={activity}
            agencyName={agencySettings.site_title || "us"}
            onOpenProduct={setSelectedProduct}
            onAct={actOn}
            onOpenCollection={(id) => { setSelectedProjectId(id); setRoute("projects"); }}
          />
        )}

        {!selectedProduct && route === "approvals" && (
          <Approvals
            waiting={approvals}
            pending={pending}
            decided={decided}
            onAct={actOn}
            onRequestChanges={actOn}
          />
        )}

        {!selectedProduct && route === "sampling" && (
          <Invoices
            projects={projects}
            client={client}
            agencySettings={agencySettings}
            isAgency={isAgency}
            savedInvoices={savedInvoices}
            initialRound={openInvoiceRound}
          />
        )}

        {!selectedProduct && route === "projects" && (
          openProject ? (
            <Collection
              project={openProject}
              tab={tab}
              onTab={setTab}
              onSelect={openStyle}
              files={files}
              filesPane={(scoped) => (
                <Files
                  files={scoped}
                  packs={techpacks.filter((pk) =>
                    openProject.products.some((pd) => pd.id === pk.product_id),
                  )}
                  clientId={client.id}
                  agencyLabel={agencySettings.site_title || "us"}
                  products={openProject.products.map((pd) => ({
                    id: pd.id,
                    name: pd.name,
                    collection: openProject.name,
                  }))}
                />
              )}
            />
          ) : (
            <p className="text-[13px]" style={{ color: "var(--label-2)" }}>
              No collections yet.
            </p>
          )
        )}

        {!selectedProduct && route === "files" && (
          <Files
            files={files}
            packs={techpacks}
            clientId={client.id}
            agencyLabel={agencySettings.site_title || "us"}
            products={projects.flatMap((pr) =>
              pr.products.map((pd) => ({ id: pd.id, name: pd.name, collection: pr.name })),
            )}
          />
        )}

        {!selectedProduct && route === "contracts" && <Contracts contracts={contracts} />}

        {!selectedProduct && route === "moodboard" && (
          <MoodboardTab
            clientId={client.id}
            collectionName={openProject?.name ?? null}
            agencyLabel={agencySettings.site_title || "us"}
          />
        )}
        {!selectedProduct && route === "newproduct" && (
          <BriefProduct
            clientId={client.id}
            collections={projects.map((p) => ({ id: p.id, name: p.name }))}
          />
        )}
        {!selectedProduct && route === "references" && (
          <References client={client} projects={projects} />
        )}
      </PortalShell>

      {previewProduct && !selectedProduct && (
        <ProductPreview
          product={previewProduct}
          index={previewIndex}
          total={previewProducts.length}
          onPrev={() =>
            setPreviewId(
              previewProducts[(previewIndex - 1 + previewProducts.length) % previewProducts.length].id,
            )
          }
          onNext={() =>
            setPreviewId(previewProducts[(previewIndex + 1) % previewProducts.length].id)
          }
          onClose={() => setPreviewId(null)}
          onOpen={() => { setSelectedProduct(previewProduct); setPreviewId(null); }}
          onComment={() => { setSelectedProduct(previewProduct); setPreviewId(null); }}
        />
      )}
    </>
  );
}


// ── Moodboard ────────────────────────────────────────────────
// Loaded on demand rather than with the rest of the portal: a board can
// hold a hundred images and most visits never open it.

function MoodboardTab({
  clientId,
  collectionName,
  agencyLabel,
}: {
  clientId: string;
  collectionName: string | null;
  agencyLabel: string;
}) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; board: MoodboardData }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [board, products] = await Promise.all([
          getOrCreateBoard(clientId),
          listLinkableProducts(clientId),
        ]);
        if (cancelled) return;
        if (!board) {
          setState({ status: "error", message: "This board isn't available." });
          return;
        }
        setState({ status: "ready", board: { ...board, products } });
      } catch {
        if (!cancelled) setState({ status: "error", message: "Couldn't open the moodboard." });
      }
    })();
    return () => { cancelled = true; };
  }, [clientId]);

  // The canvas draws its own chrome and always has; what it lacked was
  // the portal's. Every other screen opens with a title and a line
  // saying what it is for, and arriving at a bare grey rectangle after
  // six screens that do read as a different application.
  const head = (
    <PageHead
      title="Moodboard"
      sub={
        collectionName
          ? `A shared board for ${collectionName}. You and ${agencyLabel} can both add to it.`
          : `A shared board. You and ${agencyLabel} can both add to it.`
      }
    />
  );

  if (state.status !== "ready") {
    return (
      <div className="flex flex-col gap-4">
        {head}
        <Card>
          <p className="py-10 text-center text-[12.5px]" style={{ color: "var(--label-2)" }}>
            {state.status === "loading" ? "Opening the board…" : state.message}
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {head}
      {/* The canvas is sized against the viewport rather than its
          parent: it is absolutely positioned inside, so a percentage
          height here would collapse it to nothing. */}
      <div className="h-[calc(100dvh-230px)] min-h-[480px]">
        <MoodboardCanvas
          boardId={state.board.board.id}
          clientId={clientId}
          initialItems={state.board.items}
          initialLinks={state.board.links}
          products={state.board.products}
        />
      </div>
    </div>
  );
}

interface MoodboardData {
  board: { id: string; client_id: string; title: string };
  items: MoodboardItem[];
  links: MoodboardLink[];
  products: Array<{ id: string; name: string; project: string | null }>;
}
