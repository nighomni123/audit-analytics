import { useEffect, useMemo, useState, type FormEvent } from "react";

import { get, post } from "../lib/api";
import { navigate } from "../lib/navigation";
import type {
  ExceptionDetail,
  InvestigationContext,
  SemanticInvestigation,
  SimilarResult,
  StatusSummary,
  User,
} from "../lib/types";
import { humanizeReason, parseRunConfiguration } from "../lib/workflow";
import { DeterministicEvidence, SemanticEvidence } from "../components/EvidenceView";
import ReviewForm from "../components/ReviewForm";
import { TransactionSummary } from "../components/investigation/TransactionSummary";
import { WhyFlagged } from "../components/investigation/WhyFlagged";
import { PeerCard } from "../components/investigation/PeerCard";
import { SimilarTransactions } from "../components/investigation/SimilarTransactions";
import { SupportingEvidence } from "../components/investigation/SupportingEvidence";
import { SuggestedProcedures } from "../components/investigation/SuggestedProcedures";
import { GovernancePanel } from "../components/investigation/GovernancePanel";

function ReviewTimeline({ detail }: { detail: ExceptionDetail }) {
  return (
    <Panel className="review-timeline">
      <div className="section-heading">
        <div>
          <div className="eyebrow">IMMUTABLE HISTORY</div>
          <h2>Review timeline</h2>
        </div>
        <span className="muted-label">{detail.reviews.length} event{detail.reviews.length === 1 ? "" : "s"}</span>
      </div>
      {detail.reviews.length ? (
        <ol className="timeline-list">
          {[...detail.reviews].reverse().map((review) => (
            <li key={review.id}>
              <div className="timeline-marker" />
              <div className="timeline-time">{formatDateTime(review.created_at)}</div>
              <div className="timeline-content">
                <div>
                  <strong>{review.reviewer}</strong>
                  <StatusBadge tone={review.disposition === "cleared" ? "success" : review.disposition === "follow_up" ? "warning" : "indigo"}>
                    {titleCase(review.disposition)}
                  </StatusBadge>
                </div>
                <p>{review.note}</p>
                {review.second_reviewer && (
                  <div className="second-review-note">
                    <strong>Second review · {review.second_reviewer}</strong>
                    <span>{review.second_note}</span>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="timeline-empty"><span>○</span><p>No review has been recorded for this cue.</p></div>
      )}
    </Panel>
  );
}

import {
  Button,
  Disclosure,
  Field,
  Loading,
  Message,
  Panel,
  Select,
  SeverityBadge,
  StatusBadge,
  TechnicalDetails,
  TextArea,
  TextInput,
  formatDate,
  formatDateTime,
  formatMoney,
  titleCase,
} from "../components/ui";

function semanticRunId(detail: ExceptionDetail | null): number | null {
  const semantic = detail?.evidence?.semantic;
  if (!semantic || typeof semantic !== "object" || !("run_id" in semantic)) return null;
  return typeof semantic.run_id === "number" ? semantic.run_id : null;
}

function reasonText(reason: string): string {
  const descriptions: Record<string, string> = {
    period_end_posting: "Posted within the configured period-end window.",
    fiscal_period_end: "Posted near a configured fiscal period-end date.",
    weekend_posting: "Posted on a weekend relative to the engagement calendar.",
    round_amount: "The amount is a round value at the configured threshold.",
    robust_account_peer_outlier: "The amount is unusual compared with activity for this account.",
    rare_account_preparer_pair: "This account and preparer combination is uncommon in the population.",
    possible_reversal_within_30_days: "A possible opposite-direction entry appears within 30 days.",
    duplicate_or_repeated_entry: "A repeated account, date, amount, or description pattern was detected.",
    isolation_style_anomaly: "An experimental ranking signal placed this entry unusually far from peers.",
    semantic_account_mismatch: "Semantic context differs from the account profile.",
    semantic_vendor_shift: "Semantic context suggests a change in vendor-related activity.",
    semantic_novel_transaction: "The narrative is unlike the available local context.",
    semantic_cluster_outlier: "The entry sits apart from its semantic process cluster.",
    semantic_process_outlier: "The entry is dissimilar across multiple semantic peer dimensions.",
  };
  return descriptions[reason] ?? `${humanizeReason(reason)} was recorded by the governed analysis.`;
}

function entryFileName(detail: ExceptionDetail): string {
  const raw = detail.source_record;
  if (typeof raw === "string") {
    try {
      const obj = JSON.parse(raw);
      const keys = Object.keys(obj || {});
      const pick = keys.find((k) => /file|name/i.test(k));
      if (pick) return String(obj[pick]);
    } catch {
      // fall through to fallback
    }
  }
  return "Preserved GL evidence";
}

function SourceHash({ hash }: { hash: string }) {
  return <code className="hash-inline">{hash.slice(0, 12)}…{hash.slice(-8)}</code>;
}

function InvestigationContextPanel({ context }: { context: InvestigationContext }) {
  return (
    <Panel className="investigation-context-panel">
      <div className="section-heading">
        <div>
          <div className="eyebrow">INVESTIGATION CONTEXT v{context.investigation_context_version} · READ-ONLY</div>
          <h2>Transaction, why flagged, peers, what links, what next</h2>
        </div>
        <StatusBadge tone="neutral">Read-only view</StatusBadge>
      </div>
      <div className="context-grid">
        <div className="context-card">
          <h4>1 · Transaction</h4>
          <p>{formatMoney(context.transaction_line.signed_amount)}</p>
          <p>{context.transaction_line.account_code} · {context.transaction_line.account_name}</p>
          <p className="muted">{context.transaction_line.narration}</p>
        </div>
        <div className="context-card">
          <h4>2 · Why flagged</h4>
          <p>Cues: {context.cues.length}</p>
          <p>
            {context.cues.map((c) => c.label).join(", ") || "—"}
          </p>
          <p className="muted">
            {context.why_flagged.deterministic_reasons.length} deterministic ·{" "}
            {context.why_flagged.experimental_reasons.length} experimental
          </p>
        </div>
        <div className="context-card">
          <h4>3 · Related / limits</h4>
          <p>Peers: {context.population_and_peers.population_count.toLocaleString()} entries</p>
          <p>Reversal: {context.population_and_peers.possible_reversal.status}</p>
          <p>Max related: {context.contract.max_related}</p>
          <p>Semantic approximate: {context.lineage.semantic_approximate_retrieval ? "yes" : "n/a"}</p>
        </div>
        <div className="context-card">
          <h4>4 · Suggested next step</h4>
          <p>
            {context.suggested_procedures.slice(0, 2).map((s) => s.suggested_next_step || "Inspect source evidence.").join(" | ") || "Inspect source evidence."}
          </p>
          <p className="muted">Suggestions are indicative; not audit conclusions.</p>
        </div>
      </div>
      <div className="limitations">
        <strong>Limitations disclosed:</strong> {context.limitations.join("; ") || "See context."}
      </div>
    </Panel>
  );
}

export default function Investigation({
  exceptionId,
  status,
  users,
  refresh,
  revision,
  routeParams,
}: {
  exceptionId: number | null;
  status: StatusSummary;
  users: User[];
  refresh: () => Promise<void>;
  revision: number;
  routeParams?: URLSearchParams;
}) {
  const [detail, setDetail] = useState<ExceptionDetail | null>(null);
  const [semantic, setSemantic] = useState<SemanticInvestigation | null>(null);
  const [similar, setSimilar] = useState<SimilarResult[]>([]);
  const [context, setContext] = useState<InvestigationContext | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(Boolean(exceptionId));
  const [lockReason, setLockReason] = useState("");
  const [manager, setManager] = useState("");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const managers = useMemo(() => users.filter((user) => ["manager", "partner"].includes(user.role)), [users]);
  const reviewers = useMemo(() => users.filter((user) => ["reviewer", "manager", "partner", "quality_reviewer"].includes(user.role)), [users]);

  useEffect(() => {
    setManager((current) => current || managers[0]?.username || "");
  }, [managers]);

  async function reloadDetail() {
    setRefreshKey((k) => k + 1);
    await refresh();
  }

  useEffect(() => {
    if (!exceptionId) {
      setDetail(null);
      setSemantic(null);
      setContext(null);
      setLoading(false);
      return;
    }
    if (!detail) {
      setLoading(true);
      setError("");
    }

    let cancelled = false;
    async function load() {
      try {
        const result = await get<ExceptionDetail>(`/exceptions/${exceptionId}`);
        if (cancelled) return;
        setDetail(result);
        setAssignee(result.assigned_to ?? "");
        setDueDate(result.due_date ?? "");

        // Semantic enrichment — optional, only when a semantic run is linked.
        const semanticId = semanticRunId(result);
        if (semanticId) {
          try {
            const s = await get<SemanticInvestigation>(`/semantic-investigation?run=${semanticId}&ledger_id=${result.ledger_id}`);
            if (!cancelled) setSemantic(s);
          } catch {
            if (!cancelled) setSemantic(null);
          }
        }

        // Deterministic investigation context — the primary read; never blocked by semantic availability.
        try {
          const ctx = await get<InvestigationContext>(
            `/investigation-context?run_id=${result.run_id}&ledger_id=${result.ledger_id}${semanticId ? `&semantic_run_id=${semanticId}` : ""}`
          );
          if (!cancelled) setContext(ctx);
        } catch (cause) {
          if (!cancelled) setError(cause instanceof Error ? cause.message : "Investigation context could not be loaded.");
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "The investigation could not be opened.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [exceptionId, refreshKey, revision]);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    try {
      const result = await get<{ results: SimilarResult[] }>(`/similar?q=${encodeURIComponent(query.trim())}&limit=10`);
      setSimilar(result.results);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Similar transactions could not be loaded.");
    }
  }

  async function assign() {
    if (!detail) return;
    setAssignmentBusy(true);
    setError("");
    setNotice("");
    try {
      await post("/assignments", { actor: manager, exception_id: detail.id, assignee, due_date: dueDate || null });
      await reloadDetail();
      setNotice("Assignment recorded.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The assignment could not be recorded.");
    } finally {
      setAssignmentBusy(false);
    }
  }

  async function changeLock(action: "lock" | "reopen") {
    try {
      await post(`/review-set/${action === "lock" ? "lock" : "reopen"}`, { actor: manager, reason: lockReason });
      setLockReason("");
      await refresh();
      setNotice(action === "lock" ? "Review set locked." : "Review set reopened.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The review-set event could not be recorded.");
    }
  }

  const [query, setQuery] = useState("");

  if (!exceptionId) {
    return (
      <div className="investigation-empty">
        <div className="eyebrow">STEP 05 · INVESTIGATION</div>
        <h1>Investigation & Review</h1>
        <p>Select a risk cue from the queue to inspect its evidence, source lineage, and immutable review history.</p>
        <Button variant="primary" onClick={() => navigate("risk")}>Open risk queue</Button>
      </div>
    );
  }

  const backParams = { run: routeParams?.get("run") ?? detail?.run_id, search: routeParams?.get("search") ?? "", severity: routeParams?.get("severity") ?? "", status: routeParams?.get("status") ?? "" };

  return (
    <div className="investigation-page">
      <div className="investigation-breadcrumb">
        <button onClick={() => navigate("risk", backParams)}>← Back to risk queue</button>
        <span>/</span>
        <span>{detail?.entry_id ?? "Loading entry"}</span>
      </div>
      {error && <Message kind="error">{error}<br /><button onClick={reloadDetail} style={{ marginLeft: 8, cursor: "pointer" }}>Retry</button></Message>}
      {notice && <Message kind="success">{notice}</Message>}
      {loading || !detail ? (
        <Loading label="Opening investigation workspace…" />
      ) : (
        <>
          <header className="investigation-hero">
            <div className="investigation-hero-main">
              <div className="investigation-kicker">
                <SeverityBadge severity={detail.severity} />
                <span>{detail.run_id ? `Analysis run ${detail.run_id}` : "Risk cue"}</span>
              </div>
              <h1>Investigation & Review</h1>
              <div className="investigation-entry-line">
                <span className="entry-id-large">{detail.entry_id}</span>
                <span className="entry-separator">·</span>
                <span>{formatDate(detail.posting_date)}</span>
                <span className="entry-separator">·</span>
                <strong>{formatMoney(detail.signed_amount)}</strong>
              </div>
              <p>{detail.account_code} {detail.account_name ?? ""} <span>·</span> {detail.description || "No narration supplied"}</p>
            </div>
            <div className="investigation-hero-side">
              <StatusBadge tone={detail.status === "cleared" ? "success" : detail.status === "follow_up" ? "warning" : "indigo"} dot>
                {titleCase(detail.status)}
              </StatusBadge>
              <span className="hero-side-label">Current disposition</span>
              <span className="hero-side-value">{detail.assigned_to ? `Assigned to ${detail.assigned_to}` : "Unassigned"}</span>
            </div>
          </header>
          <div className="investigation-content">
            <div className="investigation-main-column">
              {context && <InvestigationContextPanel context={context} />}
              {context && context.why_flagged.experimental_evidence_available && !context.why_flagged.deterministic_evidence_available && (
                <Message kind="warning">
                  This entry is flagged only by experimental semantic or ranking observations. Corroborate with source evidence before drawing any conclusion.
                </Message>
              )}
              <Panel className="why-panel">
                <div className="section-heading">
                  <div>
                    <div className="eyebrow">WHY THIS ENTRY SURFACED</div>
                    <h2>Start with the reasoning</h2>
                    <p className="section-description">These are analytical cues that warrant attention. They are not conclusions about the entry.</p>
                  </div>
                  <span className="reason-count">{detail.reasons.length} cue{detail.reasons.length === 1 ? "" : "s"}</span>
                </div>
                <WhyFlagged cues={context?.cues ?? []} />
              </Panel>
              <PeerCard stats={context?.population_and_peers ?? { account: "—", available: false, status: null, population_count: 0, peer_statistics: null, duplicate_entries: { available: false, count: 0, members: [], matching_rationale: "" }, possible_reversal: { available: false, status: "not_applicable" }, materiality: { configured: false, status: "unavailable", amount: 0, band: "not_set" }, population_indicators: { benford: null }, data_quality: { missing_narration: true, missing_preparer: true, missing_reference: true, missing_entity: true, missing_vendor: true, missing_document_date: true } }} />
              <SupportingEvidence
                bank={context?.supporting_evidence.bank ?? { available: false, status: "not_applicable", note: "Bank match data not available." }}
                reviewHistory={context?.supporting_evidence.review_history ?? { available: false, review_count: 0, latest_disposition: null, history: [], governance: { locked: false, event: null, actor: null, reason: null, changed_at: null }, note: "" }}
                semantic={context?.supporting_evidence.semantic ?? { available: false, status: "unavailable", note: "No semantic profile linked to this run." }}
              />
              {context && <SuggestedProcedures procedures={context.suggested_procedures} />}
              <Panel className="why-panel">
                <div className="section-heading">
                  <div>
                    <div className="eyebrow">SOURCE RECORDS</div>
                    <h2>What the stored data shows</h2>
                  </div>
                </div>
                <DeterministicEvidence detail={detail} />
              </Panel>
              {context?.lineage.semantic_profile_run_id && (
                <Panel className="why-panel">
                  <div className="section-heading">
                    <div>
                      <div className="eyebrow">SEMANTIC ENRICHMENT</div>
                      <h2>Bounded semantic profile</h2>
                    </div>
                  </div>
                  <SemanticEvidence investigation={semantic!} />
                </Panel>
              )}
              <ReviewForm detail={detail} users={reviewers} locked={status.review_set.locked} onSaved={reloadDetail} />
              <ReviewTimeline detail={detail} />
            </div>
            <aside className="investigation-side">
              <SimilarTransactions query={query} setQuery={setQuery} results={similar} onSearch={search} />
              <Panel className="assignment-panel">
                <div className="eyebrow">ASSIGNMENT</div>
                <h2>Route this cue</h2>
                <p className="muted-copy">Managers assign a reviewer and due date. Each assignment is recorded in the audit trail.</p>
                <Field label="Assignment manager" hint="Recorded as the manager making the assignment.">
                  <Select value={manager} onChange={(event) => setManager(event.target.value)} disabled={status.review_set.locked}>
                    {managers.map((user) => (
                      <option key={user.username} value={user.username}>{user.username} · {titleCase(user.role)}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Assignee">
                  <Select value={assignee} onChange={(event) => setAssignee(event.target.value)} disabled={status.review_set.locked}>
                    <option value="">Choose reviewer</option>
                    {reviewers.map((user) => (
                      <option key={user.username} value={user.username}>{user.username} · {titleCase(user.role)}</option>
                    ))}
                    {assignee && !reviewers.some((user) => user.username === assignee) && <option value={assignee}>{assignee}</option>}
                  </Select>
                </Field>
                <Field label="Due date">
                  <TextInput type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={status.review_set.locked} />
                </Field>
                <Button
                  size="sm"
                  onClick={assign}
                  disabled={status.review_set.locked || assignmentBusy || !manager || !assignee}
                >
                  {assignmentBusy ? "Saving assignment…" : "Save assignment"}
                </Button>
              </Panel>
              <Panel className="governance-panel">
                <div className="eyebrow">REVIEW-SET CONTROL</div>
                <h2>{status.review_set.locked ? "Review set locked" : "Governance milestone"}</h2>
                <p>{status.review_set.locked ? "Reopen with a reasoned event before changing assignments or dispositions." : "Lock the completed review set when the workpaper is ready to finalize."}</p>
                <Field label="Reason">
                  <TextInput value={lockReason} onChange={(event) => setLockReason(event.target.value)} placeholder="Reason for the governance event" />
                </Field>
                <div className="governance-actions">
                  {!status.review_set.locked && (
                    <Button size="sm" onClick={() => changeLock("lock")} disabled={!manager || !lockReason.trim()}>Lock review set</Button>
                  )}
                  {status.review_set.locked && (
                    <Button size="sm" variant="secondary" onClick={() => changeLock("reopen")} disabled={!manager || !lockReason.trim()}>Reopen review set</Button>
                  )}
                </div>
              </Panel>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
