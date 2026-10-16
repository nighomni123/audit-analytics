import { useCallback, useEffect, useMemo, useState } from "react";

import { DataTable, Pagination, type Column } from "../components/data";
import { Drawer } from "../components/overlay";
import {
  Button,
  Checkbox,
  CopyButton,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  Panel,
  SearchInput,
  Select,
  StatusBadge,
  formatDate,
  formatMoney,
  formatNumber,
} from "../components/ui";
import { get } from "../lib/api";
import { navigate } from "../lib/navigation";
import type { CoaRow, LedgerEntry, LedgerEntryPage } from "../lib/types";

const PAGE_SIZE = 100;

export default function LedgerExplorer({ params }: { params: URLSearchParams }) {
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [account, setAccount] = useState(params.get("account") ?? "");
  const [manualOnly, setManualOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<LedgerEntryPage | null>(null);
  const [accounts, setAccounts] = useState<CoaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<LedgerEntry | null>(null);

  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    get<CoaRow[]>("/coa").then(setAccounts).catch(() => undefined);
  }, []);

  const query = useMemo(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set("search", debouncedSearch);
    if (account) next.set("account", account);
    if (manualOnly) next.set("manual_only", "true");
    next.set("limit", String(PAGE_SIZE));
    next.set("offset", String(offset));
    return next.toString();
  }, [debouncedSearch, account, manualOnly, offset]);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    get<LedgerEntryPage>(`/ledger-entries?${query}`)
      .then((data) => setPage(data))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "The ledger could not be loaded."))
      .finally(() => setLoading(false));
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const filtersActive = Boolean(debouncedSearch || account || manualOnly);
  const clearFilters = () => {
    setSearch("");
    setAccount("");
    setManualOnly(false);
    setOffset(0);
  };

  const columns: Array<Column<LedgerEntry>> = [
    { key: "posted", header: "Posted", mono: true, render: (row) => formatDate(row.posting_date) },
    { key: "entry", header: "Entry ID", mono: true, render: (row) => row.entry_id },
    {
      key: "account",
      header: "Account",
      render: (row) => (
        <span className="cell-stack">
          <strong className="is-mono">{row.account_code}</strong>
          <small>{row.account_name ?? "not mapped in COA"}</small>
        </span>
      ),
    },
    { key: "description", header: "Narration", render: (row) => <span className="cell-narration">{row.description || "—"}</span> },
    { key: "preparer", header: "Preparer", render: (row) => row.preparer || "—" },
    {
      key: "manual",
      header: "Source",
      render: (row) => (row.is_manual ? <StatusBadge tone="warning">Manual</StatusBadge> : <StatusBadge tone="slate">System</StatusBadge>),
    },
    { key: "amount", header: "Amount", align: "right", mono: true, render: (row) => formatMoney(row.signed_amount) },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Reference · Ledger"
        title="Ledger explorer"
        description="Every posted entry from the imported population, with its source lineage. This is the evidence base the risk cues point back into."
      />

      <Panel className="ledger-explorer">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value);
              setOffset(0);
            }}
            label="Search ledger entries"
            placeholder="Search entry ID, narration, reference, preparer, vendor"
          />
          <Select
            aria-label="Filter by account"
            value={account}
            onChange={(event) => {
              setAccount(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">All accounts</option>
            {accounts.map((row) => (
              <option key={row.account_code} value={row.account_code}>
                {row.account_code} — {row.account_name ?? "not mapped"}
              </option>
            ))}
          </Select>
          <Checkbox
            label="Manual entries only"
            checked={manualOnly}
            onChange={(event) => {
              setManualOnly(event.target.checked);
              setOffset(0);
            }}
          />
          {filtersActive && (
            <Button size="sm" variant="quiet" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        {loading && !page ? (
          <div className="data-grid-state">
            <Loading label="Reading the ledger…" />
          </div>
        ) : error ? (
          <div className="data-grid-state">
            <ErrorState description={error} onRetry={load} />
          </div>
        ) : page && page.total === 0 && !filtersActive ? (
          <div className="data-grid-state">
            <EmptyState
              title="No ledger entries yet"
              description="Import a client ledger from the Population screen; entries appear here with their source lineage."
              action={
                <Button variant="primary" onClick={() => navigate("population")}>
                  Open Population
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={page?.rows ?? []}
              rowKey={(row) => row.id}
              loading={loading}
              loadingLabel="Reading the ledger…"
              empty={{ title: "No entries match", description: "Adjust the search or filters, or clear them to see the full population." }}
              onRowClick={(row) => setSelected(row)}
              selectedKey={selected?.id ?? null}
              caption="Ledger entries"
            />
            {page && <Pagination total={page.total} limit={page.limit} offset={page.offset} onChange={setOffset} label="entries" />}
          </>
        )}
      </Panel>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        eyebrow="LEDGER ENTRY"
        title={selected ? `${selected.entry_id} · ${formatMoney(selected.signed_amount)}` : ""}
        wide
        footer={
          selected && (
            <>
              <CopyButton value={selected.source_hash} label="Copy source hash" />
              <Button variant="primary" onClick={() => navigate("risk", { search: selected.entry_id })}>
                Find in risk queue
              </Button>
            </>
          )
        }
      >
        {selected && (
          <>
            <div className="transaction-grid">
              {[
                ["Posted", formatDate(selected.posting_date)],
                ["Document date", selected.document_date ? formatDate(selected.document_date) : "—"],
                ["Account", `${selected.account_code} · ${selected.account_name ?? "not mapped"}`],
                ["Debit", formatMoney(selected.debit)],
                ["Credit", formatMoney(selected.credit)],
                ["Signed amount", formatMoney(selected.signed_amount)],
                ["Preparer", selected.preparer || "—"],
                ["Reference", selected.reference || "—"],
                ["Entity", selected.entity || "—"],
                ["Vendor", selected.vendor || "—"],
                ["Source", selected.is_manual ? "Manual entry" : "System entry"],
                ["Import", `#${selected.import_id}`],
              ].map(([label, value]) => (
                <div className={label === "Narration" ? "transaction-field transaction-field-wide" : "transaction-field"} key={label}>
                  <span>{label}</span>
                  <strong className="wrap-value">{value}</strong>
                </div>
              ))}
            </div>
            <div className="transaction-field transaction-field-wide">
              <span>Narration</span>
              <strong className="wrap-value">{selected.description || "—"}</strong>
            </div>
            <div className="transaction-field transaction-field-wide">
              <span>Source row</span>
              <strong>
                Row {formatNumber(selected.source_row)} of import #{selected.import_id} · <code>{selected.source_hash.slice(0, 16)}…</code>
              </strong>
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
