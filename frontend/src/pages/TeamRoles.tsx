import { useState, type FormEvent } from "react";

import { useActor } from "../components/ActorSwitcher";
import { toast } from "../components/overlay";
import { Button, Field, Message, PageHeader, Panel, Select, StatusBadge, TextInput, titleCase } from "../components/ui";
import { setActor } from "../lib/actor";
import { post } from "../lib/api";
import type { User } from "../lib/types";
import { initials } from "../lib/workflow";

const ROLE_NOTES: Record<User["role"], string> = {
  preparer: "Imports source data and keeps engagement records complete.",
  reviewer: "Preparer duties plus recording review dispositions on risk cues.",
  manager: "Runs configuration and analysis, locks the review set, and adds teammates.",
  partner: "Same authority as manager for this local engagement.",
  quality_reviewer: "Records independent second-review dispositions.",
  read_only: "Reads every screen; cannot change workbench records.",
};

const ROLE_ORDER: Array<User["role"]> = ["preparer", "reviewer", "manager", "partner", "quality_reviewer", "read_only"];

export default function TeamRoles({ users, refresh }: { users: User[]; refresh: () => Promise<void> | void }) {
  const storedActor = useActor();
  const actor = storedActor || users[0]?.username || "";
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<User["role"]>("preparer");
  const [busy, setBusy] = useState(false);
  const [pendingUser, setPendingUser] = useState<string | null>(null);

  const actorRole = users.find((user) => user.username === actor)?.role;
  const canAdd = actorRole === "manager" || actorRole === "partner";

  async function deactivate(target: string) {
    if (!window.confirm(`Deactivate ${target}? Their recorded work stays in the engagement.`)) return;
    setPendingUser(target);
    try {
      await post("/deactivate-user", { username: target, actor });
      toast("ok", `${target} is now inactive.`);
      await refresh();
    } catch (cause) {
      toast("error", cause instanceof Error ? cause.message : "The teammate could not be deactivated.");
    } finally {
      setPendingUser(null);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!username.trim()) return;
    setBusy(true);
    try {
      await post("/users", { username: username.trim(), role, actor });
      toast("ok", `${username.trim()} can now act as ${titleCase(role)}.`);
      setUsername("");
      await refresh();
    } catch (cause) {
      toast("error", cause instanceof Error ? cause.message : "The teammate could not be added.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Reference · Team"
        title="Team & roles"
        description="Who can act in this engagement and what each role may do. Names live in the engagement database; the acting name is remembered only in this browser."
      />

      <Panel className="people-panel">
        <div className="section-heading">
          <div>
            <div className="eyebrow">PEOPLE</div>
            <h2>Active teammates</h2>
          </div>
          <span className="muted-label">{users.length} active</span>
        </div>
        <ul className="actor-list">
          {users.map((user) => {
            const current = user.username === actor;
            return (
              <li key={user.username} className={current ? "is-current" : ""}>
                <span className="actor-avatar-lg" aria-hidden="true">{initials(user.username)}</span>
                <span className="actor-list-copy">
                  <strong>{user.username}</strong>
                  <small>{ROLE_NOTES[user.role] ?? "Custom role"}</small>
                </span>
                <StatusBadge tone={user.role === "manager" || user.role === "partner" ? "indigo" : "neutral"}>{titleCase(user.role)}</StatusBadge>
                {current ? (
                  <StatusBadge tone="success" dot>Acting</StatusBadge>
                ) : (
                  <Button size="sm" variant="quiet" onClick={() => { setActor(user.username); toast("ok", `You are now acting as ${user.username}.`); }}>
                    Use this name
                  </Button>
                )}
                {canAdd && !current && (
                  <Button size="sm" variant="quiet" disabled={pendingUser === user.username} onClick={() => deactivate(user.username)}>
                    {pendingUser === user.username ? "Deactivating…" : "Deactivate"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="muted-copy">
          Reviewer names are prefill suggestions: every disposition still records the name it was saved with, so acting as someone else changes nothing retroactively.
          {canAdd && " Deactivating hides a teammate from this list and from new work, while keeping their name on every record they already touched."}
        </p>
      </Panel>

      <div className="team-columns">
        <Panel>
          <div className="section-heading">
            <div>
              <div className="eyebrow">ADD TEAMMATE</div>
              <h2>New local user</h2>
            </div>
          </div>
          <form className="stacked-form" onSubmit={submit}>
            <Field label="Username" hint="Stored in this engagement's database only.">
              <TextInput value={username} onChange={(event) => setUsername(event.target.value)} placeholder="e.g. a.sharma" autoComplete="off" />
            </Field>
            <Field label="Role">
              <Select value={role} onChange={(event) => setRole(event.target.value as User["role"])}>
                {ROLE_ORDER.map((value) => (
                  <option key={value} value={value}>{titleCase(value)}</option>
                ))}
              </Select>
            </Field>
            <div className="form-actions">
              <Button type="submit" variant="primary" disabled={busy || !username.trim() || !canAdd}>
                {busy ? "Adding…" : "Add teammate"}
              </Button>
            </div>
          </form>
          {!canAdd && (
            <Message kind="info">
              The backend accepts new users only from manager or partner roles. {actor ? `${actor} is ${actorRole ?? "unknown"}.` : "Choose an acting name first."}
            </Message>
          )}
        </Panel>

        <Panel>
          <div className="section-heading">
            <div>
              <div className="eyebrow">PERMISSIONS</div>
              <h2>What each role may do</h2>
            </div>
          </div>
          <ul className="role-list">
            {ROLE_ORDER.map((value) => (
              <li key={value}>
                <StatusBadge tone={value === "manager" || value === "partner" ? "indigo" : "neutral"}>{titleCase(value)}</StatusBadge>
                <span>{ROLE_NOTES[value]}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
