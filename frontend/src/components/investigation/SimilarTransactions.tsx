import { FormEvent } from "react";
import { Panel, Button, TextInput } from "../ui";
import type { SimilarResult } from "../../lib/types";

export function SimilarTransactions({
  query,
  setQuery,
  results = [],
  onSearch,
}: {
  query: string;
  setQuery: (value: string) => void;
  results?: SimilarResult[];
  onSearch?: (event: FormEvent) => void;
}) {
  return (
    <Panel className="similar-panel">
      <div className="section-heading">
        <div>
          <div className="eyebrow">SEARCH THE POPULATION</div>
          <h2>Find similar transactions</h2>
        </div>
        <span className="search-shortcut">⌘ K</span>
      </div>
      <form className="similar-form" onSubmit={onSearch || ((e: FormEvent) => e.preventDefault())}>
        <TextInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="manual year-end tax provision"
          aria-label="Find similar transactions"
        />
        <Button type="submit" size="sm">Search</Button>
      </form>
      <p className="muted-copy">Search by wording to compare lexical and semantic context. Similarity is not proof of a relationship.</p>
    </Panel>
  );
}
