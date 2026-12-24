# Mission Church COOLJC — Project Knowledge Base, Event Rules & ADRs

Welcome to the institutional memory and decision registry for **Mission Church of Our Lord Jesus Christ** (`https://missionchurchcooljc.com`).

---

## Why This Structure ("Context Engineering" vs. Training an AI Model)

You do **not** need to train a custom AI model from scratch (which goes stale immediately and cannot reliably enforce exact Zoom room IDs, clergy titles, or holiday cancellations). Instead, modern AI engineering combines four complementary, Git-versioned layers:

| Layer | File / Location | Purpose & Plain-English Meaning |
| :--- | :--- | :--- |
| **1. Agent Rules & Local Config** | `.agents/rules/mission-church-context.md` + `harness.local.json` | Hard behavioral guardrails loaded automatically into every Antigravity/Codex/Claude session, paired with gitignored `harness.local.json` (and private GCS `config/harness.local.json`) for operator emails, BAND IDs, and Zoom passcodes. |
| **2. Domain Knowledge Base & Policy Catalog** | `context/event-taxonomy-and-rules.md` + `context/ministry-knowledge-base.json` | Single source of truth defining Mission Church ministries, schedule cadences, holiday "No Service" overrides, Zoom room credentials, and whether an announcement stays internal vs. public vs. scheduled (`future`). |
| **3. ADRs (Architecture & Editorial Decision Records)** | `context/ADRs/ADR-*.md` | Dated short records explaining **why** we made key technical or editorial decisions (e.g., why WordPress uses a Head/Body custom code split, why Cloud Run publishes via HMAC-SHA256 REST, and why events/posts require flyer-only graphics & dual approval). Prevents future chats from undoing past decisions! |
| **4. Media Asset Library & Catalog** | `gs://${GCS_MEDIA_BUCKET}` + `context/media-asset-catalog.json` | Dedicated Mission Church Google Cloud Storage archive (WP Media + curated church flyers + reusable placeholders + private `config/` & `reports/` backups), strictly isolated from other projects, with a searchable JSON index in Git. |
| **5. Living Project Dashboard** | `reports/mission-church-living-dashboard.html` *(gitignored; backed up in GCS `reports/`)* | One continuously refurbished executive dashboard keeping direct live website links, project-wide active follow-ups, visual media/placeholder previews, and an archive of past iterations (`v1`–`v9`). |

---

## Directory Map

```text
context/
├── README.md                                        # Terminology guide & reading order for new sessions
├── rolling-backlog.md                               # Single live backlog of open follow-ups, audits & housekeeping
├── event-taxonomy-and-rules.md                      # Detailed WordPress/MEC editorial, calendar, Zoom & privacy policy rules
├── ministry-knowledge-base.json                     # Machine-readable JSON consumed by agents & Cloud Run triage prompts
├── media-asset-catalog.json                         # Searchable index of WP Media Archive, curated Downloads & placeholders in GCS
└── ADRs/
    ├── ADR-001-agentic-wordpress-wrapper.md         # Wrapping live WordPress instead of migrating completely to custom HTML
    ├── ADR-002-zero-fouc-custom-code-split.md       # Separating <head> CSS (#8962) and </body> JS (#8871) in Elementor
    ├── ADR-003-end-to-end-publishing-channels.md    # HMAC REST Bridge vs Antigravity CLIs vs Browser Subagent + AI Image Costs
    ├── ADR-004-dual-approval-gate-and-privacy-policy.md # Session Visual Gate + Cloud Email Gate + Clergy/Lay Redaction
    └── ADR-005-flyer-only-media-and-gcs-lake.md     # Zero people/children photos on Events/Posts + Dedicated Mission GCS Lake
```
