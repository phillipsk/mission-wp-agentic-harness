# Mission Church Website — Event Taxonomy, Editorial Rules & Nuances

Every WordPress event, post, flyer, or calendar reconciliation across **Gmail (`${OPERATOR_EMAIL}`)**, **BAND (`band.us/band/${BAND_KEY}`)**, **WordPress (`missionchurchcooljc.com`)**, and **Cloud Run (`${PUBLIC_BASE_URL}`)** MUST obey these rules:

---

## 1. Dual Human-in-the-Loop Approval Gate (Mandatory)

1. **Session-Based Visual & Content Approval Gate (Interactive Antigravity Chats):**
   - **NEVER** upload an AI-generated or AI-edited image directly to WordPress without first presenting visual samples inside the session / Living Dashboard:
     - **Option Original** (existing WordPress image or official BAND/Constant Contact flyer),
     - **Two AI / Polished Variations** (when new/refreshed visuals are helpful),
     - **Estimated Per-Image Cost** (or confirmation of `$0.00` reuse from WordPress Media Library).
   - Reuse existing curated WordPress Media Library assets (`wp-content/uploads/2026/11/...`, `2026/12/...`) wherever fitting before generating net-new graphics.
2. **Email Approval Gate (Autonomous Cloud Run Triage):**
   - `cloud-orchestrator/sync-pipeline.js` stages drafts with **Option A (Original Flyer)** and **Option B (Gemini AI Graphic)** and sends a signed 1-click approval email to `${OPERATOR_EMAIL}` (loaded from `harness.local.json` / env). Nothing auto-publishes unattended.

---

## 2. Public vs. Internal / Preliminary Event Matrix

| Category | Publish Target | Policy & Verified Nuances |
| :--- | :--- | :--- |
| **Routine Weekly Services** (`Sunday Worship 12 PM`, `Sunday School 10:30 AM`, `Sanctuary Prayer 10 AM`, `Monday Prayer 6:30 AM`, `Tue–Thu Prayer Line 7 AM`, `Tuesday Bible Study 7:30 PM`, `Covenant Partners 1st Sun 7 AM`) | **M.E. Calendar Repeating Series ONLY** | Managed via active MEC recurring posts (`#5819`, `#3986`, `#1449`, `#3601`, `#4182`, `#3187`). **Do NOT** spam Homepage Posts with routine weekly reminders. **Covenant Partner** Google Form lives inside MEC `#3187` description—do NOT create a separate standalone homepage post. |
| **Bi-Monthly / Monthly Prayer Series** (`Virtual Friday Prayer` 1st/3rd Fri `8 PM`, `4th Tuesday Divided Prayer Rooms` `6:45 PM–7:15 PM`, `Separate Brotherhood & Sisterhood Quarterly Prayers` `8 PM`) | **MEC Event** + **Scheduled / Staged Homepage Post** | Keep active on `/mission-events/`. For **4th Tuesday Divided Prayer Rooms** (`#5250`), always include all 3 active Zoom links + passcodes (*Ministry*, *Singles/Marriage/Family*, *Youth*) and congregational prayer encouragement copy. Schedule Homepage posts (`#8393`) ~5–7 days prior during busy holiday months (e.g., `2027-01-19` for `2027-01-26`). For **Separate Brotherhood & Sisterhood Quarterly Prayers**, publish as **ONE combined event & post** noting divided virtual sessions and instructing members to **check their email for separate Zoom links** (even if Sisterhood later confirms a Saturday breakout). |
| **Monthly Outreach** (`Shepherd's Kitchen` 1st Sat `9:15 AM–10:45 AM`, `Tabitha's Closet`, `Counseling Ministry` last Fri `8 PM`) | **MEC Event** + **Scheduled/Seasonal Post** | **Shepherd's Kitchen** public distribution ends at **`10:45 AM (While Supplies Last)`** (`8:15 AM` is volunteer setup / cleanup window — keep setup time labeled separately so guests don't arrive an hour early; always double-check holiday-adjacent Saturdays like `Jan 2, 2027` when December calendar prints `January (TBA)`). Counseling Ministry copy links to unified public intake Google Form and `/ministries/`. |
| **Youth & Seasonal Fellowships** (`Plugged In: Teen & Young Adult Fellowship`, `ABYPU Service`, `Candlelight Concert`, `Family & Friends 5th Sunday`, `Christmas Bake Sale`, `Watch Night`) | **MEC Event + Post** (after confirmation) | **`Plugged In`** skips holiday Fridays (do **NOT** publish on Christmas Dec 25; stage MEC `#3736` + Draft Post for Jan 22, 2027 and hold Draft until confirmed). **`Family & Friends 5th Sunday`** shifts to cozy indoor fellowship / board games themes during winter months (Jan). **`Christmas Bake Sale`** is bundled into the Christmas Sunday Worship post/event (`#8913`/`#8916`). |
| **Abundant Life Groups** | **Pages/Ministries (`/ministries/`) Only** | Runs **Summer Only** (announcement posted late June / early July). Never list inactive off-season Zoom tables on main calendars. |
| **Internal Meetings & Preliminary Docs** (`Church Staff Meeting`, `Deacons`, `Trustee Board`, `Missionary/Brotherhood/Sisterhood Dept Mtgs`, `Nurturing Moms`, `Ushers/Greeters`, `Music Rehearsals`, `Preliminary Staff Calendar Google Docs`) | **NEVER Publish Publicly** | Trash or hold strictly off public `/mission-events/` and Homepage. |

