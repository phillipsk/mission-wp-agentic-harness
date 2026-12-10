# ADR-005: Flyer-Only Event Media Policy, Child Safety & Dedicated Mission Church GCS Lake

- **Status:** Accepted

## Context
During December 2026 / January 2027 pre-staging on `missionchurchcooljc.com`, two recurring editorial problems surfaced:
1. Automated/previous photo picks sometimes attached candid photographs of church congregants or youth/children (e.g., `#8889`, `#8881`) instead of Mission Church's designed promotional church flyers.
2. Reusing older stock flyers without visual inspection risked displaying stale dates baked inside the artwork (e.g., `JANUARY 23, 2026` or `APRIL 24, 2026`) or accumulating unindexed local assets on `~/Downloads`.
3. Running automated Cloud Run Gemini image generation on every announcement incurred per-image Gemini Developer API billing when Mission Church already owns hundreds of clean flyers and stock templates.

## Decision
1. **Strict Flyer-Only & Child/People Privacy Rule:**
   - **NEVER** attach candid photos of children, youth, or congregation members as Featured Images on Calendar Events (`mec-events`) or Homepage Posts (`post`).
   - Use **designed promotional church flyers / stock graphics ONLY** (typographic church flyers, ministry emblems, tabletop/seasonal illustrations).
2. **Same Flyer Across Calendar Event & Homepage Post + Emailed Flyer Swap:**
   - Both the MEC Event and its corresponding Homepage Post MUST use the **exact same Featured Image** so visitors see consistent artwork.
   - Stage reusable placeholders ahead of time for recurring/seasonal events, clearly marking date stamps and replacing them cleanly if ministry leads email an official custom flyer closer to the event date.
3. **Date-Stale Artwork Check:**
   - Always inspect historical flyer artwork visually before reusing it on WordPress. Prefer date-free templates (e.g., `#4625` / `#8508` *Counseling Ministry*, `2023/07/Shepherds-Kitchen.jpeg` crest, `4th-tuesday-prayer-rooms.png`) or generate an updated-date placeholder for session visual approval.
4. **Dedicated Mission Church GCS Media Asset Library (`Strict Bucket Isolation`):**
   - Bucket: `gs://<GCS_MEDIA_BUCKET>` (`project=<GCP_PROJECT_ID>`, `us-central1`, uniform bucket-level access, public-access prevention).
   - Strictly isolated from BibleBible's buckets (`gs://biblebible-shorts`, `gs://inhouse-words-lake`).
   - Organized folders:
     - `wp-media-archive/` — Full backup mirror of reachable WordPress Media Library assets.
     - `mac-downloads-curated/` — Strictly filtered Mission Church flyers & church assets from operator `~/Downloads` (excluding non-church/personal files & secrets).
     - `placeholders/` — Approved & candidate reusable flyer-styled placeholders for recurring/seasonal church events.
     - `catalog/media-asset-catalog.json` — Searchable JSON index mirrored in `mission-wp-agentic-harness/context/media-asset-catalog.json`.
5. **Cloud Run Gemini Image Generation Paused & Visual Previews Mandatory:**
   - Keep automated paid Gemini API image generation **paused** (`$0.00`) in Cloud Run workflows in favor of Mission Church Media Lake lookup and deterministic branded templates.
   - Whenever referencing WordPress Media Library IDs or proposing flyer options in chat or the Living Dashboard, **ALWAYS embed real visual thumbnails** so reviewers never evaluate bare Media IDs blindly.
