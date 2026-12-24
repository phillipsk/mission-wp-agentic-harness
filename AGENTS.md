# AGENTS.md — Generalized AI Agentic WordPress Harness

This file defines the cross-agent contract for **Antigravity**, **OpenAI Codex**, **Claude Code**, and any `AGENTS.md`-compatible AI coding agent managing a live **WordPress + Elementor + Modern Events Calendar (MEC)** site through this harness.

The repository uses **Mission Church COOLJC** (`https://missionchurchcooljc.com`) as a production case study while keeping all private operational identifiers, Zoom room credentials, operator emails, and GCP project IDs externalized to gitignored local config (`harness.local.json`), environment variables, **GCP Secret Manager**, and a private **Google Cloud Storage** bucket.

---

## 1. The 5-Layer Context Engineering Pattern

Instead of fine-tuning a model or relying on ad-hoc chat prompts, agents load five versioned context layers in order:

| Layer | Location | Role |
| :--- | :--- | :--- |
| **1. Agent Contract & Safety Rules** | `AGENTS.md` / `CLAUDE.md` + workspace `.agents/rules/` | Execution loop, Dual Approval Gate, zero lay-PII & zero secret-commit rules. |
| **2. Domain Knowledge Base & Taxonomy** | `context/event-taxonomy-and-rules.md` + `context/ministry-knowledge-base.json` | Machine-readable rules separating routine recurring series, dated special events, announcements, holiday overrides, and internal never-publish items. |
| **3. Architecture Decision Records (ADRs)** | `context/ADRs/ADR-001` through `ADR-005` | Explains *why* past technical decisions were made (e.g., Head/Body custom code split, HMAC REST bridge vs. Application Passwords, flyer-only event media). |
| **4. Media & Private Config Lake** | `context/media-asset-catalog.json` + private `gs://${GCS_MEDIA_BUCKET}/` | Searchable catalog of reusable graphics + private GCS mirror of `config/harness.local.json` and `reports/`. |
| **5. Local Operational Config (Gitignored)** | `harness.local.json` *(copied from `harness.config.example.json`)* | Holds live operator emails, GCP project/bucket IDs, BAND group ID, Cloud Run URL, and private room credentials outside Git. |

---

## 2. Public vs. Private Configuration Boundary

**Never commit real operator emails, GCP project IDs, Cloud Run service hashes, BAND keys, Zoom passcodes, or local home paths to Git.**

1. **Local runtime config (`harness.local.json`, mode `0600`, gitignored):**
   - Copy `harness.config.example.json` to `harness.local.json` or sync your team's private config & reports from GCS using `scripts/sync-harness-config.sh`:
     ```bash
     ./scripts/sync-harness-config.sh pull gs://YOUR_PRIVATE_BUCKET
     # Subsequent pulls/pushes/status checks read gcsMediaBucket from harness.local.json automatically:
     ./scripts/sync-harness-config.sh status
     ./scripts/sync-harness-config.sh push
     ```
2. **Runtime secrets:**
   - Stored exclusively in **GCP Secret Manager** (`MISSION_APPROVAL_SECRET`, Gemini API keys, Gmail OAuth refresh tokens) and fetched at runtime by `scripts/wp-media-upload.py` or Cloud Run.
   - Never print, log, or echo resolved secret values.
3. **Private operational reports:**
   - Live executive dashboards and plugin audit HTML reports live in `reports/` locally (gitignored) and are backed up in private GCS (`gs://${GCS_MEDIA_BUCKET}/reports/`).

---

## 3. Mandatory Agent Safety Gates

1. **Dual Human-in-the-Loop Approval Gate (`ADR-004`):**
   - **Interactive sessions:** Before uploading any new or AI-edited graphic to WordPress, present real visual thumbnails side-by-side (Original + variations + per-image cost or `$0.00` reuse note) and wait for explicit approval.
   - **Background Cloud Run triage:** Emails an HTML preview card with HMAC-SHA256 signed 1-click **Approve & Publish** / **Draft** / **Reject** links; nothing publishes unattended.
2. **Flyer-Only Event Media & Privacy (`ADR-005`):**
   - Never use candid photos of children, youth, or congregation members as Featured Images on Calendar Events (`mec-events`) or Posts (`post`).
   - Assign the exact same approved flyer/stock graphic to both the Event and its paired Post.
   - Preserve clergy/speaker names; strip lay participant personal phone numbers/emails using `sanitizePublicCopy()` in `cloud-orchestrator/wordpress-publisher.js`.
3. **API & Headless-First Operations (Browser as Fallback Only):**
   - **Default to HMAC REST & CLIs (no `/wp-admin` login required):** Use `GET /wp-json/mission/v1/inventory` (or public `GET /wp-json/wp/v2/...`) for scans, `scripts/wp-media-upload.py` for approved media uploads, `POST /wp-json/mission/v1/publish` for creating/updating Posts and single-date MEC Events (plus Featured Image swaps, `postDate` ordering, and cache flushes), and `npm --prefix scripts/responsive-qa run audit` for responsive QA (**run from one chat/process at a time** so `reports/responsive-ui-audit/` outputs do not collide). `wordpress-plugin/mission-church-cloud-sync.php` (`v1.2.0`) also defines `/wp-json/mission/v1/snippets`, `/cache/flush`, `action: "trash"` / `"untrash"`, and MEC `notInDays` / `advancedDays` updates once pasted into WP Code Snippets.
   - **Browser fallback only:** Use a browser session only when an endpoint is unavailable (e.g., returns `404` before `v1.2.0` is pasted into Code Snippets) or for visual Elementor layout edits, plugin updates, and third-party UIs without APIs. Check login status first and **prompt the user to sign in via the browser pane** if redirected to `/wp-login.php`.
4. **Pre-Commit Hygiene Guard:**
   - Always run `python3 scripts/verify_public_hygiene.py` before committing or pushing.

---

## 4. Standard Execution Loop

1. **Orient:** Read `context/README.md`, `context/rolling-backlog.md`, `context/event-taxonomy-and-rules.md`, `context/ministry-knowledge-base.json`, and relevant `context/ADRs/ADR-*.md`. Load `harness.local.json` (if present) for live endpoints and account IDs.
2. **Media Reuse First:** Search `context/media-asset-catalog.json` (`$0.00` existing WordPress Media Library or curated assets) before creating new visuals.
3. **Upload Visually Approved Flyers:** Use the zero-prompt HMAC media sideloader:
   ```bash
   python3 scripts/wp-media-upload.py \
     --item "/path/to/flyer.jpg|event-flyer.jpg|Event Title"
   ```
   *(Reads `wpPublishEndpoint`, `approvalSecretName`, and `gcpProjectId` from `harness.local.json` or env vars.)*
4. **WordPress / Elementor / MEC Updates:** Apply sitewide CSS/JS parity via `wordpress-ui/mission-elementor-ui-overhaul.html`, verify MEC repeating rules & exceptions, purge caches, and run the automated 18-page responsive QA suite across mobile (`390x844`), tablet (`768x1024`, `1024x768`), and desktop (`1440x900`):
   ```bash
   npm --prefix scripts/responsive-qa run audit
   ```
5. **Verify Before Commit:**
   ```bash
   python3 scripts/verify_public_hygiene.py
   node --check cloud-orchestrator/dedup-engine.js cloud-orchestrator/sync-pipeline.js cloud-orchestrator/wordpress-publisher.js
   node scripts/test-dedup-engine.mjs
   python3 -m py_compile scripts/wp-media-upload.py scripts/verify_public_hygiene.py
   ```
