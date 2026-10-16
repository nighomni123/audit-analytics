import { useEffect, useSyncExternalStore } from "react";

import { getActor, setActor, subscribeActor } from "../lib/actor";
import type { User } from "../lib/types";
import { initials } from "../lib/workflow";

/** The acting user for this browser (localStorage-backed). */
export function useActor(): string {
  return useSyncExternalStore(subscribeActor, getActor);
}

/**
 * Chooser for the person using this computer. Screens prefill reviewer
 * fields from it; the name is still written into every mutation payload.
 */
export default function ActorSwitcher({ users, open, onToggle }: { users: User[]; open: boolean; onToggle: () => void }) {
  const actor = useActor();

  useEffect(() => {
    if (!actor && users.length) setActor(users[0].username);
  }, [actor, users]);

  const current = users.find((user) => user.username === actor) ?? users[0];
  if (!current) return null;
  return (
    <>
      <button className="actor-trigger" onClick={onToggle} aria-haspopup="menu" aria-expanded={open}>
        <span className="actor-avatar-lg" aria-hidden="true">{initials(current.username)}</span>
        <span className="actor-trigger-copy">
          <strong>{current.username}</strong>
          <span>{current.role}</span>
        </span>
      </button>
      {open && (
        <div className="actor-menu" role="menu" aria-label="Choose the acting user">
          {users.map((user) => (
            <button
              key={user.username}
              role="menuitemradio"
              aria-checked={user.username === current.username}
              className={user.username === current.username ? "is-active" : ""}
              onClick={() => { setActor(user.username); onToggle(); }}
            >
              <span className="actor-avatar-lg" aria-hidden="true">{initials(user.username)}</span>
              <strong>{user.username}</strong>
              <small>{user.role}</small>
            </button>
          ))}
          <p className="actor-menu-note">Used to prefill reviewer names across this computer's screens. Stored only in this browser, never sent anywhere on its own.</p>
        </div>
      )}
    </>
  );
}
