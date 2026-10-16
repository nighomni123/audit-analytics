import { Panel, StatusBadge, Disclosure, formatMoney, formatDate } from "../ui";
import type { InvestigationContext } from "../../lib/types";

export function PeerCard({ stats }: { stats: InvestigationContext["population_and_peers"] }) {
  const peerStats = stats.peer_statistics;
  const hasStats = peerStats && peerStats.available;
  const reversal = stats.possible_reversal;
  return (
    <Panel className="peer-context-panel">
      <div className="section-heading">
        <div>
          <div className="eyebrow">POPULATION &amp; PEERS</div>
          <h2>What relates to this entry</h2>
        </div>
        <StatusBadge tone={stats.available ? "neutral" : "indigo"}>
          {stats.available ? "account present" : "peer data unavailable"}
        </StatusBadge>
      </div>
      {!stats.available ? (
        <p className="muted-copy">No peers can be computed for this entry. A population must be imported and analyzed first.</p>
      ) : (
        <>
          <div className="peer-stat-row">
            <span className="peer-stat-label">Account population</span>
            <span className="peer-stat-value">{stats.population_count.toLocaleString()} entries</span>
          </div>
          {hasStats ? (
            <>
              <div className="peer-stat-row">
                <span className="peer-stat-label">Median signed amount</span>
                <span className="peer-stat-value">
                  {peerStats.median !== null ? formatMoney(peerStats.median) : "—"}
                  {!peerStats.median_available && <span className="muted"> (median not computed)</span>}
                </span>
              </div>
              <div className="peer-stat-row">
                <span className="peer-stat-label">MAD</span>
                <span className="peer-stat-value">
                  {peerStats.mad !== null ? formatMoney(peerStats.mad) : "—"}
                  {!peerStats.mad_positive && <span className="muted"> (no dispersion)</span>}
                </span>
              </div>
              {peerStats.sample_of_population ? (
                <p className="muted-note">Statistics are computed on a bounded sample of {peerStats.sample_count} entries, not the full population.</p>
              ) : null}
              <Disclosure summary="Related entries (bounded)">
                {stats.duplicate_entries.available ? (
                  <div className="related-list">
                    {stats.duplicate_entries.count === 1 ? (
                      <p>No other entries share the same account/date/amount/narration pattern.</p>
                    ) : (
                      <>
                        <p className="muted">
                          {stats.duplicate_entries.count} related member{stats.duplicate_entries.count === 1 ? "" : "s"} found.
                          {stats.duplicate_entries.count > 10 && " Only the first 10 are shown."}
                        </p>
                        <ul className="related-items">
                          {stats.duplicate_entries.members.map((m) => (
                            <li key={m.ledger_id}>
                              <strong>{m.entry_id}</strong> · {formatDate(m.posting_date)} · {formatMoney(m.signed_amount)}
                              <span className="muted"> (row {m.source_row})</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="muted-copy">No related entries with the same account/date/amount/narration pattern.</p>
                )}
              </Disclosure>
              <Disclosure summary="Possible reversal (±30 days)">
                {reversal.status === "flagged" && reversal.counterpart ? (
                  <div className="related-list">
                    <p>
                      Reversal counterpart: <strong>{reversal.counterpart.entry_id}</strong> ·{" "}
                      {formatDate(reversal.counterpart.posting_date)} · {formatMoney(reversal.counterpart.signed_amount)} ·{" "}
                      {reversal.counterpart.narration}
                    </p>
                    <p className="muted">
                      Basis: same account, opposite signed direction, within ±30 days. First match in posting-date then ledger order (bounded to 5 candidates).
                    </p>
                    <p className="muted">Days difference: {reversal.days_difference}</p>
                  </div>
                ) : reversal.status === "not_flagged" ? (
                  <p className="muted-copy">No opposite-direction entry found within ±30 days in this account.</p>
                ) : (
                  <p className="muted-copy">Reversal check not applicable (no bank/import data for this account).</p>
                )}
              </Disclosure>
            </>
          ) : (
            <p className="muted-copy">Peer statistics unavailable: this account has fewer than four comparable entries.</p>
          )}
          <Disclosure summary="Materiality">
            {stats.materiality.configured ? (
              <div>
                <div className="peer-stat-row">
                  <span className="peer-stat-label">Amount</span>
                  <span className="peer-stat-value">{formatMoney(stats.materiality.amount)}</span>
                </div>
                <div className="peer-stat-row">
                  <span className="peer-stat-label">Band</span>
                  <span className="peer-stat-value">{stats.materiality.band}</span>
                </div>
                {stats.materiality.overall && (
                  <p className="muted">Overall materiality: {formatMoney(stats.materiality.overall)}</p>
                )}
                {stats.materiality.performance && (
                  <p className="muted">Performance materiality: {formatMoney(stats.materiality.performance)}</p>
                )}
                <p className="muted">Materiality is a planning label only; it never changes the risk score or severity.</p>
              </div>
            ) : (
              <p className="muted-copy">Materiality is not configured for this run.</p>
            )}
          </Disclosure>
        </>
      )}
      <Disclosure summary="Data quality">
        <div className="data-quality-grid">
          {(Object.entries(stats.data_quality) as Array<[keyof InvestigationContext["population_and_peers"]["data_quality"], boolean]>).map(
            ([field, missing]) => (
              <div key={field} className={missing ? "data-quality-item missing" : "data-quality-item"}>
                <span>{field.replace(/_/g, " ")}</span>
                <StatusBadge tone={missing ? "warning" : "success"}>{missing ? "missing" : "present"}</StatusBadge>
              </div>
            )
          )}
        </div>
        <p className="muted">Missing optional fields are reported as unavailable, never as suspicious.</p>
      </Disclosure>
    </Panel>
  );
}