---

## 3. Holiday Overrides & Calendar Discrepancy Checks

- **No-Service Holidays:** Explicitly suppress repeating Friday/weekly events on holidays marked **No Service** on the official church calendar:
  - **Christmas Day (`Dec 25`)** — No service (check both WordPress MEC `#5837` exceptions and BAND Calendar auto-repeats).
  - **New Year's Day (`Jan 1`)** — No service (`2027-01-01` explicitly excluded in MEC `#5837` Exceptional Days).
- **Pre-Staging Rule for Next Year / Upcoming Month:** Before finalizing next-month events from preliminary staff docs, check date/time alignment (e.g., *Jan 8 vs Jan 9 Sisterhood Prayer*, *Jan 2 holiday-adjacent Shepherd's Kitchen vs "January (TBA)"*, *8:15 AM setup vs 9:15 AM–10:45 AM public distribution*) and stage as **WP Drafts** (`post` + `mec-events`) for pastoral/operator review first.

---

## 4. Privacy, Flyer-Only Artwork & Media Lake Rules

- **Strict Zero-People / Zero-Children Rule (Featured Images):** **NEVER** use candid photos of children, youth, or congregation members as Featured Images on MEC Events or Homepage Posts. **Use designed promotional church flyers / stock graphics ONLY.**
- **Matching Event + Post Artwork & Emailed Flyer Swap:** Always assign the **same flyer graphic** to both the Calendar Event (`mec-events`) and Homepage Post (`post`). Reusable placeholders stored in `gs://${GCS_MEDIA_BUCKET}/placeholders/` hold the slot cleanly; inspect & replace old baked-in dates (e.g., `2026` → `2027`), and swap in official emailed flyers if ministry leaders send one closer to the event date.
- **Dedicated GCS Media Asset Library (`Isolated`):** `gs://${GCS_MEDIA_BUCKET}` stores `wp-media-archive/`, `mac-downloads-curated/`, `placeholders/`, `config/harness.local.json`, `reports/`, and `catalog/media-asset-catalog.json` (search `context/media-asset-catalog.json` before creating new visuals). Keep automated Cloud Run paid Gemini image generation **paused (`$0.00`)**.
- **Visual Previews Mandatory:** Whenever referencing WP Media IDs or proposing flyer options in chat or the Living Dashboard, always embed real visual thumbnails.
- **Clergy Preserved / Exact Spelling / Lay Members Redacted:** Preserve named clergy and platform speakers (*Bishop*, *Apostle*, *Pastor*, *Elder*, *First Lady*, *Minister*, *Missionary*, *Deacon*, *Evangelist*). Always spell the Pastor's name **`Bishop Malcolm D. Mitchell`** (middle initial **`D.`**, **NEVER** `O.`) and the Founder's name **`Apostle Henry A. Moultrie, II`** across all posts, events, flyers, and alt text. Visually inspect candidate images before trusting `contains_people_or_children_flag` in `context/media-asset-catalog.json` (audit Dec 2026 caught false negatives `#8920`, `#1625`, `#1618`). Strip regular lay member phone numbers, personal emails, or internal coordinator logistics (`"Please see Sister X"`) → replace with official church office (`${CHURCH_SENDER_EMAIL}` / `${CHURCH_PUBLIC_PHONE}`) unless explicitly instructed otherwise.
- **Asset URL Preservation:** Never rename existing `/wp-content/uploads/2026/11/` URLs hardcoded in Elementor Custom Code `#8871`. Never delete live custom Featured Images added by Kevin (`2026/12/...`).
- **PDF Attachment Hygiene:** When asking church leadership to refresh recurring annual PDFs (e.g., *365-Day Bible Reading Plan*), retire/trash the stale WP draft and attach the reference PDF directly in the email draft rather than exposing old public WordPress URLs.

---

## 5. Homepage Post Ordering, Auto-Expiration & Evergreen Backfill Rule

- **Never Delete Past Event Posts:** Keep completed event posts (`post`) published in the WordPress archive rather than deleting or trashing them.
- **Auto-Expire Date-Specific Posts (`expiresAt`):** Set `expiresAt` (`mission_expires_at` meta via `POST /wp-json/mission/v1/publish`) to the **day after the event (`YYYY-MM-DD`, ET)**. Bridge `v1.2.0` hides expired posts from the public Homepage post grid automatically at midnight ET (and triggers an hourly cache check flush) while leaving blog archives & direct permalinks HTTP 200. Evergreen backfill posts carry **no** `expiresAt`.
- **Upcoming Priority First (4 Homepage Cards):** Order the 4 Homepage Post cards so the **soonest upcoming event** always sits in slot `#1` (via newest `post_date`).
- **Evergreen Backfill:** When fewer than 4 upcoming events are published, backfill the remaining slots (up to the last 3 cards) with generic evergreen church posts:
  - *2026 Building Fund Pledge* (`#8516`, flyer `#8519`)
  - *BAND App!* (`#5653`, flyer `#8784`)
  - *Next Steps Class* (`#8799`, flyer `#8783`)
  - *Do NOT create standalone Covenant Partner homepage posts* (kept inside MEC `#3187` per Section 2).
- **Scheduled-Post Ordering:** Scheduled future posts (e.g., `#9022` on Dec 26, `#8997` on Dec 28) naturally sort above earlier events until expired/passed; adjust `post_date` only if needed to highlight an imminent event.


---

## 6. Lossless `Private` Archival Policy & Master Dispatch Deduplication Gate

- **Lossless Archival (Prefer `private` Over Trash):** Retain completed historical events, superseded announcements, and expired recurring MEC entries for prior reference by setting WordPress status to **`private`** rather than trashing/deleting (keeps them out of public pages, feeds, calendar, and search while preserved in WP Admin). Only trash clearly erroneous/empty duplicate drafts.
- **Zero-Token Pre-AI Deduplication Engine (`dedup-engine.js`):**
  - **Stage 1 (Pre-AI, `0` Gemini tokens):** Blocks internal never-publish meetings, BAND recap digests/late reminders, approval self-loops, routine recurring weekly reminders (unless material override keywords appear — including `snow`, `heating`, `heat`, `boiler`, `furnace`, `emergency`, cancellations, reschedules, or any **`Sunday` + `virtual`/`Zoom`** notice, which bypass all pre-AI/burst/recurring skips), and repeated Constant Contact flyers, attached image hashes, normalized body fingerprints, or normalized subjects seen within the `21`-day cooldown window (`DEDUP_COOLDOWN_DAYS`). Any non-Sunday email containing **`virtual`** bypasses routine-recurring skip so net-new virtual services surface for approval while already-received repeats are still deduplicated at `0` tokens by `dispatchRegistry`.
  - **Stage 2 (Semantic Master Table Gate, before image gen & approval email):** Matches against `event_dispatch_registry` (`dispatchRegistry`) by canonical event key (`title::YYYY-MM-DD`) and token similarity across ALL statuses (`pending_approval`, `emailed`, `approved_feed`, `published_wp`, `staged_wp_draft`, `approved_for_wp`, `rejected`). Blocks repeats with identical material facts (`startDate`, `startTime`, `endTime`, `location`, `zoomUrl`), while allowing genuine changes through tagged `[UPDATE]`.
  - Admin visibility: inspect live counters (`skippedPreAi`, `skippedPostAi`, `skippedRoutinePreAi`, `skippedInternalPreAi`, `materialUpdatesAllowed`, `estimatedTokensSaved`, `recentSkipped`) via `GET /api/admin/dispatch-registry`.
