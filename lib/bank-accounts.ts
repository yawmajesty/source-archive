// ─────────────────────────────────────────────────────────────
// The accounts a client can pay into.
//
// There used to be exactly one, spread across nine flat columns on
// agency_settings — account_name, sort_code, iban and the rest. That
// shape says the agency banks in one country, which stopped being true
// the day a US account was opened: a brand in New York was being asked
// for an international transfer into a UK account, paying the wire fee
// and the spread for the privilege.
//
// So: a list, held as JSONB on the same row. The old flat columns are
// still written, and still read when the list is empty, because four
// other places read them and because the column holding the list is
// added by a migration that may not have run yet. Until it does, the
// first account is the only one, which is exactly where we started —
// nothing breaks, the second account simply cannot be saved.
//
// Which fields a country needs differs: the UK wants a sort code, the
// US a routing number, the euro area an IBAN. Rather than branch on
// country and get it wrong for the tenth one, every account carries
// every field and an invoice prints the ones that are filled in.
// ─────────────────────────────────────────────────────────────

export interface BankAccount {
  /** Stable across saves so React keys and reorders behave. */
  id: string;
  /** What the client sees above the block: "United Kingdom (GBP)". */
  label: string;
  /** Three letters, uppercase. Shown beside the label when set. */
  currency: string;
  account_name: string;
  bank_name: string;
  account_number: string;
  /** UK and a few others. */
  sort_code: string;
  /** US ACH / wire. */
  routing_number: string;
  iban: string;
  swift_code: string;
  account_location: string;
  bank_address: string;
  account_created_on: string;
  /** Free line under the block — "Use this one for USD invoices". */
  note: string;
}

/** The label each field prints under, and the order they print in. */
const FIELD_ORDER: Array<[keyof BankAccount, string]> = [
  ["account_name", "Account name"],
  ["bank_name", "Bank name"],
  ["account_number", "Account number"],
  ["sort_code", "Sort code"],
  ["routing_number", "Routing number"],
  ["iban", "IBAN"],
  ["swift_code", "SWIFT / BIC"],
  ["account_location", "Account location"],
  ["bank_address", "Bank address"],
];

export function blankBankAccount(id?: string): BankAccount {
  return {
    id: id ?? newAccountId(),
    label: "",
    currency: "",
    account_name: "",
    bank_name: "",
    account_number: "",
    sort_code: "",
    routing_number: "",
    iban: "",
    swift_code: "",
    account_location: "",
    bank_address: "",
    account_created_on: "",
    note: "",
  };
}

export function newAccountId(): string {
  return `acct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Whether there is anything on this account worth printing. */
export function bankAccountHasDetail(a: BankAccount): boolean {
  return FIELD_ORDER.some(([key]) => Boolean(String(a[key] ?? "").trim()));
}

/**
 * The filled fields, in print order.
 *
 * Every renderer — the HTML invoice, the jsPDF invoice and the portal
 * panel — goes through this. They each used to carry their own copy of
 * the same eight-row list, which is how "Routing number" would have
 * ended up on two of the three.
 */
export function bankAccountRows(a: BankAccount): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [key, label] of FIELD_ORDER) {
    const v = String(a[key] ?? "").trim();
    if (v) out.push([label, v]);
  }
  return out;
}

/**
 * What goes above the block. Falls back to the account's location, then
 * to a plain heading, so an account someone never labelled still reads
 * as something rather than as a blank strip.
 */
export function bankAccountHeading(a: BankAccount, index: number, total: number): string {
  const name = a.label.trim() || a.account_location.trim() || (total > 1 ? `Account ${index + 1}` : "Bank details");
  const ccy = a.currency.trim().toUpperCase();
  return ccy && !name.toUpperCase().includes(ccy) ? `${name} · ${ccy}` : name;
}

/** A shape with the legacy flat columns on it, whatever else it has. */
export interface LegacyBankFields {
  account_name?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  sort_code?: string | null;
  iban?: string | null;
  swift_code?: string | null;
  account_location?: string | null;
  bank_address?: string | null;
  account_created_on?: string | null;
}

/**
 * Reads the stored list, falling back to the single legacy account.
 *
 * `raw` is whatever came out of the JSONB column, which is to say
 * anything at all: the column may not exist, may hold null, or may hold
 * a half-written row from a version of this code that is no longer
 * deployed. Every field is coerced to a string rather than trusted.
 */
export function normaliseBankAccounts(raw: unknown, legacy: LegacyBankFields): BankAccount[] {
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

  if (Array.isArray(raw)) {
    const parsed = raw
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
      .map((r, i) => ({
        id: str(r.id) || `acct-${i}`,
        label: str(r.label),
        currency: str(r.currency),
        account_name: str(r.account_name),
        bank_name: str(r.bank_name),
        account_number: str(r.account_number),
        sort_code: str(r.sort_code),
        routing_number: str(r.routing_number),
        iban: str(r.iban),
        swift_code: str(r.swift_code),
        account_location: str(r.account_location),
        bank_address: str(r.bank_address),
        account_created_on: str(r.account_created_on),
        note: str(r.note),
      }));
    if (parsed.length > 0) return parsed;
  }

  // Nothing stored: rebuild the one account from the flat columns.
  const only: BankAccount = {
    ...blankBankAccount("acct-legacy"),
    label: str(legacy.account_location) || "Bank details",
    account_name: str(legacy.account_name),
    bank_name: str(legacy.bank_name),
    account_number: str(legacy.account_number),
    sort_code: str(legacy.sort_code),
    iban: str(legacy.iban),
    swift_code: str(legacy.swift_code),
    account_location: str(legacy.account_location),
    bank_address: str(legacy.bank_address),
    account_created_on: str(legacy.account_created_on),
  };
  return bankAccountHasDetail(only) ? [only] : [];
}

/**
 * The flat columns to write alongside the list.
 *
 * The first account keeps filling them so that anything still reading
 * the old shape — a cached page, a rolled-back deploy, a report written
 * against the table — sees a real account rather than nothing.
 */
export function legacyFieldsFor(accounts: BankAccount[]): Required<LegacyBankFields> {
  const a = accounts[0] ?? blankBankAccount();
  return {
    account_name: a.account_name,
    bank_name: a.bank_name,
    account_number: a.account_number,
    sort_code: a.sort_code,
    iban: a.iban,
    swift_code: a.swift_code,
    account_location: a.account_location,
    bank_address: a.bank_address,
    account_created_on: a.account_created_on,
  };
}
