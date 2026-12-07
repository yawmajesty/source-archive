"use client";

import { useRef, useState, useTransition } from "react";
import { Shield, User, Copy, Check, Upload, ExternalLink, Trash2, Plus, ChevronUp, ChevronDown } from "lucide-react";
import { updateUserRole, saveAgencySettings, saveBrandSettings } from "./actions";
import { buildPublicUrl } from "@/lib/url";
import { uploadFile } from "@/lib/storage";
import type { ClerkUserProfile } from "./page";
import type { AgencySettings } from "@/lib/data";
import {
  bankAccountHeading,
  blankBankAccount,
  type BankAccount,
} from "@/lib/bank-accounts";
import { imageUrl as sizedImage } from "@/lib/image-url";

interface Props {
  currentUser: { id: string; email: string; role: string };
  team: ClerkUserProfile[];
  isAdmin: boolean;
  agencySettings: AgencySettings;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  team: "Member",
  client: "Client",
};

function RoleSelect({ profile, currentUserId }: { profile: ClerkUserProfile; currentUserId: string }) {
  const [isPending, startTransition] = useTransition();
  const isSelf = profile.id === currentUserId;

  return (
    <select
      value={profile.role}
      disabled={isSelf || isPending}
      onChange={(e) => {
        const role = e.target.value as "admin" | "team" | "client";
        startTransition(() => updateUserRole(profile.id, role));
      }}
      className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2.5 py-1 text-[12px] text-[var(--sa-text-primary)] disabled:opacity-50 cursor-pointer"
    >
      <option value="team">Member</option>
      <option value="admin">Admin</option>
      <option value="client">Client</option>
    </select>
  );
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
    >
      {copied ? <Check size={12} className="text-[var(--sa-success)]" /> : <Copy size={12} />}
      {copied ? "Copied!" : "Copy invite link"}
    </button>
  );
}

const INPUT_CLS = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[12px] text-[var(--sa-text-primary)] placeholder:text-[var(--sa-text-tertiary)] focus:outline-none focus:ring-1 focus:ring-[var(--sa-accent)]";
const LABEL_CLS = "text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1 block";

function Field({ label, value, onChange, placeholder, span2 }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; span2?: boolean;
}) {
  return (
    <div className={span2 ? "col-span-2" : undefined}>
      <label className={LABEL_CLS}>{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={INPUT_CLS}
      />
    </div>
  );
}

// ── Brand & SEO ─────────────────────────────────────────────────
type BrandKey = "site_title" | "site_tagline" | "site_description" | "icon_url" | "wordmark_url" | "favicon_url" | "og_image_url" | "google_verification";

function AssetUpload({
  label, description, url, onChange, kind, aspect,
}: {
  label: string;
  description: string;
  url: string;
  onChange: (u: string) => void;
  kind: "icon" | "wordmark" | "favicon" | "og";
  aspect: "square" | "wide" | "banner";
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleFile(f: File) {
    setUploading(true);
    setErr(null);
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "png";
    const path = `brand/${kind}-${Date.now()}.${ext}`;
    const { url: newUrl, error } = await uploadFile("brand-assets", path, f);
    setUploading(false);
    if (error || !newUrl) { setErr(error ?? "Upload failed"); return; }
    onChange(newUrl);
  }

  const aspectCls =
    aspect === "square" ? "aspect-square max-w-[128px]" :
    aspect === "wide"   ? "aspect-[3/1] max-w-[240px]"  :
                          "aspect-[1200/630] max-w-[320px]";

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <label className={LABEL_CLS}>{label}</label>
        {url && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="flex items-center gap-1 text-[10px] text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)] transition-colors"
          >
            <Trash2 size={9} /> Remove
          </button>
        )}
      </div>
      <p className="text-[10px] text-[var(--sa-text-tertiary)] mb-2">{description}</p>
      <div className="flex items-start gap-3 flex-wrap">
        <div
          className={`${aspectCls} w-full flex-shrink-0 rounded-lg border border-dashed border-[var(--sa-border)] bg-[var(--sa-bg)] flex items-center justify-center overflow-hidden`}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={sizedImage(url, 200, { resize: "contain" })} alt="" className="max-w-full max-h-full object-contain" />
          ) : (
            <span className="text-[10px] text-[var(--sa-text-tertiary)]">Empty</span>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <input
            ref={ref}
            type="file"
            accept={kind === "favicon" ? "image/png,image/svg+xml,image/x-icon" : "image/png,image/jpeg,image/svg+xml,image/webp"}
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
          <button
            type="button"
            onClick={() => ref.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors disabled:opacity-50"
          >
            <Upload size={12} /> {uploading ? "Uploading…" : url ? "Replace" : "Upload"}
          </button>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-[10px] text-[var(--sa-accent)] hover:underline"
            >
              <ExternalLink size={9} /> View file
            </a>
          )}
        </div>
      </div>
      {err && <p className="mt-1 text-[11px] text-[var(--sa-warning)]">{err}</p>}
    </div>
  );
}

