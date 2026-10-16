import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";

import { DataTable, type Column } from "../components/data";
import { Drawer, toast } from "../components/overlay";
import {
  Button,
  Checkbox,
  Disclosure,
  Field,
  Message,
  Metric,
  PageHeader,
  Panel,
  Select,
  StatusBadge,
  TextArea,
  TextInput,
  formatDateTime,
  formatMoney,
  formatNumber,
  titleCase,
} from "../components/ui";
import { ApiError, get, post, upload } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { ImportRow, PreviewResult, RejectedRowsResult, StatusSummary, User } from "../lib/types";
import { humanizeReason } from "../lib/workflow";

const REQUIRED_FIELDS = [
  ["entry_id", "Entry ID"],
  ["posting_date", "Posting date"],
  ["account_code", "Account code"],
  ["amount", "Amount / debit / credit"],
  ["description", "Narration"],
] as const;

const ADDITIONAL_FIELDS = [
  ["document_date", "Document date"],
  ["debit", "Debit"],
  ["credit", "Credit"],
  ["preparer", "Preparer"],
  ["reference", "Reference"],
  ["vendor", "Vendor"],
  ["entity", "Entity"],
  ["is_manual", "Manual / system flag"],
] as const;

const IMPORTABLE_ROLES = ["preparer", "reviewer", "manager", "partner"];
const REVIEW_ROLES = ["reviewer", "manager", "partner", "quality_reviewer"];
const MANAGER_ROLES = ["manager", "partner"];

interface MappingProfile {
  name: string;
  created_at: number;
  created_by: string;
}

