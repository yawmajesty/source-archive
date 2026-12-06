"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity, Check, Clock, Copy, ExternalLink, Globe, ImageIcon,
  Lock, Pencil, Plus, Trash2, X,
} from "lucide-react";

import { setClientStatus, renameClient, setFabricLibraryAccess } from "../status-actions";
import { createProjectForClient, toggleClientPortal } from "../actions";
import { addClientMember, removeClientMember, type ClientMember } from "../member-actions";
import { CLIENT_STATUSES } from "@/lib/client-status";
import { formatUsd, type ClientMoney, type ClientTechpack } from "@/lib/client-overview";
import type { ClientOrigin } from "./origin-actions";

import { ClientTechPacks, ClientEnquiry, ClientPhotos } from "@/components/clients/ClientHome";
import { ClientFiles } from "@/components/clients/ClientFiles";
import { ClientBilling } from "@/components/clients/ClientBilling";
import {
  Button, Chip, EmptyState, Panel, PanelHeader, SegmentedControl,
  StatTile, Switch, Toolbar,
} from "@/components/surface";
import { StageTrack } from "@/components/shared/StageTrack";
import { ContextMenu, type ContextMenuItem } from "@/components/shared/ContextMenu";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { stageTint } from "@/lib/stage-tints";
import { buildPublicUrl } from "@/lib/url";
import { cn } from "@/lib/utils";
import type { Client, Project, Product, Stage } from "@/lib/mock-data";
import type { PortalActivity } from "@/lib/data";

// ─────────────────────────────────────────────────────────────
// A client, on one surface.
//
// This page was a Finder: a resizable 360px list on the left holding the
// client's name, their switches, their people and their collections, and
// a detail pane on the right that drew a smaller, older copy of the
// collection page. Nothing else in the app is shaped that way any more,
// and the split meant the figures, the files and the enquiry were only
// reachable by first deselecting whatever was selected.
//
// It is one scrolling page now, in the handoff's order: who they are and
// the three switches that govern them, six figures, their collections as
// cards you can actually see, then the paperwork in two columns.
//
// Nothing was dropped. The detail pane's contents — stats, dates, the
// sampling P&L, a peek at the styles — are on the collection card, and
// its "Open" goes to the real collection page rather than a copy of it.
// ─────────────────────────────────────────────────────────────

interface ProjectData {
  project: Project;
  products: Product[];
  totalCostUsd: number;
}

interface Props {
  client: Client;
  projectData: ProjectData[];
  portalActivity: PortalActivity;
  clientMembers?: ClientMember[];
  /** The enquiry this client came from, when there is one. */
  origin?: ClientOrigin | null;
  /** Every product photo across their collections. */
  photos?: Array<{ url: string; productName: string; productId: string }>;
  money?: ClientMoney;
  techpacks?: ClientTechpack[];
  productCount?: number;
}

const PATH_LABELS: Record<string, string> = {
  overview: "Overview",
  sampling: "Sampling quotes",
  projects: "Collections",
  files: "Files",
  contracts: "Contracts",
  references: "References",
};

