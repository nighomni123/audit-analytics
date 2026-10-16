import { useEffect, useMemo, useRef, useState } from "react";

import { DataTable } from "../components/data";
import { toast } from "../components/overlay";
import {
  Button,
  Checkbox,
  Field,
  Loading,
  Message,
  Metric,
  PageHeader,
  Panel,
  ProgressBar,
  Select,
  StatusBadge,
  TechnicalDetails,
  formatDateTime,
  formatNumber,
  titleCase,
} from "../components/ui";
import { get, post } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { ModelRun, StatusSummary, User } from "../lib/types";

const PREPARER_ROLES = ["preparer", "reviewer", "manager", "partner"];

const PHASES = [
  "Population verified against the acknowledged import",
  "Deterministic signals: duplicates, round amounts, period end, reversals",
  "Account-peer and preparer context",
  "Optional semantic context, when a profile is chosen",
  "Risk queue ranked for human review",
];

interface SemanticRunsResponse {
  available_runs?: Array<{ id: number; status: string; started_at: number }>;
}

export default function Analysis({
  status,
  users,
  refresh,
  revision,
}: {
  status: StatusSummary;
  users: User[];
  refresh: () => Promise<void>;
  revision: number;
}) {
  const actors = useMemo(() => users.filter((user) => PREPARER_ROLES.includes(user.role)), [users]);
  const [actor, setActor] = useState("");
  const [includeIsolation, setIncludeIsolation] = useState(true);
  const [semanticEnabled, setSemanticEnabled] = useState(false);
  const [semanticRun, setSemanticRun] = useState("");
  const [semanticRuns, setSemanticRuns] = useState<Array<{ id: number; status: string; started_at: number }>>([]);
  const [runs, setRuns] = useState<ModelRun[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(true);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setActor((current) => current || actors[0]?.username || "");
  }, [actors]);
  useEffect(() => {
    get<SemanticRunsResponse>("/semantic-profile")
      .then((result) => setSemanticRuns((result.available_runs ?? []).filter((run) => run.status === "complete")))
      .catch(() => setSemanticRuns([]));
  }, [revision]);
  useEffect(() => {
    setLoadingRuns(true);
    get<{ rows: ModelRun[] }>("/analysis-runs?limit=10")
      .then((result) => setRuns(result.rows))
      .catch(() => setRuns([]))
      .finally(() => setLoadingRuns(false));
  }, [revision]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  async function run() {
    setRunning(true);
    setElapsed(0);
    setError("");
    const startedAt = Date.now();
    try {
      const result = await post<{ run_id: number }>("/analysis-runs", {
        actor,
        include_isolation: includeIsolation,
        semantic_run_id: semanticEnabled && semanticRun ? Number(semanticRun) : null,
      });
      if (mounted.current) {
        toast("ok", `Analysis run ${result.run_id} completed in ${Math.max(1, Math.round((Date.now() - startedAt) / 1000))}s.`);
      }
      await refresh();
      navigate("risk", { run: result.run_id });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The analysis run could not be completed.");
    } finally {
      setRunning(false);
    }
  }

  const cueTotal = Object.values(status.exceptions ?? {}).reduce((sum, value) => sum + value, 0);
  const latestRun = status.latest_run;
  const locked = !status.population_acknowledged;

  return (
    <>
      <PageHeader
        eyebrow="STEP 04 · GOVERNED ANALYSIS"
        title="Analysis"
        description="Run a reproducible analysis over the acknowledged population. The output is a ranked set of risk cues for human review — cues prioritize attention, they are not findings."
        action={
          <StatusBadge tone={locked ? "warning" : "success"} dot>
            {locked ? "Analysis locked" : "Population verified"}
          </StatusBadge>
        }
      />

      {error && <Message kind="error">{error}</Message>}
      {locked && (
        <Message kind="warning">
          Analysis is locked until the population is acknowledged.{" "}
          <button className="inline-link" onClick={() => navigate("population")}>
            Return to population review →
          </button>
        </Message>
      )}

      <div className="metric-strip cols-4">
        <Metric label="Entries in scope" value={formatNumber(status.entries)} detail="Acknowledged population" />
        <Metric
          label="Latest run"
          value={latestRun.id ? `#${latestRun.id}` : "—"}
          detail={latestRun.status ? titleCase(String(latestRun.status)) : "No analysis yet"}
          tone={latestRun.status === "complete" ? "green" : latestRun.id ? "amber" : "neutral"}
        />
        <Metric label="Risk cues flagged" value={formatNumber(cueTotal)} detail="Across the current review queue" tone="indigo" />
        <Metric label="Recorded runs" value={formatNumber(runs.length)} detail="Each run keeps its policy and provenance" />
      </div>

      <div className="split-layout">
        <div className="split-main">
          {running ? (
            <Panel className="pad">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">ANALYSIS IN PROGRESS</div>
                  <h2>Building the review queue</h2>
                  <p className="section-description">
                    Large populations can take a little time. The ledger and evidence stay available while this run completes.
                  </p>
                </div>
                <span className="muted-label">{elapsed}s elapsed</span>
              </div>
              <ProgressBar value={100} label="Running analysis over the acknowledged population" />
              <ul className="role-list" style={{ marginTop: 14 }}>
                {PHASES.map((phase, index) => (
                  <li key={phase}>
                    <StatusBadge tone="neutral">{index + 1}</StatusBadge>
                    <span>{phase}</span>
                  </li>
                ))}
              </ul>
              <Loading label="Waiting for the run to finish…" />
            </Panel>
          ) : (
            <Panel className="pad">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">RUN CONFIGURATION</div>
                  <h2>Start an analysis run</h2>
                  <p className="section-description">
                    The run captures the policy, thresholds, and population it used, so the queue can be reproduced later.
                  </p>
                </div>
                <span className="step-chip">04</span>
              </div>

              <div className="form-grid">
                <Field label="Run as" hint="Recorded as the analyst who started the run.">
                  <Select value={actor} onChange={(event) => setActor(event.target.value)} disabled={!actors.length}>
                    {actors.map((user) => (
                      <option key={user.username} value={user.username}>
                        {user.username} · {titleCase(user.role)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="stack tight" style={{ marginTop: 14 }}>
                <Checkbox
                  label="Include the experimental isolation-style ranking aid"
                  checked={includeIsolation}
                  onChange={(event) => setIncludeIsolation(event.target.checked)}
                />
                <p className="muted-copy">
                  The isolation-style score compares an entry against what the rest of the population looks like. It is a
                  ranking aid only, is labelled experimental in the queue, and is never a validated audit model.
                </p>
              </div>

              <div className="semantic-boundary" style={{ marginTop: 16 }}>
                <Checkbox
                  label="Add semantic context from a completed profile"
                  checked={semanticEnabled}
                  onChange={(event) => setSemanticEnabled(event.target.checked)}
                  disabled={!semanticRuns.length}
                />
                <span>Semantic context augments review and never suppresses deterministic evidence.</span>
              </div>
              <Field
                label="Semantic profile run"
                hint={semanticRuns.length ? "Only completed profiles can be attached." : "No completed local profile is available yet."}
              >
                <Select
                  value={semanticRun}
                  onChange={(event) => setSemanticRun(event.target.value)}
                  disabled={!semanticEnabled || !semanticRuns.length}
                >
                  <option value="">{semanticRuns.length ? "Choose completed profile" : "No completed local profile"}</option>
                  {semanticRuns.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      Profile run {profile.id} · completed {formatDateTime(profile.started_at)}
                    </option>
                  ))}
                </Select>
              </Field>

              <div className="toolbar" style={{ marginTop: 16 }}>
                <Button variant="primary" size="lg" onClick={run} disabled={locked || !actor}>
                  Run analysis
                </Button>
                <span className="form-footnote">
                  Findings stay human-owned: every cue needs a recorded disposition before the review set locks.
                </span>
              </div>
            </Panel>
          )}

          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">RUN HISTORY</div>
                <h2>Recorded analysis runs</h2>
              </div>
              <span className="muted-label">Each run keeps its configuration</span>
            </div>
            <DataTable
              columns={[
                { key: "id", header: "Run", render: (row: ModelRun) => <strong>#{row.id}</strong> },
                {
                  key: "status",
                  header: "State",
                  render: (row) => (
                    <StatusBadge
                      tone={row.status === "complete" ? "success" : row.status === "failed" ? "danger" : "warning"}
                      dot
                    >
                      {titleCase(row.status)}
                    </StatusBadge>
                  ),
                },
                { key: "entries", header: "Entries", align: "right", render: (row) => formatNumber(row.population_count) },
                { key: "started", header: "Started", render: (row) => formatDateTime(row.started_at) },
                {
                  key: "completed",
                  header: "Duration",
                  render: (row) =>
                    row.completed_at ? (
                      <span title={formatDateTime(row.completed_at)}>
                        {Math.max(1, Math.round(row.completed_at - row.started_at))}s
                      </span>
                    ) : (
                      "—"
                    ),
                },
                {
                  key: "model",
                  header: "Model",
                  mono: true,
                  render: (row) => row.model_name ?? "—",
                },
                {
                  key: "note",
                  header: "Limitation",
                  render: (row) =>
                    row.limitation_note ? (
                      <span className="cell-narration" title={row.limitation_note}>
                        {row.limitation_note}
                      </span>
                    ) : (
                      "—"
                    ),
                },
              ]}
              rows={runs}
              rowKey={(row) => row.id}
              loading={loadingRuns}
              onRowClick={(row) => navigate("risk", { run: row.id })}
              empty={{ title: "No analysis runs yet", description: "Start a run to build the first review queue." }}
              caption="Recorded analysis runs"
              className="runs-table"
            />
          </Panel>
        </div>

        <div className="split-side">
          <Panel className="pad">
            <div className="eyebrow">WHAT THIS RUNS</div>
            <h2>Deterministic first</h2>
            <ul className="role-list">
              {PHASES.map((phase, index) => (
                <li key={phase}>
                  <StatusBadge tone="neutral">{index + 1}</StatusBadge>
                  <span>{phase}</span>
                </li>
              ))}
            </ul>
            <p className="muted-copy">
              The deterministic cues always run. Semantic context is opt-in and only appears when a completed profile is
              attached to the run.
            </p>
          </Panel>

          {latestRun.id ? (
            <Panel className="pad">
              <div className="eyebrow">LATEST RUN</div>
              <h2>Run #{latestRun.id}</h2>
              <div className="stack tight" style={{ marginTop: 10 }}>
                <div className="detail-row">
                  <span>State</span>
                  <strong>{titleCase(String(latestRun.status ?? "unknown"))}</strong>
                </div>
                <div className="detail-row">
                  <span>Entries</span>
                  <strong>{formatNumber(latestRun.population_count ?? 0)}</strong>
                </div>
                <div className="detail-row">
                  <span>Started</span>
                  <strong>{formatDateTime(latestRun.started_at ?? null)}</strong>
                </div>
              </div>
              {latestRun.limitation_note && <Message kind="warning">{latestRun.limitation_note}</Message>}
              <TechnicalDetails value={latestRun.configuration ?? {}} label="Run configuration" />
              <div className="toolbar" style={{ marginTop: 12 }}>
                <Button variant="quiet" size="sm" onClick={() => navigate("risk", { run: latestRun.id })}>
                  Open review queue →
                </Button>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
