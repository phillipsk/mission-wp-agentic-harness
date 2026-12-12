# ADR-004: Dual Approval Gate (Session Visual Gate + Email Gate) & Privacy Policy

- **Status:** Accepted

## Context
During interactive WordPress maintenance, uploading a newly generated visual graphic directly without prior in-session preview bypasses human visual sign-off on style, representation, and AI image costs.

## Decision
1. **Session-Based Visual & Content Approval Gate:**
   - Whenever an interactive chat proposes uploading a **new or AI-modified image** to `missionchurchcooljc.com`, the agent MUST present **side-by-side visual samples** first (Original asset + two distinct variations + exact per-image cost) inside the chat/Living Dashboard before attempting any WP Media upload or Elementor/MEC publish.
   - Prefer reusing verified WordPress Media Library assets (`$0.00`) whenever appropriate.
2. **Email Approval Gate Preserved for Background Automation:**
   - Unattended Cloud Run jobs keep emailing the configured site operator (`${OPERATOR_EMAIL}`) with **Option A (Original)** vs **Option B (AI)** signed approval links before writing to WordPress.
3. **Drafting, Privacy & Document Hygiene:**
   - Preserve clergy/speakers; redact lay member personal phone numbers/emails/logistics.
   - Separate public visitor events from internal department/staff meetings and preliminary calendars under review.
   - Attach legacy reference PDFs directly to leadership review emails instead of exposing stale public WordPress attachment URLs.
