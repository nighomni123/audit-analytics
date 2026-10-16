import { Panel, Disclosure, StatusBadge } from "../ui";
import type { InvestigationContext } from "../../lib/types";

export function SupportingEvidence({
  bank,
  reviewHistory,
  semantic,
}: {
  bank: InvestigationContext["supporting_evidence"]["bank"];
  reviewHistory: InvestigationContext["supporting_evidence"]["review_history"];
  semantic: InvestigationContext["supporting_evidence"]["semantic"];
}) {
  return (
    <Panel className="supporting-evidence-panel">
      <div className="section-heading">
        <div>
          <div className="eyebrow">SUPPORTING EVIDENCE</div>
          <h2>What can be linked</h2>
        </div>
      </div>
      <Disclosure summary="Bank reconciliation matches">
        {bank.available ? (
          <div className="evidence-list">
            <p>Match type: <strong>{bank.match_type}</strong> · Amount difference: {bank.amount_diff ?? 0}</p>
            <div className="evidence-row"><span>Bank date</span><span>{bank.bank_entry?.bank_date ?? "—"}</span></div>
            <div className="evidence-row"><span>Bank row</span><span>{bank.bank_entry?.bank_row}</span></div>
          </div>
        ) : (
          <p className="muted-copy">{bank.note ?? "No bank-reconciliation match is linked to this entry."}</p>
        )}
      </Disclosure>
      <Disclosure summary="Review history">
        {reviewHistory.available ? (
          <ol className="evidence-list timeline-list">
            {reviewHistory.history.map((r) => (
              <li key={r.review_id}><strong>{r.reviewer}</strong> · {r.disposition} · {r.created_at}</li>
            ))}
          </ol>
        ) : (
          <p className="muted-copy">No reviews have been recorded for this cue.</p>
        )}
      </Disclosure>
      <Disclosure summary="Semantic profile">
        {semantic.available ? (
          <>
            <div className="evidence-row"><span>Run ID</span><span>#{semantic.run_id}</span></div>
            <div className="evidence-row"><span>Model</span><span>{semantic.model ?? "—"}</span></div>
            <p className="muted">Approximate retrieval disclosed: {semantic.approximate_retrieval_disclosed ? "yes" : "n/a"}</p>
          </>
        ) : (
          <p className="muted-copy">{semantic.note ?? "No semantic profile has been generated or linked for this run."}</p>
        )}
      </Disclosure>
    </Panel>
  );
}
