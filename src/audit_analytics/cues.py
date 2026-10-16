"""Catalogue of every risk cue the workbench can raise, with occurrence counts.

Vocabulary guarantee: a cue marks something worth investigating. It is not a finding,
and a missing cue is not evidence of correctness.
"""
from __future__ import annotations

import json

VOCABULARY = (
    "A risk cue marks something worth investigating. It is not a finding, and a missing "
    "cue is not evidence of correctness."
)

DETERMINISTIC_CUES = [
    {"name": "duplicate_or_repeated_entry", "label": "Duplicate or repeated entry", "category": "deterministic", "validation": "rules-based", "setting": None,
     "question": "Does the same amount repeat on one account with a matching reference, or the same date and description?"},
    {"name": "round_amount", "label": "Round amount", "category": "deterministic", "validation": "rules-based", "setting": "round_amount_threshold",
     "question": "Is the amount a whole multiple of 1,000 at or above the configured round-amount threshold?"},
    {"name": "period_end_posting", "label": "Period-end posting", "category": "deterministic", "validation": "rules-based", "setting": "period_end_days",
     "question": "Was the entry posted within the configured window before the engagement period end?"},
    {"name": "weekend_posting", "label": "Weekend posting", "category": "deterministic", "validation": "rules-based", "setting": None,
     "question": "Was the entry posted on a Saturday or Sunday?"},
    {"name": "rare_account_preparer_pair", "label": "Rare account/preparer pair", "category": "deterministic", "validation": "rules-based", "setting": None,
     "question": "Is this account and preparer pairing seen at most twice in the population? Not applicable when either identity is missing."},
    {"name": "fiscal_period_end", "label": "Fiscal period end", "category": "deterministic", "validation": "rules-based", "setting": "period_end_days",
     "question": "Was the entry posted within the configured window of a firm fiscal period-end date?"},
    {"name": "robust_account_peer_outlier", "label": "Robust account peer outlier", "category": "deterministic", "validation": "rules-based", "setting": "outlier_robust_z",
     "question": "Does the amount sit at or beyond the robust z-score threshold from the account's median, with at least 8 peers?"},
    {"name": "possible_reversal_within_30_days", "label": "Possible reversal within 30 days", "category": "deterministic", "validation": "rules-based", "setting": None,
     "question": "Does a same-account, same-amount entry with the opposite sign appear within 30 days?"},
    {"name": "isolation_style_anomaly", "label": "Isolation-style anomaly", "category": "deterministic", "validation": "experimental", "setting": None,
     "question": "Does the experimental random-cut ranking aid score this entry at 0.72 or above? A ranking hint only, not a validated audit model."},
]

SEMANTIC_CUES = [
    {"name": "semantic_account_mismatch", "label": "Semantic account mismatch", "category": "semantic", "validation": "experimental",
     "thresholds": ["own_similarity_max", "alternate_similarity_min", "mismatch_margin_min"],
     "question": "Is the entry less similar to its own account cluster than to another account cluster in the same entity?"},
    {"name": "semantic_novel_transaction", "label": "Semantic novel transaction", "category": "semantic", "validation": "experimental",
     "thresholds": ["novelty_min"],
     "question": "Is the narration less similar to earlier months' entries than the novelty threshold?"},
    {"name": "semantic_vendor_shift", "label": "Semantic vendor shift", "category": "semantic", "validation": "experimental",
     "thresholds": ["vendor_distance_min"],
     "question": "Is the narration far from the historical centroid for this vendor?"},
    {"name": "semantic_cluster_outlier", "label": "Semantic cluster outlier", "category": "semantic", "validation": "experimental",
     "thresholds": ["cluster_distance_min"],
     "question": "Does the entry sit far from its process cluster's centroid?"},
    {"name": "semantic_process_outlier", "label": "Semantic process outlier", "category": "semantic", "validation": "experimental",
     "thresholds": ["process_similarity_max"],
     "question": "Are account, vendor and preparer peer similarities all below the process outlier threshold?"},
]


def cue_catalog(store) -> dict:
    """The vocabulary plus how often each cue fired in the latest completed runs."""
    counts: dict[str, int] = {}
    analysis = store.conn.execute(
        "SELECT id,completed_at FROM model_runs WHERE status='complete' ORDER BY id DESC LIMIT 1"
    ).fetchone()
    if analysis:
        for row in store.conn.execute("SELECT reasons_json FROM exceptions WHERE run_id=?", (analysis["id"],)):
            for name in json.loads(row["reasons_json"] or "[]"):
                counts[name] = counts.get(name, 0) + 1
    semantic = store.conn.execute(
        "SELECT id,completed_at,status FROM semantic_runs WHERE status='complete' ORDER BY id DESC LIMIT 1"
    ).fetchone()
    if semantic:
        for row in store.conn.execute("SELECT cues_json FROM semantic_results WHERE run_id=?", (semantic["id"],)):
            for name in json.loads(row["cues_json"] or "[]"):
                counts[name] = counts.get(name, 0) + 1
    cues = [{**cue, "occurrences": counts.get(cue["name"], 0)} for cue in DETERMINISTIC_CUES + SEMANTIC_CUES]
    return {
        "vocabulary": VOCABULARY,
        "policy": store.get_setting("analysis_policy", {}),
        "latest_analysis_run": {"id": analysis["id"], "completed_at": analysis["completed_at"]} if analysis else None,
        "latest_semantic_run": {"id": semantic["id"], "completed_at": semantic["completed_at"]} if semantic else None,
        "cues": cues,
    }
