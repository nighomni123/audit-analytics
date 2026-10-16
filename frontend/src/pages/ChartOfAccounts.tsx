import { useEffect, useMemo, useState } from "react";

import { DataTable, type Column, type SortState } from "../components/data";
import { Button, EmptyState, ErrorState, Loading, Metric, PageHeader, Panel, SearchInput, StatusBadge, formatMoney, formatNumber } from "../components/ui";
import { get } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { CoaRow } from "../lib/types";

function sortValue(row: CoaRow, key: string): string | number {
  switch (key) {
    case "name": return row.account_name ?? "";
    case "entries": return row.entry_count;
    case "debit": return row.debit_total;
    case "credit": return row.credit_total;
    case "net": return row.net_amount;
    case "last": return row.last_posting ?? "";
    default: return row.account_code;
  }
}

export default function ChartOfAccounts() {
  const [rows, setRows] = useState<CoaRow[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "entries", direction: "desc" });

  const load = () => {
    setError("");
    get<CoaRow[]>("/coa")
      .then(setRows)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "The chart of accounts could not be loaded."));
  };

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = (rows ?? []).filter((row) =>
      !needle ||
      `${row.account_code} ${row.account_name ?? ""} ${row.taxonomy_label ?? ""}`.toLowerCase().includes(needle),
    );
    const sorted = [...filtered].sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      const compare = typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right));
      return sort.direction === "asc" ? compare : -compare;
    });
    return sorted;
  }, [rows, query, sort]);

  const totals = useMemo(() => {
    const list = rows ?? [];
    return {
      accounts: list.length,
      entries: list.reduce((sum, row) => sum + row.entry_count, 0),
      unmapped: list.filter((row) => !row.account_name).length,
      debits: list.reduce((sum, row) => sum + row.debit_total, 0),
      credits: list.reduce((sum, row) => sum + row.credit_total, 0),
    };
  }, [rows]);

  const columns: Array<Column<CoaRow>> = [
    { key: "account", header: "Code", mono: true, sortable: true, render: (row) => row.account_code },
    {
      key: "name",
      header: "Account name",
      sortable: true,
      render: (row) =>
        row.account_name ? (
          <span className="cell-stack">
            <strong>{row.account_name}</strong>
            <small>{row.account_type || "type unavailable"}</small>
          </span>
        ) : (
          <StatusBadge tone="slate">No COA name</StatusBadge>
        ),
    },
    {
      key: "taxonomy",
      header: "Firm taxonomy",
      render: (row) => (row.taxonomy_label ? `${row.taxonomy_label} · weight ${row.risk_weight ?? "—"}` : <span className="muted-copy">Not classified</span>),
    },
    { key: "entries", header: "Entries", align: "right", mono: true, sortable: true, render: (row) => formatNumber(row.entry_count) },
    { key: "debit", header: "Debits", align: "right", mono: true, sortable: true, render: (row) => formatMoney(row.debit_total) },
    { key: "credit", header: "Credits", align: "right", mono: true, sortable: true, render: (row) => formatMoney(row.credit_total) },
    { key: "net", header: "Net", align: "right", mono: true, sortable: true, render: (row) => formatMoney(row.net_amount) },
    { key: "last", header: "Last posted", mono: true, sortable: true, render: (row) => row.last_posting ?? "—" },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Reference · Accounts"
        title="Chart of accounts"
        description="Accounts observed in the posted population, enriched by an imported COA and the firm taxonomy. Counts and totals cover every entry in the current import."
        action={
          <Button onClick={() => navigate("population")} variant="quiet" size="sm">
            Manage COA import
          </Button>
        }
      />

      <div className="metric-strip cols-5">
        <Metric label="Accounts in population" value={formatNumber(totals.accounts)} />
        <Metric label="Entries covered" value={formatNumber(totals.entries)} />
        <Metric label="Without COA name" value={formatNumber(totals.unmapped)} detail={totals.unmapped ? "Names arrive with a COA import" : "Every observed account is named"} />
        <Metric label="Total debits" value={formatMoney(totals.debits, true)} />
        <Metric label="Total credits" value={formatMoney(totals.credits, true)} />
      </div>

      <Panel>
        <div className="toolbar">
          <SearchInput value={query} onChange={setQuery} label="Search accounts" placeholder="Search code, name, or taxonomy label" />
        </div>
        {rows === null && !error ? (
          <div className="data-grid-state">
            <Loading label="Reading the chart of accounts…" />
          </div>
        ) : error ? (
          <div className="data-grid-state">
            <ErrorState description={error} onRetry={load} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={visible}
            rowKey={(row) => row.account_code}
            sort={sort}
            onSortChange={setSort}
            empty={
              rows && rows.length === 0
                ? { title: "No accounts observed", description: "Import a ledger from the Population screen and the accounts it posts to will appear here." }
                : { title: "No accounts match", description: "Clear the search to see the full chart." }
            }
            onRowClick={(row) => navigate("ledger", { account: row.account_code })}
            caption="Accounts observed in the posted population"
          />
        )}
      </Panel>

      {rows && rows.length === 0 && (
        <Panel>
          <EmptyState
            title="The COA is built from your ledger"
            description="Accounts are only shown once a ledger has been imported; a COA file then adds names, types, and firm taxonomy on top."
            action={<Button variant="primary" onClick={() => navigate("population")}>Open Population</Button>}
          />
        </Panel>
      )}
    </>
  );
}
