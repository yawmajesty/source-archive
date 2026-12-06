"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, FileText, Play, Send, Upload } from "lucide-react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { Lightbox } from "@/components/shared/Lightbox";
import { uploadFile } from "@/lib/storage";
import { mediaKindFor, type ProductMediaItem } from "@/lib/product-media";
import { STAGE_LABEL as WORK_LABEL, groupByDate } from "@/lib/production-log";
import { STAGE_LABEL as PRODUCT_STAGE_LABEL } from "@/lib/stages";
import type { Client, PortalFile } from "@/lib/data";
import type { PortalProduct } from "../page";
import type { ClientTechPack } from "../techpack-actions";
import {
  addPortalProductMedia,
  approveSampleFromPortal,
  deletePortalProductMedia,
  submitPortalFeedback,
} from "../actions";
import { TechPackSignOff } from "../shell/TechPackSignOff";
import { CostingInspector, SampleTimeline } from "../shell/CostingInspector";
import { YourPrice } from "../shell/Pricing";
import {
  Button,
  Card,
  Chip,
  EmptyLine,
  ListRow,
  PageHead,
  RowList,
  StageBar,
  clientStageLabel,
  cx,
} from "../shell/Primitives";
import { shortDate } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Product page — handoff screen 05.
//
// Two changes of substance over the old sheet. The page now
// shows price, which it never did: a client could see MOQ, order
// quantity and lead time but not what any of it cost them, so
// they went back to the quote email. And feedback moved out of
// the middle of the page into a column of its own beside it, so
// a comment can be written while looking at the photograph or
// the figure it is about.
//
// Everything on the left is read-only. Category, fabric,
// colourways, sizes, MOQ, order quantity and lead times are ours
// to set, and the line under them says how to ask for a change
// rather than pretending a field is editable and failing.
// ─────────────────────────────────────────────────────────────

const PLACEHOLDER =
  "Leave feedback or a comment, for example: the stitching on the cuff is uneven";

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return shortDate(iso);
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[12px] px-3.5 py-3" style={{ background: "var(--fill)" }}>
      <p className="text-[11px]" style={{ color: "var(--label-3)" }}>
        {label}
      </p>
      <div className="mt-0.5 text-[13px] font-medium" style={{ color: "var(--label)" }}>
        {value}
      </div>
    </div>
  );
}

