import { useEffect, useMemo, useState, type FormEvent } from "react";

import { DataTable } from "../components/data";
import { toast } from "../components/overlay";
import {
  Button,
  Checkbox,
  Disclosure,
  Field,
  Message,
  PageHeader,
  Panel,
  Select,
  StatusBadge,
  TextInput,
  formatDateTime,
  titleCase,
} from "../components/ui";
import { del, get, post, put } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { StatusSummary, User } from "../lib/types";

interface SemanticProviderResponse {
  configured: boolean;
  provider: string;
  enabled: boolean;
  base_url: string;
  model: string;
  referer: string;
  title: string;
  has_api_key: boolean;
  api_key_hint: string;
  key_source: string;
  acknowledged_by?: string | null;
  acknowledged_at?: number | null;
}

interface ProviderTestResult {
  ok: boolean;
  dimensions: number;
  latency_ms: number;
  model: string;
}

interface MappingProfile {
  name: string;
  created_at: number;
  created_by: string;
}

const MANAGER_ROLES = ["manager", "partner"];

export default function Methodology({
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
  const managers = useMemo(() => users.filter((user) => MANAGER_ROLES.includes(user.role)), [users]);

  const [actor, setActor] = useState("");
  const [overall, setOverall] = useState("");
  const [performance, setPerformance] = useState("");
  const [periodDays, setPeriodDays] = useState("3");
  const [roundAmount, setRoundAmount] = useState("1000");
  const [robustZ, setRobustZ] = useState("3.5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fiscalDates, setFiscalDates] = useState<string[]>([]);
  const [fiscalDraft, setFiscalDraft] = useState("");
  const [savingCalendar, setSavingCalendar] = useState(false);

  const [profiles, setProfiles] = useState<MappingProfile[]>([]);
  const [deletingProfile, setDeletingProfile] = useState("");

  const [provider, setProvider] = useState<SemanticProviderResponse | null>(null);
  const [baseUrl, setBaseUrl] = useState("https://openrouter.ai/api/v1");
  const [apiKey, setApiKey] = useState("");
  const [providerModel, setProviderModel] = useState("");
  const [referer, setReferer] = useState("");
  const [title, setTitle] = useState("");
  const [remoteEnabled, setRemoteEnabled] = useState(false);
  const [acknowledge, setAcknowledge] = useState(false);
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerError, setProviderError] = useState("");
  const [providerSuccess, setProviderSuccess] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [testError, setTestError] = useState("");

  useEffect(() => {
    setActor((current) => current || managers[0]?.username || "");
  }, [managers]);
  useEffect(() => {
    const policy = status.settings.analysis_policy ?? {};
    const materiality = status.settings.materiality ?? {};
    setOverall(materiality.overall?.toString() ?? "");
    setPerformance(materiality.performance?.toString() ?? "");
    setPeriodDays((policy.period_end_days ?? 3).toString());
    setRoundAmount((policy.round_amount_threshold ?? 1000).toString());
    setRobustZ((policy.outlier_robust_z ?? 3.5).toString());
  }, [revision, status.settings]);
  useEffect(() => {
    get<{ fiscal_calendar?: string[] }>("/config")
      .then((config) => setFiscalDates(config.fiscal_calendar ?? []))
      .catch(() => setFiscalDates([]));
  }, [revision]);
  useEffect(() => {
    get<MappingProfile[]>("/mappings")
      .then((rows) => setProfiles(rows))
      .catch(() => setProfiles([]));
  }, [revision]);
  useEffect(() => {
    get<SemanticProviderResponse>("/semantic-provider")
      .then((result) => {
        setProvider(result);
        setBaseUrl(result.base_url || "https://openrouter.ai/api/v1");
        setProviderModel(result.model ?? "");
        setReferer(result.referer ?? "");
        setTitle(result.title ?? "");
        setRemoteEnabled(result.enabled);
        setApiKey("");
      })
      .catch(() => setProvider(null));
  }, [revision]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await put("/config", {
        actor,
        materiality: overall === "" ? null : Number(overall),
        performance_materiality: performance === "" ? null : Number(performance),
        period_end_days: Number(periodDays),
        round_amount_threshold: roundAmount === "" ? null : Number(roundAmount),
        outlier_robust_z: robustZ === "" ? null : Number(robustZ),
      });
      await refresh();
      toast("ok", "Engagement parameters saved. The next analysis run captures this methodology.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The audit setup could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function replaceFiscalCalendar(dates: string[]) {
    setSavingCalendar(true);
    setError("");
    try {
      const saved = await post<{ dates: string[] }>("/fiscal-calendar", { actor, dates });
      setFiscalDates(saved.dates);
      toast("ok", "Fiscal calendar saved; the fiscal-period-end cue uses these dates.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The fiscal calendar could not be saved.");
    } finally {
      setSavingCalendar(false);
    }
  }

  async function removeProfile(name: string) {
    if (!window.confirm(`Delete the mapping profile "${name}"? Existing imports keep the mapping they were imported with.`))
      return;
    setDeletingProfile(name);
    setError("");
    try {
      await del(`/mappings/${encodeURIComponent(name)}?actor=${encodeURIComponent(actor)}`);
      toast("ok", `Mapping profile "${name}" deleted.`);
      setProfiles(await get<MappingProfile[]>("/mappings"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The mapping profile could not be deleted.");
    } finally {
      setDeletingProfile("");
    }
  }

  async function saveProvider(event: FormEvent) {
    event.preventDefault();
    setProviderBusy(true);
    setProviderError("");
    setProviderSuccess("");
    try {
      const saved = await put<SemanticProviderResponse>("/semantic-provider", {
        actor,
        enabled: remoteEnabled,
        base_url: baseUrl,
        api_key: apiKey,
        model: providerModel,
        referer,
        title,
        acknowledge_external_transfer: acknowledge,
      });
      setProvider(saved);
      setApiKey("");
      setAcknowledge(false);
      setTestResult(null);
      setTestError("");
      setProviderSuccess(
        saved.enabled
          ? "External embedding provider enabled. Semantic runs will send ledger text to this endpoint."
          : "Provider settings saved. Semantic analysis stays on the local embedder.",
      );
    } catch (cause) {
      setProviderError(cause instanceof Error ? cause.message : "The provider settings could not be saved.");
    } finally {
      setProviderBusy(false);
    }
  }

  async function testProvider() {
    setTesting(true);
    setTestResult(null);
    setTestError("");
    try {
      const result = await post<ProviderTestResult>("/semantic-provider/test", {
        actor,
        base_url: baseUrl,
        api_key: apiKey,
        model: providerModel,
        referer,
        title,
      });
      setTestResult(result);
    } catch (cause) {
      setTestError(cause instanceof Error ? cause.message : "The provider could not be reached.");
    } finally {
      setTesting(false);
    }
  }

  const planningRecorded = Boolean(overall || performance);
  const providerEnabled = Boolean(provider?.enabled);
  const canManage = MANAGER_ROLES.includes(users.find((user) => user.username === actor)?.role ?? "");

  return (
    <>
      <PageHeader
        eyebrow="STEP 03 · AUDIT CONTEXT"
        title="Audit setup"
        description="Record the planning context that helps the team decide where to focus. Thresholds are disclosed planning context: they label and sample the population, and they do not silently change analytical risk scores."
        action={
          <StatusBadge tone={status.population_acknowledged ? "success" : "warning"} dot>
            {status.population_acknowledged ? "Ready for analysis" : "Population acknowledgement required"}
          </StatusBadge>
        }
      />

      {error && <Message kind="error">{error}</Message>}
      {success && <Message kind="success">{success}</Message>}

      <div className="split-layout">
        <div className="split-main">
          <form onSubmit={save}>
            <Panel className="pad">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">PLANNING CONTEXT</div>
                  <h2>Materiality and review thresholds</h2>
                </div>
                <span className="step-chip">03</span>
              </div>
              <div className="form-grid">
                <Field label="Overall materiality" hint="Planning threshold for the engagement.">
                  <TextInput type="number" min="0" step="0.01" value={overall} onChange={(event) => setOverall(event.target.value)} placeholder="e.g. 500000" />
                </Field>
                <Field label="Performance materiality" hint="Must not exceed the overall planning amount.">
                  <TextInput type="number" min="0" step="0.01" value={performance} onChange={(event) => setPerformance(event.target.value)} placeholder="e.g. 350000" />
                </Field>
                <Field label="Period-end window (days)" hint="Highlights postings near the engagement period end.">
                  <TextInput type="number" min="0" max="366" value={periodDays} onChange={(event) => setPeriodDays(event.target.value)} />
                </Field>
                <Field label="Large amount threshold" hint="Used by the round-amount review signal.">
                  <TextInput type="number" min="0" step="0.01" value={roundAmount} onChange={(event) => setRoundAmount(event.target.value)} />
                </Field>
              </div>
              <Disclosure summary="Advanced methodology">
                <div className="form-grid">
                  <Field label="Peer outlier robust z" hint="Technical threshold for account-peer context.">
                    <TextInput type="number" min="0.1" step="0.1" value={robustZ} onChange={(event) => setRobustZ(event.target.value)} />
                  </Field>
                  <Field label="Configuration owner" hint="Recorded with the saved methodology.">
                    <Select value={actor} onChange={(event) => setActor(event.target.value)}>
                      <option value="">Choose manager</option>
                      {managers.map((user) => (
                        <option key={user.username} value={user.username}>
                          {user.username} · {titleCase(user.role)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </Disclosure>
              <div className="helper-strip">
                <span>i</span>
                <p>
                  <strong>Materiality is context, not a conclusion.</strong> The workpaper records the thresholds used so
                  reviewers can understand the sampling and review decisions.
                </p>
              </div>
              <div className="toolbar">
                <Button type="submit" variant="primary" size="lg" disabled={busy || !actor}>
                  {busy ? "Saving audit setup…" : "Save audit setup"}
                </Button>
                <Button type="button" variant="quiet" onClick={() => navigate("analysis")}>
                  Continue to analysis →
                </Button>
              </div>
            </Panel>
          </form>

          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">FISCAL CALENDAR</div>
                <h2>Firm period-end dates</h2>
                <p className="section-description">
                  The fiscal-period-end cue flags postings inside the period-end window around these dates. Without a calendar
                  the cue stays quiet — a missing flag is not evidence of correctness.
                </p>
              </div>
              <span className="muted-label">{fiscalDates.length ? `${fiscalDates.length} date${fiscalDates.length === 1 ? "" : "s"}` : "Not set"}</span>
            </div>
            <div className="toolbar">
              <Field label="Add a period end">
                <TextInput type="date" value={fiscalDraft} onChange={(event) => setFiscalDraft(event.target.value)} />
              </Field>
              <div className="toolbar-right">
                <Button
                  disabled={!fiscalDraft || !actor || savingCalendar || fiscalDates.includes(fiscalDraft)}
                  onClick={() => {
                    void replaceFiscalCalendar([...fiscalDates, fiscalDraft]);
                    setFiscalDraft("");
                  }}
                >
                  Add date
                </Button>
              </div>
            </div>
            <DataTable
              columns={[
                { key: "date", header: "Period end", render: (row: { date: string }) => row.date },
                {
                  key: "remove",
                  header: "",
                  align: "right",
                  render: (row: { date: string }) => (
                    <Button
                      size="sm"
                      variant="quiet"
                      disabled={savingCalendar}
                      onClick={() => void replaceFiscalCalendar(fiscalDates.filter((value) => value !== row.date))}
                    >
                      Remove
                    </Button>
                  ),
                },
              ]}
              rows={fiscalDates.map((date) => ({ date }))}
              rowKey={(row) => row.date}
              empty={{ title: "No fiscal dates recorded", description: "Add the firm's period-end dates (for example 31 March) to arm the fiscal-period-end cue." }}
            />
          </Panel>

          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">IMPORT MAPPING PROFILES</div>
                <h2>Saved column mappings</h2>
                <p className="section-description">
                  Profiles are saved from a reviewed preview on the Population screen, then reused for later client files.
                  Imports already stored keep the mapping they were imported with.
                </p>
              </div>
              <span className="muted-label">{profiles.length} saved</span>
            </div>
            <DataTable
              columns={[
                { key: "name", header: "Profile", render: (row: MappingProfile) => <strong>{row.name}</strong> },
                { key: "created_by", header: "Saved by", render: (row) => row.created_by },
                { key: "created_at", header: "Saved", render: (row) => formatDateTime(row.created_at) },
                {
                  key: "actions",
                  header: "",
                  align: "right",
                  render: (row) => (
                    <Button
                      size="sm"
                      variant="quiet"
                      disabled={deletingProfile === row.name || !canManage}
                      onClick={() => void removeProfile(row.name)}
                    >
                      {deletingProfile === row.name ? "Deleting…" : "Delete"}
                    </Button>
                  ),
                },
              ]}
              rows={profiles}
              rowKey={(row) => row.name}
              empty={{ title: "No mapping profiles", description: "Save a mapping when you preview a ledger on the Population screen." }}
            />
          </Panel>

          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">OPTIONAL EXTERNAL EMBEDDINGS</div>
                <h2>External embedding provider</h2>
                <p className="section-description">
                  By default embeddings run on this machine. Point this at any OpenAI-compatible <code>/embeddings</code>{" "}
                  endpoint — OpenRouter, OpenAI, or a local vLLM server — only when you need a different model. This screen
                  keeps the local embedder unless you explicitly enable remote transfer.
                </p>
              </div>
              <StatusBadge tone={providerEnabled ? "warning" : "success"} dot>
                {providerEnabled ? "Remote transfer enabled" : "Local embedder only"}
              </StatusBadge>
            </div>
            {providerError && <Message kind="error">{providerError}</Message>}
            {providerSuccess && <Message kind="success">{providerSuccess}</Message>}
            <form onSubmit={saveProvider}>
              <div className="form-grid">
                <Field label="Base URL" hint="Must include the API path, e.g. https://openrouter.ai/api/v1">
                  <TextInput value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://openrouter.ai/api/v1" disabled={!actor} />
                </Field>
                <Field label="Model" hint="The exact embedding model id your key can reach.">
                  <TextInput value={providerModel} onChange={(event) => setProviderModel(event.target.value)} placeholder="liquid/lfm-2.5-embedding-350m:free" disabled={!actor} />
                </Field>
                <Field
                  label="API key"
                  hint={
                    provider?.has_api_key
                      ? `Stored in the engagement .env (${provider.api_key_hint}). Leave blank to keep it.`
                      : "Saved to a .env file next to the engagement database, never into the database itself and never returned to the browser."
                  }
                >
                  <TextInput
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder={provider?.has_api_key ? "••••••••" : "sk-…"}
                    disabled={!actor}
                  />
                </Field>
                <Field label="HTTP-Referer" hint="Optional. OpenRouter uses this for public app rankings.">
                  <TextInput value={referer} onChange={(event) => setReferer(event.target.value)} placeholder="https://your-firm.example" disabled={!actor} />
                </Field>
                <Field label="X-OpenRouter-Title" hint="Optional. Application name shown in OpenRouter.">
                  <TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Audit Analytics" disabled={!actor} />
                </Field>
              </div>
              <div className="semantic-boundary">
                <Checkbox
                  label="Send ledger text to this external provider"
                  checked={remoteEnabled}
                  onChange={(event) => setRemoteEnabled(event.target.checked)}
                  disabled={!actor}
                />
                <span>
                  When enabled, the transaction text needed for similarity is transmitted to the endpoint above and stored
                  there under your provider account.
                </span>
              </div>
              {remoteEnabled && (
                <div className="semantic-unavailable">
                  <strong>This moves engagement data off this machine.</strong>
                  <span>
                    Confirm the engagement owner and your firm's confidentiality policy permit it. Remote providers publish no
                    model digest, so a silent upstream model change cannot be detected the way a local model digest can.
                  </span>
                  <Checkbox
                    label="I confirm ledger text may leave this host"
                    checked={acknowledge}
                    onChange={(event) => setAcknowledge(event.target.checked)}
                    disabled={!actor}
                  />
                </div>
              )}
              <div className="provider-actions">
                <Button type="submit" variant="primary" disabled={providerBusy || !actor}>
                  {providerBusy ? "Saving…" : "Save provider settings"}
                </Button>
                <Button type="button" variant="quiet" onClick={testProvider} disabled={testing || providerBusy || !actor}>
                  {testing ? "Testing…" : "Test connection"}
                </Button>
              </div>
            </form>
            {testResult && (
              <Message kind="success">
                Connected to {testResult.model} · {testResult.dimensions} dimensions · {testResult.latency_ms} ms
              </Message>
            )}
            {testError && <Message kind="error">Connection failed: {testError}</Message>}
          </Panel>
        </div>

        <div className="split-side">
          <Panel className="pad">
            <div className="eyebrow">BEFORE ANALYSIS</div>
            <h2>Quick check</h2>
            <ul className="role-list">
              <li>
                <StatusBadge tone={status.population_acknowledged ? "success" : "neutral"} dot>
                  {status.population_acknowledged ? "Done" : "Open"}
                </StatusBadge>
                <span>Population acknowledged</span>
              </li>
              <li>
                <StatusBadge tone={planningRecorded ? "success" : "neutral"} dot>
                  {planningRecorded ? "Done" : "Open"}
                </StatusBadge>
                <span>Planning context recorded</span>
              </li>
              <li>
                <StatusBadge tone={fiscalDates.length ? "success" : "neutral"} dot>
                  {fiscalDates.length ? `${fiscalDates.length} date${fiscalDates.length === 1 ? "" : "s"}` : "Optional"}
                </StatusBadge>
                <span>Fiscal calendar for the period-end cue</span>
              </li>
              <li>
                <StatusBadge tone={profiles.length ? "success" : "neutral"} dot>
                  {profiles.length ? `${profiles.length} saved` : "Optional"}
                </StatusBadge>
                <span>Mapping profiles reused across files</span>
              </li>
              <li>
                <StatusBadge tone={providerEnabled ? "warning" : "neutral"} dot>
                  {providerEnabled ? "Remote" : "Local"}
                </StatusBadge>
                <span>Embedding location</span>
              </li>
            </ul>
            <div className="toolbar" style={{ marginTop: 12 }}>
              <Button variant="quiet" size="sm" onClick={() => navigate(status.population_acknowledged ? "analysis" : "population")}>
                {status.population_acknowledged ? "Open analysis" : "Return to population"} →
              </Button>
            </div>
          </Panel>

          <Panel className="pad">
            <div className="eyebrow">BOUNDARY</div>
            <h2>What thresholds do not do</h2>
            <p className="muted-copy">
              Thresholds and semantic context rank items for human review. They never mark an entry as an error, and a cue that
              stays quiet is not a conclusion that the population is correct.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
