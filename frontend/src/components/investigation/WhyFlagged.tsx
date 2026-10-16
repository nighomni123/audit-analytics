import { Disclosure, StatusBadge } from "../ui";
import type { InvestigationContext } from "../../lib/types";

export function WhyFlagged({ cues }: { cues: InvestigationContext["cues"] }) {
  if (!cues.length) {
    return <p className="muted-copy">No cues are recorded for this entry in the selected run.</p>;
  }
  return (
    <div className="cues-list">
      {cues.map((cue) => {
        const isExperimental = cue.source === "semantic_model" || cue.source === "experimental_ranker";
        return (
          <Disclosure key={cue.cue_id} summary={`${cue.label}${isExperimental ? " (experimental)" : ""}`}>
            <div className="cue-header">
              <span className="cue-source">{cue.source}</span>
              <StatusBadge tone={cue.status === "available" ? "success" : cue.status === "not_applicable" ? "indigo" : "warning"}>
                {cue.status}
              </StatusBadge>
              {!isExperimental && (
                <span className="cue-note">Cues are evidence worth investigating, not conclusions of error, fraud, or misstatement.</span>
              )}
              {isExperimental && (
                <span className="cue-note experimental">Experimental semantic/ranking observation; requires corroboration.</span>
              )}
            </div>
            <p><strong>Why flagged:</strong> {cue.procedure.suggested_next_step}</p>
          </Disclosure>
        );
      })}
    </div>
  );
}
