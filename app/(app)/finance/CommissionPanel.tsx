"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, MoreHorizontal, Users } from "lucide-react";
import { Button, Chip, EmptyState } from "@/components/surface";
import { Dash, Inner, MoneyCard, Tile, money, usd } from "@/components/money/Money";
import { cn } from "@/lib/utils";
import { rateLabel, type CommissionLine, type CommissionReport } from "@/lib/commission";
import type { ProjectMoneyRow } from "./project-money";
import {
  payCommission,
  removeProjectCommission,
  savePartner,
  setPartnerArchived,
  setProjectCommission,
} from "./commission-actions";

// ─────────────────────────────────────────────────────────────
// Commission.
//
// Work arrives through people and those people take a cut. It was
// being tracked in somebody's head, which meant the finance page was
// showing a profit the agency did not keep.
//
// Grouped by person, not by collection, because the question this
// section answers is "what do I owe Marcus" — one payment, several
// collections. The per-collection detail is under each name for when
// the figure is queried.
//
// Nothing here stores an amount. The rate is stored and the money is
// worked out from the collection's own profit every time the page
// loads, so the figure cannot go stale the way a typed-in total does.
// The flip side is that it MOVES, and the page says so wherever there
// is still an invoice outstanding rather than presenting a figure
// that is about to change as a settled one.
// ─────────────────────────────────────────────────────────────

/** Collection · Rate · Profit · Earned · Paid · Owed · Pay · menu */
const ROW =
  "grid grid-cols-[minmax(0,1fr)_60px_repeat(4,minmax(0,96px))_62px_26px] items-center gap-3";
const CH =
  "text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase";
const NUM = "sa-nums text-right text-[13px] whitespace-nowrap";
const MENU_ITEM =
  "block w-full px-3 py-1.5 text-left text-[12.5px] text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)] disabled:opacity-50";
const FIELD =
  "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] placeholder:text-[var(--sa-text-tertiary)] outline-none transition-colors focus:border-[var(--sa-accent)]";

