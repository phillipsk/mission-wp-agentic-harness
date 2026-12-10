# Mission Church Website — Event Taxonomy, Editorial Rules & Nuances

Every WordPress event, post, flyer, or calendar reconciliation across **Gmail (`${OPERATOR_EMAIL}`)**, **BAND (`band.us/band/<BAND_GROUP_ID>`)**, **WordPress (`missionchurchcooljc.com`)**, and **Cloud Run (`mission-church-web`)** MUST obey these rules:

---

## 1. Dual Human-in-the-Loop Approval Gate (Mandatory)

1. **Session-Based Visual & Content Approval Gate (Interactive Antigravity Chats):**
   - **NEVER** upload an AI-generated or AI-edited image directly to WordPress without first presenting visual samples inside the session / Living Dashboard:
     - **Option Original** (existing WordPress image or official BAND/Constant Contact flyer),
     - **Two AI / Polished Variations** (when new/refreshed visuals are helpful),
     - **Estimated Per-Image Cost** (or confirmation of `$0.00` reuse from WordPress Media Library).
   - Reuse existing curated WordPress Media Library assets (`wp-content/uploads/2026/11/...`, `2026/12/...`) wherever fitting before generating net-new graphics.
2. **Email Approval Gate (Autonomous Cloud Run Triage):**
   - `cloud-orchestrator/sync-pipeline.js` stages drafts with **Option A (Original Flyer)** and **Option B (Gemini AI Graphic)** and sends a signed 1-click approval email to `${OPERATOR_EMAIL}`. Nothing auto-publishes unattended.

---

## 2. Public vs. Internal / Preliminary Event Matrix

| Category | Publish Target | Policy & Verified Nuances |
| :--- | :--- | :--- |
| **Routine Weekly Services** (`Sunday Worship 12 PM`, `Sunday School 10:30 AM`, `Sanctuary Prayer 10 AM`, `Monday Prayer 6:30 AM`, `Tue–Thu Prayer Line 7 AM`, `Tuesday Bible Study 7:30 PM`, `Covenant Partners 1st Sun 7 AM`) | **M.E. Calendar Repeating Series ONLY** | Managed via active MEC recurring posts (`#5819`, `#3986`, `#1449`, `#3601`, `#4182`, `#3187`). **Do NOT** spam Homepage Posts with routine weekly reminders. **Covenant Partner** Google Form lives inside MEC `#3187` description—do NOT create a separate standalone homepage post. |
| **Bi-Monthly / Monthly Prayer Series** (`Virtual Friday Prayer` 1st/3rd Fri `8 PM`, `4th Tuesday Divided Prayer Rooms` `6:45 PM–7:15 PM`) | **MEC Repeating Event** + **Scheduled (`future`) Homepage Post** | Keep active on `/mission-events/`. For **4th Tuesday Divided Prayer Rooms** (`#5250`), always include all 3 active Zoom links + passcodes (*Ministry*, *Singles/Marriage/Family*, *Youth*) and congregational prayer encouragement copy. Schedule Homepage posts (`#8393`) ~5–7 days prior during busy holiday months (e.g., `2027-01-19` for `2027-01-26`) so seasonal posts stay uncluttered. |
| **Monthly Outreach** (`Shepherd's Kitchen` 1st Sat `8:15/9:15 AM`, `Tabitha's Closet`, `Counseling Ministry` last Fri `8 PM`) | **MEC Event** + **Scheduled/Seasonal Post** | Confirm exact Saturday opening window when publishing monthly flyers; Counseling Ministry copy links to unified public intake Google Form and `/ministries/`. |
| **Youth & Seasonal Fellowships** (`Plugged In: Teen & Young Adult Fellowship`, `ABYPU Service`, `Candlelight Concert`, `Family & Friends 5th Sunday`, `Christmas Bake Sale`, `Watch Night`) | **MEC Event + Post** (after confirmation) | **`Plugged In`** skips holiday Fridays (do **NOT** publish on Christmas Dec 25; stage/verify for Jan 22, 2027). **`Christmas Bake Sale`** is bundled into the Christmas Sunday Worship post/event (`#8913`/`#8916`) rather than duplicated unnecessarily. |
| **Abundant Life Groups** | **Pages/Ministries (`/ministries/`) Only** | Runs **Summer Only** (announcement posted late June / early July). Never list inactive off-season Zoom tables on main calendars. |
| **Internal Meetings & Preliminary Docs** (`Church Staff Meeting`, `Deacons`, `Trustee Board`, `Missionary/Brotherhood/Sisterhood Dept Mtgs`, `Nurturing Moms`, `Ushers/Greeters`, `Music Rehearsals`, `Preliminary Staff Calendar Google Docs`) | **NEVER Publish Publicly** | Trash or hold strictly off public `/mission-events/` and Homepage. |

---

## 3. Holiday Overrides & Calendar Discrepancy Checks

- **No-Service Holidays:** Explicitly suppress repeating Friday/weekly events on holidays marked **No Service** on the official church calendar:
  - **Christmas Day (`Dec 25`)** — No service (check both WordPress MEC `#5837` exceptions and BAND Calendar auto-repeats).
  - **New Year's Day (`Jan 1`)** — No service (verify MEC `#5837` `First Fri` rule adds exception date `2027-01-01`).
- **Pre-Staging Rule for Next Year / Upcoming Month:** Before finalizing next-month events from preliminary staff docs, check date/time alignment (e.g., *Jan 8 vs Jan 9 Sisterhood Prayer*, *8:15 AM vs 9:15 AM Shepherd's Kitchen*) and stage as **WP Drafts** (`post` + `mec-events`) for pastoral/operator review first.

---

## 4. Privacy, Assets & Document Rules

- **Clergy Preserved / Lay Members Redacted:** Preserve named clergy and platform speakers (*Bishop*, *Apostle*, *Pastor*, *Elder*, *First Lady*, *Minister*, *Missionary*, *Deacon*, *Evangelist*). Strip regular lay member phone numbers, personal emails, or internal coordinator logistics (`"Please see Sister X"`) → replace with official church office (`missionchurch1@gmail.com` / `(617) 863-6614`) unless explicitly instructed otherwise.
- **Asset URL Preservation:** Never rename existing `/wp-content/uploads/2026/11/` URLs hardcoded in Elementor Custom Code `#8871`. Never delete live custom Featured Images added by Kevin (`2026/12/...`).
- **PDF Attachment Hygiene:** When asking church leadership to refresh recurring annual PDFs (e.g., *365-Day Bible Reading Plan*), retire/trash the stale WP draft and attach the reference PDF directly in the email draft rather than exposing old public WordPress URLs.
