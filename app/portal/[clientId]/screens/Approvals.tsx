"use client";

import { imageUrl as sizedImage } from "@/lib/image-url";
import {
  Button,
  Card,
  Chip,
  EmptyLine,
  ListRow,
  PageHead,
  RowList,
} from "../shell/Primitives";
import type { AttentionItem, DecidedItem, PendingItem } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Approvals — handoff screen 02.
//
// Three bands, in the order a client cares about them: what is
// waiting on them, what will be, and what they have already
// settled. The third band is not padding — "did I already sign
// that?" is the question that otherwise arrives as an email.
//
// Payments are deliberately absent. An invoice needs the client
// too, and it is on the overview's Needs you list, but paying is
// not approving and a quote mixed in with sample sign-offs makes
// both look like paperwork.
// ─────────────────────────────────────────────────────────────

function Thumb({ src, dim }: { src?: string | null; dim?: boolean }) {
  return (
    <span
      className="flex h-[76px] w-[66px] shrink-0 items-center justify-center overflow-hidden rounded-[12px]"
      style={{ background: "var(--fill)", opacity: dim ? 0.6 : 1 }}
    >
      {src ? (
        <img
          src={sizedImage(src, 180)}
          alt=""
          loading="lazy"
          decoding="async"
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <span className="text-[10.5px]" style={{ color: "var(--label-3)" }}>
          No photo
        </span>
      )}
    </span>
  );
}

function BandLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2
      className="text-[11px] font-semibold uppercase tracking-[.08em]"
      style={{ color: "var(--label-3)" }}
    >
      {children}
    </h2>
  );
}

export function Approvals({
  waiting,
  pending,
  decided,
  onAct,
  onRequestChanges,
}: {
  waiting: AttentionItem[];
  pending: PendingItem[];
  decided: DecidedItem[];
  onAct: (item: AttentionItem) => void;
  onRequestChanges: (item: AttentionItem) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <PageHead
        title="Approvals"
        sub={
          waiting.length === 0
            ? "Nothing is waiting on you."
            : `${waiting.length} waiting for you · nothing moves to the next stage until you approve`
        }
      />

      <section className="flex flex-col gap-2.5">
        <BandLabel>Waiting for you</BandLabel>
        {waiting.length === 0 ? (
          <Card>
            <p className="text-center text-[12.5px]" style={{ color: "var(--label-3)" }}>
              You are all caught up.
            </p>
          </Card>
        ) : (
          waiting.map((item) => (
            <Card key={item.id}>
              <div className="flex flex-wrap items-center gap-4">
                <Thumb src={item.thumb} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px]" style={{ color: "var(--label-3)" }}>
                    {item.meta}
                  </p>
                  <p className="mt-1 text-[15px] font-semibold tight" style={{ color: "var(--label)" }}>
                    {item.title}
                  </p>
                  <p className="mt-1 text-[13px]" style={{ color: "var(--label-2)" }}>
                    {item.blurb}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button onClick={() => onRequestChanges(item)}>Request changes</Button>
                  <Button kind="primary" onClick={() => onAct(item)}>
                    {item.action}
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </section>

      {pending.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <BandLabel>Coming next</BandLabel>
          {pending.map((item) => (
            <Card key={item.id}>
              <div className="flex flex-wrap items-center gap-4" style={{ opacity: 0.62 }}>
                <Thumb src={item.thumb} dim />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px]" style={{ color: "var(--label-3)" }}>
                    {item.meta}
                  </p>
                  <p className="mt-1 text-[15px] font-semibold tight" style={{ color: "var(--label)" }}>
                    {item.title}
                  </p>
                  <p className="mt-1 text-[13px]" style={{ color: "var(--label-2)" }}>
                    {item.blurb}
                  </p>
                </div>
                <Chip>Not ready yet</Chip>
              </div>
            </Card>
          ))}
        </section>
      )}

      <Card title="Approved" flush>
        {decided.length === 0 ? (
          <EmptyLine>Nothing signed off yet.</EmptyLine>
        ) : (
          <RowList>
            {decided.map((item) => (
              <ListRow
                key={item.id}
                title={item.title}
                sub={item.meta}
                right={<Chip tone="good">{item.chip}</Chip>}
              />
            ))}
          </RowList>
        )}
      </Card>
    </div>
  );
}
