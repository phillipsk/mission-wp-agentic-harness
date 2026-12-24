# Mission Church COOLJC — Rolling Project Backlog

Single Git-tracked list of open follow-ups, delegated audits, and housekeeping items across agent sessions (`Antigravity`, `Codex`, `Claude Code`). Keep all personal emails, private IDs, tokens, and local paths out of this file (private runtime values stay in gitignored `harness.local.json` and GCP Secret Manager).

**Last Updated:** December 24, 2026

---

## 1. Active / Upcoming Milestones

- [ ] **2027 Church Theme (after Dec 31 Watch Night / Jan 1, 2027):** Update `theme2027` in `context/ministry-knowledge-base.json` and site copy once **Bishop Malcolm D. Mitchell** announces the 2027 theme *(operator personal reminder set)*.
- [ ] **January 2027 Church Calendar Reconciliation:** Official Jan 2027 Church Calendar email had not arrived as of Dec 24, 2026. Reconcile against pre-staged Jan 2027 MEC events and scheduled posts once received.
- [ ] **Confirmed Youth Event Times (Currently All-Day TBA):**
  - *Plugged In: Teen & Young Adult Fellowship* (Fri, Jan 22, 2027 — MEC `#3736` / Post `#8993`)
  - *ABYPU Quarterly Youth Service* (Fri, Jan 29, 2027 — MEC `#9003` / Post `#9004`)
- [ ] **Post-Dec 31 Calendar Archive:** Archive Dec 2026 Calendar post `#8906` to `private` once Jan 2027 begins (it already auto-expires off the Homepage on `2027-01-01` via `mission_expires_at`).

---

## 2. Delegated Audits (Dedicated Chats)

- [ ] **Plugin, CVE & Full Security Sweep Audit:** Audit all active and deactivated WordPress plugins (necessity, overlap/bloat, latest versions, CVEs via WPVulnerability — specifically checking whether deactivated `FMS Forms Plugin v1.2.5` poses any security risk), WP core/themes, `mission/v1/*` HMAC enforcement, XML-RPC, REST user enumeration, security headers, and HTTPS/SSL.
- [ ] **Content & Event Intake Sources Audit:** Evaluate all **intake** channels feeding `missionchurchcooljc.com` (distinct from our working WordPress HMAC distribution API):
  - Gmail & Constant Contact (OAuth, Pub/Sub, dedup)
  - BAND App (non-admin ICS export vs. Open API if admin/API key is granted)
  - Facebook (`@missionchurchsomervillema` & Pantry FB) + Instagram (`@missionchurchofchrist`) via Meta Graph API
  - YouTube (`UC-WFNdLaIzvjKeXmXTfOf3A` RSS feed / Data API v3)
  - Other sources (Sharefaith Sermon Cloud, Google Drive staff docs, Fluent Forms / ministry Google Forms, GCS Media Asset Library)

---

## 3. Operator & Leadership Pending

- [ ] **Message Deacon Dennis (BAND Access / API Key):** Request BAND admin access or Open API key connection so BAND posts/events can sync directly to the website without relying on 10–15 min email reminders.
- [ ] **Desktop SkyDive BAND Audit (Optional):** Run `skydive-band-calendar-audit-prompt.md` from Desktop when ready; if a `webcal://api.band.us/ical?token=...` export link is returned, save it in gitignored `harness.local.json` as `"bandIcsUrl"`.
- [ ] **Elder Dennis J. Wright Replies:** Check operator Gmail for feedback on the **Privacy Policy** and **2027 Bible Reading Plan PDF**.
- [ ] **Virtual Prayer Zoom Passcode Policy:** Decide whether future virtual prayer posts (e.g., *Grace & Mercy Sweet Hour of Prayer* template) display the passcode publicly or direct visitors to check church email.
- [ ] **Fluent Forms `#3` Delivery Check:** Confirm the public church admin email receives live Contact Us notifications reliably.
- [ ] **Cloud Run Dispatch Registry Check (Optional):** Inspect `GET /api/admin/dispatch-registry` (when logged into the Cloud Run admin portal) to review skipped duplicate counts and estimated token savings.
- [ ] **Deactivated `FMS Forms Plugin` (`v1.2.5`):** Keep installed & deactivated as a local archival record unless the security sweep flags an active CVE or risk *(9 Apostle's Hour + 26 Prayer Team CSV exports already saved locally, mode `0600`)*.

---

## 4. Completed Recently (Dec 24, 2026)

- [x] Official Watch Night flyer uploaded (`#9040`), typo fixed (`Bishop Malcolm O. Mitchell` → `Bishop Malcolm D. Mitchell`) on Post `#8914` & MEC `#8917`, `2026 theme` preserved intact.
- [x] Homepage 4-card priority order live (`#8914` → `#8516` → `#5653` → `#8799`), past posts preserved (`private` / archive HTTP 200).
- [x] Bridge `v1.2.0` live on WP Code Snippets `#5` with zero-deletion Homepage `expiresAt` (`mission_expires_at` + hourly WP-Cron flush), `/cache/flush`, `action: "trash"/"untrash"`, MEC repeat/exception fields, and `_elementor_code` snippet support.
- [x] `expiresAt` applied to all 14 dated Dec/Jan posts (`#8914` & `#8906` expire `2027-01-01`; evergreen `#8516`, `#5653`, `#8799` carry no expiry).
- [x] `30` stale posts/MEC events archived losslessly to `private`; MEC `#4182` location clutter & 5 empty stray location terms cleaned up; Cloud Run `mission-church-web` verified with `ENABLE_GEMINI_IMAGE_GEN='false'`; `72/72` responsive QA PASS.
- [x] Exact clergy spelling, API/headless-first (browser fallback + login prompt), and Homepage Ordering/Auto-Expiration rules codified across workspace rules, `AGENTS.md`, `CLAUDE.md`, `ADR-003`, and `ministry-knowledge-base.json`.
