"use client";

import { useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import type { PortalProduct } from "../page";
import {
  Button,
  Chip,
  StageBar,
  clientStageLabel,
  money,
} from "../shell/Primitives";
import { shortDate } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Product preview — handoff screen 04.
//
// Clicking a card used to swap the whole page for the product,
// which is a lot of ceremony for "what does this one cost
// again". The preview answers that in place and keeps the
// collection behind it, with Previous and Next so a client can
// walk the whole line sheet without going back each time.
//
// On a phone there is no preview: a dialog at that width is the
// product page with less room, so the card opens the page.
// ─────────────────────────────────────────────────────────────

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[12px] px-3 py-2.5" style={{ background: "var(--fill)" }}>
      <p
        className="text-[10.5px] font-semibold uppercase tracking-[.08em]"
        style={{ color: "var(--label-3)" }}
      >
        {label}
      </p>
      <p className="tnum mt-1 text-[16px] font-semibold tight" style={{ color: "var(--label)" }}>
        {value}
      </p>
    </div>
  );
}

export function ProductPreview({
  product,
  index,
  total,
  onPrev,
  onNext,
  onClose,
  onOpen,
  onComment,
}: {
  product: PortalProduct;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onOpen: () => void;
  onComment: () => void;
}) {
  // Arrow keys walk the collection and Escape leaves it. Without this
  // the Previous and Next buttons are the only way through a line
  // sheet of forty styles.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onPrev();
      if (e.key === "ArrowRight") onNext();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext]);

  const price = product.client_unit_price_usd;
  const qty = product.order_qty ?? product.moq ?? null;
  const orderTotal = price != null && qty != null ? price * qty : null;

  const next = product.expected_sample_date
    ? `Round ${product.sample_round} sample, ${shortDate(product.expected_sample_date)}`
    : "No date set";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,.45)" }}
      onClick={onClose}
    >
      {/* Opaque, not glass. A dialog's whole job is to take the page
          out of play; frosted over a grid of product photos left the
          price competing with somebody's jacket behind it. */}
      <div
        className="grid max-h-[86vh] w-full max-w-[860px] overflow-hidden rounded-[var(--sa-r-dialog)] md:grid-cols-2"
        style={{ background: "var(--sa-window)", boxShadow: "var(--card-shadow)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex min-h-[220px] items-center justify-center overflow-hidden"
          style={{ background: "var(--fill)" }}
        >
          {product.images?.[0] ? (
            <img
              src={sizedImage(product.images[0], 900)}
              alt={product.name}
              className="max-h-[86vh] max-w-full object-contain"
            />
          ) : (
            <span className="text-[12px]" style={{ color: "var(--label-3)" }}>
              No photo yet
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 overflow-y-auto p-4">
          <div className="flex items-center gap-2">
            <Button onClick={onPrev} className="!h-[30px] !w-[30px] !p-0">
              <ChevronLeft size={15} strokeWidth={1.8} />
            </Button>
            <Button onClick={onNext} className="!h-[30px] !w-[30px] !p-0">
              <ChevronRight size={15} strokeWidth={1.8} />
            </Button>
            <span className="tnum text-[12px]" style={{ color: "var(--label-2)" }}>
              {index + 1} of {total}
            </span>
            <span className="flex-1" />
            <Button onClick={onClose} className="!h-[30px] !w-[30px] !p-0">
              <X size={15} strokeWidth={1.8} />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone="blue">{clientStageLabel(product.stage)}</Chip>
            {product.category ? <Chip>{product.category}</Chip> : null}
          </div>

          <h2 className="text-[19px] font-semibold tighter" style={{ color: "var(--label)" }}>
            {product.name}
          </h2>

          <StageBar product={product} />

          <div className="grid grid-cols-2 gap-2">
            <Figure label="Your price" value={price != null ? money(price) : "To come"} />
            <Figure label="Units" value={qty != null ? qty.toLocaleString() : "—"} />
            <Figure
              label="Order total"
              value={
                orderTotal != null
                  ? orderTotal.toLocaleString("en-US", {
                      style: "currency",
                      currency: "USD",
                      maximumFractionDigits: 0,
                    })
                  : "—"
              }
            />
            <Figure label="Next" value={next} />
          </div>

          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <Button kind="primary" onClick={onOpen}>
              Open full page
            </Button>
            <Button onClick={onComment}>Leave a comment</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