function BrandSettings({ initial }: { initial: AgencySettings }) {
  const [b, setB] = useState({
    site_title: initial.site_title,
    site_tagline: initial.site_tagline,
    site_description: initial.site_description,
    icon_url: initial.icon_url,
    wordmark_url: initial.wordmark_url,
    favicon_url: initial.favicon_url,
    og_image_url: initial.og_image_url,
    google_verification: initial.google_verification,
  });
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function set(k: BrandKey) {
    return (v: string) => setB((prev) => ({ ...prev, [k]: v }));
  }

  function handleSave() {
    setSaveError(null);
    startTransition(async () => {
      try {
        await saveBrandSettings(b);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : String(e));
      }
    });
  }

  return (
    <section>
      <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)] mb-3">Brand &amp; SEO</h2>
      <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] divide-y divide-[var(--sa-border)]">

        {/* Identity */}
        <div className="px-4 py-4 flex flex-col gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)]">Identity</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Field label="Site title" value={b.site_title} onChange={set("site_title")} placeholder="Source[Archive]" />
            <Field label="Tagline" value={b.site_tagline} onChange={set("site_tagline")} placeholder="Sourcing for considered brands" />
            <div className="col-span-2">
              <label className={LABEL_CLS}>Meta description</label>
              <textarea
                value={b.site_description}
                onChange={(e) => set("site_description")(e.target.value)}
                rows={2}
                placeholder="What Google shows in search results. Keep it under ~155 characters."
                className={`${INPUT_CLS} resize-none`}
              />
              <p className="mt-1 text-[10px] text-[var(--sa-text-tertiary)]">
                {b.site_description.length} / 155 characters ideal
              </p>
            </div>
          </div>
        </div>

        {/* Assets */}
        <div className="px-4 py-4 flex flex-col gap-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)]">Logo assets</p>

          <AssetUpload
            label="Icon (mark)"
            description="Square mark shown next to the wordmark and used as the fallback favicon. SVG or PNG, ideally 512×512 with transparent background."
            url={b.icon_url}
            onChange={set("icon_url")}
            kind="icon"
            aspect="square"
          />

          <AssetUpload
            label="Wordmark"
            description="Full logo including brand name. Shown in the client portal header, brief form, and enquiry page. SVG or transparent PNG."
            url={b.wordmark_url}
            onChange={set("wordmark_url")}
            kind="wordmark"
            aspect="wide"
          />

          <AssetUpload
            label="Favicon"
            description="Browser tab icon. If empty, the Icon above is used as the favicon. PNG / SVG / ICO, 32–192 px square."
            url={b.favicon_url}
            onChange={set("favicon_url")}
            kind="favicon"
            aspect="square"
          />

          <AssetUpload
            label="Social share image"
            description="Shown when the site is linked on WhatsApp, LinkedIn, Slack, etc. 1200 × 630 PNG or JPG."
            url={b.og_image_url}
            onChange={set("og_image_url")}
            kind="og"
            aspect="banner"
          />
        </div>

        {/* SEO */}
        <div className="px-4 py-4 flex flex-col gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)]">Search engine</p>
          <div>
            <label className={LABEL_CLS}>Google Search Console verification token</label>
            <input
              type="text"
              value={b.google_verification}
              onChange={(e) => set("google_verification")(e.target.value)}
              placeholder="e.g. google-site-verification content string"
              className={INPUT_CLS}
            />
            <p className="mt-1 text-[10px] text-[var(--sa-text-tertiary)]">
              Paste the content string Google gives you from the &quot;HTML tag&quot; verification method — no need to paste the whole &lt;meta&gt; tag.
              We render the meta tag site-wide for you.
            </p>
          </div>
        </div>

        {saveError && (
          <div className="px-4 py-3 bg-[var(--sa-warning-bg)]">
            <p className="text-[11px] text-[var(--sa-warning)]">Couldn&apos;t save: {saveError}</p>
          </div>
        )}

        <div className="px-4 py-3 flex justify-end">
          <button
            onClick={handleSave}
            disabled={isPending}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-4 py-1.5 text-[12px] font-medium text-white disabled:opacity-50 transition-opacity"
          >
            {saved ? <><Check size={12} /> Saved</> : isPending ? "Saving…" : "Save brand settings"}
          </button>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[var(--sa-text-tertiary)]">
        Changes take effect across the site (favicon, page titles, share previews, portal header, brief form) after saving.
      </p>
    </section>
  );
}

