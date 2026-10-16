import { useEffect, useMemo, useState } from "react";

import { Button, EmptyState, ErrorState, Loading, Message, Metric, PageHeader, Panel, StatusBadge, Tabs, formatNumber, formatRelativeTime } from "../components/ui";
import { get } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { CueCatalog, CueCatalogEntry } from "../lib/types";

type Filter = "all" | "deterministic" | "semantic";

export default function CueDictionary() {
  const [catalog, setCatalog] = useState<CueCatalog | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = () => {
    setError("");
    get<CueCatalog>("/cues")
      .then(setCatalog)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "The cue dictionary could not be loaded."));
  };

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    const cues = catalog?.cues ?? [];
    return {
      all: cues.length,
      deterministic: cues.filter((cue) => cue.category === "deterministic").length,
      semantic: cues.filter((cue) => cue.category === "semantic").length,
    };
  }, [catalog]);

  const visible = useMemo(
    () => (catalog?.cues ?? []).filter((cue) => filter === "all" || cue.category === filter),
    [catalog, filter],
  );

  const policy = (catalog?.policy ?? {}) as { round_amount_threshold?: number; period_end_days?: number; outlier_robust_z?: number };

  return (
    <>
      <PageHeader
        eyebrow="Reference · Cues"
        title="Cue dictionary"
        description="Every risk cue the workbench can raise, what it asks, and how it is validated. Cues are ranked by how often they fired in the latest completed runs."
      />

      {catalog && <Message kind="info">{catalog.vocabulary}</Message>}

      {catalog === null ? (
        <Panel>
          <div className="data-grid-state">
            {error ? <ErrorState description={error} onRetry={load} /> : <Loading label="Reading the cue catalogue…" />}
          </div>
        </Panel>
      ) : (
        <>
          <Panel className="cue-policy">
            <div className="section-heading">
              <div>
                <div className="eyebrow">ACTIVE CONFIGURATION</div>
                <h2>How cues are governed</h2>
              </div>
              <Button size="sm" variant="quiet" onClick={() => navigate("analysis")}>
                Open analysis
              </Button>
            </div>
            <div className="metric-strip cols-3">
              <Metric
                label="Round-amount threshold"
                value={policy.round_amount_threshold !== undefined ? formatNumber(policy.round_amount_threshold) : "default"}
                detail="Whole multiples at or above this are flagged as round amounts."
              />
              <Metric
                label="Period-end window"
                value={policy.period_end_days !== undefined ? `${policy.period_end_days} days` : "default"}
                detail="Days before period and fiscal period ends treated as period-end postings."
              />
              <Metric
                label="Outlier robust z"
                value={policy.outlier_robust_z !== undefined ? String(policy.outlier_robust_z) : "default"}
                detail="Peer-outlier threshold; needs at least 8 same-account peers."
              />
            </div>
            <div className="cue-run-line">
              <span>
                Latest analysis run:{" "}
                <strong>{catalog.latest_analysis_run ? `#${catalog.latest_analysis_run.id}` : "none yet"}</strong>
              </span>
              <span>
                Latest semantic profile:{" "}
                <strong>{catalog.latest_semantic_run ? `#${catalog.latest_semantic_run.id}` : "not run"}</strong>
              </span>
              <span className="muted-copy">
                Occurrence counts below come from the latest completed runs
                {catalog.latest_analysis_run?.completed_at ? ` (${formatRelativeTime(catalog.latest_analysis_run.completed_at)})` : ""}.
              </span>
            </div>
          </Panel>

          <div className="cue-tabbar">
            <Tabs
              label="Cue category"
              value={filter}
              onChange={setFilter}
              tabs={[
                { value: "all", label: "All cues", count: counts.all },
                { value: "deterministic", label: "Deterministic", count: counts.deterministic },
                { value: "semantic", label: "Semantic", count: counts.semantic },
              ]}
            />
          </div>

          {visible.length === 0 ? (
            <Panel>
              <EmptyState title="No cues in this category" description="Switch tabs to see the full catalogue." />
            </Panel>
          ) : (
            <div className="cue-grid">
              {visible.map((cue) => (
                <CueCard key={cue.name} cue={cue} hasRun={Boolean(catalog.latest_analysis_run || catalog.latest_semantic_run)} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

function CueCard({ cue, hasRun }: { cue: CueCatalogEntry; hasRun: boolean }) {
  const control = cue.setting
    ? `Controlled by ${cue.setting}`
    : cue.thresholds && cue.thresholds.length
      ? `Thresholds: ${cue.thresholds.join(", ")}`
      : "Always on";
  return (
    <Panel className="cue-card">
      <div className="cue-card-head">
        <div>
          <h3>{cue.label}</h3>
          <code className="cue-name">{cue.name}</code>
        </div>
        {cue.validation === "experimental" ? <StatusBadge tone="warning">Experimental</StatusBadge> : <StatusBadge tone="neutral">Rules-based</StatusBadge>}
      </div>
      <p className="cue-question">{cue.question}</p>
      <div className="cue-foot">
        <span className="muted-copy">{control}</span>
        <span className="cue-occurrences tnum">
          {hasRun ? `${formatNumber(cue.occurrences)} flagged` : "awaiting a completed run"}
        </span>
      </div>
    </Panel>
  );
}
