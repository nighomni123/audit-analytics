/**
 * The acting user for this browser, remembered locally.
 *
 * Reviewer names must never be silently invented, so screens read this value
 * as a prefill and still write the chosen name into every mutation payload.
 */
const KEY = "aa.actor";
const EVENT = "aa:actor";

export function getActor(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function setActor(value: string): void {
  try {
    if (value) window.localStorage.setItem(KEY, value);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable (private mode); the event below still updates this tab.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeActor(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
