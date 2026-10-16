import type { ReactNode } from "react";

import { Button, EmptyState, ErrorState, Loading } from "./ui";

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  align?: "left" | "right";
  sortable?: boolean;
  mono?: boolean;
  width?: string;
}

export interface SortState {
  key: string;
  direction: "asc" | "desc";
}

/**
 * Presentation-only data grid. Sorting is controlled by the page (server
 * refetch or local sort of a fully-loaded list); the grid just renders state.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  loadingLabel = "Loading rows…",
  error = null,
  onRetry,
  empty,
  onRowClick,
  selectedKey = null,
  sort = null,
  onSortChange,
  caption,
  className = "",
}: {
  columns: Array<Column<T>>;
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  loadingLabel?: string;
  error?: string | null;
  onRetry?: () => void;
  empty?: { title: string; description?: string };
  onRowClick?: (row: T) => void;
  selectedKey?: string | number | null;
  sort?: SortState | null;
  onSortChange?: (next: SortState) => void;
  caption?: string;
  className?: string;
}) {
  if (loading) return <div className="data-grid-state"><Loading label={loadingLabel} /></div>;
  if (error) return <div className="data-grid-state"><ErrorState description={error} onRetry={onRetry} /></div>;
  if (!rows.length) {
    return (
      <div className="data-grid-state">
        <EmptyState title={empty?.title ?? "Nothing to show"} description={empty?.description ?? "No rows match the current view."} />
      </div>
    );
  }
  return (
    <div className="data-grid-wrap">
      <table className={`data-grid ${className}`}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => {
              const active = Boolean(sort && sort.key === column.key);
              return (
                <th
                  key={column.key}
                  scope="col"
                  className={`${column.align === "right" ? "is-right" : ""} ${active ? "is-sorted" : ""}`.trim()}
                  style={column.width ? { width: column.width } : undefined}
                  aria-sort={active ? (sort?.direction === "asc" ? "ascending" : "descending") : undefined}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      className="data-grid-sort"
                      onClick={() => onSortChange({ key: column.key, direction: active && sort?.direction === "asc" ? "desc" : "asc" })}
                    >
                      {column.header}
                      <span aria-hidden="true">{active ? (sort?.direction === "asc" ? "↑" : "↓") : "↕"}</span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            const selected = selectedKey !== null && selectedKey === key;
            return (
              <tr
                key={key}
                className={`${onRowClick ? "is-clickable" : ""} ${selected ? "is-selected" : ""}`.trim()}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
              >
                {columns.map((column) => (
                  <td key={column.key} className={`${column.align === "right" ? "is-right" : ""} ${column.mono ? "is-mono" : ""}`.trim()}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({
  total,
  limit,
  offset,
  onChange,
  label = "rows",
}: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
  label?: string;
}) {
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, total);
  const inr = (value: number) => value.toLocaleString("en-IN");
  return (
    <div className="pagination">
      <span>
        Showing <span className="tnum">{inr(from)}–{inr(to)}</span> of <span className="tnum">{inr(total)}</span> {label}
      </span>
      <div className="pagination-controls">
        <Button size="sm" disabled={offset <= 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          ← Previous
        </Button>
        <Button size="sm" disabled={to >= total} onClick={() => onChange(offset + limit)}>
          Next →
        </Button>
      </div>
    </div>
  );
}
