"use client";

import { FileText } from "lucide-react";
import type { Contract } from "@/lib/data";
import {
  Card,
  Chip,
  EmptyLine,
  ListRow,
  PageHead,
  RowList,
} from "../shell/Primitives";
import { shortDate } from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Contracts — handoff screen 09.
//
// Split in two, because the only question a client has on this
// screen is whether anything is waiting on their signature. It
// was one undifferentiated list where a signed agreement from
// March sat above an unsigned one from last week.
//
// Signing itself happens wherever the agreement was sent from;
// this is the entry point to it, not the signing surface.
// ─────────────────────────────────────────────────────────────

function fmtSize(kb: number): string {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
}

function Row({ contract }: { contract: Contract }) {
  const signed = contract.status === "signed";
  return (
    <ListRow
      leading={<FileText size={14} style={{ color: "var(--label-3)" }} />}
      title={contract.name}
      sub={[signed ? "Signed" : "Sent", shortDate(contract.date), contract.size_kb ? fmtSize(contract.size_kb) : null]
        .filter(Boolean)
        .join(" · ")}
      right={signed ? <Chip tone="good">Signed</Chip> : <Chip tone="blue">Needs you</Chip>}
    />
  );
}

export function Contracts({ contracts }: { contracts: Contract[] }) {
  const waiting = contracts.filter((c) => c.status !== "signed");
  const signed = contracts.filter((c) => c.status === "signed");

  return (
    <div className="flex flex-col gap-4">
      <PageHead
        title="Contracts"
        sub={
          contracts.length === 0
            ? "Nothing shared yet."
            : waiting.length > 0
              ? `${waiting.length} waiting for your signature`
              : "Everything is signed."
        }
      />

      <Card title="Waiting for your signature" flush>
        {waiting.length === 0 ? (
          <EmptyLine>Nothing needs signing.</EmptyLine>
        ) : (
          <RowList>
            {waiting.map((c) => (
              <Row key={c.id} contract={c} />
            ))}
          </RowList>
        )}
      </Card>

      <Card title="Signed" flush>
        {signed.length === 0 ? (
          <EmptyLine>Agreements appear here once both sides have signed.</EmptyLine>
        ) : (
          <RowList>
            {signed.map((c) => (
              <Row key={c.id} contract={c} />
            ))}
          </RowList>
        )}
      </Card>
    </div>
  );
}
