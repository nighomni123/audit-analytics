import type { ExceptionDetail } from "../../lib/types";
import { Panel, StatusBadge, Disclosure, TechnicalDetails, formatMoney, formatDate } from "../ui";

function SourceHash({ hash }: { hash: string }) {
  return <code className="hash-inline">{hash.slice(0, 12)}…{hash.slice(-8)}</code>;
}
function entryFileName(detail: ExceptionDetail): string {
  const raw = detail.source_record;
  if (typeof raw === "string") {
    try {
      const obj = JSON.parse(raw);
      const keys = Object.keys(obj || {});
      const pick = keys.find((k) => /file|name/i.test(k));
      if (pick) return String(obj[pick]);
    } catch { /* fall through */ }
  }
  return "Preserved GL evidence";
}
export function TransactionSummary({ detail }: { detail: ExceptionDetail }) {
  const fields: Array<[string, string | number | null | undefined]> = [
    ["Entry ID", detail.entry_id],
    ["Posting date", formatDate(detail.posting_date)],
    ["Document date", detail.document_date ? formatDate(detail.document_date) : "—"],
    ["Account", detail.account_code + (detail.account_name ? ` · ${detail.account_name}` : "")],
    ["Signed amount", formatMoney(detail.signed_amount)],
    ["Debit", formatMoney(detail.debit)],
    ["Credit", formatMoney(detail.credit)],
    ["Narration", detail.description || "—"],
    ["Preparer", detail.preparer || "—"],
    ["Reference", detail.reference || "—"],
    ["Vendor", detail.vendor || "—"],
    ["Entity", detail.entity || "—"],
    ["Manual / system", detail.is_manual ? "Manual" : "System / not flagged"],
  ];
  return (
    <Panel className="transaction-panel">
      <div className="section-heading">
        <div>
          <div className="eyebrow">TRANSACTION CONTEXT</div>
          <h2>Source journal entry</h2>
        </div>
        <StatusBadge tone="neutral">Persisted ledger</StatusBadge>
      </div>
      <div className="transaction-grid">
        {fields.map(([label, value]) => (
          <div className={label === "Narration" ? "transaction-field transaction-field-wide" : "transaction-field"} key={label}>
            <span>{label}</span>
            <strong className={label === "Narration" ? "wrap-value" : ""}>{value}</strong>
          </div>
        ))}
      </div>
      <Disclosure summary="Source lineage">
        <div className="lineage-grid">
          <div><span>Import ID</span><strong>#{detail.import_id}</strong></div>
          <div><span>Source row</span><strong>{detail.source_row}</strong></div>
          <div><span>Source filename</span><strong>{entryFileName(detail)}</strong></div>
          <div><span>SHA-256</span><SourceHash hash={detail.source_hash} /></div>
        </div>
        <TechnicalDetails value={detail.source_record} label="Original source row" />
      </Disclosure>
    </Panel>
  );
}
