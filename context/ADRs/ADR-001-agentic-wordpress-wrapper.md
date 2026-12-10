# ADR-001: Agentic WordPress Wrapper Architecture vs. Full Platform Replacement

- **Status:** Accepted (Ongoing)
- **Repos Affected:** `phillipsk/mission-wp-agentic-harness`, `phillipsk/mission-church-web`

## Decision
Keep `https://missionchurchcooljc.com` running on **WordPress + Elementor + Modern Events Calendar Lite**, and operate Google Cloud Run (`mission-church-web`) + Antigravity as an **agentic automation, triage, and UI enhancement wrapper** around WordPress rather than migrating public traffic away prematurely.

## Consequences
- Non-technical church administrators continue using familiar WordPress/Constant Contact/BAND tools without disruption.
- All automated event parsing, privacy redaction, design consistency, and multi-source calendar reconciliation remain version-controlled in GitHub inside `mission-wp-agentic-harness`.
- Existing media URLs (`/wp-content/uploads/...`) and live donations/handles stay preserved cleanly.
