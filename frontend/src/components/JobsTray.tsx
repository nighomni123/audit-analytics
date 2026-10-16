import { useEffect, useRef, useState } from "react";

import { get } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { JobRecord } from "../lib/types";
import { toast } from "./overlay";
import { Button, ProgressBar, StatusBadge, formatRelativeTime } from "./ui";

const ACTIVE = new Set(["queued", "running"]);
const POLL_MS = 5000;

/**
 * Topbar tray for the in-memory background job registry (GET /api/jobs).
 * Raises one toast whenever a job finishes while the app is open.
 */
export default function JobsTray({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const seen = useRef<Map<string, string> | null>(null);
  const mountedAt = useRef(Date.now() / 1000);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      if (document.hidden) return;
      try {
        const payload = await get<{ rows: JobRecord[] }>("/jobs");
        if (cancelled) return;
        const rows = payload.rows.slice(0, 20);
        if (seen.current) {
          for (const job of rows) {
            const previous = seen.current.get(job.job_id);
            // A quick job can start and finish between polls: anything created
            // after this tray mounted still deserves its completion toast.
            const wasActive = previous ? ACTIVE.has(previous) : job.created_at > mountedAt.current;
            if (previous === job.status || !wasActive) continue;
            if (job.status === "complete") {
              toast("ok", job.kind === "import" ? `Import completed — ${(job.accepted_rows ?? 0).toLocaleString("en-IN")} entries stored.` : "Analysis completed — review the updated risk cues.");
            } else if (job.status === "failed") {
              toast("error", `${job.kind === "import" ? "Import" : "Analysis"} failed: ${job.error ?? "unknown error"}`);
            }
          }
        }
        seen.current = new Map(rows.map((job) => [job.job_id, job.status]));
        setJobs(rows);
        setLoaded(true);
      } catch {
        if (!cancelled) setLoaded(true);
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const running = jobs.filter((job) => ACTIVE.has(job.status));
  const dot = running.length ? "is-running" : jobs[0] ? `is-${jobs[0].status}` : "";
  return (
    <>
      <button className="jobs-trigger" onClick={onToggle} aria-haspopup="dialog" aria-expanded={open}>
        <span className={`jobs-dot ${dot}`.trim()} aria-hidden="true" />
        <span>Jobs</span>
        {running.length > 0 && <span className="jobs-badge">{running.length}</span>}
      </button>
      {open && (
        <div className="jobs-tray" role="dialog" aria-label="Background jobs">
          <div className="popover-heading">
            <div>
              <div className="eyebrow">BACKGROUND JOBS</div>
              <h2>{running.length ? `${running.length} running` : "Recent activity"}</h2>
            </div>
            <button className="icon-button" aria-label="Close jobs tray" onClick={onToggle}>×</button>
          </div>
          <div className="jobs-list">
            {!loaded && <div className="jobs-empty">Loading…</div>}
            {loaded && !jobs.length && <div className="jobs-empty">No imports or analyses yet this session. Start one and progress appears here, even while you work on another screen.</div>}
            {jobs.map((job) => <JobRow key={job.job_id} job={job} onDone={onToggle} />)}
          </div>
        </div>
      )}
    </>
  );
}

function JobRow({ job, onDone }: { job: JobRecord; onDone: () => void }) {
  const label = job.kind === "import" ? "Ledger import" : "Risk analysis";
  const tone = job.status === "complete" ? "success" : job.status === "failed" ? "danger" : job.status === "running" ? "indigo" : "neutral";
  const processed = (job.accepted_rows ?? 0) + (job.rejected_rows ?? 0);
  return (
    <div className="job-row">
      <div className="job-head">
        <strong>{label}</strong>
        <StatusBadge tone={tone} dot={job.status === "running"}>{job.status}</StatusBadge>
        <time>{formatRelativeTime(job.created_at)}</time>
      </div>
      {job.kind === "import" && job.status !== "failed" && (job.total_rows ?? 0) > 0 && (
        <ProgressBar
          value={job.total_rows ? (processed / job.total_rows) * 100 : 0}
          label={`${processed.toLocaleString("en-IN")} of ${(job.total_rows ?? 0).toLocaleString("en-IN")} rows`}
        />
      )}
      {job.kind === "import" && job.status === "complete" && (
        <span className="job-meta">{(job.accepted_rows ?? 0).toLocaleString("en-IN")} accepted · {(job.rejected_rows ?? 0).toLocaleString("en-IN")} rejected</span>
      )}
      {job.kind === "analysis" && job.status === "complete" && <span className="job-meta">{job.run_id ? `Run #${job.run_id} recorded` : "Run recorded"}</span>}
      {job.error && <span className="job-error">{job.error}</span>}
      {job.status === "complete" && (
        <div className="job-actions">
          {job.kind === "import" && <Button size="sm" variant="quiet" onClick={() => { navigate("population"); onDone(); }}>Open population</Button>}
          {job.kind === "analysis" && <Button size="sm" variant="quiet" onClick={() => { navigate("risk"); onDone(); }}>Open risk cues</Button>}
        </div>
      )}
    </div>
  );
}
