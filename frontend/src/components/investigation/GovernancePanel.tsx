import { Panel, Button, Field, TextInput, StatusBadge } from "../ui";
export function GovernancePanel({ locked }: { locked: boolean }) {
  return (
    <Panel className="governance-panel">
      <div className="eyebrow">REVIEW-SET CONTROL</div>
      <h2>{locked ? "Review set locked" : "Governance milestone"}</h2>
      <p>{locked ? "Reopen with a reasoned event before changing assignments or dispositions." : "Lock the completed review set when the workpaper is ready to finalize."}</p>
      <StatusBadge tone={locked ? "success" : "indigo"}>{locked ? "Locked" : "Open"}</StatusBadge>
    </Panel>
  );
}
