"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CommandCentre } from "@/lib/command-centre";
import { QUEUE_META } from "@/lib/command-centre";
import {
  GROUP_META,
  ROWS_PER_GROUP,
  groupForKind,
  type WhenGroup,
} from "@/lib/dashboard-work";
import type { AgencyDashboard as DashboardData } from "./dashboard-actions";
import { DumpBar } from "@/components/dashboard/DumpBar";
import {
  ActionRow,
  EmptyLine,
  Panel,
  PanelHeader,
  ProductCard,
  StageBar,
  StatTile,
} from "@/components/dashboard/Primitives";
import { Toolbar } from "@/components/surface";

/**
 * The agency dashboard.
 *
 * Three questions in order — where the money is, where the work is,
 * what needs dealing with — and nothing else. It replaces a screen of
 * eleven flat, equally-loud queues that answered only the third.
 *
 * The rule that keeps it honest: nothing appears twice. A style on the
 * product board is not also a row in a list below it.
 */
export function AgencyDashboard({
  centre,
  data,
}: {
  centre: CommandCentre;
  data: DashboardData;
}) {
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [openGroup, setOpenGroup] = useState<Record<WhenGroup, boolean>>({
    today: true,
    week: true,
    drifting: false,
  });

  // Every style already on the product board, so the lists below cannot
  // show it a second time.
  const onBoard = useMemo(
    () => new Set(data.boards.flatMap((b) => b.products.map((p) => p.id))),
    [data.boards],
  );

  const groups = useMemo(() => {
    const out: Record<WhenGroup, Array<{ kind: string; item: CommandCentre["queues"][number]["items"][number] }>> = {
      today: [],
      week: [],
      drifting: [],
    };
    for (const queue of centre.queues) {
      for (const item of queue.items) {
        if (onBoard.has(item.id)) continue;
        out[groupForKind(queue.kind)].push({ kind: queue.kind, item });
      }
    }
    // Overdue first, then whatever the queue builder thought most urgent.
    const weight = { overdue: 0, today: 1, soon: 2, waiting: 3 } as const;
    for (const key of Object.keys(out) as WhenGroup[]) {
      out[key].sort(
        (a, b) =>
          (weight[a.item.urgency] ?? 9) - (weight[b.item.urgency] ?? 9) ||
          a.item.rank - b.item.rank,
      );
    }
    return out;
  }, [centre.queues, onBoard]);

  const totalWaiting =
    groups.today.length + groups.week.length + groups.drifting.length;

  const status =
    totalWaiting === 0
      ? "Nothing waiting on you."
      : `${groups.today.length} to deal with today · ${data.work.total} styles in flight`;

  const todayRows = groups.today;
  const todayShown = showAll.today ? todayRows : todayRows.slice(0, ROWS_PER_GROUP);

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--sa-bg)]">
      <Toolbar
        crumbs={[{ label: "Command Centre" }]}
        actions={
          <div className="w-[190px] sm:w-[300px] lg:w-[380px]">
            <DumpBar />
          </div>
        }
      />

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-4 pt-4 pb-24 sm:px-6 md:pb-8">
        {/* 1 — title block */}
        <header className="min-w-0">
          <h1 className="text-[22px] leading-tight font-semibold text-[var(--sa-text-primary)]">
            Command Centre
          </h1>
          <p className="truncate text-[12.5px] text-[var(--sa-text-tertiary)]">{status}</p>
        </header>

        {/*
          2 — the hero row: the money on the left, what needs you today
          on the right.

          The handoff's home screens all open this way, and it fixes the
          real problem with the old order: "to deal with today" was the
          fifth panel down, below a stage bar and a board of cards, so
          the one list that is actually a to-do list was the last thing
          you reached. It is now beside the money, above the fold.
        */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {data.seesMoney && data.money.length > 0 && (
            <div className="grid auto-rows-min grid-cols-2 content-start gap-3 xl:grid-cols-3">
              {data.money.map((tile, i) => (
                <div
                  key={tile.key}
                  // Five tiles never divide evenly into two or three
                  // columns. The last one takes the full width rather
                  // than sitting half-empty beside a gap.
                  className={cn(i === 4 && "col-span-2 xl:col-span-1")}
                >
                  <StatTile tile={tile} />
                </div>
              ))}
            </div>
          )}

          <Panel className="flex flex-col">
            <PanelHeader
              title={GROUP_META.today.label}
              count={todayRows.length}
              hint={GROUP_META.today.hint}
            />
            {todayRows.length === 0 ? (
              <EmptyLine>Nothing here. That is the good outcome.</EmptyLine>
            ) : (
              <>
                <div className="border-t border-[var(--sa-border)]">
                  {todayShown.map(({ kind, item }) => (
                    <ActionRow
                      key={`${kind}-${item.id}`}
                      title={item.title}
                      subtitle={item.subtitle ?? QUEUE_META[kind as keyof typeof QUEUE_META]?.label}
                      age={item.age}
                      urgency={item.urgency}
                      href={item.href}
                    />
                  ))}
                </div>
                {todayRows.length > ROWS_PER_GROUP && (
                  <button
                    type="button"
                    onClick={() => setShowAll((s) => ({ ...s, today: !s.today }))}
                    className="w-full border-t border-[var(--sa-border)] py-2 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
                  >
                    {showAll.today ? "Show fewer" : `Show all ${todayRows.length}`}
                  </button>
                )}
              </>
            )}
          </Panel>
        </div>

        {/* 3 — where the work is */}
        <Panel>
          <PanelHeader
            title="Where the work is"
            count={data.work.total}
            hint="Every style across the nine stages. Click a stage to open it."
          />
          {data.work.total === 0 ? (
            <EmptyLine>No styles yet.</EmptyLine>
          ) : (
            <StageBar
              segments={data.work.segments}
              total={data.work.total}
              movedThisWeek={data.work.movedThisWeek}
              notMovedIn={data.work.notMovedIn}
            />
          )}
        </Panel>

        {/* 4 — products that need you */}
        {data.boards.length > 0 && (
          <Panel>
            <PanelHeader
              title="Products that need you"
              count={data.boards.reduce((n, b) => n + b.products.length + b.more, 0)}
              hint="Nothing has moved on these for a week or more."
            />
            <div className="flex flex-col gap-5 px-4 pt-1 pb-4">
              {data.boards.map((board) => (
                <div key={board.clientId} className="flex min-w-0 flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link
                      href={`/clients/${board.clientId}`}
                      className="truncate text-[12px] font-semibold tracking-wide text-[var(--sa-text-secondary)] uppercase hover:text-[var(--sa-accent)]"
                    >
                      {board.clientName}
                    </Link>
                    <span className="shrink-0 text-[11px] tabular-nums text-[var(--sa-text-tertiary)]">
                      {board.products.length + board.more}
                    </span>
                  </div>

                  {/* One row per client that swipes sideways on a phone,
                      with the edge of the next card showing. */}
                  <div className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {board.products.map((p) => (
                      <div key={p.id} className="w-[128px] shrink-0 snap-start sm:w-[150px]">
                        <ProductCard
                          name={p.name}
                          image={p.image}
                          stageLabel={p.stageLabel}
                          waited={p.waited}
                          href={p.href}
                        />
                      </div>
                    ))}
                    {board.more > 0 && (
                      <Link
                        href={`/clients/${board.clientId}`}
                        className="flex aspect-[3/4] w-[128px] shrink-0 snap-start items-center justify-center rounded-xl border border-dashed border-[var(--sa-border-strong)] text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] sm:w-[150px]"
                      >
                        +{board.more} more
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        )}

        {/* 5 — everything else, by when rather than by what. Today is in
            the hero above, so it is not repeated here. */}
        {(["week", "drifting"] as WhenGroup[]).map((key) => {
          const rows = groups[key];
          if (rows.length === 0) return null;
          const expanded = openGroup[key];
          const shown = showAll[key] ? rows : rows.slice(0, ROWS_PER_GROUP);

          return (
            <Panel key={key}>
              <PanelHeader
                title={GROUP_META[key].label}
                count={rows.length}
                hint={GROUP_META[key].hint}
                open={expanded}
                onClick={() => setOpenGroup((s) => ({ ...s, [key]: !s[key] }))}
                right={
                  <ChevronDown
                    size={14}
                    className={cn(
                      "shrink-0 text-[var(--sa-text-tertiary)] transition-transform",
                      expanded && "rotate-180",
                    )}
                  />
                }
              />

              {expanded &&
                (rows.length === 0 ? (
                  <EmptyLine>Nothing here. That is the good outcome.</EmptyLine>
                ) : (
                  <>
                    <div className="border-t border-[var(--sa-border)]">
                      {shown.map(({ kind, item }) => (
                        <ActionRow
                          key={`${kind}-${item.id}`}
                          title={item.title}
                          subtitle={item.subtitle ?? QUEUE_META[kind as keyof typeof QUEUE_META]?.label}
                          age={item.age}
                          urgency={item.urgency}
                          href={item.href}
                        />
                      ))}
                    </div>
                    {rows.length > ROWS_PER_GROUP && (
                      <button
                        type="button"
                        onClick={() => setShowAll((s) => ({ ...s, [key]: !s[key] }))}
                        className="w-full border-t border-[var(--sa-border)] py-2 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
                      >
                        {showAll[key] ? "Show fewer" : `Show all ${rows.length}`}
                      </button>
                    )}
                  </>
                ))}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
