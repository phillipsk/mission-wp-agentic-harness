# Agentic WordPress Harness (AI-Orchestrated CMS & Cloud Sync)

> **Generalized AI Agentic Harness for WordPress** — enabling **Antigravity**, **OpenAI Codex**, **Claude Code**, and **Google Cloud Run + Gemini** to safely manage WordPress content, Modern Events Calendar schedules, Elementor UI parity, and media pipelines through structured context engineering, human-in-the-loop approval gates, and an HMAC-SHA256 REST bridge.
>
> **Production Case Study:** Built and battle-tested for **Mission Church COOLJC** ([`https://missionchurchcooljc.com`](https://missionchurchcooljc.com)).

[![Agent Contract: AGENTS.md](https://img.shields.io/badge/Agent_Contract-AGENTS.md-2563eb?style=flat-square)](./AGENTS.md)
[![Claude Digest: CLAUDE.md](https://img.shields.io/badge/Claude_Digest-CLAUDE.md-7c3aed?style=flat-square)](./CLAUDE.md)
[![Systems Design Guide](https://img.shields.io/badge/Architecture-Interview_Guide-0f766e?style=flat-square)](./reports/MissionChurch-Systems-Design-Interview-Guide.html)

---

## Why an "Agentic WordPress Harness"?

When organizations already rely on **WordPress + Elementor + Modern Events Calendar (MEC)**, forcing a full custom rewrite often creates editorial friction and committee churn. Instead, this repository **wraps** an existing WordPress site in a structured, multi-agent harness:

1. **Context Engineering Over Ad-Hoc Prompting (`context/` + `AGENTS.md` + `CLAUDE.md`):**
   - Agents load versioned event taxonomies, holiday exclusions, lay-PII redaction rules, media asset catalogs, and **Architecture Decision Records (`ADR-001`–`ADR-005`)** so every session respects past engineering and editorial decisions.
2. **Automated Cloud Triage + Human-in-the-Loop Gate (`cloud-orchestrator/`):**
   - Watches Gmail bulletins, monthly calendars, and BAND community updates via **Cloud Scheduler + Gmail Pub/Sub**.
   - **Gemini 2.5 Flash** classifies each entry into `recurring_event` *(skipped to avoid weekly spam)*, `special_event` *(Post + MEC Calendar)*, or `announcement_post` *(Post only)*, redacts lay member contact details while preserving clergy/speakers, and emails **HMAC-SHA256 signed 1-click approval links** to the site operator.
3. **HMAC-SHA256 WordPress REST Bridge (`wordpress-plugin/mission-church-cloud-sync.php`):**
   - Many managed WordPress hosts strip standard Application Passwords via MU-plugins, and MEC's default REST endpoint omits schedule metadata. This lightweight PHP bridge verifies `X-Mission-Signature` (`hash_equals`) and atomically sideloads media, creates `wp_posts`, and populates `wp_mec_events` + `wp_mec_dates`—without requiring FTP or cPanel access.
4. **Zero-Prompt Media Sideloader (`scripts/wp-media-upload.py`):**
   - Once flyers pass the **Session Visual Approval Gate (`ADR-004`)**, agents batch-upload approved images directly via the HMAC bridge (resolving `MISSION_APPROVAL_SECRET` at runtime from **GCP Secret Manager**).
5. **Version-Controlled Elementor UI Layer (`wordpress-ui/`):**
   - One Git-tracked CSS/JS enhancement script normalizes navigation bars, Ken-Burns hero sliders, mobile spacing, ministry tabs, and footer parity across pages without corrupting Elementor JSON templates.
6. **Public/Private Config Separation (`harness.config.example.json` + `scripts/verify_public_hygiene.py`):**
   - Live emails, GCP project/bucket IDs, BAND IDs, and private meeting credentials stay out of Git in gitignored `harness.local.json` (and private **Google Cloud Storage** + **GCP Secret Manager**), guarded by an automated pre-commit hygiene scanner.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Agents ["AI Agents & Context Layer"]
        CONTRACT["AGENTS.md &amp; CLAUDE.md<br/>+ context/ADRs &amp; Taxonomy"]
        TOOLING["Interactive Agents<br/>(Antigravity · Codex · Claude)"]
        UPLOADER["scripts/wp-media-upload.py<br/>(Runtime GCP Secret Manager)"]
    end

    subgraph CloudRun ["Google Cloud Run Orchestrator"]
        SCHED["Cloud Scheduler (*/15 min)<br/>+ Gmail Pub/Sub Push"]
        TRIAGE["Gemini 2.5 Flash Triage<br/>&amp; Lay-PII Sanitizer"]
        FS[("Cloud Firestore<br/>Idempotent State")]
    end

    subgraph Gate ["Dual Human-in-the-Loop Gate"]
        VISUAL["Session Visual Gate<br/>(Side-by-Side Thumbnails)"]
        EMAIL["Signed Approval Email<br/>(1-Click HMAC Links)"]
    end

    subgraph WordPress ["Target WordPress + Elementor + MEC"]
        BRIDGE["PHP HMAC REST Bridge<br/>/wp-json/mission/v1/publish"]
        DB["WP Media + wp_posts<br/>+ wp_mec_events / dates"]
        UI["Elementor Custom Code<br/>Unified Nav · Sliders · Parity"]
    end

    CONTRACT --> TOOLING
    TOOLING --> VISUAL
    VISUAL --> UPLOADER
    SCHED --> TRIAGE --> FS --> EMAIL
    UPLOADER -->|X-Mission-Signature HMAC| BRIDGE
    EMAIL -->|X-Mission-Signature HMAC| BRIDGE
    BRIDGE --> DB
    UI --> WordPress
```

---

## Quickstart: Adapt This Harness for Your Own WordPress Site

1. **Create or sync your local (gitignored) configuration:**
   ```bash
   cp harness.config.example.json harness.local.json
   chmod 600 harness.local.json
   # Or pull private config & reports from an existing private GCS bucket:
   ./scripts/sync-harness-config.sh pull gs://YOUR_PRIVATE_BUCKET
   ```
   Fill in your WordPress URL, operator email, GCP project ID, and private GCS bucket (use `./scripts/sync-harness-config.sh push` to back up edits to GCS).
2. **Install the HMAC REST bridge in WordPress:**
   - Add `wordpress-plugin/mission-church-cloud-sync.php` via Code Snippets or as a custom plugin and configure `MISSION_APPROVAL_SECRET` in WordPress + **GCP Secret Manager**.
3. **Customize your domain rules:**
   - Update `context/event-taxonomy-and-rules.md`, `context/ministry-knowledge-base.json`, and `context/ADRs/` for your organization's calendar policies and privacy rules.
4. **Point your AI agent at the harness:**
   - Open the repo in **Antigravity**, **Codex**, or **Claude Code**—the agent reads `AGENTS.md` / `CLAUDE.md` automatically.
5. **Run the responsive UI QA gate after UI/header changes:**
   ```bash
   npm --prefix scripts/responsive-qa run audit
   ```
   Checks 18 routes across 4 viewports (72 checks) plus live-vs-local CSS/JS parity. Runs automatically via [`.github/workflows/responsive-ui-audit.yml`](./.github/workflows/responsive-ui-audit.yml) on `wordpress-ui/**` and `scripts/responsive-qa/**` updates, manual dispatch, and weekly Monday cron (`0 13 * * 1`).
6. **Run the hygiene check before every commit:**
   ```bash
   python3 scripts/verify_public_hygiene.py
   ```

---

## Repository Structure

```text
mission-wp-agentic-harness/
├── AGENTS.md                                        # Universal agent contract (Codex / Antigravity / generic)
├── CLAUDE.md                                        # Concise Claude Code operational digest
├── README.md                                        # Architecture, case study & quickstart
├── harness.config.example.json                      # Safe template for gitignored harness.local.json
├── .gitignore                                       # Blocks harness.local.json, .env*, private reports & __pycache__
├── .github/workflows/
│   └── responsive-ui-audit.yml                      # CI audit on UI/QA changes, manual dispatch & weekly Monday cron
├── wordpress-plugin/
│   └── mission-church-cloud-sync.php                # Secret-free PHP HMAC REST bridge (/wp-json/mission/v1/publish & /backup)
├── wordpress-ui/
│   ├── mission-elementor-ui-overhaul.html           # Sitewide Elementor Custom Code CSS + JS overhaul engine
│   └── revisions/                                   # Versioned pre-change snapshots (v1–v6)
├── cloud-orchestrator/
│   ├── wordpress-publisher.js                       # Calendar/flyer Gemini triage, privacy redaction & WP bridge client
│   └── sync-pipeline.js                             # Gmail Watch, BAND ingest, approval emailer & recurring-event filter
├── scripts/
│   ├── responsive-qa/                               # Playwright 18-route × 4-viewport audit & live/local parity check
│   ├── wp-media-upload.py                           # Zero-prompt HMAC media uploader (Secret Manager + harness.local.json)
│   ├── sync-harness-config.sh                       # Sync gitignored harness.local.json & private reports with GCS
│   └── verify_public_hygiene.py                     # Automated scanner blocking PII, local paths & secrets in tracked files
├── context/
│   ├── README.md                                    # Context Engineering layer guide
│   ├── event-taxonomy-and-rules.md                  # Event categorization, holiday overrides & approval gate rules
│   ├── ministry-knowledge-base.json                 # Machine-readable schedule, taxonomy & media policy JSON
│   ├── media-asset-catalog.json                     # Searchable index of GCS media library assets
│   └── ADRs/                                        # Architecture & Editorial Decision Records (ADR-001 through ADR-005)
└── reports/
    ├── README.md                                    # Public vs. GCS-backed private reports guide
    └── MissionChurch-Systems-Design-Interview-Guide.html  # End-to-end architecture & Pub/Sub post-mortem deep dive
```

---

## Production Case Study Highlights (Mission Church COOLJC)

| Area | Before Harness | After Harness |
| :--- | :--- | :--- |
| **Security & Updates** | Outdated plugins & themes; legacy `Ekklesia360` admin errors | All plugins/themes current; **`0` known vulnerabilities** (`WPVulnerability`); `4` unused plugins retired cleanly |
| **Header & Hero Parity** | Inner pages placed nav *below* static thumbnails; stale 2022 flyers | **Unified Top Navigation Bar** above curated **Multi-Photo Ken-Burns Sliders** across inner pages |
| **Page-by-Page UX** | Mobile spacing collisions, 10 empty ministry tabs, footer/link drift | Clean mobile spacing, all 10 ministry tabs enriched, unified footer contact & HTTPS fixes |
| **Cloud Publishing Bridge** | Blocked by managed-host MU-plugin & read-only MEC REST endpoints | **HMAC-SHA256 `/wp-json/mission/v1/publish`** atomically sideloads media + writes `wp_posts`, `wp_mec_events`, `wp_mec_dates` |
| **Cost & Media Governance** | Ad-hoc manual uploads & paid API image generation | Reusable GCS Media Asset Lake + flyer-only child/privacy policy (`$0.00` reuse first) |

---

## Security & Public Hygiene

- Zero API keys, OAuth refresh tokens, WordPress credentials, or HMAC secrets are committed to this repository.
- Live operational identifiers (operator emails, GCP project/bucket names, BAND group ID, Zoom passcodes, local paths, and internal HTML audit reports) are externalized to gitignored `harness.local.json` and private Google Cloud Storage (`gs://<GCS_MEDIA_BUCKET>/`), verified via [`scripts/verify_public_hygiene.py`](./scripts/verify_public_hygiene.py).
