"use client";

import { useEffect, useRef, useState } from "react";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { createUploadTicket } from "@/lib/storage-actions";
import { PRODUCT_CATEGORIES, type ProductBrief } from "@/lib/product-brief";
import {
  addBriefMedia,
  createBrief,
  listBriefs,
  submitBrief,
  updateBrief,
} from "../product-brief-actions";
import { BriefEditor } from "../brief/ProductBriefTool";
import {
  Button,
  Card,
  Chip,
  ChipToggle,
  DropZone,
  Field,
  ListRow,
  PageHead,
  RowList,
  SelectInput,
  TextArea,
  TextInput,
} from "../shell/Primitives";
import { shortDate } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Brief a product — handoff screen 08.
//
// One form, and beside it the two things a client wants to know
// before they fill it in: what happens after they press send, and
// what they have already sent. The old landing screen asked for a
// name and a collection, then threw them into an eight-section
// questionnaire — which is the right tool for a garment you can
// describe in detail and a wall for someone who just wants to ask
// whether we can make a heavyweight boxy tee.
//
// So the short form is the front door and the long one is still
// behind it: anything saved here opens in the full editor, where
// fabric, fit, colour, trims, print and packaging each get their
// own question and their own photo strip. Nothing was removed —
// it stopped being the first thing you see.
// ─────────────────────────────────────────────────────────────

/** The five the handoff draws, mapped onto our own category list. */
const QUICK_CATEGORIES = ["Tops", "Outerwear", "Trousers", "Accessories", "Other"];

const STATUS_CHIP: Record<string, { label: string; tone: "neutral" | "blue" | "good" }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted: { label: "In review", tone: "blue" },
  accepted: { label: "Accepted", tone: "good" },
  declined: { label: "Closed", tone: "neutral" },
};

interface Collection {
  id: string;
  name: string;
}

