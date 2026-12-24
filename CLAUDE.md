# CLAUDE.md — Claude Code / Agent Digest

This file provides a fast operational entry point for Claude Code and other AI coding agents working in this repository. Canonical architecture and policy rules live in [`AGENTS.md`](./AGENTS.md) and [`context/ADRs/`](./context/ADRs/).

## Architecture at a Glance
- **Target CMS:** Managed WordPress + Elementor Pro + Modern Events Calendar (MEC).
- **PHP Sync Bridge (`wordpress-plugin/mission-church-cloud-sync.php`):** Exposes HMAC-SHA256 authenticated endpoints (`/wp-json/mission/v1/inventory`, `/publish`, and `/backup`) to scan published/draft/scheduled items, sideload media, create/update `wp_posts`, `wp_mec_events`, and `wp_mec_dates` atomically, reorder homepage `postDate`, and flush W3TC caches—bypassing managed-host blocks on WP Application Passwords.
- **Cloud Run AI Orchestrator (`cloud-orchestrator/`):** Watches Gmail + BAND feeds, classifies items (`recurring_event` | `special_event` | `announcement_post`), redacts lay PII via `sanitizePublicCopy()`, and sends HMAC-signed approval emails.
- **Sitewide UI Layer (`wordpress-ui/mission-elementor-ui-overhaul.html`):** Single version-controlled CSS/JS overhaul script loaded via Elementor Custom Code.
- **Context Engineering (`context/`):** Rolling project backlog (`context/rolling-backlog.md`), taxonomy rules, machine-readable policy JSON, media catalog index, and 5 ADRs (`ADR-001`–`ADR-005`).

## Config & Secrets (Public Repo Hygiene)
- Private operational settings (operator email, GCP project/bucket IDs, BAND group ID, Cloud Run URL, private room links) live **only** in gitignored `harness.local.json` (template: `harness.config.example.json`) or environment variables, and are backed up in private GCS (`gs://<GCS_MEDIA_BUCKET>/config/harness.local.json`).
- Runtime secrets (`MISSION_APPROVAL_SECRET`, Gemini/Gmail OAuth keys) live in **GCP Secret Manager** and are resolved at runtime—never printed or committed.

## Key Commands
```bash
# 1. Pull/check private local config & reports from private GCS (once authenticated)
./scripts/sync-harness-config.sh status
./scripts/sync-harness-config.sh pull

# 2. Verify no PII, local paths, or private IDs are staged/tracked
python3 scripts/verify_public_hygiene.py

# 3. Syntax-check orchestrator & Python tools
node --check cloud-orchestrator/sync-pipeline.js cloud-orchestrator/wordpress-publisher.js
python3 -m py_compile scripts/wp-media-upload.py scripts/verify_public_hygiene.py

# 4. Run 18-page responsive UI & header QA gate (also runs in CI via .github/workflows/responsive-ui-audit.yml)
npm --prefix scripts/responsive-qa run audit

# 5. Upload visually approved flyers via HMAC REST bridge (uses harness.local.json + Secret Manager)
python3 scripts/wp-media-upload.py --item "/path/to/flyer.jpg|flyer-slug.jpg|Flyer Alt Text"
```

## Non-Negotiable Rules
1. Never publish or upload net-new/AI-edited graphics without visual approval first (`ADR-004`).
2. Never attach candid photos of people/children to Calendar Events or Posts—flyers/stock graphics only, matching across Event & Post (`ADR-005`).
3. Never commit `harness.local.json`, `.env*`, `reports/mission-church-living-dashboard.html`, `reports/deactivated-plugins-and-drafts-report.html`, `reports/responsive-ui-audit/`, or `__pycache__/`.
4. Always pass `python3 scripts/verify_public_hygiene.py` before committing.
5. After `wordpress-ui/` or Elementor layout/header changes, run `npm --prefix scripts/responsive-qa run audit` (72 checks + live/local parity; automated in `.github/workflows/responsive-ui-audit.yml`).
6. **API & Headless-First, Browser Fallback Only:** Use `/wp-json/mission/v1/*`, `scripts/wp-media-upload.py`, and headless CLIs first (zero browser login; run Playwright QA from one chat at a time to avoid `reports/responsive-ui-audit/` collisions). Fall back to the browser subagent—and prompt the user to sign in via the browser pane if redirected to `/wp-login.php`—only for operations unsupported by the REST bridge (Elementor snippets/visual edits & CSS regeneration, MEC `Advanced` repeating/exception rules, trashing drafts until `wp_trash_post()` is added, plugin updates, and third-party UIs like BAND).
