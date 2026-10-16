import csv
import io
import os
import tempfile
import time
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient

from audit_analytics.api.app import create_app
from audit_analytics.store import Store


class FastAPIContractTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name)
        self.db = self.root / "audit.db"
        self.client = TestClient(create_app(self.db))
        response = self.client.post(
            "/api/engagement",
            json={"client": "API Client", "period": "2025-04-01:2026-03-31", "owner": "manager"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        store = Store(str(self.db))
        store.add_user("reviewer", "reviewer", "manager")
        store.add_user("second", "quality_reviewer", "manager")
        store.conn.commit()
        store.close()
        source = self.root / "gl.csv"
        with source.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=["entry_id", "posting_date", "account_code", "amount", "description"])
            writer.writeheader()
            for index in range(12):
                writer.writerow(
                    {
                        "entry_id": f"JE{index}",
                        "posting_date": "2026-03-31" if index == 11 else "2026-02-01",
                        "account_code": "6000",
                        "amount": 1000 if index == 11 else 100 + index,
                        "description": "year-end accrual" if index == 11 else "routine repair",
                    }
                )
        self.source = source

    def tearDown(self):
        self.client.close()
        self.directory.cleanup()

    def upload(self, *, reimport=False, client=None):
        client = client or self.client
        data = {
            "actor": "manager",
            "expected_rows": "12",
            "expected_debits": str(sum([100 + i for i in range(11)] + [1000])),
            "expected_credits": "0",
            "reimport": str(reimport).lower(),
        }
        return client.post(
            "/api/imports/gl",
            data=data,
            files={"file": (self.source.name, self.source.read_bytes(), "text/csv")},
        )

    def seed_analysis(self, client=None):
        client = client or self.client
        imported = self.upload(client=client)
        self.assertEqual(imported.status_code, 200, imported.text)
        acknowledged = client.post(
            "/api/imports/acknowledge",
            json={"reviewer": "reviewer", "note": "agreed to source control report", "override_reconciliation": False},
        )
        self.assertEqual(acknowledged.status_code, 200, acknowledged.text)
        configured = client.put(
            "/api/config",
            json={"actor": "manager", "materiality": 500, "performance_materiality": 350, "period_end_days": 3},
        )
        self.assertEqual(configured.status_code, 200, configured.text)
        analyzed = client.post("/api/analysis-runs", json={"actor": "reviewer", "include_isolation": False})
        self.assertEqual(analyzed.status_code, 200, analyzed.text)
        return analyzed.json()["run_id"]

    def test_health_static_and_same_origin_contract(self):
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")
        self.assertRegex(health.headers["x-request-id"], r"^[0-9a-f]{16}$")
        root = self.client.get("/")
        self.assertEqual(root.status_code, 200)
        self.assertIn("text/html", root.headers["content-type"])
        self.assertNotIn("access-control-allow-origin", root.headers)
        self.assertEqual(root.headers["x-frame-options"], "DENY")
        self.assertEqual(self.client.get("/api/status").status_code, 200)

    def test_preview_import_duplicate_and_reconciliation_contract(self):
        preview = self.client.post(
            "/api/imports/preview",
            files={"file": (self.source.name, self.source.read_bytes(), "text/csv")},
        )
        self.assertEqual(preview.status_code, 200, preview.text)
        self.assertEqual(preview.json()["missing_required"], [])
        self.assertEqual(preview.json()["row_count"], 12)
        first = self.upload()
        self.assertEqual(first.status_code, 200, first.text)
        self.assertTrue(first.json()["reconciliation"]["matches"])
        duplicate = self.upload()
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(duplicate.json()["error"]["code"], "duplicate_import")
        reimport = self.upload(reimport=True)
        self.assertEqual(reimport.status_code, 200, reimport.text)
        self.assertNotEqual(first.json()["import_id"], reimport.json()["import_id"])
        missing = self.client.get("/api/imports/999999/reconciliation")
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(missing.json()["error"]["code"], "not_found")

    def test_analysis_review_lock_and_export_contract(self):
        run_id = self.seed_analysis()
        queue = self.client.get("/api/exceptions", params={"run": run_id, "severity": "high", "limit": 5})
        self.assertEqual(queue.status_code, 200, queue.text)
        self.assertGreater(queue.json()["total"], 0)
        exception_id = queue.json()["rows"][0]["id"]
        detail = self.client.get(f"/api/exceptions/{exception_id}")
        self.assertEqual(detail.status_code, 200, detail.text)
        self.assertTrue(detail.json()["entry_id"])

        missing_second = self.client.post(
            "/api/review",
            json={"id": exception_id, "reviewer": "reviewer", "disposition": "cleared", "note": "support checked"},
        )
        self.assertIn(missing_second.status_code, (400, 409))
        reviewed = self.client.post(
            "/api/review",
            json={
                "id": exception_id,
                "reviewer": "reviewer",
                "disposition": "cleared",
                "note": "support checked",
                "second_reviewer": "second",
                "second_note": "independent review",
            },
        )
        self.assertEqual(reviewed.status_code, 200, reviewed.text)
        self.assertEqual(self.client.get(f"/api/exceptions/{exception_id}").json()["status"], "cleared")

        locked = self.client.post(
            "/api/review-set/lock", json={"actor": "manager", "reason": "review set complete"}
        )
        self.assertEqual(locked.status_code, 200, locked.text)
        blocked = self.client.post(
            "/api/review",
            json={"id": exception_id, "reviewer": "reviewer", "disposition": "follow_up", "note": "late change"},
        )
        self.assertEqual(blocked.status_code, 409)
        self.assertEqual(blocked.json()["error"]["code"], "review_locked")
        reopened = self.client.post(
            "/api/review-set/reopen", json={"actor": "manager", "reason": "new evidence received"}
        )
        self.assertEqual(reopened.status_code, 200, reopened.text)

        package = self.client.post("/api/exports/package", json={"actor": "reviewer"})
        self.assertEqual(package.status_code, 200, package.text)
        self.assertEqual(package.headers["content-type"], "application/zip")
        with zipfile.ZipFile(io.BytesIO(package.content)) as archive:
            names = set(archive.namelist())
            self.assertIn("workpaper.csv", names)
            self.assertIn("workpaper.csv.manifest.json", names)
            self.assertIn("workpaper.csv.manifest.json.sha256", names)
            self.assertIn("engagement-report.html", names)

    def test_sample_audit_and_exception_filter_contract(self):
        run_id = self.seed_analysis()
        created = self.client.post(
            "/api/sample-sets",
            json={
                "actor": "reviewer",
                "name": "API planning sample",
                "run_id": run_id,
                "risk_count": 1,
                "random_count": 1,
                "seed": 17,
                "random_min_amount": 0,
            },
        )
        self.assertEqual(created.status_code, 200, created.text)
        sample_id = created.json()["sample_set_id"]
        self.assertGreater(created.json()["selected"], 0)

        listed = self.client.get("/api/sample-sets", params={"limit": 10})
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual(listed.json()["rows"][0]["id"], sample_id)
        self.assertIn("method", listed.json()["rows"][0])

        detail = self.client.get(f"/api/sample-sets/{sample_id}")
        self.assertEqual(detail.status_code, 200, detail.text)
        self.assertEqual(detail.json()["item_count"], detail.json()["selected_count"])
        self.assertTrue(detail.json()["items"])
        self.assertTrue(detail.json()["items"][0]["rationale"])
        self.assertIn("exception", detail.json()["items"][0])

        duplicate = self.client.post(
            "/api/sample-sets",
            json={"actor": "reviewer", "name": "API planning sample", "run_id": run_id},
        )
        self.assertEqual(duplicate.status_code, 409, duplicate.text)
        self.assertEqual(duplicate.json()["error"]["code"], "conflict")
        self.assertEqual(self.client.get(f"/api/sample-sets/{sample_id}").status_code, 200)

        audit = self.client.get(
            "/api/audit-log",
            params={
                "action": "create_sample",
                "target_type": "sample_set",
                "target_id": str(sample_id),
                "actor": "reviewer",
                "limit": 10,
            },
        )
        self.assertEqual(audit.status_code, 200, audit.text)
        self.assertEqual(audit.json()["rows"][0]["detail"]["selected"], created.json()["selected"])
        self.assertNotIn("detail_json", audit.json()["rows"][0])

        filtered = self.client.get(
            "/api/exceptions",
            params={
                "run": run_id,
                "account": "6000",
                "date_from": "2026-01-01",
                "date_to": "2026-12-31",
                "signal": "round_amount",
                "min_amount": 0,
                "max_amount": 2000,
            },
        )
        self.assertEqual(filtered.status_code, 200, filtered.text)
        self.assertGreater(filtered.json()["total"], 0)
        self.assertTrue(all(row["account_code"] == "6000" for row in filtered.json()["rows"]))
        self.assertTrue(all("round_amount" in row["reasons"] for row in filtered.json()["rows"]))

        invalid = self.client.post(
            "/api/sample-sets",
            json={"actor": "reviewer", "name": "bad", "run_id": run_id, "risk_count": -1},
        )
        self.assertEqual(invalid.status_code, 422)
        self.assertEqual(invalid.json()["error"]["code"], "validation_error")

    def test_ledger_explorer_coa_cues_and_diagnostics_contract(self):
        run_id = self.seed_analysis()

        ledger = self.client.get("/api/ledger-entries", params={"account": "6000", "limit": 5})
        self.assertEqual(ledger.status_code, 200, ledger.text)
        payload = ledger.json()
        self.assertEqual(payload["total"], 12)
        self.assertEqual(len(payload["rows"]), 5)
        self.assertNotIn("count", payload)
        first = payload["rows"][0]
        self.assertEqual(first["account_code"], "6000")
        self.assertIn("source_hash", first)
        self.assertIn("source_row", first)
        self.assertIn("account_name", first)
        self.assertNotIn("raw_json", first)

        searched = self.client.get("/api/ledger-entries", params={"search": "year-end"}).json()
        self.assertEqual(searched["total"], 1)
        self.assertEqual(searched["rows"][0]["entry_id"], "JE11")
        self.assertEqual(self.client.get("/api/ledger-entries", params={"manual_only": "true"}).json()["total"], 0)
        self.assertEqual(self.client.get("/api/ledger-entries", params={"date_from": "2026-03-01"}).json()["total"], 1)

        coa = self.client.get("/api/coa")
        self.assertEqual(coa.status_code, 200, coa.text)
        account = {row["account_code"]: row for row in coa.json()}["6000"]
        self.assertEqual(account["entry_count"], 12)
        self.assertAlmostEqual(account["debit_total"], 2155.0, places=2)
        self.assertIn("taxonomy_label", account)

        cues = self.client.get("/api/cues")
        self.assertEqual(cues.status_code, 200, cues.text)
        catalog = cues.json()
        self.assertTrue(catalog["vocabulary"])
        by_name = {cue["name"]: cue for cue in catalog["cues"]}
        self.assertIn("round_amount", by_name)
        self.assertIn("semantic_account_mismatch", by_name)
        self.assertEqual(by_name["round_amount"]["occurrences"], 1)
        self.assertEqual(by_name["semantic_account_mismatch"]["occurrences"], 0)
        self.assertEqual(catalog["latest_analysis_run"]["id"], run_id)

        diagnostics = self.client.get("/api/diagnostics").json()
        self.assertEqual(diagnostics["counts"]["ledger_entries"], 12)
        self.assertEqual(diagnostics["counts"]["gl_imports"], 1)
        self.assertEqual(diagnostics["engagement"]["client"], "API Client")
        self.assertTrue(diagnostics["population_acknowledged"])
        self.assertGreaterEqual(diagnostics["schema_version"], 1)

    def test_analysis_run_detail_contract(self):
        run_id = self.seed_analysis()
        detail = self.client.get(f"/api/analysis-runs/{run_id}")
        self.assertEqual(detail.status_code, 200, detail.text)
        item = detail.json()
        self.assertEqual(item["id"], run_id)
        self.assertEqual(item["status"], "complete")
        self.assertGreater(item["exception_count"], 0)
        self.assertEqual(sum(item["severity_counts"].values()), item["exception_count"])
        self.assertIn("open", item["status_counts"])
        self.assertTrue(any(row["reason"] == "round_amount" for row in item["top_reasons"]))
        self.assertIsInstance(item["configuration"], dict)
        self.assertEqual(self.client.get("/api/analysis-runs/999999").status_code, 404)

        listed = self.client.get("/api/analysis-runs").json()
        self.assertEqual(listed["total"], 1)
        self.assertEqual(listed["rows"][0]["id"], run_id)

    def test_analysis_job_resolves_database_path_from_environment(self):
        """Jobs must run against the resolved DB path even when create_app() gets no argument."""
        with mock.patch.dict(os.environ, {"AUDIT_DB": str(self.db)}):
            client = TestClient(create_app())
            try:
                self.assertEqual(self.upload(client=client).status_code, 200)
                acknowledged = client.post(
                    "/api/imports/acknowledge",
                    json={"reviewer": "reviewer", "note": "environment-path job contract", "override_reconciliation": False},
                )
                self.assertEqual(acknowledged.status_code, 200, acknowledged.text)
                self.assertEqual(
                    client.put("/api/config", json={"actor": "manager", "materiality": 500}).status_code, 200
                )
                created = client.post("/api/analysis-jobs", json={"actor": "reviewer", "include_isolation": False})
                self.assertEqual(created.status_code, 200, created.text)
                job_id = created.json()["job_id"]
                job = {"status": "queued"}
                for _ in range(200):
                    job = client.get(f"/api/analysis-jobs/{job_id}").json()
                    if job["status"] in ("complete", "failed"):
                        break
                    time.sleep(0.05)
                self.assertEqual(job["status"], "complete", job)
                self.assertEqual(client.get(f"/api/analysis-runs/{job['run_id']}").json()["status"], "complete")
                jobs = client.get("/api/jobs").json()
                self.assertIn(job_id, [row["job_id"] for row in jobs["rows"]])
            finally:
                client.close()

    def test_failed_analysis_records_terminal_run_not_running(self):
        self.seed_analysis()
        store = Store(str(self.db))
        store.conn.execute("UPDATE engagement SET period_end='not-a-date'")
        store.conn.commit()
        store.close()
        response = self.client.post("/api/analysis-runs", json={"actor": "reviewer", "include_isolation": False})
        self.assertEqual(response.status_code, 400, response.text)
        self.assertEqual(response.json()["error"]["code"], "invalid_input")
        store = Store(str(self.db))
        latest = store.conn.execute(
            "SELECT id,status,completed_at,limitation_note FROM model_runs ORDER BY id DESC LIMIT 1"
        ).fetchone()
        self.assertEqual(latest["status"], "failed")
        self.assertIsNotNone(latest["completed_at"])
        self.assertIn("analysis failed", latest["limitation_note"])
        self.assertEqual(store.conn.execute("SELECT COUNT(*) FROM model_runs WHERE status='running'").fetchone()[0], 0)
        self.assertEqual(store.conn.execute("SELECT COUNT(*) FROM exceptions WHERE run_id=?", (latest["id"],)).fetchone()[0], 0)
        store.close()

    def test_phase3_write_endpoints_contract(self):
        # --- user deactivation ---
        deactivated = self.client.post("/api/deactivate-user", json={"username": "second", "actor": "manager"})
        self.assertEqual(deactivated.status_code, 200, deactivated.text)
        self.assertNotIn("second", [row["username"] for row in self.client.get("/api/users").json()])
        again = self.client.post("/api/deactivate-user", json={"username": "second", "actor": "manager"})
        self.assertEqual(again.status_code, 200, again.text)
        missing = self.client.post("/api/deactivate-user", json={"username": "nobody", "actor": "manager"})
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(missing.json()["error"]["code"], "not_found")
        self_off = self.client.post("/api/deactivate-user", json={"username": "manager", "actor": "manager"})
        self.assertEqual(self_off.status_code, 400)
        forbidden = self.client.post("/api/deactivate-user", json={"username": "reviewer", "actor": "reviewer"})
        self.assertEqual(forbidden.status_code, 403)
        self.assertEqual(forbidden.json()["error"]["code"], "forbidden")
        store = Store(str(self.db))
        self.assertEqual(store.conn.execute("SELECT active FROM users WHERE username='second'").fetchone()[0], 0)
        store.close()

        # the acting user cannot deactivate themselves, so one manager path stays reachable
        store = Store(str(self.db))
        store.add_user("partner", "partner", "manager")
        store.conn.commit()
        store.close()
        self.assertEqual(
            self.client.post("/api/deactivate-user", json={"username": "partner", "actor": "manager"}).status_code, 200
        )
        self.assertEqual(
            self.client.post("/api/deactivate-user", json={"username": "manager", "actor": "manager"}).status_code, 400
        )

        # --- mapping profiles ---
        saved = self.client.post(
            "/api/mappings",
            json={"actor": "manager", "name": "canonical", "mapping": {"entry_id": "Entry", "amount": "Value"}},
        )
        self.assertEqual(saved.status_code, 200, saved.text)
        listed = self.client.get("/api/mappings").json()
        self.assertIn("canonical", [row["name"] for row in listed])
        denied = self.client.post(
            "/api/mappings",
            json={"actor": "reviewer", "name": "nope", "mapping": {"entry_id": "Entry"}},
        )
        self.assertEqual(denied.status_code, 403)
        deleted = self.client.request("DELETE", "/api/mappings/canonical", params={"actor": "manager"})
        self.assertEqual(deleted.status_code, 200, deleted.text)
        gone = self.client.request("DELETE", "/api/mappings/canonical", params={"actor": "manager"})
        self.assertEqual(gone.status_code, 404)

        # --- fiscal calendar ---
        calendar = self.client.post(
            "/api/fiscal-calendar",
            json={"actor": "manager", "dates": ["2026-03-31", "2025-03-31", "2026-03-31"]},
        )
        self.assertEqual(calendar.status_code, 200, calendar.text)
        self.assertEqual(calendar.json()["dates"], ["2025-03-31", "2026-03-31"])
        self.assertEqual(self.client.get("/api/config").json()["fiscal_calendar"], ["2025-03-31", "2026-03-31"])
        invalid = self.client.post("/api/fiscal-calendar", json={"actor": "manager", "dates": ["31/03/2026"]})
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.json()["error"]["code"], "invalid_input")

        # --- bank import + reconcile ---
        bank_csv = self.root / "bank.csv"
        with bank_csv.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=["Date", "Narration", "Debit", "Credit", "Balance"])
            writer.writeheader()
            writer.writerow({"Date": "2026-02-01", "Narration": "routine repair", "Debit": "100.00", "Credit": "", "Balance": "900.00"})
            writer.writerow({"Date": "2026-03-31", "Narration": "year-end accrual", "Debit": "1000.00", "Credit": "", "Balance": "1900.00"})
        imported = self.client.post(
            "/api/bank/import",
            data={"actor": "manager", "reimport": "false"},
            files={"file": (bank_csv.name, bank_csv.read_bytes(), "text/csv")},
        )
        self.assertEqual(imported.status_code, 200, imported.text)
        self.assertEqual(imported.json()["accepted"], 2)
        bank_rows = self.client.get("/api/bank").json()
        self.assertEqual(bank_rows["total"], 2)
        reconciled = self.client.post("/api/bank/reconcile", json={"actor": "manager", "tolerance": 1.0, "days": 3})
        self.assertEqual(reconciled.status_code, 200, reconciled.text)
        self.assertIsInstance(reconciled.json()["matches"], int)
        denied_bank = self.client.post(
            "/api/bank/import",
            data={"actor": "second", "reimport": "false"},
            files={"file": (bank_csv.name, bank_csv.read_bytes(), "text/csv")},
        )
        self.assertEqual(denied_bank.status_code, 404)  # deactivated above

    def test_unknown_api_path_returns_json_404(self):
        for response in (
            self.client.get("/api/does-not-exist"),
            self.client.post("/api/does-not-exist", json={}),
        ):
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.json()["error"]["code"], "not_found")

    def test_validation_errors_use_one_json_shape(self):
        response = self.client.post("/api/review", json={"id": 0, "reviewer": "", "disposition": "unknown", "note": ""})
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["error"]["code"], "validation_error")


class DemoSeedContractTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.db = Path(self.directory.name) / "demo.db"
        self.client = TestClient(create_app(self.db))

    def tearDown(self):
        self.client.close()
        self.directory.cleanup()

    def test_demo_seed_creates_only_synthetic_workflow_state(self):
        response = self.client.post("/api/demo/seed")
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertTrue(payload["synthetic"])
        self.assertEqual(payload["accepted"], 400)
        self.assertEqual(payload["rejected"], 0)
        self.assertAlmostEqual(payload["debits"], 3496407.62, places=2)
        self.assertEqual(payload["credits"], 0)
        self.assertEqual(payload["reviews"], 0)
        self.assertGreater(payload["run_id"], 0)
        self.assertIn("Synthetic", payload["engagement"]["client"])

        store = Store(str(self.db))
        self.assertEqual(store.conn.execute("SELECT COUNT(*) FROM ledger_entries").fetchone()[0], 400)
        self.assertEqual(store.conn.execute("SELECT COUNT(*) FROM reviews").fetchone()[0], 0)
        store.close()

        repeated = self.client.post("/api/demo/seed")
        self.assertEqual(repeated.status_code, 409, repeated.text)
        self.assertEqual(repeated.json()["error"]["code"], "conflict")


if __name__ == "__main__":
    unittest.main()