export default function Population({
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
  const importers = useMemo(() => users.filter((user) => IMPORTABLE_ROLES.includes(user.role)), [users]);
  const reviewers = useMemo(() => users.filter((user) => REVIEW_ROLES.includes(user.role)), [users]);
  const managers = useMemo(() => users.filter((user) => MANAGER_ROLES.includes(user.role)), [users]);

  const [actor, setActor] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [profiles, setProfiles] = useState<MappingProfile[]>([]);
  const [profileName, setProfileName] = useState("");
  const [savingProfile, setSavingProfile] = useState("");
  const [expectedRows, setExpectedRows] = useState("");
  const [expectedDebits, setExpectedDebits] = useState("");
  const [expectedCredits, setExpectedCredits] = useState("");
  const [reimport, setReimport] = useState(false);
  const [duplicate, setDuplicate] = useState<{ id: number; message: string } | null>(null);
  const [note, setNote] = useState("");
  const [override, setOverride] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rejectedView, setRejectedView] = useState<{ importId: number; data: RejectedRowsResult } | null>(null);
  const [rejectedBusy, setRejectedBusy] = useState(false);
  const [importProgress, setImportProgress] = useState("");

  useEffect(() => {
    setActor((current) => current || importers[0]?.username || "");
  }, [importers]);
  useEffect(() => {
    setReviewer((current) => current || reviewers[0]?.username || "");
  }, [reviewers]);
  useEffect(() => {
    get<MappingProfile[]>("/mappings")
      .then((rows) => setProfiles(rows))
      .catch(() => setProfiles([]));
  }, [revision]);

  const glImports = useMemo(() => status.imports.filter((item) => item.kind === "gl"), [status.imports]);
  const latestImport = glImports[glImports.length - 1];
  const reconciliation = latestImport?.reconciliation ?? null;
  const awaitingAcknowledgement = glImports.some((item) => item.acknowledged_at === null);
  const actorRole = users.find((user) => user.username === actor)?.role;
  const canSaveProfile = actorRole === "manager" || actorRole === "partner";

  function chooseFile(next: File | null) {
    setFile(next);
    setPreview(null);
    setDuplicate(null);
    setReimport(false);
    setError("");
    setSuccess("");
  }

  function dropFile(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) chooseFile(dropped);
  }

  async function runPreview(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy("preview");
    setError("");
    setSuccess("");
    const form = new FormData();
    form.append("file", file);
    try {
      const result = await upload<PreviewResult>("/imports/preview", form);
      setPreview(result);
      setProfileName("");
      setMapping(
        Object.fromEntries(
          Object.entries(result.mapping).filter((entry): entry is [string, string] => Boolean(entry[1])),
        ),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The source could not be read.");
    } finally {
      setBusy("");
    }
  }

  async function saveProfile() {
    if (!savingProfile.trim() || !Object.keys(mapping).length) return;
    setBusy("profile");
    setError("");
    try {
      await post("/mappings", { actor, name: savingProfile.trim(), mapping });
      toast("ok", `Mapping profile "${savingProfile.trim()}" saved for this engagement.`);
      setSavingProfile("");
      const rows = await get<MappingProfile[]>("/mappings");
      setProfiles(rows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The mapping profile could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function runImport() {
    if (!file) return;
    setBusy("import");
    setError("");
    setSuccess("");
    setImportProgress("");
    const form = new FormData();
    form.append("file", file);
    form.append("actor", actor);
    form.append("reimport", String(reimport));
    if (expectedRows) form.append("expected_rows", expectedRows);
    if (expectedDebits) form.append("expected_debits", expectedDebits);
    if (expectedCredits) form.append("expected_credits", expectedCredits);
    if (profileName) form.append("mapping_name", profileName);
    else if (Object.keys(mapping).length) form.append("mapping", JSON.stringify(mapping));
    try {
      const job = await upload<{ job_id: string }>("/import-jobs", form);
      for (;;) {
        const state = await get<{
          status: string;
          accepted_rows?: number;
          rejected_rows?: number;
          total_rows?: number;
          import_id?: number;
          error?: string;
        }>(`/import-jobs/${job.job_id}`);
        if ((state.total_rows ?? 0) > 0) {
          setImportProgress(
            `${formatNumber(state.accepted_rows ?? 0)}/${formatNumber(state.total_rows ?? 0)} rows · ${formatNumber(state.rejected_rows ?? 0)} rejected`,
          );
        }
        if (state.status === "complete") {
          toast(
            "ok",
            `Import ${state.import_id} stored ${formatNumber(state.accepted_rows ?? 0)} accepted and ${formatNumber(state.rejected_rows ?? 0)} rejected rows.`,
          );
          setFile(null);
          setPreview(null);
          setMapping({});
          setProfileName("");
          setDuplicate(null);
          setReimport(false);
          await refresh();
          break;
        }
        if (state.status === "failed") throw new Error(state.error ?? "The ledger could not be imported.");
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "duplicate_import") {
        const existing = (cause.details as { existing_import_id?: number } | undefined)?.existing_import_id;
        setDuplicate({ id: existing ?? 0, message: cause.message });
      } else {
        setError(cause instanceof Error ? cause.message : "The ledger could not be imported.");
      }
    } finally {
      setBusy("");
      setImportProgress("");
    }
  }

  async function acknowledge() {
    setBusy("acknowledge");
    setError("");
    setSuccess("");
    try {
      await post("/imports/acknowledge", { reviewer, note, override_reconciliation: override });
      setNote("");
      setOverride(false);
      await refresh();
      toast("ok", "Population reconciliation recorded; analysis is unlocked.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The population acknowledgement could not be recorded.");
    } finally {
      setBusy("");
    }
  }

  async function openRejected(importId: number) {
    if (rejectedView?.importId === importId) {
      setRejectedView(null);
      return;
    }
    setRejectedBusy(true);
    try {
      const data = await get<RejectedRowsResult>(`/imports/${importId}/rejected`);
      setRejectedView({ importId, data });
    } catch {
      setRejectedView(null);
    } finally {
      setRejectedBusy(false);
    }
  }

  function setMapped(field: string, value: string) {
    setMapping((current) => {
      const next = { ...current };
      if (value) next[field] = value;
      else delete next[field];
      return next;
    });
  }

  const historyColumns: Array<Column<ImportRow>> = [
    {
      key: "version",
      header: "Version",
      render: (row) => (
        <span className="cell-stack">
          <strong>#{row.id}</strong>
          {row.supersedes_import_id ? <small>supersedes #{row.supersedes_import_id}</small> : null}
        </span>
      ),
    },
    { key: "source", header: "Source file", render: (row) => row.original_name },
    { key: "accepted", header: "Accepted", align: "right", render: (row) => formatNumber(row.accepted_rows) },
    {
      key: "rejected",
      header: "Rejected",
      align: "right",
      render: (row) =>
        row.rejected_rows > 0 ? (
          <button className="inline-link" onClick={() => void openRejected(row.id)} disabled={rejectedBusy}>
            {formatNumber(row.rejected_rows)} · reasons
          </button>
        ) : (
          "0"
        ),
    },
    {
      key: "state",
      header: "State",
      render: (row) => (
        <StatusBadge tone={row.acknowledged_at ? "success" : "warning"} dot>
          {row.acknowledged_at ? "Acknowledged" : "Pending"}
        </StatusBadge>
      ),
    },
    {
      key: "imported",
      header: "Imported",
      render: (row) => formatDateTime(row.imported_at ?? null),
    },
    {
      key: "hash",
      header: "Source hash",
      mono: true,
      render: (row) => <code>{row.sha256.slice(0, 12)}…</code>,
    },
  ];

  const headerTone = status.population_acknowledged ? "success" : awaitingAcknowledgement ? "warning" : "neutral";
  const headerLabel = status.population_acknowledged
    ? "Population acknowledged"
    : awaitingAcknowledgement
      ? "Acknowledgement required"
      : "Awaiting ledger";

  return (
    <>
      <PageHeader
        eyebrow="STEP 02 · CLIENT LEDGER"
        title="Population"
        description="Add the complete ledger, confirm how its columns map to canonical fields, and reconcile the accepted population to the client control totals. The upload is copied into local evidence storage under its SHA-256 hash."
        action={
          <StatusBadge tone={headerTone} dot>
            {headerLabel}
          </StatusBadge>
        }
      />

      {error && <Message kind="error">{error}</Message>}
      {success && <Message kind="success">{success}</Message>}

      <div className="metric-strip cols-4">
        <Metric label="Entries in population" value={formatNumber(status.entries)} detail="Accepted postings available to analysis" />
        <Metric
          label="Source rows accepted"
          value={latestImport ? formatNumber(latestImport.accepted_rows) : "—"}
          detail={latestImport ? `Version #${latestImport.id}` : "No ledger stored yet"}
        />
        <Metric
          label="Rows rejected"
          value={latestImport ? formatNumber(latestImport.rejected_rows) : "—"}
          detail="Kept with their rejection reasons"
          tone={latestImport && latestImport.rejected_rows > 0 ? "amber" : "neutral"}
        />
        <Metric label="GL versions" value={formatNumber(glImports.length)} detail="Every import remains preserved as evidence" />
      </div>

      <div className="split-layout">
        <div className="split-main">
          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">EVIDENCE INGESTION</div>
                <h2>Add client ledger</h2>
                <p className="section-description">
                  Complete line-level population only. The preview reads column names; nothing is stored until you import.
                </p>
              </div>
              <span className="step-chip">01</span>
            </div>

            <label
              className={`dropzone ${file ? "has-file" : ""}`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={dropFile}
            >
              <input
                key={`${file?.name ?? "empty"}-${file?.size ?? 0}`}
                type="file"
                accept=".csv,.xlsx"
                aria-label="CSV or bounded XLSX source"
                onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
              />
              <span className="dropzone-icon" aria-hidden="true">
                ↑
              </span>
              {file ? (
                <>
                  <strong>{file.name}</strong>
                  <span>{(file.size / 1024).toFixed(1)} KB · ready to preview</span>
                  <small>Choose a different file</small>
                </>
              ) : (
                <>
                  <strong>Drop your GL export here</strong>
                  <span>or choose a CSV or XLSX file</span>
                  <small>Complete line-level population · nothing leaves this computer</small>
                </>
              )}
            </label>

            <div className="toolbar" style={{ marginTop: 14 }}>
              <Field label="Import user">
                <Select value={actor} onChange={(event) => setActor(event.target.value)} disabled={!importers.length}>
                  {importers.map((user) => (
                    <option key={user.username} value={user.username}>
                      {user.username} · {titleCase(user.role)}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="toolbar-right">
                <Button onClick={runPreview} disabled={!file || Boolean(busy)}>
                  {busy === "preview" ? "Reading source…" : "Preview source"}
                </Button>
              </div>
            </div>

            {preview && (
              <div className="preview-block">
                <div className="preview-status-grid">
                  <div>
                    <span className="check-mark">✓</span>
                    <strong>File readable</strong>
                    <small>{preview.file}</small>
                  </div>
                  <div>
                    <span className="check-mark">✓</span>
                    <strong>{formatNumber(preview.row_count ?? preview.sample_rows.length)} rows found</strong>
                    <small>Accepted rows are checked again on import</small>
                  </div>
                  <div>
                    <span className={preview.missing_required.length ? "warning-mark" : "check-mark"}>
                      {preview.missing_required.length ? "!" : "✓"}
                    </span>
                    <strong>
                      {preview.missing_required.length
                        ? `${preview.missing_required.length} required field${preview.missing_required.length === 1 ? "" : "s"} missing`
                        : "Required fields detected"}
                    </strong>
                    <small>
                      {preview.missing_required.length
                        ? preview.missing_required.map(titleCase).join(", ")
                        : "Confirm the mapping below before import"}
                    </small>
                  </div>
                </div>

                {preview.ambiguous_date_rows ? (
                  <Message kind="info">
                    {formatNumber(preview.ambiguous_date_rows)} rows use an ambiguous date format; the reader assumed{" "}
                    {preview.date_format_assumed ?? "day-first"}. Check the posting dates after import.
                  </Message>
                ) : null}

                {profileName ? (
                  <Message kind="info">
                    Importing with the saved mapping profile <strong>{profileName}</strong>. The previewed columns below are
                    not used unless you switch back.
                    <Button size="sm" variant="quiet" onClick={() => setProfileName("")}>
                      Use previewed columns
                    </Button>
                  </Message>
                ) : (
                  <Disclosure summary="Column mapping" defaultOpen>
                    <div className="form-grid three">
                      {REQUIRED_FIELDS.map(([field, label]) => (
                        <Field
                          key={field}
                          label={label}
                          error={preview.missing_required.includes(field) ? "Required" : undefined}
                        >
                          <Select value={mapping[field] ?? ""} onChange={(event) => setMapped(field, event.target.value)}>
                            <option value="">— not mapped —</option>
                            {preview.headers.map((header) => (
                              <option key={header} value={header}>
                                {header}
                              </option>
                            ))}
                          </Select>
                        </Field>
                      ))}
                    </div>
                    <Disclosure summary="Additional fields">
                      <div className="form-grid three">
                        {ADDITIONAL_FIELDS.map(([field, label]) => (
                          <Field key={field} label={label}>
                            <Select value={mapping[field] ?? ""} onChange={(event) => setMapped(field, event.target.value)}>
                              <option value="">— not mapped —</option>
                              {preview.headers.map((header) => (
                                <option key={header} value={header}>
                                  {header}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        ))}
                      </div>
                    </Disclosure>
                  </Disclosure>
                )}

                <div className="toolbar">
                  <Field label="Saved mapping profile" hint="Reuses a reviewed mapping across client files.">
                    <Select value={profileName} onChange={(event) => setProfileName(event.target.value)}>
                      <option value="">Use the columns previewed above</option>
                      {profiles.map((profile) => (
                        <option key={profile.name} value={profile.name}>
                          {profile.name} · saved by {profile.created_by}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {canSaveProfile && (
                    <div className="toolbar-right">
                      <TextInput
                        value={savingProfile}
                        onChange={(event) => setSavingProfile(event.target.value)}
                        placeholder="Save current mapping as…"
                        aria-label="Mapping profile name"
                      />
                      <Button
                        variant="quiet"
                        disabled={!savingProfile.trim() || !Object.keys(mapping).length || Boolean(busy)}
                        onClick={saveProfile}
                      >
                        {busy === "profile" ? "Saving…" : "Save profile"}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="control-total-form">
              <div className="section-heading compact">
                <div>
                  <div className="eyebrow">CLIENT CONTROL TOTALS</div>
                  <h3>Reconcile the accepted population</h3>
                </div>
                <span className="muted-label">Optional until supplied</span>
              </div>
              <div className="form-grid three">
                <Field label="Expected rows">
                  <TextInput type="number" min="0" value={expectedRows} onChange={(event) => setExpectedRows(event.target.value)} placeholder="e.g. 125430" />
                </Field>
                <Field label="Expected debits">
                  <TextInput type="number" step="0.01" value={expectedDebits} onChange={(event) => setExpectedDebits(event.target.value)} placeholder="e.g. 987654321.50" />
                </Field>
                <Field label="Expected credits">
                  <TextInput type="number" step="0.01" value={expectedCredits} onChange={(event) => setExpectedCredits(event.target.value)} placeholder="e.g. 987654321.50" />
                </Field>
              </div>
            </div>

            <div className="import-actions">
              {duplicate && (
                <div className="duplicate-confirm">
                  <Message kind="warning">
                    {duplicate.message}. This exact file already exists in this engagement{duplicate.id ? ` as import #${duplicate.id}` : ""}.
                  </Message>
                  <Button
                    size="sm"
                    onClick={() => {
                      setReimport(true);
                      setDuplicate(null);
                    }}
                  >
                    Import as new version
                  </Button>
                </div>
              )}
              <Button variant="primary" size="lg" onClick={runImport} disabled={!file || !actor || Boolean(busy) || Boolean(duplicate)}>
                {busy === "import" ? (importProgress ? `Importing ledger… ${importProgress}` : "Importing ledger…") : "Import ledger"}
              </Button>
              <span className="form-footnote">
                {reimport ? "Storing as a new version; earlier versions stay in the trail." : "Required fields must be confirmed before analysis."}
              </span>
            </div>
          </Panel>

          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">PRESERVED EVIDENCE</div>
                <h2>Import history</h2>
              </div>
              <span className="muted-label">Source hashes remain available in the audit trail</span>
            </div>
            <DataTable
              columns={historyColumns}
              rows={[...glImports].reverse()}
              rowKey={(row) => row.id}
              empty={{ title: "No GL versions have been stored", description: "Import a ledger to start the population." }}
              caption="GL import history"
              className="import-table"
            />
          </Panel>
        </div>

        <div className="split-side">
          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">POPULATION REVIEW</div>
                <h2>Control totals</h2>
              </div>
              {reconciliation && (
                <StatusBadge tone={reconciliation.matches ? "success" : "warning"} dot>
                  {reconciliation.matches ? "Reconciled" : "Difference"}
                </StatusBadge>
              )}
            </div>
            {latestImport ? (
              <>
                <div className="stack tight" style={{ marginTop: 14 }}>
                  <div className="detail-row">
                    <span>Accepted rows</span>
                    <strong>{formatNumber(latestImport.accepted_rows)}</strong>
                  </div>
                  <div className="detail-row">
                    <span>Expected rows</span>
                    <strong>{latestImport.expected_rows === null ? "—" : formatNumber(latestImport.expected_rows)}</strong>
                  </div>
                  <div className="detail-row">
                    <span>Control debits</span>
                    <strong>{formatMoney(reconciliation?.control_debits ?? 0)}</strong>
                  </div>
                  <div className="detail-row">
                    <span>Expected debits</span>
                    <strong>{latestImport.expected_debits === null ? "—" : formatMoney(latestImport.expected_debits)}</strong>
                  </div>
                  <div className="detail-row">
                    <span>Control credits</span>
                    <strong>{formatMoney(reconciliation?.control_credits ?? 0)}</strong>
                  </div>
                  <div className="detail-row">
                    <span>Expected credits</span>
                    <strong>{latestImport.expected_credits === null ? "—" : formatMoney(latestImport.expected_credits)}</strong>
                  </div>
                  <div className="detail-row">
                    <span>Source file</span>
                    <strong>{latestImport.original_name}</strong>
                  </div>
                </div>
                {reconciliation && !reconciliation.matches && (
                  <Message kind="warning">
                    Control totals do not match the accepted population. Record an override reason in the acknowledgement if you
                    accept the difference.
                  </Message>
                )}
                {latestImport.acknowledged_at ? (
                  <Message kind="success">
                    Acknowledged by {latestImport.acknowledged_by ?? "unknown"} on {formatDateTime(latestImport.acknowledged_at)}.
                    {latestImport.acknowledgement_note ? ` ${latestImport.acknowledgement_note}` : ""}
                  </Message>
                ) : (
                  <div className="stack" style={{ marginTop: 14 }}>
                    <Field label="Reviewer">
                      <Select value={reviewer} onChange={(event) => setReviewer(event.target.value)} disabled={!reviewers.length}>
                        {reviewers.map((user) => (
                          <option key={user.username} value={user.username}>
                            {user.username} · {titleCase(user.role)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Acknowledgement note" hint="Why the population is complete enough to analyse.">
                      <TextArea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
                    </Field>
                    <Checkbox
                      label="Override the control-total difference"
                      checked={override}
                      onChange={(event) => setOverride(event.target.checked)}
                    />
                    <Button variant="primary" onClick={acknowledge} disabled={!reviewer || Boolean(busy)}>
                      {busy === "acknowledge" ? "Recording…" : "Acknowledge population"}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="muted-copy">Import a ledger to see the reconciliation against client control totals.</p>
            )}
          </Panel>

          <Panel className="pad">
            <div className="section-heading">
              <div>
                <div className="eyebrow">NEXT</div>
                <h2>{status.population_acknowledged ? "Ready for analysis" : "What unlocks next"}</h2>
              </div>
            </div>
            <p className="muted-copy">
              {status.population_acknowledged
                ? "The population is acknowledged. Review thresholds live in Audit setup; analysis builds the risk queue from this population."
                : "Analysis stays locked until the population is acknowledged. Recording planning thresholds first keeps the methodology attached to the run that follows."}
            </p>
            <div className="toolbar" style={{ marginTop: 12 }}>
              <Button variant="quiet" onClick={() => navigate("methodology")}>
                Open Audit setup →
              </Button>
              <Button variant="primary" disabled={!status.population_acknowledged} onClick={() => navigate("analysis")}>
                Go to analysis →
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      <Drawer
        open={Boolean(rejectedView)}
        onClose={() => setRejectedView(null)}
        eyebrow={rejectedView ? `IMPORT #${rejectedView.importId}` : undefined}
        title={
          rejectedView
            ? `${formatNumber(rejectedView.data.total)} rejected row${rejectedView.data.total === 1 ? "" : "s"}`
            : "Rejected rows"
        }
        wide
      >
        {rejectedView && (
          <DataTable
            columns={[
              { key: "row", header: "Source row", render: (row: RejectedRowsResult["rows"][number]) => `#${row.source_row}` },
              { key: "reason", header: "Reason", render: (row) => humanizeReason(row.reason) },
              {
                key: "raw",
                header: "Raw values",
                mono: true,
                render: (row) =>
                  Object.entries(row.raw)
                    .slice(0, 6)
                    .map(([key, value]) => `${key}=${value}`)
                    .join(" · ") || "—",
              },
            ]}
            rows={rejectedView.data.rows}
            rowKey={(row) => row.source_row}
            empty={{ title: "No rejected rows recorded", description: "This import accepted every row it read." }}
          />
        )}
      </Drawer>
    </>
  );
}