// ── Bank accounts ───────────────────────────────────────────────
//
// A list, not a form. The agency banks in more than one country, and
// an invoice that offers only a UK account makes a US brand pay a wire
// fee and a spread to settle it.
//
// Every field shows on every account rather than branching on country.
// A UK account leaves the routing number blank, a US one leaves the
// sort code blank, and the invoice prints what is filled in — so
// adding a third country later needs no code.

const ACCOUNT_EXAMPLES: Record<string, Record<string, string>> = {
  uk: {
    label: "United Kingdom", currency: "GBP", account_number: "01090237",
    sort_code: "04-19-07", iban: "GB35AIRW04190701090237", swift_code: "AIRWGB22XXX",
    account_location: "United Kingdom",
  },
  us: {
    label: "United States", currency: "USD", account_number: "8301234567",
    routing_number: "026073150", swift_code: "AIRWUS33XXX",
    account_location: "United States",
  },
};

function AccountCard({
  account, index, total, onChange, onRemove, onMove,
}: {
  account: BankAccount;
  index: number;
  total: number;
  onChange: (next: BankAccount) => void;
  onRemove: () => void;
  onMove: (delta: number) => void;
}) {
  const set = (key: keyof BankAccount) => (v: string) => onChange({ ...account, [key]: v });
  // Placeholders follow the currency, so a US account stops suggesting
  // a sort code the moment it is marked USD.
  const eg = ACCOUNT_EXAMPLES[account.currency.trim().toUpperCase() === "USD" ? "us" : "uk"];

  return (
    <div className="rounded-lg border border-[var(--sa-border)] p-3.5">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)]">
          {bankAccountHeading(account, index, total) || `Account ${index + 1}`}
        </span>
        <span className="flex-1" />
        {total > 1 && (
          <>
            {/* Order matters: the first account is the one written back
                to the old flat columns, and the one a client reads
                first on the invoice. */}
            <button
              onClick={() => onMove(-1)}
              disabled={index === 0}
              aria-label="Move up"
              className="rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] disabled:opacity-30"
            >
              <ChevronUp size={13} />
            </button>
            <button
              onClick={() => onMove(1)}
              disabled={index === total - 1}
              aria-label="Move down"
              className="rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] disabled:opacity-30"
            >
              <ChevronDown size={13} />
            </button>
            <button
              onClick={onRemove}
              aria-label="Remove this account"
              className="rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-danger,#B4453C)]"
            >
              <Trash2 size={13} />
            </button>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label="Label on the invoice" value={account.label} onChange={set("label")} placeholder={eg.label} />
        <Field label="Currency" value={account.currency} onChange={set("currency")} placeholder={eg.currency} />
        <Field label="Account name" value={account.account_name} onChange={set("account_name")} placeholder="YAW LIMITED" />
        <Field label="Bank name" value={account.bank_name} onChange={set("bank_name")} placeholder="AIRWALLEX (UK) LIMITED" />
        <Field label="Account number" value={account.account_number} onChange={set("account_number")} placeholder={eg.account_number} />
        <Field label="Sort code" value={account.sort_code} onChange={set("sort_code")} placeholder={eg.sort_code ?? "UK only"} />
        <Field label="Routing number" value={account.routing_number} onChange={set("routing_number")} placeholder={eg.routing_number ?? "US only"} />
        <Field label="SWIFT / BIC code" value={account.swift_code} onChange={set("swift_code")} placeholder={eg.swift_code} />
        <Field label="IBAN" value={account.iban} onChange={set("iban")} placeholder={eg.iban ?? "If the account has one"} />
        <Field label="Account location" value={account.account_location} onChange={set("account_location")} placeholder={eg.account_location} />
        <Field label="Bank address" value={account.bank_address} onChange={set("bank_address")} placeholder="Labs House 15-19 Bloomsbury Way, London, WC1A 2TH" span2 />
        <Field label="Account created on" value={account.account_created_on} onChange={set("account_created_on")} placeholder="14 May 2025" />
        <Field label="Note to the client" value={account.note} onChange={set("note")} placeholder="Use this one for USD invoices" />
      </div>

      <p className="mt-2.5 text-[11px] text-[var(--sa-text-tertiary)]">
        Leave anything that doesn&apos;t apply blank — only the filled lines print on an invoice.
      </p>
    </div>
  );
}