export function BriefProduct({
  clientId,
  collections,
}: {
  clientId: string;
  collections: Collection[];
}) {
  const [briefs, setBriefs] = useState<ProductBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "send" | "save">(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<File[]>([]);

  const [form, setForm] = useState({
    projectId: "",
    name: "",
    category: "",
    description: "",
    quantity: "",
    targetPrice: "",
    neededBy: "",
  });

  // The collection list arrives with the page, but the first render of
  // this screen can precede it on a client with none yet.
  useEffect(() => {
    setForm((f) => (f.projectId ? f : { ...f, projectId: collections[0]?.id ?? "" }));
  }, [collections]);

  useEffect(() => {
    let cancelled = false;
    listBriefs(clientId)
      .then((b) => {
        if (!cancelled) setBriefs(b);
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load your briefs. Reload the page and try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (openId) {
    return (
      <BriefEditor
        briefId={openId}
        onBack={() => setOpenId(null)}
        onSubmitted={(id) => {
          setBriefs((p) => p.map((b) => (b.id === id ? { ...b, status: "submitted" } : b)));
          setOpenId(null);
        }}
        onDeleted={(id) => {
          setBriefs((p) => p.filter((b) => b.id !== id));
          setOpenId(null);
        }}
      />
    );
  }

  /**
   * Uploads go straight from the browser to storage with a one-off
   * ticket, the same way the full editor does it — a brief's reference
   * photos are routinely 8 MB each and a server action would have to
   * carry every one of them.
   */
  async function attach(briefId: string) {
    if (files.length === 0) return;
    setUploading(true);
    const supabase = createSupabase(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const done: Array<{ image_url: string; storage_path: string }> = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const ticket = await createUploadTicket(
            "brief-media",
            `${briefId}/${Date.now()}-${i}-${file.name.replace(/[^\w.-]+/g, "_")}`,
          );
          if (ticket.error || !ticket.path || !ticket.token) continue;
          const up = await supabase.storage
            .from("brief-media")
            .uploadToSignedUrl(ticket.path, ticket.token, file);
          if (up.error) continue;
          const { data } = supabase.storage.from("brief-media").getPublicUrl(ticket.path);
          done.push({ image_url: data.publicUrl, storage_path: ticket.path });
        } catch {
          // One refused photo should not lose the brief underneath it.
        }
      }
      if (done.length > 0) {
        // Every reference from this form goes into the "the garment"
        // slot. The full editor is where a photo gets told apart as
        // fabric or fit, and guessing here would put them in the wrong
        // place more often than not.
        await addBriefMedia({ briefId, slot: "reference", items: done });
      }
    } finally {
      setUploading(false);
    }
  }

  /** Creates the brief, writes everything the short form captured. */
  async function persist(): Promise<ProductBrief | null> {
    const res = await createBrief({
      clientId,
      projectId: form.projectId,
      name: form.name.trim(),
    });
    if (!res.success) {
      setError(res.error);
      return null;
    }
    const qty = Number(form.quantity);
    const price = Number(form.targetPrice);
    const patch: Partial<ProductBrief> = {
      category: form.category || null,
      description: form.description.trim() || null,
      target_quantity: Number.isFinite(qty) && qty > 0 ? Math.round(qty) : null,
      target_price: Number.isFinite(price) && price > 0 ? price : null,
      needed_by: form.neededBy || null,
    };
    await updateBrief(res.brief.id, patch);
    await attach(res.brief.id);
    return { ...res.brief, ...patch } as ProductBrief;
  }

  function reset() {
    setForm({
      projectId: collections[0]?.id ?? "",
      name: "",
      category: "",
      description: "",
      quantity: "",
      targetPrice: "",
      neededBy: "",
    });
    setFiles([]);
  }

  async function send() {
    if (busy) return;
    setBusy("send");
    setError(null);
    try {
      const brief = await persist();
      if (!brief) return;
      const res = await submitBrief(brief.id);
      if (!res.success) {
        // It is saved either way, so say where it went rather than
        // leaving them to wonder whether to type it all again.
        setBriefs((p) => [brief, ...p]);
        setError(`${res.error} It is saved as a draft — open it below to finish it.`);
        reset();
        return;
      }
      setBriefs((p) => [{ ...brief, status: "submitted" }, ...p]);
      reset();
    } catch {
      setError("Couldn't send the brief. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function saveForLater() {
    if (busy) return;
    setBusy("save");
    setError(null);
    try {
      const brief = await persist();
      if (!brief) return;
      setBriefs((p) => [brief, ...p]);
      reset();
      setOpenId(brief.id);
    } catch {
      setError("Couldn't save the brief. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  const ready = Boolean(form.name.trim() && form.projectId) && !uploading;

  return (
    <div className="flex flex-col gap-4">
      <PageHead
        title="Brief a product"
        sub="Tell us what you want to make. We reply with questions, a price range and a timeline."
      />

      {collections.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-[12.5px]" style={{ color: "var(--label-2)" }}>
            You don&apos;t have a collection to add to yet — we&apos;ll set one up with you first.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <Card>
            <div className="flex flex-col gap-3.5">
              <Field label="What is it?" required>
                <TextInput
                  value={form.name}
                  onChange={(v) => setForm((f) => ({ ...f, name: v }))}
                  placeholder="For example: heavyweight boxy tee"
                />
              </Field>

              <div>
                <p className="mb-1.5 text-[12.5px] font-medium" style={{ color: "var(--label)" }}>
                  Category
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_CATEGORIES.map((c) => (
                    <ChipToggle
                      key={c}
                      selected={form.category === c}
                      onClick={() => setForm((f) => ({ ...f, category: f.category === c ? "" : c }))}
                    >
                      {c}
                    </ChipToggle>
                  ))}
                </div>
                {form.category === "Other" ? (
                  <div className="mt-2">
                    {/* The quick list is five capsules; the real one is
                        fifteen. Picking Other opens the rest rather than
                        making someone describe knitwear in prose. */}
                    <SelectInput
                      value=""
                      onChange={(v) => setForm((f) => ({ ...f, category: v || "Other" }))}
                    >
                      <option value="">Something more specific?</option>
                      {PRODUCT_CATEGORIES.filter((c) => !QUICK_CATEGORIES.includes(c)).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </SelectInput>
                  </div>
                ) : null}
              </div>

              <Field label="Describe it">
                <TextArea
                  rows={4}
                  value={form.description}
                  onChange={(v) => setForm((f) => ({ ...f, description: v }))}
                  placeholder="Fit, fabric, details, anything you already know"
                />
              </Field>

              <div>
                <p className="mb-1.5 text-[12.5px] font-medium" style={{ color: "var(--label)" }}>
                  References
                </p>
                {files.length > 0 ? (
                  <ul className="mb-2 flex flex-col gap-1">
                    {files.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-[12.5px]"
                        style={{ background: "var(--fill)", color: "var(--label-2)" }}
                      >
                        <span className="min-w-0 truncate">{f.name}</span>
                        <button
                          onClick={() => setFiles((prev) => prev.filter((_, n) => n !== i))}
                          className="shrink-0 text-[12px]"
                          style={{ color: "var(--accent)" }}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <DropZone
                  busy={uploading}
                  accept="image/*"
                  onFiles={(picked) => setFiles((prev) => [...prev, ...picked])}
                  label="Drop photos or sketches here, or click to choose"
                />
                {/* Images only: a brief's references are shown as a photo
                    strip, and a PDF dropped here would upload and then
                    render as a broken thumbnail. A tech pack has a
                    screen of its own. */}
                <p className="mt-1.5 text-[11.5px]" style={{ color: "var(--label-3)" }}>
                  Have a tech pack or a spec sheet? Add it on the Files screen and mention it below.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Field label="Quantity" hint="Per colour if you know it">
                  <TextInput
                    type="number"
                    value={form.quantity}
                    onChange={(v) => setForm((f) => ({ ...f, quantity: v }))}
                    placeholder="300"
                  />
                </Field>
                <Field label="Target price per unit" hint="Helps us pick the right factory">
                  <TextInput
                    type="number"
                    value={form.targetPrice}
                    onChange={(v) => setForm((f) => ({ ...f, targetPrice: v }))}
                    placeholder="$ optional"
                  />
                </Field>
                <Field label="Needed by" hint="Launch or delivery date">
                  <TextInput
                    type="date"
                    value={form.neededBy}
                    onChange={(v) => setForm((f) => ({ ...f, neededBy: v }))}
                  />
                </Field>
              </div>

              {collections.length > 1 ? (
                <Field label="Which collection">
                  <SelectInput
                    value={form.projectId}
                    onChange={(v) => setForm((f) => ({ ...f, projectId: v }))}
                  >
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
              ) : null}

              {error ? (
                <p className="text-[12.5px]" style={{ color: "var(--amber)" }}>
                  {error}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button kind="primary" onClick={send} disabled={!ready || busy !== null}>
                  {busy === "send" ? "Sending…" : "Send brief"}
                </Button>
                <Button onClick={saveForLater} disabled={!ready || busy !== null}>
                  {busy === "save" ? "Saving…" : "Save for later"}
                </Button>
              </div>
              <p className="text-[11.5px]" style={{ color: "var(--label-3)" }}>
                Save for later opens the longer brief, where fabric, fit, colour, trims and
                packaging each get their own question.
              </p>
            </div>
          </Card>

          <div className="flex flex-col gap-4">
            <Card title="What happens next">
              <ol className="flex list-decimal flex-col gap-2.5 pl-4 text-[12.5px] leading-relaxed" style={{ color: "var(--label-2)" }}>
                <li>We read the brief and come back with questions, usually within 2 working days.</li>
                <li>You get a price range and a timeline.</li>
                <li>If you go ahead, it joins your collection as a new style at Concept.</li>
              </ol>
            </Card>

            <Card title="Your briefs" flush>
              {loading ? (
                <p className="px-4 py-5 text-center text-[12.5px]" style={{ color: "var(--label-3)" }}>
                  Loading…
                </p>
              ) : briefs.length === 0 ? (
                <p className="px-4 py-5 text-center text-[12.5px]" style={{ color: "var(--label-3)" }}>
                  Nothing briefed yet.
                </p>
              ) : (
                <RowList>
                  {briefs.map((b) => {
                    const chip = STATUS_CHIP[b.status] ?? STATUS_CHIP.draft;
                    return (
                      <ListRow
                        key={b.id}
                        onClick={() => setOpenId(b.id)}
                        title={b.name}
                        sub={
                          b.status === "draft"
                            ? "Not sent yet · open to finish it"
                            : `Sent ${shortDate(b.created_at)}`
                        }
                        right={<Chip tone={chip.tone}>{chip.label}</Chip>}
                      />
                    );
                  })}
                </RowList>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
