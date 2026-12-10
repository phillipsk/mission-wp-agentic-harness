# ADR-002: Zero-FOUC Elementor Custom Code Split (`#8962` `<head>` + `#8871` `</body>`)

- **Status:** Accepted
- **Applies To:** `wordpress-ui/mission-elementor-ui-overhaul.html`

## Context
WordPress Custom Code injected solely at `</body> - End` caused a brief Flash of Unstyled Content (FOUC), where visitors briefly saw the old header/margins before JS-injected CSS loaded.

## Decision
Split CSS and DOM/navigation scripts cleanly across two Elementor Custom Code snippets:
1. **`#8962` (`<head>`, Priority `1`):** Pure CSS rules (`<style id="mission-cloud-ui-polish">`) establishing Calm Burgundy & Warm Gold design tokens, responsive grids, button contrast, and zero-overlap rules from initial paint.
2. **`#8871` (`</body> - End`, Priority `10`):** Progressive DOM polish script (`<script id="mission-cloud-ui-overhaul-script">`) enriching empty ministry accordions, unblocking stuck `.elementor-invisible` animations, normalizing links, and adding Scripture ribbons.

## Consequences
- Visitors see consistent Burgundy & Gold styling immediately on first paint.
- Every live snippet edit must be mirrored in `wordpress-ui/mission-elementor-ui-overhaul.html` (plus timestamped snapshot in `wordpress-ui/revisions/`), followed by Elementor CSS + W3 Total Cache purge.