const STAGE_ORDER: Stage[] = ["brief", "sourcing", "sampling", "approved", "production", "qc", "shipped"];

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return "0s";
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (mins < 60) return sec > 0 ? `${mins}m ${sec}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
}

function formatDate(d: string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "16 Oct → 16 Nov 2026", or just the start when there is no end. */
function dateRange(start: string | null, end: string | null): string | null {
  if (!start) return null;
  if (!end) return `from ${formatDate(start)}`;
  return `${formatDate(start)} → ${formatDate(end)}`;
}

function stageProgress(products: Product[]): number {
  const total = products.length;
  if (total === 0) return 0;
  const sum = products.reduce((s, p) => s + Math.max(0, STAGE_ORDER.indexOf(p.stage)), 0);
  return Math.round((sum / (total * (STAGE_ORDER.length - 1))) * 100);
}

// ── One collection, as a card ────────────────────────────────────
//
// The handoff draws collections as pictures first: you recognise a
// season by its garments long before you read its name. Underneath,
// only what you would act on — how far along it is, what it is worth,
// and what is stopping it.

function CollectionCard({
  data,
  withTechpack,
  onOpen,
}: {
  data: ProjectData;
  /** Product ids that have a tech pack on file. */
  withTechpack: Set<string>;
  onOpen: () => void;
}) {
  const { project, products, totalCostUsd } = data;
  const progress = stageProgress(products);
  const thumbs = products.flatMap((p) => (p.images?.[0] ? [{ id: p.id, url: p.images[0] }] : [])).slice(0, 6);

  const sampleFee = products.reduce((s, p) => s + (p.sample_fee_usd ?? 0), 0);
  const sampleCost = products.reduce((s, p) => s + (p.sample_cost_usd ?? 0), 0);
  const sampleMargin = sampleFee - sampleCost;
  const hasSampling = sampleFee > 0 || sampleCost > 0;

  // What is stopping this collection, counted rather than listed: a
  // chip per problem with how many styles have it, because "4 with no
  // quote" is actionable and "no quote" on its own is not.
  const noQuote = products.filter((p) => p.quoted_cost_usd == null).length;
  const noPrice = products.filter((p) => p.client_unit_price_usd == null).length;
  const noPack = products.filter((p) => !withTechpack.has(p.id)).length;

  const range = dateRange(project.start_date ?? null, project.target_completion ?? null);
  const furthest = products.reduce<Stage | null>((best, p) => {
    const i = STAGE_ORDER.indexOf(p.stage);
    if (i < 0) return best;
    return best == null || i > STAGE_ORDER.indexOf(best) ? p.stage : best;
  }, null);

  return (
    <article
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      role="button"
      tabIndex={0}
      className="sa-glass flex cursor-pointer flex-col overflow-hidden rounded-[var(--sa-r-card)] text-left transition-colors hover:bg-[var(--sa-hover)] focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none"
    >
      {/* The garments, before the words. */}
      <div className="flex gap-1 p-1">
        {thumbs.length === 0 ? (
          <div className="flex h-20 w-full items-center justify-center rounded-[var(--sa-r-panel)] bg-[var(--sa-chip)]">
            <ImageIcon size={16} className="text-[var(--sa-text-tertiary)]" />
          </div>
        ) : (
          thumbs.map((t) => (
            <span key={t.id} className="h-20 min-w-0 flex-1 overflow-hidden rounded-[var(--sa-r-panel)] bg-[var(--sa-chip)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sizedImage(t.url, 200, { height: 200, resize: "cover" })}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </span>
          ))
        )}
      </div>

      <div className="flex flex-col gap-3 px-4 pt-2 pb-4">
        <div className="flex min-w-0 items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[14px] font-semibold text-[var(--sa-text-primary)]">
              {project.name}
            </h3>
            <p className="truncate text-[11.5px] text-[var(--sa-text-tertiary)]">
              {[project.season, range].filter(Boolean).join(" · ") || "No dates set"}
            </p>
          </div>
          <Chip tone={project.status === "active" ? "good" : "neutral"}>{project.status}</Chip>
        </div>

        {furthest && <StageTrack currentStage={furthest} animated={false} size="sm" />}

        {/* The three figures the detail pane used to carry. */}
        <dl className="grid grid-cols-3 gap-2">
          {[
            { label: "Styles", value: String(products.length) },
            { label: "Progress", value: `${progress}%` },
            {
              label: "Cost",
              value: totalCostUsd > 0 ? formatUsd(totalCostUsd) : "—",
            },
          ].map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="truncate text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
                {f.label}
              </dt>
              <dd className="sa-nums truncate text-[14px] font-semibold text-[var(--sa-text-primary)]">
                {f.value}
              </dd>
            </div>
          ))}
        </dl>

        {hasSampling && (
          <p className="sa-nums text-[11.5px] text-[var(--sa-text-tertiary)]">
            Sampling: {formatUsd(sampleFee)} charged, {formatUsd(sampleCost)} spent —{" "}
            <span className={cn(
              "font-semibold",
              sampleMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-warning)]",
            )}>
              {sampleMargin >= 0 ? "+" : "−"}{formatUsd(Math.abs(sampleMargin))}
            </span>
          </p>
        )}

        {(noQuote > 0 || noPrice > 0 || noPack > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
              Still missing
            </span>
            {noQuote > 0 && <Chip>{noQuote} no quote</Chip>}
            {noPrice > 0 && <Chip>{noPrice} no price</Chip>}
            {noPack > 0 && <Chip>{noPack} no tech pack</Chip>}
          </div>
        )}
      </div>
    </article>
  );
}

// ── How they are using the portal ────────────────────────────────

function PortalActivityPanel({
  activity, client, portalEnabled,
}: {
  activity: PortalActivity;
  client: Client;
  portalEnabled: boolean;
}) {
  const maxDayVisits = Math.max(1, ...activity.perDay.map((d) => d.visits));
  const portalUrl = `/portal/${client.id}`;
  const publicPortalUrl = buildPublicUrl(portalUrl);
  const [copied, setCopied] = useState(false);

  function copyPortalLink() {
    navigator.clipboard?.writeText(publicPortalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Panel>
      <PanelHeader
        title="Portal activity"
        hint={activity.lastVisitAt ? `Last seen ${timeAgo(activity.lastVisitAt)}` : "Nothing recorded yet"}
        right={
          portalEnabled ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                kind="glass"
                onClick={copyPortalLink}
                title={publicPortalUrl}
                className={cn("h-[28px] px-3 text-[12px]", copied && "text-[var(--sa-success)]")}
              >
                {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Link</>}
              </Button>
              <a
                href={portalUrl}
                target="_blank"
                rel="noreferrer"
                className="sa-glass-btn inline-flex h-[28px] shrink-0 items-center gap-1 rounded-full px-3 text-[12px] font-medium text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]"
              >
                Open <ExternalLink size={10} />
              </a>
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-3 px-4 pt-1 pb-4">
        {!portalEnabled && (
          <div className="flex items-center gap-2.5 rounded-[var(--sa-r-panel)] bg-[var(--sa-chip)] px-3 py-2.5">
            <Lock size={13} className="shrink-0 text-[var(--sa-text-tertiary)]" />
            <p className="text-[12px] text-[var(--sa-text-secondary)]">
              The portal is locked. Turn it on above to start collecting activity.
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Visits", value: activity.totalVisits.toLocaleString() },
            { label: "Sessions", value: activity.uniqueSessions.toLocaleString() },
            { label: "Time on portal", value: formatDuration(activity.totalTimeMs) },
            { label: "Last seen", value: activity.lastVisitAt ? timeAgo(activity.lastVisitAt) : "—" },
          ].map(({ label, value }) => (
            <div key={label} className="min-w-0 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2.5">
              <p className="truncate text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">{label}</p>
              <p className="sa-nums mt-0.5 truncate text-[15px] font-semibold text-[var(--sa-text-primary)]">{value}</p>
            </div>
          ))}
        </div>

        {/* 14-day timeline */}
        <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-3">
          <p className="mb-3 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
            Visits, last 14 days
          </p>
          {activity.totalVisits === 0 ? (
            <p className="py-2 text-[12px] text-[var(--sa-text-tertiary)]">No activity yet.</p>
          ) : (
            <div className="flex h-16 items-end gap-1">
              {activity.perDay.map((d) => {
                const heightPct = d.visits === 0 ? 4 : Math.max(8, (d.visits / maxDayVisits) * 100);
                return (
                  <div
                    key={d.date}
                    className="flex h-full min-w-0 flex-1 flex-col items-center gap-1"
                    title={`${d.date}: ${d.visits} visit${d.visits === 1 ? "" : "s"}`}
                  >
                    {/* The bar needs a parent with a height it can take a
                        percentage of. It had none, so every client's chart
                        drew an empty box. */}
                    <span className="flex min-h-0 w-full flex-1 items-end">
                      <span
                        className={cn("w-full rounded-full", d.visits > 0 ? "bg-[var(--sa-accent)]" : "bg-[var(--sa-chip)]")}
                        style={{ height: `${heightPct}%` }}
                      />
                    </span>
                    <span className="sa-nums shrink-0 text-[9px] text-[var(--sa-text-tertiary)]">
                      {new Date(d.date).getDate()}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3">
          <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-3">
            <p className="mb-3 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
              Most visited
            </p>
            {activity.topPaths.length === 0 ? (
              <p className="text-[12px] text-[var(--sa-text-tertiary)]">No data yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {activity.topPaths.slice(0, 6).map((p) => {
                  const label = PATH_LABELS[p.path] ?? p.path;
                  const maxMs = activity.topPaths[0].totalMs || 1;
                  const widthPct = Math.max(4, (p.totalMs / maxMs) * 100);
                  return (
                    <div key={p.path}>
                      <div className="mb-1 flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-[12px] font-medium text-[var(--sa-text-primary)]">{label}</span>
                        <span className="sa-nums shrink-0 text-[10.5px] text-[var(--sa-text-tertiary)]">
                          {p.visits} · {formatDuration(p.totalMs)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--sa-chip)]">
                        <div className="h-full rounded-full bg-[var(--sa-accent)]" style={{ width: `${widthPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-3">
            <p className="mb-3 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
              Recent visits
            </p>
            {activity.recent.length === 0 ? (
              <p className="text-[12px] text-[var(--sa-text-tertiary)]">No visits recorded yet.</p>
            ) : (
              <div className="flex max-h-[260px] flex-col gap-2 overflow-y-auto">
                {activity.recent.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="min-w-0 flex-1 truncate text-[var(--sa-text-primary)]">{PATH_LABELS[v.path] ?? v.path}</span>
                    <span className="sa-nums flex shrink-0 items-center gap-1 text-[10.5px] text-[var(--sa-text-tertiary)]">
                      {v.duration_ms != null && (<><Clock size={9} /> {formatDuration(v.duration_ms)} ·</>)}
                      <span>{timeAgo(v.visited_at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}

// ── Add a collection ─────────────────────────────────────────────

function AddProjectModal({ clientId, onClose }: { clientId: string; onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "", season: "", start: new Date().toISOString().slice(0, 10), target: "", notes: "",
  });

  function set(k: keyof typeof form, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSave() {
    if (!form.name.trim()) { setError("Give the collection a name"); return; }
    setSaving(true); setError(null);
    const res = await createProjectForClient({
      client_id: clientId,
      name: form.name.trim(),
      season: form.season.trim(),
      start_date: form.start,
      target_completion: form.target,
      notes: form.notes.trim(),
    });
    setSaving(false);
    if (!res.success) { setError(res.error ?? "Could not create the collection"); return; }
    onClose();
    window.location.reload();
  }

  const inputCls =
    "w-full rounded-[var(--sa-r-field)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none transition-colors focus:border-[var(--sa-accent)]";
  const labelCls = "mb-1 block text-[11px] font-medium text-[var(--sa-text-secondary)]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="sa-glass w-full max-w-md rounded-[var(--sa-r-dialog)] p-6"
      >
        <h2 className="mb-4 text-[15px] font-semibold text-[var(--sa-text-primary)]">Add a collection</h2>
        <div className="flex flex-col gap-3">
          <div>
            <label className={labelCls}>Collection name *</label>
            <input autoFocus className={inputCls} placeholder="SS26 Collection"
              value={form.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Season</label>
              <input className={inputCls} placeholder="SS26" value={form.season} onChange={(e) => set("season", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Start date</label>
              <input type="date" className={inputCls} value={form.start} onChange={(e) => set("start", e.target.value)} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Target completion</label>
            <input type="date" className={inputCls} value={form.target} onChange={(e) => set("target", e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Notes</label>
            <textarea className={`${inputCls} resize-none`} rows={2} placeholder="Optional"
              value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </div>
          {error && <p className="text-[12px] text-[var(--sa-warning)]">{error}</p>}
          <div className="flex gap-2 pt-1">
            <Button kind="glass" onClick={onClose} className="flex-1">Cancel</Button>
            <Button kind="primary" onClick={handleSave} disabled={saving} className="flex-1">
              {saving ? "Saving…" : "Add collection"}
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ── The client's own people ──────────────────────────────────────
// Their founder, their designer — whoever they want on the portal. Adding
// the first person turns that portal from link-only into sign-in only.

function ClientPeople({ clientId, initial }: { clientId: string; initial: ClientMember[] }) {
  const [rows, setRows] = useState(initial);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"owner" | "member">("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (!email.trim() || busy) return;
    setBusy(true); setError(null);
    const res = await addClientMember(clientId, email, role);
    if (!res.success) { setError(res.error); setBusy(false); return; }
    setRows((prev) => [...prev.filter((r) => r.id !== res.member.id), res.member]);
    if (res.invited === "failed") {
      setError("Added, but the invite email didn't send. Send them the portal link yourself.");
    }
    setEmail("");
    setBusy(false);
  }

  async function remove(m: ClientMember) {
    if (!window.confirm(`Remove ${m.email} from this portal?`)) return;
    const res = await removeClientMember(m.id, clientId);
    if (!res.success) { setError(res.error ?? "Could not remove"); return; }
    setRows((prev) => prev.filter((r) => r.id !== m.id));
  }

  const inp =
    "h-[34px] rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] px-3.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none transition-colors focus:border-[var(--sa-accent)]";

  return (
    <Panel>
      <PanelHeader
        title="Portal access"
        count={rows.length > 0 ? rows.length : null}
        hint={
          rows.length === 0
            ? "Anyone with the link can open this portal"
            : "The link alone no longer works — they sign in"
        }
      />

      <div className="flex flex-col gap-3 px-4 pt-1 pb-4">
        {rows.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {rows.map((m) => (
              <div key={m.id} className="flex items-center gap-2 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] text-[var(--sa-text-primary)]">{m.email}</p>
                  <p className="text-[11px] text-[var(--sa-text-tertiary)]">
                    {m.role === "owner" ? "Owner" : "Member"}
                    {m.claimed_at ? " · signed in" : " · invite not used yet"}
                  </p>
                </div>
                <button
                  onClick={() => remove(m)}
                  className="shrink-0 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
                  title="Remove"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${inp} min-w-0 flex-1`}
            placeholder="their@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") add(); }}
          />
          <select className={inp} value={role} onChange={(e) => setRole(e.target.value as "owner" | "member")}>
            <option value="member">Member</option>
            <option value="owner">Owner</option>
          </select>
          <Button kind="primary" onClick={add} disabled={busy || !email.trim()}>
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
        {error && <p className="text-[11.5px] text-[var(--sa-warning)]">{error}</p>}
      </div>
    </Panel>
  );
}

// ── Rename ───────────────────────────────────────────────────────
// Click the name, type, Enter. A rename is a small enough act that a modal
// would be more ceremony than it deserves.

function ClientNameField({ client }: { client: Client }) {
  const [name, setName] = useState(client.name);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(client.name);
  const [error, setError] = useState<string | null>(null);

  async function commit() {
    const next = draft.trim();
    setEditing(false);
    if (!next || next === name) { setDraft(name); return; }
    const previous = name;
    setName(next);
    setError(null);
    const res = await renameClient(client.id, next);
    if (!res.success) { setName(previous); setDraft(previous); setError(res.error ?? "Could not rename"); }
  }

  if (!editing) {
    return (
      <>
        <button
          onClick={() => { setDraft(name); setEditing(true); }}
          className="group/name flex max-w-full items-center gap-2 text-left"
          title="Rename this client"
        >
          <span className="truncate text-[22px] leading-tight font-semibold text-[var(--sa-text-primary)]">{name}</span>
          <Pencil
            size={13}
            className="shrink-0 text-[var(--sa-text-tertiary)] opacity-0 transition-opacity group-hover/name:opacity-100"
          />
        </button>
        {error && <p className="text-[11px] text-[var(--sa-warning)]">{error}</p>}
      </>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") { setDraft(name); setEditing(false); }
        }}
        className="min-w-0 flex-1 rounded-[var(--sa-r-field)] border border-[var(--sa-accent)] bg-[var(--sa-window)] px-2 py-1 text-[20px] font-semibold text-[var(--sa-text-primary)] outline-none"
      />
      <button onClick={commit} aria-label="Save the name" className="shrink-0 rounded-full p-1.5 text-[var(--sa-accent)] hover:bg-[var(--sa-hover)]">
        <Check size={14} strokeWidth={3} />
      </button>
      <button
        onClick={() => { setDraft(name); setEditing(false); }}
        aria-label="Cancel"
        className="shrink-0 rounded-full p-1.5 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)]"
      >
        <X size={14} />
      </button>
    </div>
  );
}

// ── The page ─────────────────────────────────────────────────────

export function ClientsPageClient({
  client, projectData, portalActivity, clientMembers, origin, photos, money, techpacks, productCount,
}: Props) {
  const router = useRouter();
  const [portalEnabled, setPortalEnabled] = useState(!!client.portal_enabled);
  const [togglingPortal, setTogglingPortal] = useState(false);
  const [status, setStatus] = useState<string>(client.status);
  const [statusBusy, setStatusBusy] = useState(false);
  const [fabricOn, setFabricOn] = useState(
    Boolean((client as unknown as { fabric_library_enabled?: boolean }).fabric_library_enabled),
  );
  const [controlError, setControlError] = useState<string | null>(null);
  const [showAddProject, setShowAddProject] = useState(false);

  const packs = techpacks ?? [];
  const withTechpack = new Set(packs.map((t) => t.productId));
  const allPhotos = photos ?? [];

  async function togglePortal() {
    setTogglingPortal(true);
    const next = !portalEnabled;
    await toggleClientPortal(client.id, next);
    setPortalEnabled(next);
    setTogglingPortal(false);
  }

  async function changeStatus(next: string) {
    if (next === status || statusBusy) return;
    const prev = status;
    setStatus(next); setStatusBusy(true); setControlError(null);
    const res = await setClientStatus(client.id, next);
    if (!res.success) { setStatus(prev); setControlError(res.error ?? "Could not update"); }
    setStatusBusy(false);
  }

  async function toggleFabric(next: boolean) {
    setFabricOn(next); setControlError(null);
    const res = await setFabricLibraryAccess(client.id, next);
    if (!res.success) { setFabricOn(!next); setControlError(res.error); }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sa-bg)]">
      <div className="shrink-0">
        <Toolbar
          back="/clients"
          crumbs={[{ label: "Clients", href: "/clients" }, { label: client.name }]}
          actions={
            <div className="flex shrink-0 items-center gap-2">
              {portalEnabled && (
                <a
                  href={`/portal/${client.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="sa-glass-btn inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]"
                >
                  <Globe size={13} /> <span className="hidden sm:inline">View portal</span>
                </a>
              )}
              <Button kind="primary" onClick={() => setShowAddProject(true)}>
                <Plus size={13} strokeWidth={2.5} /> <span className="hidden sm:inline">New collection</span>
              </Button>
            </div>
          }
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 px-4 pb-6 md:px-6">

          {/* ── Who they are, and the three switches that govern them ── */}
          <header className="flex flex-col gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--sa-r-panel)] bg-[var(--sa-accent-light)] text-[17px] font-bold text-[var(--sa-accent)]">
                {client.logo_initial}
              </span>
              <div className="min-w-0 flex-1">
                <ClientNameField client={client} />
                <p className="truncate text-[12.5px] text-[var(--sa-text-tertiary)]">
                  {[client.industry, client.country].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>

            {/* One row for every switch that changes what this client
                sees or where they count. They used to be three cards
                in a sidebar, which read as three unrelated decisions. */}
            <div className="sa-glass flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[var(--sa-r-card)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="shrink-0 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
                  Relationship
                </span>
                <SegmentedControl
                  value={status}
                  onChange={changeStatus}
                  options={CLIENT_STATUSES.map((s) => ({ value: s.id, label: s.label }))}
                />
              </div>

              <button
                onClick={togglePortal}
                disabled={togglingPortal}
                title={portalEnabled ? "Lock the client portal" : "Unlock the client portal"}
                className={cn(
                  "inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors disabled:opacity-50",
                  portalEnabled
                    ? "bg-[var(--sa-success-bg)] text-[var(--sa-success)]"
                    : "bg-[var(--sa-chip)] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                )}
              >
                {portalEnabled ? <><Globe size={12} /> Portal on</> : <><Lock size={12} /> Portal off</>}
              </button>

              <Switch
                checked={fabricOn}
                onChange={toggleFabric}
                label="Fabric library"
                hint={fabricOn ? "They can browse every published fabric" : "For clients paying for library access"}
              />
            </div>
            {controlError && <p className="text-[11.5px] text-[var(--sa-warning)]">{controlError}</p>}

            <p className="text-[11.5px] text-[var(--sa-text-tertiary)]">
              {CLIENT_STATUSES.find((s) => s.id === status)?.hint ?? "Set where this client stands."}
            </p>
          </header>

          {/* ── Six figures ── */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile label="Collections" value={String(projectData.length)} />
            <StatTile label="Styles" value={String(productCount ?? 0)} />
            <StatTile label="Tech packs" value={String(packs.length)} note={`${allPhotos.length} photos`} />
            <StatTile
              label="Invoiced"
              value={money ? formatUsd(money.invoicedUsd) : "—"}
              note={money ? `${money.counts.sent + money.counts.paid} sent` : null}
            />
            <StatTile
              label="Paid"
              value={money ? formatUsd(money.paidUsd) : "—"}
              note={money ? `${money.counts.paid} settled` : null}
              tone="good"
            />
            <StatTile
              label="Outstanding"
              value={money ? formatUsd(money.outstandingUsd) : "—"}
              note="sent, not yet paid"
              tone={money && money.outstandingUsd > 0 ? "warn" : undefined}
            />
          </div>
          {money && money.draftUsd > 0 && (
            <p className="-mt-1 text-[11.5px] text-[var(--sa-text-tertiary)]">
              Every figure is in US dollars. A further{" "}
              <span className="sa-nums font-medium text-[var(--sa-text-secondary)]">{formatUsd(money.draftUsd)}</span>
              {" "}is sitting in {money.counts.draft} draft quote{money.counts.draft === 1 ? "" : "s"}, not yet sent
              {money.costUsd > 0 && <>, and {formatUsd(money.costUsd)} has been spent against them</>}.
            </p>
          )}

          {/* ── Their collections ── */}
          <Panel>
            <PanelHeader
              title="Collections"
              count={projectData.length > 0 ? projectData.length : null}
              hint={projectData.length === 0 ? "Nothing started yet" : "Open one to work in it"}
            />
            {projectData.length === 0 ? (
              <div className="px-4 pb-4">
                <EmptyState line="No collections yet. Start one and every style, quote and sample hangs off it." />
              </div>
            ) : (
              <div className="grid gap-3 px-4 pt-1 pb-4 lg:grid-cols-2 2xl:grid-cols-3">
                {projectData.map((data) => {
                  const contextItems: ContextMenuItem[] = [
                    { label: "Open collection", onClick: () => router.push(`/projects/${data.project.id}`) },
                    { label: "View portal", onClick: () => window.open(`/portal/${client.id}`, "_blank") },
                    { label: "Copy collection ID", onClick: () => navigator.clipboard?.writeText(data.project.id) },
                  ];
                  return (
                    <ContextMenu key={data.project.id} items={contextItems}>
                      <CollectionCard
                        data={data}
                        withTechpack={withTechpack}
                        onOpen={() => router.push(`/projects/${data.project.id}`)}
                      />
                    </ContextMenu>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* ── The paperwork ── */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <ClientFiles clientId={client.id} />
              <ClientTechPacks techpacks={packs} />
              <ClientPhotos photos={allPhotos} />
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <ClientPeople clientId={client.id} initial={clientMembers ?? []} />
              <PortalActivityPanel activity={portalActivity} client={client} portalEnabled={portalEnabled} />
              <ClientBilling clientId={client.id} clientName={client.name} />
              <ClientEnquiry origin={origin ?? null} />
            </div>
          </div>
        </div>
      </div>

      {showAddProject && (
        <AddProjectModal clientId={client.id} onClose={() => setShowAddProject(false)} />
      )}
    </div>
  );
}