function InvoiceSettings({ initial }: { initial: AgencySettings }) {
  const [accounts, setAccounts] = useState<BankAccount[]>(initial.bank_accounts);
  const [terms, setTerms] = useState(initial.invoice_terms);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function patch(index: number, next: BankAccount) {
    setAccounts((prev) => prev.map((a, i) => (i === index ? next : a)));
  }

  function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= accounts.length) return;
    setAccounts((prev) => {
      const out = [...prev];
      [out[index], out[to]] = [out[to], out[index]];
      return out;
    });
  }

  function handleSave() {
    setError(null);
    startTransition(async () => {
      try {
        await saveAgencySettings({ bank_accounts: accounts, invoice_terms: terms });
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      }
    });
  }

  return (
    <section>
      <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)] mb-3">Invoice settings</h2>
      <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] divide-y divide-[var(--sa-border)]">

        <div className="px-4 py-4 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)]">
              Bank accounts
            </p>
            <span className="flex-1" />
            <button
              onClick={() => setAccounts((prev) => [...prev, blankBankAccount()])}
              className="flex items-center gap-1 rounded-lg border border-[var(--sa-border)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
            >
              <Plus size={12} /> Add an account
            </button>
          </div>

          {accounts.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-[var(--sa-text-tertiary)]">
              No accounts yet. Add one and it appears at the bottom of every invoice.
            </p>
          ) : (
            accounts.map((a, i) => (
              <AccountCard
                key={a.id}
                account={a}
                index={i}
                total={accounts.length}
                onChange={(next) => patch(i, next)}
                onRemove={() => setAccounts((prev) => prev.filter((_, n) => n !== i))}
                onMove={(d) => move(i, d)}
              />
            ))
          )}
        </div>

        <div className="px-4 py-4 flex flex-col gap-1.5">
          <label className={LABEL_CLS}>Payment terms</label>
          <textarea
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            rows={3}
            placeholder="Payment due within 14 days of invoice date. All sampling fees are non-refundable."
            className={`${INPUT_CLS} resize-none`}
          />
        </div>

        {error && (
          <div className="px-4 py-3">
            <p className="text-[11.5px] leading-relaxed text-[#B4453C]">{error}</p>
          </div>
        )}

        <div className="px-4 py-3 flex justify-end">
          <button
            onClick={handleSave}
            disabled={isPending}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-4 py-1.5 text-[12px] font-medium text-white disabled:opacity-50 transition-opacity"
          >
            {saved ? <><Check size={12} /> Saved</> : isPending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[var(--sa-text-tertiary)]">
        Every account here prints at the bottom of every invoice, in this order, and shows on the
        Invoices screen in the client portal.
      </p>
    </section>
  );
}