export function ProductPage({
  product,
  siblings,
  collectionName,
  client,
  agencyLabel,
  files,
  packs,
  stageSelector,
  onOpenSibling,
}: {
  product: PortalProduct;
  /** The rest of the collection, for Previous and Next. */
  siblings: PortalProduct[];
  collectionName: string;
  client: Client;
  agencyLabel: string;
  files: PortalFile[];
  packs: ClientTechPack[];
  /**
   * The agency's own stage control, when an agency user is looking at
   * the portal. Passed in rather than imported so this screen stays a
   * client screen and cannot grow agency tools by accident.
   */
  stageSelector?: React.ReactNode;
  onOpenSibling: (p: PortalProduct) => void;
}) {
  const [updates, setUpdates] = useState(
    [...product.updates].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    ),
  );
  const [media, setMedia] = useState<ProductMediaItem[]>(product.media ?? []);
  const [heroIdx, setHeroIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [stage, setStage] = useState<string>(product.stage);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const feedbackRef = useRef<HTMLTextAreaElement>(null);

  const initial = client.logo_initial ?? client.name[0].toUpperCase();
  const position = siblings.findIndex((p) => p.id === product.id);

  const productFiles = files.filter((f) => f.product_id === product.id);
  const productPacks = packs.filter((p) => p.product_id === product.id);

  const dates = [...product.milestones].sort(
    (a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime(),
  );

  // A date under each step of the bar: what happened, or what is planned.
  const stageDates: Record<string, string> = {};
  for (const ev of product.stageHistory ?? []) {
    if (!stageDates[ev.to_stage]) stageDates[ev.to_stage] = `Done ${shortDate(ev.created_at)}`;
  }
  if (product.expected_sample_date && !stageDates.sampling) {
    stageDates.sampling = `Due ${shortDate(product.expected_sample_date)}`;
  }

  async function approve() {
    if (approving) return;
    if (!window.confirm("Approve this sample and move it to the next stage? We'll be notified.")) return;
    setApproving(true);
    setApproveError(null);
    const res = await approveSampleFromPortal({
      product_id: product.id,
      client_id: client.id,
      client_name: client.name,
      client_initial: initial,
    });
    if (!res.success) {
      setApproveError(res.error);
      setApproving(false);
      return;
    }
    setUpdates((prev) => [
      {
        id: "upd-" + Date.now(),
        author: client.name,
        author_initials: initial,
        author_role: "client" as const,
        text: `Sample approved by ${client.name}.`,
        created_at: res.created_at,
      },
      ...prev,
    ]);
    setStage("approved");
    setApproving(false);
  }

  async function send() {
    if (!feedback.trim()) return;
    setSending(true);
    const res = await submitPortalFeedback({
      product_id: product.id,
      client_id: client.id,
      client_name: client.name,
      client_initial: initial,
      text: feedback.trim(),
    });
    if (res.success) {
      setUpdates((prev) => [
        {
          id: res.id,
          author: client.name,
          author_initials: initial,
          author_role: "client" as const,
          text: feedback.trim(),
          created_at: res.created_at,
        },
        ...prev,
      ]);
      setFeedback("");
    }
    setSending(false);
  }

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(e.target.files ?? []);
    if (!chosen.length) return;
    setUploading(true);
    setPhotoError(null);

    const done: { url: string; kind: "image" | "video" }[] = [];
    for (const file of chosen) {
      const path = `${product.id}/client-${Date.now()}-${file.name}`;
      const { url, error } = await uploadFile("product-media", path, file);
      if (error) setPhotoError(error);
      else if (url) done.push({ url, kind: mediaKindFor(file.name, file.type) });
    }

    if (done.length) {
      const res = await addPortalProductMedia({
        product_id: product.id,
        client_id: client.id,
        uploaded_by_name: client.name,
        items: done,
      });
      if (res.success) setMedia((prev) => [...prev, ...res.media]);
      else setPhotoError(res.error);
    }

    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removePhoto(item: ProductMediaItem) {
    // Clients may only remove what they added; ours is not theirs to delete.
    if (item.uploaded_by_role !== "client") return;
    const res = await deletePortalProductMedia({
      id: item.id,
      product_id: product.id,
      client_id: client.id,
    });
    if (res.success) setMedia((prev) => prev.filter((m) => m.id !== item.id));
    else setPhotoError(res.error ?? "Could not remove that file");
  }

  const hero = media[heroIdx] ?? media[0] ?? null;
  const mine = hero?.uploaded_by_role === "client";

  return (
    <div className="flex flex-col gap-4">
      <PageHead
        title={product.name}
        sub={[
          product.category,
          position >= 0 ? `${position + 1} of ${siblings.length} in ${collectionName}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          siblings.length > 1 ? (
            <>
              <Button
                disabled={position <= 0}
                onClick={() => position > 0 && onOpenSibling(siblings[position - 1])}
              >
                <ChevronLeft size={14} strokeWidth={1.8} />
                Previous
              </Button>
              <Button
                disabled={position < 0 || position >= siblings.length - 1}
                onClick={() =>
                  position >= 0 && position < siblings.length - 1 && onOpenSibling(siblings[position + 1])
                }
              >
                Next
                <ChevronRight size={14} strokeWidth={1.8} />
              </Button>
            </>
          ) : null
        }
      />

      <Card>
        <div className="mb-3">
          <Chip tone="blue">{clientStageLabel(stage)}</Chip>
        </div>
        <StageBar product={{ ...product, stage }} labelled dates={stageDates} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="Photos"
            action={
              <>
                <Button onClick={() => fileRef.current?.click()} disabled={uploading}>
                  <Upload size={13} strokeWidth={1.8} />
                  {uploading ? "Uploading…" : "Add photo or video"}
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={upload}
                />
              </>
            }
          >
            {photoError && (
              <p className="mb-2 text-[12px]" style={{ color: "var(--amber)" }}>
                Upload failed: {photoError}
              </p>
            )}

            {hero ? (
              <div className="flex flex-col gap-2.5">
                <div
                  className="group relative flex w-full items-center justify-center overflow-hidden rounded-[12px]"
                  style={{ minHeight: 240, maxHeight: "min(58vh, 520px)", background: "var(--fill)" }}
                >
                  <button
                    type="button"
                    aria-label="Open this photo full size"
                    className="flex h-full w-full items-center justify-center"
                    onClick={() => setLightboxIdx(heroIdx)}
                  >
                    {hero.kind === "video" ? (
                      <>
                        <video
                          src={hero.url}
                          className="max-h-[min(58vh,520px)] w-auto max-w-full object-contain"
                          muted
                          playsInline
                          preload="metadata"
                        />
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <span
                            className="flex h-14 w-14 items-center justify-center rounded-full text-white"
                            style={{ background: "rgba(0,0,0,0.45)" }}
                          >
                            <Play size={20} fill="currentColor" />
                          </span>
                        </span>
                      </>
                    ) : (
                      <img
                        src={hero.url}
                        alt={hero.caption ?? product.name}
                        className="max-h-[min(58vh,520px)] w-auto max-w-full object-contain"
                      />
                    )}
                  </button>
                  <span
                    className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
                    style={{
                      background: mine ? "var(--accent)" : "rgba(0,0,0,0.5)",
                      color: "#fff",
                    }}
                  >
                    {mine ? "Added by you" : `From ${agencyLabel}`}
                  </span>
                  {mine && (
                    <button
                      onClick={() => removePhoto(hero)}
                      aria-label="Remove this photo"
                      className="absolute top-2.5 right-2.5 hidden h-7 w-7 items-center justify-center rounded-full text-white group-hover:flex"
                      style={{ background: "rgba(0,0,0,0.5)" }}
                    >
                      ✕
                    </button>
                  )}
                </div>

                {media.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {media.map((item, i) => (
                      <button
                        key={item.id}
                        onClick={() => setHeroIdx(i)}
                        onDoubleClick={() => setLightboxIdx(i)}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[10px] transition-all"
                        style={{
                          boxShadow:
                            i === heroIdx
                              ? "inset 0 0 0 2px var(--accent)"
                              : "inset 0 0 0 1px var(--sep)",
                          opacity: i === heroIdx ? 1 : 0.65,
                        }}
                        title={item.kind === "video" ? "Video" : "Photo"}
                      >
                        {item.kind === "video" ? (
                          <video src={item.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                        ) : (
                          <img
                            loading="lazy"
                            decoding="async"
                            src={sizedImage(item.url, 160)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center gap-2 rounded-[12px] py-10"
                style={{ border: "1px dashed var(--sep)", background: "var(--fill)" }}
              >
                <Upload size={18} strokeWidth={1.5} style={{ color: "var(--label-3)" }} />
                <p className="text-[12px]" style={{ color: "var(--label-3)" }}>
                  Add a photo or video of this style
                </p>
              </button>
            )}
          </Card>

          {product.needs_techpack && (
            <TechPackSignOff
              productId={product.id}
              clientId={client.id}
              clientName={client.contact_name || client.name}
            />
          )}

          <YourPrice
            unitPrice={product.client_unit_price_usd ?? null}
            orderQty={product.order_qty ?? null}
            moq={product.moq ?? null}
            sampleFee={product.sample_fee_usd ?? null}
            sampleRounds={product.sample_round}
            volumeTiers={product.price_tiers ?? []}
            compositionTiers={product.composition_tiers ?? []}
          />

          <Card title="Product details">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <Detail label="Category" value={product.category || "—"} />
              <Detail
                label="MOQ"
                value={product.moq != null ? `${product.moq.toLocaleString()} per colour` : "TBC"}
              />
              <Detail
                label="Order qty"
                value={product.order_qty ? `${product.order_qty.toLocaleString()} units` : "TBC"}
              />
              <Detail
                label="Lead time"
                value={product.lead_time_days != null ? `${product.lead_time_days} days` : "TBC"}
              />
              <Detail
                label="Colourways"
                value={
                  product.colorways.length > 0 ? (
                    <span className="flex flex-wrap gap-1">
                      {product.colorways.map((c) => (
                        <Chip key={c}>{c}</Chip>
                      ))}
                    </span>
                  ) : (
                    "TBC"
                  )
                }
              />
              <Detail label="Sample round" value={`Round ${product.sample_round}`} />
            </div>
            <p className="mt-3 text-[12px]" style={{ color: "var(--label-3)" }}>
              Want to change something here? Leave a comment and {agencyLabel} will update it.
            </p>
          </Card>

          {(product.stageHistory.length > 0 || product.productionLog.length > 0) && (
            <Card title="How it's being made" flush>
              <div className="flex flex-col gap-3 p-4">
                {product.stageHistory.map((ev) => (
                  <div key={ev.id} className="flex gap-3">
                    <span className="mt-1.5 h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: "var(--accent)" }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px]" style={{ color: "var(--label)" }}>
                        Moved to{" "}
                        <strong>{PRODUCT_STAGE_LABEL[ev.to_stage] ?? ev.to_stage}</strong>
                        {ev.from_stage ? (
                          <span style={{ color: "var(--label-3)" }}>
                            {" "}from {PRODUCT_STAGE_LABEL[ev.from_stage] ?? ev.from_stage}
                          </span>
                        ) : null}
                      </p>
                      {ev.note ? (
                        <p className="mt-0.5 text-[12.5px]" style={{ color: "var(--label-2)" }}>
                          {ev.note}
                        </p>
                      ) : null}
                      <p className="tnum mt-0.5 text-[11.5px]" style={{ color: "var(--label-3)" }}>
                        {shortDate(ev.created_at)}
                        {ev.changed_by_name ? ` · ${ev.changed_by_name}` : ""}
                      </p>
                    </div>
                  </div>
                ))}

                {groupByDate(product.productionLog).map((day) => (
                  <div key={day.date} className="flex gap-3">
                    <span className="mt-1.5 h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: "var(--fill)" }} />
                    <div className="min-w-0 flex-1">
                      <p className="tnum text-[11.5px]" style={{ color: "var(--label-3)" }}>
                        {shortDate(day.date)}
                      </p>
                      {day.entries.map((e) => (
                        <div key={e.id} className="mt-1 flex flex-wrap items-baseline gap-1.5">
                          <Chip>{WORK_LABEL[e.stage]}</Chip>
                          <span className="text-[12.5px]" style={{ color: "var(--label)" }}>
                            {e.summary}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card title="Documents" flush>
            {productPacks.length === 0 && productFiles.length === 0 ? (
              <EmptyLine>Nothing filed against this style yet.</EmptyLine>
            ) : (
              <RowList>
                {productPacks.map((pack) => (
                  <ListRow
                    key={pack.id}
                    leading={<FileText size={14} style={{ color: "var(--label-3)" }} />}
                    title={pack.file_name || pack.title || `Tech pack v${pack.version}`}
                    sub={
                      pack.client_signed_at
                        ? `Signed by you and ${agencyLabel} on ${shortDate(pack.client_signed_at)}`
                        : `Uploaded ${shortDate(pack.created_at)}`
                    }
                    right={
                      <>
                        {pack.client_signed_at ? <Chip tone="good">Signed</Chip> : null}
                        {pack.file_url ? (
                          <a
                            href={pack.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[13px] font-medium"
                            style={{ color: "var(--accent)" }}
                          >
                            Open
                          </a>
                        ) : null}
                      </>
                    }
                  />
                ))}
                {productFiles.map((f) => (
                  <ListRow
                    key={f.id}
                    leading={<FileText size={14} style={{ color: "var(--label-3)" }} />}
                    title={f.filename}
                    sub={`${f.source === "agency" ? `From ${agencyLabel}` : "Your upload"} · ${shortDate(f.uploaded_at)}`}
                    right={
                      f.file_url ? (
                        <a
                          href={f.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[13px] font-medium"
                          style={{ color: "var(--accent)" }}
                        >
                          Open
                        </a>
                      ) : null
                    }
                  />
                ))}
              </RowList>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Updates and feedback">
            <div
              className="rounded-[12px] overflow-hidden"
              style={{ background: "var(--fill)", boxShadow: "inset 0 0 0 1px var(--sep)" }}
            >
              <textarea
                ref={feedbackRef}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={PLACEHOLDER}
                rows={3}
                className="block w-full resize-y bg-transparent px-3 py-2.5 text-[13px] leading-relaxed outline-none"
                style={{ color: "var(--label)", minHeight: 76 }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px]" style={{ color: "var(--label-3)" }}>
                ⌘ + Enter to send
              </span>
              <Button kind="primary" onClick={send} disabled={!feedback.trim() || sending}>
                <Send size={13} strokeWidth={1.8} />
                {sending ? "Sending…" : "Send comment"}
              </Button>
            </div>

            {stage === "sampling" && (
              <div className="mt-3">
                <Button kind="primary" onClick={approve} disabled={approving} className="w-full">
                  <CheckCircle2 size={14} strokeWidth={2} />
                  {approving ? "Approving…" : "Approve this sample"}
                </Button>
                {approveError && (
                  <p className="mt-2 text-[12px]" style={{ color: "var(--amber)" }}>
                    {approveError}
                  </p>
                )}
              </div>
            )}
            {stage === "approved" && product.stage !== "approved" && (
              <p
                className="mt-3 flex items-center justify-center gap-1.5 rounded-[12px] py-2 text-[12.5px] font-medium"
                style={{ background: "var(--fill)", color: "var(--green)" }}
              >
                <CheckCircle2 size={13} /> Sample approved · we have been notified
              </p>
            )}

            <div className="mt-4 flex flex-col gap-2">
              {updates.length === 0 ? (
                <p className="py-2 text-[12.5px]" style={{ color: "var(--label-3)" }}>
                  No messages yet. Be the first to leave feedback.
                </p>
              ) : (
                updates.map((u) => {
                  // author_role is authoritative; the name check is a fallback
                  // for notes written before migration 011 added the column.
                  const ours = u.author_role === "client" || u.author === client.name;
                  return (
                    <div
                      key={u.id}
                      className={cx("rounded-[12px] px-3 py-2.5")}
                      style={{
                        background: ours ? "var(--sa-selected)" : "var(--fill)",
                      }}
                    >
                      <p className="text-[13px] leading-relaxed" style={{ color: "var(--label)" }}>
                        {u.text}
                      </p>
                      <p className="mt-1 text-[11.5px]" style={{ color: "var(--label-3)" }}>
                        {ours ? "You" : u.author} · {relativeTime(u.created_at)}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {stageSelector ? <Card title="Move this style">{stageSelector}</Card> : null}

          <Card title="Dates" flush>
            {dates.length === 0 ? (
              <EmptyLine>No dates set for this style.</EmptyLine>
            ) : (
              <RowList>
                {dates.map((m) => {
                  const overdue = !m.completed_at && new Date(m.due_date).getTime() < Date.now();
                  return (
                    <ListRow
                      key={m.id}
                      title={m.title}
                      sub={shortDate(m.due_date)}
                      right={
                        m.completed_at ? (
                          <Chip tone="good">Done</Chip>
                        ) : overdue ? (
                          <Chip tone="warn">Overdue</Chip>
                        ) : null
                      }
                    />
                  );
                })}
              </RowList>
            )}
          </Card>

          <SampleTimeline product={product} />
          <CostingInspector product={product} />
        </div>
      </div>

      {lightboxIdx !== null && (
        <Lightbox items={media} startIndex={lightboxIdx} onClose={() => setLightboxIdx(null)} />
      )}
    </div>
  );
}
