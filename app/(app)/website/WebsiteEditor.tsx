"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ChevronDown,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  ExternalLink,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { SiteContent, SiteImage } from "@/lib/site-content";
import {
  COLOUR_HEX,
  COLOUR_OPTIONS,
  SITE_SECTIONS,
  getAt,
  setAt,
  type Field,
} from "@/lib/site-schema";
import { saveSiteContent, resetSiteContent } from "./actions";
import { ImageField } from "./ImageField";

/**
 * The Website editor.
 *
 * Renders itself from SITE_SECTIONS rather than from ninety
 * hand-written inputs, so a field added to the landing page shows up
 * here on its own and cannot be left out by accident.
 *
 * Nothing saves as you type. The whole document is sent on Save, which
 * suits a page edited in a sitting — and it means an accidental
 * keystroke is undone by leaving without saving.
 */
export function WebsiteEditor({
  initial,
  setupNeeded,
  updatedAt,
  isAdmin,
  siteUrl,
}: {
  initial: SiteContent;
  setupNeeded: boolean;
  updatedAt: string | null;
  isAdmin: boolean;
  siteUrl: string;
}) {
  const [content, setContent] = useState<SiteContent>(initial);
  const [open, setOpen] = useState<string | null>(SITE_SECTIONS[0]?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(updatedAt);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const dirty = useMemo(
    () => JSON.stringify(content) !== JSON.stringify(initial),
    [content, initial],
  );

  const update = useCallback((path: string, value: unknown) => {
    setContent((c) => setAt(c, path, value));
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    const res = await saveSiteContent(content);
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setSaved(res.updatedAt);
    // The saved document becomes the new baseline, so the unsaved-changes
    // warning clears without a reload.
    window.location.reload();
  }

  async function reset() {
    if (
      !window.confirm(
        "Put the whole website back to its original wording and remove every picture you have added?\n\nThis cannot be undone.",
      )
    ) {
      return;
    }
    setResetting(true);
    setError(null);
    const res = await resetSiteContent();
    setResetting(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    window.location.reload();
  }

  return (
    <div className="flex flex-col gap-4 pb-32">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-[20px] font-semibold text-[var(--sa-text-primary)]">Website</h1>
          <p className="max-w-[640px] text-[12.5px] leading-relaxed text-[var(--sa-text-tertiary)]">
            Everything on the public landing page. Changes go live the moment you save — there is no
            separate publish step.
          </p>
        </div>

        <a
          href={siteUrl}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
        >
          <ExternalLink size={12} /> View the site
        </a>
      </header>

      {setupNeeded && (
        <p className="rounded-xl border border-[var(--sa-warning)]/40 bg-[var(--sa-warning-bg)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--sa-warning)]">
          The website editor needs a one-time database step. Run{" "}
          <code className="rounded bg-[var(--sa-warning-bg)] px-1 py-0.5">migrations/057_site_content.sql</code>{" "}
          in Supabase and this page starts saving. Until then the site shows its original copy and
          nothing here can be saved.
        </p>
      )}

      {SITE_SECTIONS.map((section) => {
        const isOpen = open === section.id;
        return (
          <section
            key={section.id}
            className="overflow-hidden rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)]"
          >
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : section.id)}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--sa-hover)]"
            >
              <ChevronDown
                size={14}
                className={cn(
                  "shrink-0 text-[var(--sa-text-tertiary)] transition-transform",
                  isOpen && "rotate-180",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[var(--sa-text-primary)]">
                  {section.title}
                </span>
                <span className="block text-[11.5px] text-[var(--sa-text-tertiary)]">
                  {section.description}
                </span>
              </span>
            </button>

            {isOpen && (
              <div className="flex flex-col gap-4 border-t border-[var(--sa-border)] px-4 py-4">
                {section.fields.map((f) => (
                  <FieldInput key={f.path} field={f} content={content} base="" onChange={update} />
                ))}
              </div>
            )}
          </section>
        );
      })}

      {isAdmin && (
        <button
          type="button"
          onClick={reset}
          disabled={resetting}
          className="flex items-center gap-1.5 self-start text-[11.5px] text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)] disabled:opacity-50"
        >
          {resetting ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />}
          Put the website back to its original copy
        </button>
      )}

      {/* The save bar follows you down the page — the form is long enough
          that a button at the bottom would be out of sight for most of it. */}
      <div className="fixed right-0 bottom-0 left-0 z-20 border-t border-[var(--sa-border)] bg-[var(--sa-window)]/95 px-4 py-3 backdrop-blur md:left-[var(--sa-sidebar-width,240px)]">
        <div className="mx-auto flex max-w-[900px] flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty || setupNeeded}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-40"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            {saving ? "Saving…" : "Save and publish"}
          </button>

          <span className="min-w-0 flex-1 text-[11.5px] text-[var(--sa-text-tertiary)]">
            {error ? (
              <span className="text-[var(--sa-warning)]">{error}</span>
            ) : dirty ? (
              "Unsaved changes."
            ) : saved ? (
              `Last published ${new Date(saved).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}.`
            ) : (
              "Showing the original copy."
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ── one field ─────────────────────────────────────────── */

function FieldInput({
  field,
  content,
  base,
  onChange,
}: {
  field: Field;
  content: SiteContent;
  /** Prefix when the field lives inside a list item. */
  base: string;
  onChange: (path: string, value: unknown) => void;
}) {
  const path = base ? `${base}.${field.path}` : field.path;
  const value = getAt(content, path);

  if (field.kind === "list") {
    return <ListInput field={field} content={content} path={path} onChange={onChange} />;
  }

  if (field.kind === "image") {
    return (
      <ImageField
        value={value as SiteImage | undefined}
        label={field.label}
        hint={field.hint}
        onChange={(next) => onChange(path, next)}
      />
    );
  }

  if (field.kind === "gallery") {
    return <GalleryInput label={field.label} hint={field.hint} value={(value as SiteImage[]) ?? []} onChange={(v) => onChange(path, v)} />;
  }

  if (field.kind === "toggle") {
    return (
      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(path, e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sa-accent)]"
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[12.5px] text-[var(--sa-text-primary)]">{field.label}</span>
          {field.hint && (
            <span className="text-[11px] text-[var(--sa-text-tertiary)]">{field.hint}</span>
          )}
        </span>
      </label>
    );
  }

  if (field.kind === "colour") {
    const current = typeof value === "string" ? value : "";
    return (
      <Labelled label={field.label} hint={field.hint}>
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-7 w-7 shrink-0 rounded-md border border-[var(--sa-border)]"
            style={{ background: COLOUR_HEX[current] ?? "transparent" }}
          />
          <select
            value={current}
            onChange={(e) => onChange(path, e.target.value)}
            className="min-w-0 flex-1 cursor-pointer rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] text-[var(--sa-text-primary)]"
          >
            {COLOUR_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            {!COLOUR_OPTIONS.some((o) => o.value === current) && current && (
              <option value={current}>{current}</option>
            )}
          </select>
        </div>
      </Labelled>
    );
  }

  if (field.kind === "lines") {
    const lines = Array.isArray(value) ? (value as string[]) : [];
    return (
      <Labelled label={field.label} hint={field.hint}>
        <textarea
          rows={Math.min(14, Math.max(3, lines.length + 1))}
          value={lines.join("\n")}
          onChange={(e) =>
            onChange(
              path,
              e.target.value.split("\n").map((l) => l.trimStart()),
            )
          }
          className="resize-y rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] leading-relaxed text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
        />
      </Labelled>
    );
  }

  if (field.kind === "textarea") {
    return (
      <Labelled label={field.label} hint={field.hint}>
        <textarea
          rows={field.rows ?? 3}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(path, e.target.value)}
          className="resize-y rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] leading-relaxed text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
        />
      </Labelled>
    );
  }

  return (
    <Labelled label={field.label} hint={field.hint}>
      <input
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(path, e.target.value)}
        className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
      />
    </Labelled>
  );
}

function Labelled({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">
        {label}
      </span>
      {children}
      {hint && <span className="text-[11px] leading-relaxed text-[var(--sa-text-tertiary)]">{hint}</span>}
    </label>
  );
}

/* ── a repeating group ─────────────────────────────────── */

function ListInput({
  field,
  content,
  path,
  onChange,
}: {
  field: Extract<Field, { kind: "list" }>;
  content: SiteContent;
  path: string;
  onChange: (path: string, value: unknown) => void;
}) {
  const rows = (getAt(content, path) as Record<string, unknown>[] | undefined) ?? [];
  const [openRow, setOpenRow] = useState<number | null>(null);

  const write = (next: unknown[]) => onChange(path, next);

  /** A new row copies the first one and blanks its text, so colours,
      numbering and image frames stay consistent without being retyped. */
  function add() {
    const template = rows[0] ? structuredClone(rows[0]) : {};
    for (const f of field.fields) {
      if (f.kind === "text" || f.kind === "textarea") template[f.path] = "";
      if (f.kind === "image") template[f.path] = { src: null, label: "" };
      if (f.kind === "gallery") template[f.path] = [];
    }
    write([...rows, template]);
    setOpenRow(rows.length);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[from], next[to]] = [next[to], next[from]];
    write(next);
    setOpenRow(to);
  }

  function remove(i: number) {
    write(rows.filter((_, j) => j !== i));
    setOpenRow(null);
  }

  const atMin = typeof field.min === "number" && rows.length <= field.min;
  const atMax = typeof field.max === "number" && rows.length >= field.max;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">
        {field.label}
      </span>
      {field.hint && <p className="text-[11px] text-[var(--sa-text-tertiary)]">{field.hint}</p>}

      <div className="flex flex-col gap-1.5">
        {rows.map((row, i) => {
          const isOpen = openRow === i;
          const title = String(row[field.titleKey] ?? "").trim() || `Untitled ${field.noun}`;
          return (
            <div key={i} className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)]">
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => setOpenRow(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <ChevronDown
                    size={12}
                    className={cn(
                      "shrink-0 text-[var(--sa-text-tertiary)] transition-transform",
                      isOpen && "rotate-180",
                    )}
                  />
                  <span className="truncate text-[12.5px] text-[var(--sa-text-primary)]">
                    {title}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => move(i, i - 1)}
                  disabled={i === 0}
                  aria-label={`Move ${title} up`}
                  className="shrink-0 rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] disabled:opacity-25"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, i + 1)}
                  disabled={i === rows.length - 1}
                  aria-label={`Move ${title} down`}
                  className="shrink-0 rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] disabled:opacity-25"
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  disabled={atMin}
                  aria-label={`Remove ${title}`}
                  className="shrink-0 rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-warning)] disabled:opacity-25"
                >
                  <Trash2 size={12} />
                </button>
              </div>

              {isOpen && (
                <div className="flex flex-col gap-3 border-t border-[var(--sa-border)] px-3 py-3">
                  {field.fields.map((f) => (
                    <FieldInput
                      key={f.path}
                      field={f}
                      content={content}
                      base={`${path}.${i}`}
                      onChange={onChange}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={add}
        disabled={atMax}
        className="flex items-center gap-1.5 self-start rounded-lg border border-dashed border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] disabled:opacity-40"
      >
        <Plus size={12} /> Add a {field.noun}
      </button>
    </div>
  );
}

/* ── a list of images ──────────────────────────────────── */

function GalleryInput({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: SiteImage[];
  onChange: (next: SiteImage[]) => void;
}) {
  const images = Array.isArray(value) ? value : [];

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">
        {label}
      </span>
      {hint && <p className="text-[11px] text-[var(--sa-text-tertiary)]">{hint}</p>}

      {images.map((img, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <ImageField
              value={img}
              label={`Image ${i + 1}`}
              onChange={(next) => onChange(images.map((im, j) => (j === i ? next : im)))}
            />
          </div>
          <button
            type="button"
            onClick={() => onChange(images.filter((_, j) => j !== i))}
            aria-label={`Remove image ${i + 1}`}
            className="mt-5 shrink-0 rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-warning)]"
          >
            <Trash2 size={12} />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...images, { src: null, label: "" }])}
        className="flex items-center gap-1.5 self-start rounded-lg border border-dashed border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
      >
        <Plus size={12} /> Add an image
      </button>
    </div>
  );
}
