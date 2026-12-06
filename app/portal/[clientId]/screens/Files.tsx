"use client";

import { useMemo, useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { uploadFile, MAX_UPLOAD_BYTES } from "@/lib/storage";
import { FILE_TAG_LABEL } from "@/lib/portal-file-tags";
import type { PortalFile } from "@/lib/data";
import type { ClientTechPack } from "../techpack-actions";
import { uploadPortalFile } from "../file-actions";
import { FileUploadPrompt, type UploadChoice } from "../shell/FileUploadPrompt";
import {
  Button,
  Card,
  Chip,
  EmptyLine,
  ListRow,
  PageHead,
  RowList,
  cx,
} from "../shell/Primitives";
import { shortDate } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Files — handoff screen 10.
//
// One list of everything shared, newest first, with a filter
// for who sent it. It was three stacked panels — Tech packs,
// Your uploads, Shared by agency — which meant that finding
// "that PDF from about three weeks ago" required knowing which
// of us had sent it and whether it counted as a tech pack.
//
// Tech packs still carry their signing state, because that is
// the one thing about a file here that can need an action.
// ─────────────────────────────────────────────────────────────

type Sender = "all" | "agency" | "client";

interface Entry {
  id: string;
  name: string;
  from: "agency" | "client";
  at: string;
  /** Kilobytes, when we know. Tech packs are not sized in their table. */
  sizeKb?: number | null;
  tag: string | null;
  url?: string | null;
  signed?: boolean;
  needsSigning?: boolean;
  superseded?: boolean;
}

function fmtSize(kb: number): string {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
}

export function Files({
  files,
  packs,
  clientId,
  products,
  agencyLabel,
}: {
  files: PortalFile[];
  packs: ClientTechPack[];
  clientId: string;
  /** Their own styles, for tagging what they upload. */
  products: Array<{ id: string; name: string; collection: string }>;
  agencyLabel: string;
}) {
  const [sender, setSender] = useState<Sender>("all");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mine, setMine] = useState<PortalFile[]>([]);
  const [pending, setPending] = useState<File | null>(null);
  const [showOld, setShowOld] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];

    for (const p of packs) {
      out.push({
        id: `pack-${p.id}`,
        name: p.file_name || p.title || `Tech pack v${p.version}`,
        from: "agency",
        at: p.created_at,
        tag: "techpack",
        url: p.file_url,
        signed: Boolean(p.client_signed_at),
        needsSigning: Boolean(p.agency_signed_at) && !p.client_signed_at && !p.superseded_at,
        superseded: Boolean(p.superseded_at),
      });
    }

    for (const f of [...mine, ...files]) {
      out.push({
        id: f.id,
        name: f.filename,
        from: f.source === "client" ? "client" : "agency",
        at: f.uploaded_at,
        sizeKb: f.size_kb,
        tag: f.tag ?? null,
        url: f.file_url,
      });
    }

    return out.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [files, mine, packs]);

  const current = entries.filter((e) => !e.superseded);
  const superseded = entries.filter((e) => e.superseded);

  const shown = current.filter((e) => sender === "all" || e.from === sender);

  async function choose(file: File) {
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(`That file is larger than ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.`);
      return;
    }
    setUploadError(null);
    setPending(file);
  }

  async function send(file: File, choice: UploadChoice) {
    setUploading(true);
    setUploadError(null);
    const key = `${clientId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const up = await uploadFile("portal-files", key, file);
    if (up.error || !up.url) {
      setUploadError(up.error ?? "Upload failed");
      setUploading(false);
      return;
    }
    const res = await uploadPortalFile({
      clientId,
      fileUrl: up.url,
      filePath: key,
      filename: file.name,
      sizeBytes: file.size,
      contentType: file.type || null,
      tag: choice.tag,
      productId: choice.productId,
      note: choice.note,
    });
    setUploading(false);
    if (!res.success) {
      setUploadError(res.error);
      return;
    }
    setPending(null);
    // Shown straight away rather than waiting for a reload — the file is
    // theirs and they have just watched it go up.
    setMine((prev) => [
      {
        id: `local-${Date.now()}`,
        client_id: clientId,
        project_id: null,
        filename: file.name,
        size_kb: Math.max(1, Math.round(file.size / 1024)),
        source: "client",
        uploaded_at: new Date().toISOString(),
        file_url: up.url,
        tag: choice.tag,
        product_id: choice.productId,
        note: choice.note,
      } as PortalFile,
      ...prev,
    ]);
  }

  const FILTERS: { id: Sender; label: string }[] = [
    { id: "all", label: "All" },
    { id: "agency", label: `From ${agencyLabel}` },
    { id: "client", label: "From you" },
  ];

  function Row({ e }: { e: Entry }) {
    return (
      <ListRow
        leading={<FileText size={14} style={{ color: "var(--label-3)" }} />}
        title={e.name}
        sub={[
          e.from === "client" ? "From you" : `From ${agencyLabel}`,
          shortDate(e.at),
          e.sizeKb != null ? fmtSize(e.sizeKb) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        right={
          <>
            {e.needsSigning ? <Chip tone="blue">Needs signing</Chip> : null}
            {e.signed ? <Chip tone="good">Signed</Chip> : null}
            {e.tag ? <Chip>{FILE_TAG_LABEL[e.tag] ?? e.tag}</Chip> : null}
            {e.url ? (
              <a
                href={e.url}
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
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHead
        title="Files"
        sub={`Everything shared between you and ${agencyLabel}, newest first`}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button kind="primary" onClick={() => inputRef.current?.click()} disabled={uploading}>
          <Upload size={13} strokeWidth={1.8} />
          {uploading ? "Uploading…" : "Upload a file"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) choose(f);
            e.target.value = "";
          }}
        />

        <div className="mac-segmented" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={sender === f.id}
              data-selected={sender === f.id}
              className="mac-segment"
              onClick={() => setSender(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {uploadError && (
        <p className="text-[12.5px]" style={{ color: "var(--amber)" }}>
          {uploadError}
        </p>
      )}

      <Card
        title={sender === "all" ? "All files" : sender === "client" ? "From you" : `From ${agencyLabel}`}
        action={
          shown.length > 0 ? (
            <span className="tnum text-[12px]" style={{ color: "var(--label-3)" }}>
              {shown.length}
            </span>
          ) : null
        }
        flush
      >
        {shown.length === 0 ? (
          <EmptyLine>
            {sender === "client"
              ? "You haven't uploaded anything yet."
              : "Nothing here yet. Artwork, references and specifications all live here."}
          </EmptyLine>
        ) : (
          <RowList>
            {shown.map((e) => (
              <Row key={e.id} e={e} />
            ))}
          </RowList>
        )}
      </Card>

      {superseded.length > 0 && (
        <div className={cx("flex flex-col gap-2")}>
          <Button kind="quiet" onClick={() => setShowOld((v) => !v)} className="self-start">
            {showOld ? "Hide" : "Show"} {superseded.length} earlier tech pack
            {superseded.length === 1 ? "" : "s"}
          </Button>
          {showOld && (
            <Card flush>
              <RowList>
                {superseded.map((e) => (
                  <Row key={e.id} e={e} />
                ))}
              </RowList>
            </Card>
          )}
        </div>
      )}

      {pending && (
        <FileUploadPrompt
          file={pending}
          products={products}
          busy={uploading}
          onCancel={() => setPending(null)}
          onConfirm={(choice) => send(pending, choice)}
        />
      )}
    </div>
  );
}
