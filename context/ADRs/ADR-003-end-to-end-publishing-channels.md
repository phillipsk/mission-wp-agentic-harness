# ADR-003: End-to-End Publishing Channels, WordPress REST Bridge & AI Image Costs

- **Status:** Accepted

## How the Harness Operates End-to-End

1. **Automated Background Ingestion (`Cloud Run` → `WordPress HMAC REST Bridge`):**
   - Cloud Scheduler (`*/15 min`) + Gmail Pub/Sub watch church emails, Constant Contact flyers, and BAND feeds (`cloud-orchestrator/sync-pipeline.js`).
   - Gemini (`gemini-2.5-flash`) classifies entries against church rules, strips lay PII while keeping clergy/speakers, generates dual preview visuals (`wordpress-publisher.js`), and emails an HMAC-signed approval card to `${OPERATOR_EMAIL}` (loaded from env / `harness.local.json`).
   - Clicking **Approve & Publish** sends an **HMAC-SHA256 signed `POST`** (`X-Mission-Signature` + `X-Approval-Secret`) directly to the WordPress Code Snippets PHP endpoint (`/wp-json/mission/v1/publish` defined in `wordpress-plugin/mission-church-cloud-sync.php`), which sideloads images and atomically writes `wp_posts`, `mec_events`, and `wp_mec_dates` database tables—bypassing Sharefaith MU-plugin blocks on WP Application Passwords and MEC's read-only REST limitations.
2. **Interactive Antigravity Sessions (`Native OAuth CLIs` + `HMAC Media Sideloader` + `Browser Subagent`):**
   - **Gmail (`gmail` CLI, `${OPERATOR_EMAIL}`) & Google Drive (`gdrive` CLI, `${DRIVE_ACCOUNT_EMAIL}`):** Cross-session persistent OAuth plugins cleanly inspect newsletters/calendars and draft correspondence (e.g., attaching archived PDFs to leadership) without stale local `.env.local` tokens.
   - **Headless HMAC REST Bridge & Sideloader (`GET /wp-json/mission/v1/inventory`, `scripts/wp-media-upload.py`, `POST /wp-json/mission/v1/publish`, plus `v1.2.0` routes `/snippets` & `/cache/flush`):** Primary zero-login path for WordPress operations. Reads endpoint/project defaults from gitignored `harness.local.json` (or env vars), resolves `MISSION_APPROVAL_SECRET` at runtime from GCP Secret Manager (`${GCP_PROJECT_ID}`, never printed or committed), and executes: inventory/draft/scheduled scans, batch uploading visually approved graphics (`createPost: false, createMecEvent: false` under `ADR-004`), creating/updating Posts and single-date MEC Events, swapping Featured Images, adjusting Homepage `postDate` ordering, and flushing caches. Bridge source `v1.2.0` (`wordpress-plugin/mission-church-cloud-sync.php`) also adds `GET`/`POST /snippets`, `POST /cache/flush`, `action: "trash"` / `"untrash"`, and MEC `notInDays` / `advancedDays` updates once pasted into WP Code Snippets.
   - **Built-in Browser Subagent (Fallback Only):** Use only when a bridge route returns `404` (before `v1.2.0` is pasted into Code Snippets) or for drag-and-drop Elementor visual layouts, plugin security updates, and third-party member UIs without APIs (e.g., BAND). Always check login status first and **prompt the user to sign in via the browser pane** if redirected to `/wp-login.php`. (If browser upload fallback is ever needed, batch all files in a single multi-file `setInputFiles([...])` call.)

## Direct Image & AI Visual Cost Structure
- **Reusing existing WordPress Media Library assets (`2026/11/...`, `2026/12/...`):** **`$0.00`** extra API cost.
- **Deterministic Branded SVG Banner Fallback (`wordpress-publisher.js`):** **`$0.00`** extra API cost.
- **Interactive Antigravity `image-generator` (during chat):** Covered by your **Antigravity subscription/session usage** (`$0.00` direct Gemini Developer API charge) for generating reusable flyer-styled placeholders (`placeholders/` in GCS).
- **Cloud Run Automated `gemini-2.5-flash-image` API (`wordpress-publisher.js`):** **PAUSED (`$0.00` in production)** as of Iteration v9 to avoid per-image billing (`~$0.039/image`) — Cloud Run prioritizes Mission Church GCS Media Asset Library lookup and zero-cost SVG/flyer reuse unless re-enabled explicitly.
