# Harness Reports & Architecture Guides

- **`MissionChurch-Systems-Design-Interview-Guide.html`** — Public, sanitized architectural walkthrough covering the WordPress + Cloud Run agentic harness, Dual Approval Gate, PII sanitization, HMAC-SHA256 REST bridge, and production Pub/Sub incident post-mortem.
- **Private Operational Reports (Local + Private GCS Only):** Live operational dashboards (`mission-church-living-dashboard.html`) and site plugin/draft audits (`deactivated-plugins-and-drafts-report.html`) are intentionally excluded from Git via `.gitignore` and stored in private Google Cloud Storage (`gs://${GCS_MEDIA_BUCKET}/reports/`).

To pull the latest private reports locally (for authorized maintainers):

```bash
gcloud storage cp "gs://$(jq -r .gcsMediaBucket harness.local.json)/reports/*.html" reports/
```
