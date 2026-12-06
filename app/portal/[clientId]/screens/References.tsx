"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link2, Plus, X } from "lucide-react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { uploadFile } from "@/lib/storage";
import type { Client } from "@/lib/data";
import {
  listReferenceSamplesForPortal,
  submitReferenceSampleFromPortal,
} from "../actions";
import type { PortalProject } from "../page";
import {
  Button,
  Card,
  ChipToggle,
  Chip,
  DropZone,
  Field,
  PageHead,
  SelectInput,
  TextArea,
  TextInput,
  cx,
} from "../shell/Primitives";
import { shortDate } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// References — handoff screen 11.
//
// Cards of the garments and details a client has pointed us to,
// each one linkable to a style. It was a stacked list of forms
// with its own colour palette — five hard-coded pastel status
// pills that belonged to no theme and went unreadable in dark
// mode — and the photos, which are the entire point of a
// reference, were four thumbnails at the bottom of a row.
//
// Two ways in, because there are two kinds of reference: a
// garment physically posted to us, which needs a courier and a
// tracking number, and a link to something online, which needs
// neither. One form asking for both made every link submission
// look half-finished.
// ─────────────────────────────────────────────────────────────

const PURPOSES = ["shape", "fit", "fabric", "other"] as const;

/**
 * How far along a posted garment is. Neutral everywhere except
 * arrived, because none of these need the client to do anything —
 * the handoff reserves colour for what is waiting on them.
 */
const STATUS: Record<string, { label: string; tone: "neutral" | "good" | "blue" }> = {
  submitted: { label: "Submitted", tone: "blue" },
  in_transit: { label: "In transit", tone: "neutral" },
  arrived: { label: "Arrived", tone: "good" },
  in_factory: { label: "At the factory", tone: "good" },
  returned: { label: "Returned", tone: "neutral" },
};

/**
 * reference_samples has no column for a link, and adding one means a
 * migration the agency has to run before the feature works at all. The
 * link therefore lives on its own first line of the note, where it
 * reads correctly to anyone looking at the row in the agency app and
 * can be pulled back out here.
 */
const LINK_LINE = /^https?:\/\/\S+$/m;

function linkIn(notes: string | null | undefined): string | null {
  return notes?.match(LINK_LINE)?.[0] ?? null;
}

function noteWithoutLink(notes: string | null | undefined): string {
  return (notes ?? "").replace(LINK_LINE, "").trim();
}

interface Sample {
  id: string;
  item_description: string;
  brand: string | null;
  size: string | null;
  reference_for: string[] | null;
  reference_for_other: string | null;
  product_id: string | null;
  courier: string | null;
  tracking_number: string | null;
  expected_arrival_date: string | null;
  client_notes: string | null;
  client_images: string[] | null;
  status: string;
  submitted_at: string;
}

const EMPTY = {
  item_description: "",
  brand: "",
  size: "",
  reference_for: [] as string[],
  reference_for_other: "",
  product_id: "",
  courier: "",
  tracking_number: "",
  expected_arrival_date: "",
  client_notes: "",
  link: "",
};