export function CommissionPanel({
  report,
  projects,
  /**
   * The card's own heading. On its own page the page is already called
   * Commission, and a card under it saying Commission again is just a
   * second heading for the same thing.
   */
  title = "Commission",
}: {
  report: CommissionReport;
  projects: ProjectMoneyRow[];
  title?: string;
}) {
  const [dealFor, setDealFor] = useState<DealDraft | null>(null);
  const [payFor, setPayFor] = useState<CommissionLine | null>(null);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const active = report.partners.filter((p) => !p.archivedAt);
  const anyDeals = report.rollups.some((r) => r.lines.length > 0);

  // The database step has not been run. Say which one, rather than
  // offering buttons that will all fail on the same missing table.
  if (!report.ready) {
    return (
      <MoneyCard
        title={title}
        note="A share of a collection's profit, paid to the people who bring the work in."
      >
        <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-5 text-center">
          <p className="text-[13px] font-semibold text-[var(--sa-text-primary)]">
            One database step first
          </p>
          <p className="mx-auto mt-1 max-w-[460px] text-[12.5px] leading-snug text-[var(--sa-text-tertiary)]">
            Run <span className="sa-nums">migrations/062_commissions.sql</span> in Supabase, then
            reload this page. Nothing else changes until you do.
          </p>
        </div>
      </MoneyCard>
    );
  }

  return (
    <>
      {/* No `note` here: MoneyCard shows one only when there is no
          action, and this card has two buttons. The same sentence runs
          under the table instead, where there is room for it. */}
      <MoneyCard
        title={title}
        action={
          /* Both words at full width; on a phone the labels shrink to
             an icon and one word, or the two buttons squeeze the card's
             own title down to "COMMIS…". */
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button
              kind="quiet"
              aria-label="People you pay commission to"
              onClick={() => setPeopleOpen(true)}
              className="px-2.5 sm:px-4"
            >
              <Users size={14} />
              <span className="hidden sm:inline">People</span>
            </Button>
            <Button kind="glass" onClick={() => setDealFor(blankDeal(active[0]))}>
              {/* Swapped whole, not a hidden second word: the button
                  is a flex row and its own gap would sit between
                  "Add" and "commission" as a double space. */}
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add commission</span>
            </Button>
          </div>
        }
      >
        {!anyDeals ? (
          <EmptyState
            icon={<Users size={20} />}
            line={
              active.length === 0
                ? "Add the people you pay commission to, then give each one a share of a collection's profit."
                : "Nobody has a share of a collection yet. Pick a person, pick a collection, set the percentage."
            }
            action={
              <Button
                kind="glass"
                onClick={() =>
                  active.length === 0
                    ? setPeopleOpen(true)
                    : setDealFor(blankDeal(active[0]))
                }
              >
                {active.length === 0 ? "Add a person" : "Add commission"}
              </Button>
            }
          />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap gap-2.5">
              <Tile
                label="Owed now"
                value={usd(report.totals.owed)}
                note={
                  report.totals.overpaid > 0.004
                    ? `${usd(report.totals.overpaid)} paid ahead elsewhere`
                    : undefined
                }
              />
              <Tile label="Earned so far" value={usd(report.totals.earned)} />
              <Tile label="Paid out" value={usd(report.totals.paid)} />
              <Tile
                label="Not in yet"
                value={report.totals.outstanding > 0 ? usd(report.totals.outstanding) : <Dash />}
                note={
                  report.totals.outstanding > 0
                    ? "Invoiced and unpaid — what is owed rises as it lands"
                    : "Every invoice on these collections has been paid"
                }
              />
            </div>

            <div className="flex flex-col gap-2.5">
              {withHeadings(report.rollups.filter((r) => r.lines.length > 0), collapsed)
                .map(({ rollup: r, heading }) => {
                  const shut = collapsed[r.partner.id];
                  return (
                    <Inner key={r.partner.id} className="px-0 py-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsed((s) => ({ ...s, [r.partner.id]: !s[r.partner.id] }))
                        }
                        aria-expanded={!shut}
                        className="flex w-full items-center gap-3 rounded-[var(--sa-r-panel)] px-3.5 py-3 text-left hover:bg-[var(--sa-hover)] focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none"
                      >
                        <ChevronDown
                          size={14}
                          className={cn(
                            "shrink-0 text-[var(--sa-text-tertiary)] transition-transform",
                            shut && "-rotate-90",
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-[var(--sa-text-primary)]">
                            {r.partner.name}
                          </span>
                          <span className="block truncate text-[12px] text-[var(--sa-text-tertiary)]">
                            {r.lines.length === 1 ? "1 collection" : `${r.lines.length} collections`}
                            {r.partner.archivedAt ? " · put away" : ""}
                            {r.partner.email ? ` · ${r.partner.email}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="sa-nums block text-[14px] font-semibold text-[var(--sa-text-primary)]">
                            {r.owed > 0.004
                              ? usd(r.owed)
                              : r.overpaid > 0.004
                                ? usd(r.overpaid)
                                : "—"}
                          </span>
                          <span className="block text-[11.5px] text-[var(--sa-text-tertiary)]">
                            {r.owed > 0.004
                              ? "owed"
                              : r.overpaid > 0.004
                                ? "paid ahead"
                                : "nothing due"}
                          </span>
                        </span>
                      </button>

                      {!shut && (
                        <div className="border-t border-[var(--sa-border)] px-3.5 pt-2 pb-3">
                          {/* The table is for a mouse and a wide screen.
                              A phone gets the same figures stacked —
                              six numeric columns at 390px either scroll
                              sideways and hide the one that matters or
                              squeeze the collection name to nothing. */}
                          <div className="hidden sm:block">
                            {/* Once, at the top of the list. Repeating
                                the same six words above every person
                                turns a short table into a striped one
                                and buries the figures. */}
                            {heading && (
                              <div className={cn(ROW, "pb-1.5")}>
                                <span className={CH}>Collection</span>
                                <span className={cn(CH, "text-right")}>Rate</span>
                                <span className={cn(CH, "text-right")}>Profit</span>
                                <span className={cn(CH, "text-right")}>Earned</span>
                                <span className={cn(CH, "text-right")}>Paid</span>
                                <span className={cn(CH, "text-right")}>Owed</span>
                                <span />
                                <span />
                              </div>
                            )}
                            {r.lines.map((line) => (
                              <LineRow
                                key={line.id}
                                line={line}
                                menuOpen={menuFor === line.id}
                                onMenu={() => setMenuFor(menuFor === line.id ? null : line.id)}
                                onCloseMenu={() => setMenuFor(null)}
                                onPay={() => {
                                  setMenuFor(null);
                                  setPayFor(line);
                                }}
                                onEdit={() => {
                                  setMenuFor(null);
                                  setDealFor({
                                    id: line.id,
                                    partnerId: line.partnerId,
                                    projectId: line.projectId,
                                    rate: String(line.rate),
                                    note: line.note ?? "",
                                  });
                                }}
                              />
                            ))}
                          </div>
                          <div className="flex flex-col gap-2 sm:hidden">
                            {r.lines.map((line) => (
                              <LineCard
                                key={line.id}
                                line={line}
                                onPay={() => setPayFor(line)}
                                onEdit={() =>
                                  setDealFor({
                                    id: line.id,
                                    partnerId: line.partnerId,
                                    projectId: line.projectId,
                                    rate: String(line.rate),
                                    note: line.note ?? "",
                                  })
                                }
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </Inner>
                  );
                })}
            </div>

            <p className="mt-3 text-[12px] leading-snug text-[var(--sa-text-tertiary)]">
              Profit is money received less money spent on that collection, before any commission —
              so paying one person does not reduce what the next is owed. Paying through this
              section files the payment in the Cost Tracker like any other cost.
            </p>
          </>
        )}
      </MoneyCard>

      {dealFor && (
        <DealDialog
          draft={dealFor}
          partners={report.partners}
          projects={projects}
          onClose={() => setDealFor(null)}
          onRemove={dealFor.id ? () => setDealFor(null) : undefined}
        />
      )}
      {payFor && <PayDialog line={payFor} onClose={() => setPayFor(null)} />}
      {peopleOpen && (
        <PeopleDialog report={report} onClose={() => setPeopleOpen(false)} />
      )}
    </>
  );
}

/**
 * Which person's block carries the column headings: the first one
 * that is actually open. Collapse that block and the headings move
 * down to the next open one rather than vanishing.
 */
function withHeadings(
  rollups: CommissionReport["rollups"],
  collapsed: Record<string, boolean>,
) {
  const first = rollups.findIndex((r) => !collapsed[r.partner.id]);
  return rollups.map((rollup, i) => ({ rollup, heading: i === first }));
}

// ── One collection's line ────────────────────────────────────

function LineRow({
  line,
  menuOpen,
  onMenu,
  onCloseMenu,
  onPay,
  onEdit,
}: {
  line: CommissionLine;
  menuOpen: boolean;
  onMenu: () => void;
  onCloseMenu: () => void;
  onPay: () => void;
  onEdit: () => void;
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);

  return (
    <div className={cn(ROW, "border-t border-[var(--sa-border)] py-2")}>
      <span className="min-w-0">
        <Link
          href={`/projects/${line.projectId}`}
          className="block truncate text-[13px] font-medium text-[var(--sa-text-primary)] hover:underline"
        >
          {line.projectName}
        </Link>
        <span className="block truncate text-[11.5px] text-[var(--sa-text-tertiary)]">
          {line.clientName}
          {!line.projectCounted ? " · left out of the figures" : ""}
        </span>
      </span>
      <span className={cn(NUM, "text-[var(--sa-text-secondary)]")}>{rateLabel(line.rate)}</span>
      <span
        className={cn(
          NUM,
          line.base < 0 ? "text-[var(--sa-danger)]" : "text-[var(--sa-text-secondary)]",
        )}
      >
        {line.base === 0 ? <Dash /> : usd(line.base)}
      </span>
      <span className={cn(NUM, "font-semibold text-[var(--sa-text-primary)]")}>
        {line.earned > 0 ? usd(line.earned) : <Dash />}
      </span>
      <span className={cn(NUM, "text-[var(--sa-text-secondary)]")}>
        {line.paid > 0 ? usd(line.paid) : <Dash />}
      </span>
      <span className={cn(NUM, "font-semibold text-[var(--sa-text-primary)]")}>
        {/* "Settled" has to mean something was earned and then paid.
            A collection that has not made a profit yet has earned
            nothing, and calling that settled reads as a closed account
            when it is an open one. */}
        {line.owed > 0.004 ? (
          usd(line.owed)
        ) : line.owed < -0.004 ? (
          <span className="text-[12px] font-normal text-[var(--sa-text-tertiary)]">
            {usd(-line.owed)} ahead
          </span>
        ) : line.earned > 0 ? (
          <span className="text-[12px] font-normal text-[var(--sa-text-tertiary)]">Settled</span>
        ) : (
          <Dash />
        )}
      </span>
      {/* Paying is the thing this table exists for, so it is a button
          on the row and not the first item of a menu nobody opens. */}
      <span className="flex justify-end">
        {line.owed > 0.004 ? (
          <Button kind="glass" className="h-[26px] px-3 text-[12px]" onClick={onPay}>
            Pay
          </Button>
        ) : (
          <button
            type="button"
            onClick={onPay}
            className="rounded-full px-2 py-0.5 text-[12px] text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-primary)]"
          >
            Pay
          </button>
        )}
      </span>
      <span className="relative flex justify-end">
        <button
          type="button"
          aria-label={`What to do about ${line.projectName}`}
          onClick={onMenu}
          className="rounded-md p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-primary)]"
        >
          <MoreHorizontal size={15} />
        </button>
        {menuOpen && (
          <>
            <button
              type="button"
              aria-label="Close the menu"
              onClick={onCloseMenu}
              className="fixed inset-0 z-40 cursor-default"
            />
            <div className="absolute top-full right-0 z-50 mt-1 min-w-[180px] overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] py-1 shadow-lg">
              <button type="button" onClick={onEdit} className={MENU_ITEM}>
                Change the rate
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={async () => {
                  setRemoving(true);
                  const res = await removeProjectCommission(line.id);
                  setRemoving(false);
                  onCloseMenu();
                  if (res.success) router.refresh();
                  else alert(res.error);
                }}
                className={cn(MENU_ITEM, "text-[var(--sa-danger)]")}
              >
                {removing ? "Taking it off…" : "Take it off this collection"}
              </button>
            </div>
          </>
        )}
      </span>
    </div>
  );
}

/** The same line on a phone: two figures that matter, then the rest. */
function LineCard({
  line,
  onPay,
  onEdit,
}: {
  line: CommissionLine;
  onPay: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <Link
            href={`/projects/${line.projectId}`}
            className="block truncate text-[13px] font-medium text-[var(--sa-text-primary)]"
          >
            {line.projectName}
          </Link>
          <span className="block truncate text-[11.5px] text-[var(--sa-text-tertiary)]">
            {line.clientName} · {rateLabel(line.rate)} of profit
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="sa-nums block text-[14px] font-semibold text-[var(--sa-text-primary)]">
            {line.owed > 0.004
              ? usd(line.owed)
              : line.owed < -0.004
                ? usd(-line.owed)
                : "—"}
          </span>
          <span className="block text-[11px] text-[var(--sa-text-tertiary)]">
            {line.owed < -0.004 ? "paid ahead" : "owed"}
          </span>
        </span>
      </div>
      {/* A figure that is not set shows a dash, never $0 — the same
          rule the rest of the money screens follow. Three dashes in a
          row is not a figure though, it is a sentence, so a collection
          with nothing on it says so. */}
      <p className="sa-nums mt-1.5 text-[11.5px] text-[var(--sa-text-tertiary)]">
        {line.base === 0 && line.earned === 0 && line.paid === 0 ? (
          "No money either way on this one yet"
        ) : (
          <>
            <span className={line.base < 0 ? "text-[var(--sa-danger)]" : undefined}>
              {money(line.base, { zeroIsDash: true })} profit
            </span>
            {" · "}
            {money(line.earned, { zeroIsDash: true })} earned ·{" "}
            {money(line.paid, { zeroIsDash: true })} paid
          </>
        )}
      </p>
      <div className="mt-2 flex gap-2">
        <Button kind="glass" className="h-[30px] flex-1 px-3 text-[12.5px]" onClick={onPay}>
          Pay
        </Button>
        <Button kind="quiet" className="h-[30px] px-3 text-[12.5px]" onClick={onEdit}>
          Change rate
        </Button>
      </div>
    </div>
  );
}

// ── Agreeing a rate ──────────────────────────────────────────

interface DealDraft {
  id?: string;
  partnerId: string;
  projectId: string;
  rate: string;
  note: string;
}

/**
 * A fresh deal, carrying the rate this person usually gets.
 *
 * The box has to open already filled rather than showing the rate as
 * grey placeholder text — placeholder text looks like a value, and
 * leaving it alone would have submitted nothing.
 */
function blankDeal(partner?: CommissionReport["partners"][number]): DealDraft {
  return {
    partnerId: partner?.id ?? "",
    projectId: "",
    rate: partner?.defaultRate != null ? String(partner.defaultRate) : "",
    note: "",
  };
}

function DealDialog({
  draft,
  partners,
  projects,
  onClose,
}: {
  draft: DealDraft;
  partners: CommissionReport["partners"];
  projects: ProjectMoneyRow[];
  onClose: () => void;
  onRemove?: () => void;
}) {
  const router = useRouter();
  const [partnerId, setPartnerId] = useState(draft.partnerId);
  const [projectId, setProjectId] = useState(draft.projectId);
  const [rate, setRate] = useState(draft.rate);
  const [note, setNote] = useState(draft.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const available = partners.filter((p) => !p.archivedAt || p.id === draft.partnerId);
  const partner = partners.find((p) => p.id === partnerId);
  const project = projects.find((p) => p.projectId === projectId);

  // What this rate would come to right now, so the percentage is not
  // being typed blind. It is the live profit, not a promise.
  const preview = useMemo(() => {
    const r = Number(rate);
    if (!project || !Number.isFinite(r) || r <= 0) return null;
    const base = project.pnl.profitBeforeCommission;
    return { base, earned: base > 0 ? (base * r) / 100 : 0 };
  }, [project, rate]);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await setProjectCommission({ projectId, partnerId, rate, note });
    setBusy(false);
    if (!res.success) {
      setError(res.error ?? "Something went wrong.");
      return;
    }
    router.refresh();
    onClose();
  }

  return (
    <Sheet title={draft.id ? "Change this commission" : "Add a commission"} onClose={onClose}>
      <Field label="Who it is for">
        <select
          value={partnerId}
          onChange={(e) => {
            setPartnerId(e.target.value);
            const p = partners.find((x) => x.id === e.target.value);
            // Prefill the rate you usually give this person, but never
            // overwrite one already typed.
            if (p?.defaultRate != null && !rate) setRate(String(p.defaultRate));
          }}
          className={FIELD}
          disabled={Boolean(draft.id)}
        >
          <option value="">Pick a person…</option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.defaultRate != null ? ` — usually ${rateLabel(p.defaultRate)}` : ""}
            </option>
          ))}
        </select>
      </Field>

      <Field label="On which collection">
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className={FIELD}
          disabled={Boolean(draft.id)}
        >
          <option value="">Pick a collection…</option>
          {projects.map((p) => (
            <option key={p.projectId} value={p.projectId}>
              {p.projectName} — {p.clientName}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Share of profit">
        <div className="relative">
          <input
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            inputMode="decimal"
            placeholder={partner?.defaultRate != null ? String(partner.defaultRate) : "10"}
            className={cn(FIELD, "sa-nums pr-8")}
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-[var(--sa-text-tertiary)]">
            %
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-[var(--sa-text-tertiary)]">
          A percentage of what this collection makes — money received less money spent, before any
          commission. A collection that loses money owes nothing.
        </p>
      </Field>

      {preview && (
        <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3.5 py-3">
          <p className="text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
            As things stand today
          </p>
          <p className="sa-nums mt-1 text-[13px] text-[var(--sa-text-secondary)]">
            {usd(preview.base)} profit · {rateLabel(Number(rate))} ·{" "}
            <span className="font-semibold text-[var(--sa-text-primary)]">
              {usd(preview.earned)}
            </span>
          </p>
          {project && project.pnl.invoicedOutstanding > 0 && (
            <p className="mt-1 text-[11.5px] leading-snug text-[var(--sa-text-tertiary)]">
              {usd(project.pnl.invoicedOutstanding)} is invoiced on this collection and not yet
              paid, so this will rise as it arrives.
            </p>
          )}
        </div>
      )}

      <Field label="Note (optional)">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What was agreed, and when"
          className={FIELD}
        />
      </Field>

      {error && <p className="text-[12.5px] text-[var(--sa-danger)]">{error}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <Button kind="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button
          kind="primary"
          disabled={busy || !partnerId || !projectId || !rate.trim()}
          onClick={submit}
        >
          {busy ? "Saving…" : draft.id ? "Save the rate" : "Add this commission"}
        </Button>
      </div>
    </Sheet>
  );
}

// ── Paying ───────────────────────────────────────────────────

function PayDialog({ line, onClose }: { line: CommissionLine; onClose: () => void }) {
  const router = useRouter();
  const owed = Math.max(0, Math.round(line.owed * 100) / 100);
  const [amount, setAmount] = useState(owed > 0 ? String(owed) : "");
  // The local day, not the UTC one. toISOString rolls over at midnight
  // UTC, which puts a payment filed on the evening of the 31st into
  // the following month for anyone west of Greenwich.
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await payCommission({
      commissionId: line.id,
      amount,
      datePaid: date,
      note,
    });
    setBusy(false);
    if (!res.success) {
      setError(res.error ?? "Something went wrong.");
      return;
    }
    router.refresh();
    onClose();
  }

  return (
    <Sheet title={`Pay ${line.partnerName}`} onClose={onClose}>
      <p className="text-[12.5px] leading-snug text-[var(--sa-text-secondary)]">
        {rateLabel(line.rate)} of {line.projectName}. {usd(line.earned)} earned,{" "}
        {usd(line.paid)} already paid.
      </p>

      <Field label="Amount">
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-[var(--sa-text-tertiary)]">
            $
          </span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            className={cn(FIELD, "sa-nums pl-7")}
          />
        </div>
        {owed > 0 && Number(amount) !== owed && (
          <button
            type="button"
            onClick={() => setAmount(String(owed))}
            className="mt-1 self-start text-[11.5px] text-[var(--sa-accent)] hover:underline"
          >
            Pay the full {usd(owed)}
          </button>
        )}
      </Field>

      <Field label="Date paid">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={cn(FIELD, "sa-nums")}
        />
      </Field>

      <Field label="Note (optional)">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Bank transfer, reference…"
          className={FIELD}
        />
      </Field>

      <p className="text-[11.5px] leading-snug text-[var(--sa-text-tertiary)]">
        This files a real cost against {line.projectName} in the Cost Tracker and lowers the
        agency&rsquo;s net. It is not a tick — only record it once the money has actually gone.
      </p>

      {error && <p className="text-[12.5px] text-[var(--sa-danger)]">{error}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <Button kind="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button kind="primary" disabled={busy || !amount} onClick={submit}>
          {busy ? "Filing it…" : "File this payment"}
        </Button>
      </div>
    </Sheet>
  );
}

// ── The people ───────────────────────────────────────────────

function PeopleDialog({
  report,
  onClose,
}: {
  report: CommissionReport;
  onClose: () => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(
    report.partners.length === 0 ? "new" : null,
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [defaultRate, setDefaultRate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(id: string | "new") {
    const p = id === "new" ? null : report.partners.find((x) => x.id === id);
    setEditing(id);
    setName(p?.name ?? "");
    setEmail(p?.email ?? "");
    setDefaultRate(p?.defaultRate != null ? String(p.defaultRate) : "");
    setNote(p?.note ?? "");
    setError(null);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const res = await savePartner({
      id: editing === "new" ? null : editing,
      name,
      email,
      note,
      defaultRate,
    });
    setBusy(false);
    if (!res.success) {
      setError(res.error ?? "Something went wrong.");
      return;
    }
    setEditing(null);
    router.refresh();
  }

  const owedBy = new Map(report.rollups.map((r) => [r.partner.id, r.owed]));

  return (
    <Sheet title="People you pay commission to" onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        {report.partners.length === 0 && editing !== "new" && (
          <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">Nobody here yet.</p>
        )}
        {report.partners.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-3 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-[var(--sa-text-primary)]">
                {p.name}
              </span>
              <span className="block truncate text-[11.5px] text-[var(--sa-text-tertiary)]">
                {p.defaultRate != null ? `usually ${rateLabel(p.defaultRate)}` : "no usual rate"}
                {p.email ? ` · ${p.email}` : ""}
              </span>
            </span>
            {p.archivedAt ? (
              <Chip tone="neutral">Put away</Chip>
            ) : (owedBy.get(p.id) ?? 0) > 0.004 ? (
              <span className="sa-nums shrink-0 text-[12.5px] text-[var(--sa-text-secondary)]">
                {usd(owedBy.get(p.id) ?? 0)} owed
              </span>
            ) : null}
            <Button kind="quiet" className="h-[28px] px-2.5 text-[12px]" onClick={() => open(p.id)}>
              Edit
            </Button>
            <Button
              kind="quiet"
              className="h-[28px] px-2.5 text-[12px]"
              onClick={async () => {
                const res = await setPartnerArchived(p.id, !p.archivedAt);
                if (res.success) router.refresh();
                else alert(res.error);
              }}
            >
              {p.archivedAt ? "Bring back" : "Put away"}
            </Button>
          </div>
        ))}
      </div>

      {editing ? (
        <div className="flex flex-col gap-3 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3.5 py-3">
          <p className="text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
            {editing === "new" ? "Someone new" : "Edit"}
          </p>
          <Field label="Name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Who they are"
              className={FIELD}
            />
          </Field>
          <Field label="Email (optional)">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="For sending them the figure"
              className={FIELD}
            />
          </Field>
          <Field label="Usual rate (optional)">
            <div className="relative">
              <input
                value={defaultRate}
                onChange={(e) => setDefaultRate(e.target.value)}
                inputMode="decimal"
                placeholder="10"
                className={cn(FIELD, "sa-nums pr-8")}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-[var(--sa-text-tertiary)]">
                %
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[var(--sa-text-tertiary)]">
              Filled in for you when you add them to a collection. Each collection can differ.
            </p>
          </Field>
          <Field label="Note (optional)">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="How you know them, what was agreed"
              className={FIELD}
            />
          </Field>
          {error && <p className="text-[12.5px] text-[var(--sa-danger)]">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button kind="quiet" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button kind="primary" disabled={busy || !name.trim()} onClick={save}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      ) : (
        <Button kind="glass" className="self-start" onClick={() => open("new")}>
          Add a person
        </Button>
      )}

      <p className="text-[11.5px] leading-snug text-[var(--sa-text-tertiary)]">
        Putting somebody away hides them from the pickers and keeps every figure they have ever
        been paid. Nobody is ever deleted.
      </p>
    </Sheet>
  );
}

// ── Shared bits ──────────────────────────────────────────────

/** Today where the person is sitting, as YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <label className="mb-1 text-[11px] font-semibold tracking-wide text-[var(--sa-text-tertiary)] uppercase">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * A plain centred panel rather than the shadcn dialog.
 *
 * These forms are tall — the commission one shows a live preview — and
 * on a phone a fixed-height dialog crops the buttons off the bottom.
 * This scrolls the whole thing instead.
 */
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="fixed inset-0 -z-10 cursor-default"
      />
      <div
        role="dialog"
        aria-label={title}
        className="my-auto w-full max-w-[460px] rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)] shadow-xl"
      >
        <div className="border-b border-[var(--sa-border)] px-4 py-3">
          <h2 className="text-[13.5px] font-semibold text-[var(--sa-text-primary)]">{title}</h2>
        </div>
        <div className="flex flex-col gap-3.5 p-4">{children}</div>
      </div>
    </div>
  );
}
