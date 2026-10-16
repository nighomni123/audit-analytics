import { Panel, StatusBadge } from "../ui";
import type { InvestigationContext } from "../../lib/types";

export function SuggestedProcedures({ procedures }: { procedures: InvestigationContext["suggested_procedures"] }) {
  if (!procedures.length) {
    return <p className="muted-copy">No procedure suggestions are generated for this entry.</p>;
  }
  return (
    <div className="procedures-list">
      {procedures.map((proc, idx) => (
        <Panel key={idx} className="procedure-card">
          <div className="section-heading" style={{ padding: 0 }}>
            <div>
              <h3>{proc.cue_id.replace(/_/g, " ")}</h3>
              <span className={proc.experimental ? "experimental-tag" : ""}>
                {proc.experimental ? "EXPERIMENTAL" : "DETERMINISTIC"}
              </span>
              {proc.unrecognized && <span className="unknown-tag">UNRECOGNIZED CUE</span>}
            </div>
          </div>
          <p>{proc.description}</p>
          <p><strong>Why:</strong> {proc.why}</p>
          <p><strong>Next step:</strong> {proc.suggested_next_step}</p>
          <p className="muted">
            <strong>Audit objective:</strong> {proc.audit_objective} · <strong>Non-conclusive:</strong> {proc.non_conclusive ? "Yes" : "No"}
          </p>
        </Panel>
      ))}
    </div>
  );
}