export function References({
  client,
  projects,
}: {
  client: Client;
  projects: PortalProject[];
}) {
  const products = useMemo(
    () => projects.flatMap((p) => p.products.map((x) => ({ id: x.id, name: x.name }))),
    [projects],
  );
  const productName = (id: string | null) =>
    id ? (products.find((p) => p.id === id)?.name ?? null) : null;

  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<null | "garment" | "link">(null);
  const [form, setForm] = useState(EMPTY);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    listReferenceSamplesForPortal(client.id)
      .then((rows) => {
        if (!cancelled) setSamples(rows as Sample[]);
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load your references. Reload the page and try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client.id]);

  function close() {
    setMode(null);
    setForm(EMPTY);
    setImages([]);
    setError(null);
  }

  async function upload(files: File[]) {
    setUploading(true);
    const urls: string[] = [];
    for (const file of files) {
      seq.current += 1;
      const path = `references/portal-${client.id}-${Date.now()}-${seq.current}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const { url } = await uploadFile("product-media", path, file);
      if (url) urls.push(url);
    }
    setImages((prev) => [...prev, ...urls]);
    setUploading(false);
  }

  async function save() {
    if (!form.item_description.trim()) return;
    setSaving(true);
    setError(null);
    const link = form.link.trim();
    const notes = [link || null, form.client_notes.trim() || null].filter(Boolean).join("\n\n");
    const res = await submitReferenceSampleFromPortal({
      id: `ref-${Date.now()}`,
      client_id: client.id,
      product_id: form.product_id || null,
      item_description: form.item_description.trim(),
      brand: form.brand.trim() || null,
      size: form.size.trim() || null,
      reference_for: form.reference_for,
      reference_for_other: form.reference_for.includes("other")
        ? form.reference_for_other.trim() || null
        : null,
      courier: form.courier.trim() || null,
      tracking_number: form.tracking_number.trim() || null,
      expected_arrival_date: form.expected_arrival_date || null,
      client_notes: notes || null,
      client_images: images,
      status: "submitted",
      submitted_at: new Date().toISOString(),
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setSamples((prev) => [res.sample as Sample, ...prev]);
    close();
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHead
        title="References"
        sub="Garments and details you have pointed us to. Each one can be linked to a style."
        actions={
          <>
            <Button kind="primary" onClick={() => setMode("garment")}>
              <Plus size={13} strokeWidth={2} />
              Add a reference
            </Button>
            <Button onClick={() => setMode("link")}>
              <Link2 size={13} strokeWidth={1.8} />
              Paste a link
            </Button>
          </>
        }
      />

      {error && !mode ? (
        <p className="text-[12.5px]" style={{ color: "var(--amber)" }}>
          {error}
        </p>
      ) : null}

      {loading ? (
        <Card>
          <p className="py-6 text-center text-[12.5px]" style={{ color: "var(--label-3)" }}>
            Loading your references…
          </p>
        </Card>
      ) : samples.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center gap-1.5 py-10 text-center">
            <p className="text-[13px] font-medium" style={{ color: "var(--label)" }}>
              Nothing here yet
            </p>
            <p className="max-w-sm text-[12.5px]" style={{ color: "var(--label-2)" }}>
              Send us a garment you want something to feel like, or paste a link to one. It saves a
              sample round more often than a paragraph does.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {samples.map((s) => (
            <ReferenceCard key={s.id} sample={s} styleName={productName(s.product_id)} />
          ))}
        </div>
      )}

      {mode ? (
        <Dialog
          title={mode === "link" ? "Paste a link" : "Add a reference"}
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Cancel</Button>
              <Button
                kind="primary"
                onClick={save}
                disabled={saving || uploading || !form.item_description.trim()}
              >
                {saving ? "Sending…" : "Send it to us"}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3.5">
            <Field label="What is it?" required>
              <TextInput
                autoFocus
                value={form.item_description}
                onChange={(v) => setForm((f) => ({ ...f, item_description: v }))}
                placeholder="For example: vintage work jacket"
              />
            </Field>

            {mode === "link" ? (
              <Field label="Link" hint="A product page, a lookbook, a post — anything we can open.">
                <TextInput
                  value={form.link}
                  onChange={(v) => setForm((f) => ({ ...f, link: v }))}
                  placeholder="https://"
                />
              </Field>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="Brand">
                  <TextInput
                    value={form.brand}
                    onChange={(v) => setForm((f) => ({ ...f, brand: v }))}
                    placeholder="If it has one"
                  />
                </Field>
                <Field label="Size">
                  <TextInput
                    value={form.size}
                    onChange={(v) => setForm((f) => ({ ...f, size: v }))}
                    placeholder="M / EU 48 / UK 12"
                  />
                </Field>
              </div>
            )}

            <Field label="Link it to a style" hint="Optional. It keeps the reference beside the work.">
              <SelectInput
                value={form.product_id}
                onChange={(v) => setForm((f) => ({ ...f, product_id: v }))}
              >
                <option value="">Not linked to a style</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <div>
              <p className="mb-1.5 text-[12.5px] font-medium" style={{ color: "var(--label)" }}>
                What should we take from it?
              </p>
              <div className="flex flex-wrap gap-2">
                {PURPOSES.map((p) => (
                  <ChipToggle
                    key={p}
                    selected={form.reference_for.includes(p)}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        reference_for: f.reference_for.includes(p)
                          ? f.reference_for.filter((x) => x !== p)
                          : [...f.reference_for, p],
                      }))
                    }
                  >
                    <span className="capitalize">{p}</span>
                  </ChipToggle>
                ))}
              </div>
              {form.reference_for.includes("other") ? (
                <div className="mt-2">
                  <TextInput
                    value={form.reference_for_other}
                    onChange={(v) => setForm((f) => ({ ...f, reference_for_other: v }))}
                    placeholder="Describe what else to take from it"
                  />
                </div>
              ) : null}
            </div>

            {mode === "garment" ? (
              <>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Field label="Courier" hint="If you have already sent it.">
                    <TextInput
                      value={form.courier}
                      onChange={(v) => setForm((f) => ({ ...f, courier: v }))}
                      placeholder="DHL, FedEx, Royal Mail"
                    />
                  </Field>
                  <Field label="Tracking number">
                    <TextInput
                      value={form.tracking_number}
                      onChange={(v) => setForm((f) => ({ ...f, tracking_number: v }))}
                      placeholder="Optional"
                    />
                  </Field>
                </div>
                <Field label="Expected arrival">
                  <TextInput
                    type="date"
                    value={form.expected_arrival_date}
                    onChange={(v) => setForm((f) => ({ ...f, expected_arrival_date: v }))}
                  />
                </Field>
              </>
            ) : null}

            <div>
              <p className="mb-1.5 text-[12.5px] font-medium" style={{ color: "var(--label)" }}>
                Photos
              </p>
              {images.length > 0 ? (
                <div className="mb-2 grid grid-cols-4 gap-2">
                  {images.map((url) => (
                    <div
                      key={url}
                      className="group relative aspect-square overflow-hidden rounded-[12px]"
                      style={{ background: "var(--fill)" }}
                    >
                      <img
                        src={sizedImage(url, 300)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <button
                        onClick={() => setImages((prev) => prev.filter((u) => u !== url))}
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full text-white"
                        style={{ background: "rgba(0,0,0,.6)" }}
                      >
                        <X size={11} strokeWidth={2.2} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              <DropZone
                busy={uploading}
                onFiles={upload}
                label={
                  images.length > 0
                    ? "Add another photo"
                    : "Drop photos of it here, or click to choose"
                }
              />
            </div>

            <Field label="Anything else we should know?">
              <TextArea
                rows={3}
                value={form.client_notes}
                onChange={(v) => setForm((f) => ({ ...f, client_notes: v }))}
                placeholder="The part that matters, and the part that doesn't"
              />
            </Field>

            {error ? (
              <p className="text-[12.5px]" style={{ color: "var(--amber)" }}>
                {error}
              </p>
            ) : null}

          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

// ── One reference ────────────────────────────────────────────

function ReferenceCard({ sample, styleName }: { sample: Sample; styleName: string | null }) {
  const photo = sample.client_images?.[0] ?? null;
  const link = linkIn(sample.client_notes);
  const note = noteWithoutLink(sample.client_notes);
  const status = STATUS[sample.status] ?? STATUS.submitted;

  const purposes = [
    ...(sample.reference_for ?? []).filter((p) => p !== "other"),
    sample.reference_for_other,
  ].filter(Boolean) as string[];

  // The line the handoff writes under the title: what it is for, in
  // the fewest words that still say it.
  const under = [
    styleName ? `Linked to ${styleName}` : null,
    purposes.length ? purposes.join(" and ") : null,
    sample.brand && !styleName ? sample.brand : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const body = (
    <>
      <div className="aspect-[4/3] w-full overflow-hidden" style={{ background: "var(--fill)" }}>
        {photo ? (
          <img
            src={sizedImage(photo, 600)}
            alt={sample.item_description}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="text-[11.5px]" style={{ color: "var(--label-3)" }}>
              {link ? "Link only" : "No photo"}
            </span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1 p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[13px] font-medium tight" style={{ color: "var(--label)" }}>
            {sample.item_description}
          </p>
          <Chip tone={status.tone}>{status.label}</Chip>
        </div>
        {under ? (
          <p className="text-[12px] leading-snug" style={{ color: "var(--label-2)" }}>
            {under}
          </p>
        ) : null}
        {note ? (
          <p className="line-clamp-2 text-[12px] leading-snug" style={{ color: "var(--label-3)" }}>
            {note}
          </p>
        ) : null}
        {sample.tracking_number || sample.expected_arrival_date ? (
          <p className="text-[11.5px]" style={{ color: "var(--label-3)" }}>
            {[
              sample.courier ? `Via ${sample.courier}` : null,
              sample.tracking_number,
              sample.expected_arrival_date ? `Due ${shortDate(sample.expected_arrival_date)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </div>
    </>
  );

  const shell = "mac-card flex flex-col overflow-hidden";

  return link ? (
    <a href={link} target="_blank" rel="noreferrer" className={cx(shell, "transition-opacity hover:opacity-90")}>
      {body}
    </a>
  ) : (
    <div className={shell}>{body}</div>
  );
}

// ── Dialog ───────────────────────────────────────────────────

function Dialog({
  title,
  onClose,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Pinned under the scroll area: the submit button of a form this
      long is otherwise below the fold on a laptop, and a form whose
      send button you have to go looking for reads as broken. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center"
      style={{ background: "rgba(0,0,0,.45)" }}
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-[640px] overflow-hidden rounded-[var(--sa-r-dialog)]"
        style={{ background: "var(--sa-window)", boxShadow: "var(--card-shadow)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-3 px-4 py-3"
          style={{ borderBottom: "1px solid var(--sep)" }}
        >
          <h2 className="text-[15px] font-semibold tight" style={{ color: "var(--label)" }}>
            {title}
          </h2>
          <button onClick={onClose} aria-label="Close" style={{ color: "var(--label-2)" }}>
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
        <div className="max-h-[66vh] overflow-y-auto p-4">{children}</div>
        {footer ? (
          <div
            className="flex flex-wrap justify-end gap-2 px-4 py-3"
            style={{ borderTop: "1px solid var(--sep)" }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
