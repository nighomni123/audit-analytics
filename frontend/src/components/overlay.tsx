import { useEffect, useSyncExternalStore, type ReactNode } from "react";

/**
 * Toasts — a module-level store so any module can raise one without prop
 * plumbing. Auto-dismiss keeps them out of the way; errors linger longer.
 */
export type ToastKind = "ok" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(): void {
  items = [...items];
  listeners.forEach((listener) => listener());
}

function dismiss(id: number): void {
  items = items.filter((item) => item.id !== id);
  emit();
}

export function toast(kind: ToastKind, message: string): void {
  const id = nextId++;
  items = [...items, { id, kind, message }];
  emit();
  window.setTimeout(() => dismiss(id), kind === "error" ? 10000 : 6000);
}

export function ToastRegion() {
  const list = useSyncExternalStore(subscribe, () => items);
  if (!list.length) return null;
  return (
    <div className="toast-region" role="region" aria-label="Notifications">
      {list.map((item) => (
        <div key={item.id} className={`toast toast-${item.kind}`} role={item.kind === "error" ? "alert" : "status"}>
          <span className="toast-mark" aria-hidden="true">{item.kind === "ok" ? "✓" : item.kind === "error" ? "!" : "i"}</span>
          <span className="toast-copy">{item.message}</span>
          <button className="toast-close" aria-label="Dismiss notification" onClick={() => dismiss(item.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

function useEscape(open: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

export function Modal({
  open,
  onClose,
  eyebrow,
  title,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`modal-shell ${wide ? "is-wide" : ""}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h2>{title}</h2>
          </div>
          <button className="icon-button" aria-label={`Close ${title}`} onClick={onClose}>×</button>
        </div>
        {children}
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  eyebrow,
  title,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="drawer-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className={`drawer ${wide ? "is-wide" : ""}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h2>{title}</h2>
          </div>
          <button className="icon-button" aria-label={`Close ${title}`} onClick={onClose}>×</button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </div>
  );
}