export function SettingsClient({ currentUser, team, isAdmin, agencySettings }: Props) {
  const signupUrl = buildPublicUrl("/sign-up");

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="px-6 py-5 border-b border-[var(--sa-border)]">
        <h1 className="text-[18px] font-semibold text-[var(--sa-text-primary)]">Settings</h1>
      </div>

      <div className="flex flex-col gap-6 px-6 py-6 max-w-2xl">

        {/* Account */}
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)] mb-3">Your account</h2>
          <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)]">
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--sa-accent)] text-white text-[13px] font-semibold select-none">
                {currentUser.email[0].toUpperCase()}
              </div>
              <span className="flex-1 text-[13px] text-[var(--sa-text-primary)]">{currentUser.email}</span>
              <span className="flex items-center gap-1 rounded-full bg-[var(--sa-selected)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sa-accent)]">
                {ROLE_LABELS[currentUser.role] ?? currentUser.role}
              </span>
            </div>
          </div>
        </section>

        {isAdmin && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--sa-text-tertiary)]">Team members</h2>
              <CopyLink url={signupUrl} />
            </div>

            <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--sa-border)]">
                      <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--sa-text-tertiary)]">Name / Email</th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--sa-text-tertiary)]">Role</th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--sa-text-tertiary)]">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sa-border)]">
                    {team.map((member) => (
                      <tr key={member.id} className="hover:bg-[var(--sa-hover)] transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--sa-accent)]/20 text-[var(--sa-accent)] text-[10px] font-semibold select-none">
                              {(member.fullName ?? member.email)[0].toUpperCase()}
                            </div>
                            <div>
                              {member.fullName && <div className="font-medium text-[var(--sa-text-primary)]">{member.fullName}</div>}
                              <div className="text-[11px] text-[var(--sa-text-tertiary)]">{member.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <RoleSelect profile={member} currentUserId={currentUser.id} />
                        </td>
                        <td className="px-4 py-3 text-[var(--sa-text-tertiary)]">
                          {new Date(member.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {team.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-10 text-[var(--sa-text-tertiary)]">
                  <User size={20} strokeWidth={1.5} />
                  <p className="text-[13px]">No team members yet</p>
                </div>
              )}
            </div>
            <p className="mt-2.5 text-[11px] text-[var(--sa-text-tertiary)]">
              Share the invite link so new members can create their account. Assign their role here once they've signed up.
            </p>
          </section>
        )}

        {isAdmin && <BrandSettings initial={agencySettings} />}
        {isAdmin && <InvoiceSettings initial={agencySettings} />}

        {!isAdmin && (
          <section>
            <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] px-4 py-4 flex items-start gap-3">
              <Shield size={16} strokeWidth={1.5} className="text-[var(--sa-text-tertiary)] mt-0.5 shrink-0" />
              <p className="text-[13px] text-[var(--sa-text-secondary)]">
                Team management is only available to admins. Contact your workspace admin to change your role or invite new members.
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
