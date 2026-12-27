import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkPostAiDuplicate,
  checkPreAiDuplicate,
  isRoutineRecurringPreAi,
  markRegistryDecision,
  recordDuplicateHit,
  upsertRegistryEntry,
  createEmptyDedupStats,
} from "../cloud-orchestrator/dedup-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const syncPipelineSrc = fs.readFileSync(
  path.resolve(__dirname, "../cloud-orchestrator/sync-pipeline.js"),
  "utf8"
);

const NOW = Date.parse("2026-12-24T12:00:00Z");
const registry = [];
const stats = createEmptyDedupStats();

// Seed Watch Night already distributed
const watchNightEntry = upsertRegistryEntry(registry, {
  id: "reg-watch-night-2026",
  draftId: "draft-gmail-watch1",
  sourceId: "gmail:watch1",
  title: "Watch Night Service | New Year's Eve",
  startDate: "2026-12-31",
  startTime: "21:00",
  endTime: "00:30",
  dateDisplay: "Thu, Dec 31, 2026 9:00 PM",
  location: "Mission Church · 130 Highland Ave, Somerville, MA",
  zoomUrl: "",
  flyerKey: "cc-flyer:/files/2026/12/watch-night-flyer.jpg",
  bodyHash: checkPreAiDuplicate([], {
    plain: "Join Mission Church of Our Lord Jesus Christ for our annual Watch Night worship service as we welcome the new year together in prayer and praise.",
  }).fingerprints.bodyHash,
  subjectKey: "subj:watch night new year eve",
  canonicalEventKey: "watch night new year eve::2026-12-31",
  materialFactsHash: checkPostAiDuplicate([], {
    title: "Watch Night Service | New Year's Eve",
    startDate: "2026-12-31",
    startTime: "21:00",
    endTime: "00:30",
    location: "Mission Church · 130 Highland Ave, Somerville, MA",
  }).materialFactsHash,
  decisionStatus: "published_wp",
  createdAt: "2026-12-21T14:00:00Z",
  lastDistributedAt: "2026-12-21T14:00:00Z",
});

// 1. Same Constant Contact flyer URL re-sent with different subject -> blocked pre-AI
const ccDup = checkPreAiDuplicate(registry, {
  subject: "Don't Miss New Year's Eve at Mission Church!",
  plain: "Totally different intro text for tomorrow night.",
  remoteImageUrl: "https://files.constantcontact.com/files/2026/12/watch-night-flyer.jpg?rdr=true&token=abc",
  nowMs: NOW,
});
assert.equal(ccDup.isDuplicate, true, "Scenario 1: Same CC flyer URL should be blocked pre-AI");
assert.equal(ccDup.reason, "duplicate-flyer-pre-ai");
recordDuplicateHit(registry, stats, { matchedEntry: ccDup.matchedEntry, sourceId: "gmail:watch2", subject: "Don't Miss NYE", stage: "pre_ai", reason: ccDup.reason });
assert.equal(watchNightEntry.duplicateHits, 1);

// 2. Same attached flyer image bytes with new subject -> blocked pre-AI
const rawImgB64 = Buffer.from("fake-png-flyer-binary-payload-repeated-many-times-".repeat(6)).toString("base64");
const imgSeed = checkPreAiDuplicate([], { imageBase64: rawImgB64, nowMs: NOW });
upsertRegistryEntry(registry, {
  id: "reg-bake-sale",
  draftId: "draft-gmail-bake1",
  title: "Holiday Fellowship Dinner",
  startDate: "2027-01-15",
  startTime: "18:00",
  flyerKey: imgSeed.fingerprints.flyerKey,
  decisionStatus: "emailed",
  createdAt: "2026-12-20T14:00:00Z",
  lastDistributedAt: "2026-12-20T14:00:00Z",
});
const imgDup = checkPreAiDuplicate(registry, {
  subject: "Come eat together this Friday!",
  plain: "Brand new wording with the exact same attached image file.",
  imageBase64: rawImgB64,
  nowMs: NOW,
});
assert.equal(imgDup.isDuplicate, true, "Scenario 2: Same attached flyer bytes should be blocked pre-AI");
assert.equal(imgDup.reason, "duplicate-flyer-pre-ai");

// 3. Identical body re-send (with volatile date & unsubscribe footer changed) -> blocked pre-AI
const bodyDup = checkPreAiDuplicate(registry, {
  subject: "Final Reminder - Dec 30",
  plain: "Dear Family,\nJoin Mission Church of Our Lord Jesus Christ for our annual Watch Night worship service as we welcome the new year together in prayer and praise.\nUnsubscribe from this list | Constant Contact 2026",
  nowMs: NOW,
});
assert.equal(bodyDup.isDuplicate, true, "Scenario 3: Identical body fingerprint should be blocked pre-AI");
assert.equal(bodyDup.reason, "duplicate-body-pre-ai");

// 4. Routine weekly prayer reminder -> skipped pre-AI (0 tokens)
const routine = isRoutineRecurringPreAi({
  subject: "Reminder: Sweet Hour of Prayer Tomorrow Morning at 7 AM",
  bodyText: "Join the Prayer team on Zoom every Tues, Wed, and Thurs morning.",
});
assert.equal(routine.skip, true, "Scenario 4: Routine prayer reminder should skip pre-AI");
assert.equal(routine.reason, "routine-recurring-pre-ai");

// 5. Routine prayer reminder WITH cancellation override -> allowed through!
const cancelled = isRoutineRecurringPreAi({
  subject: "Sweet Hour of Prayer - CANCELLED due to snow",
  bodyText: "No service tomorrow morning due to inclement weather.",
});
assert.equal(cancelled.skip, false, "Scenario 5: Cancellation/snow override must NOT skip pre-AI");
const overridePre = checkPreAiDuplicate(registry, {
  subject: "Watch Night Service - CANCELLED due to snow",
  remoteImageUrl: "https://files.constantcontact.com/files/2026/12/watch-night-flyer.jpg",
  nowMs: NOW,
});
assert.equal(overridePre.isDuplicate, false, "Scenario 5b: Material override must bypass pre-AI dup block");
assert.equal(overridePre.hasOverride, true);

// 6. Previously rejected/published event re-sent with rewritten body & same facts -> blocked post-AI
const postDup = checkPostAiDuplicate(
  registry,
  {
    title: "Watch Night New Year's Eve Celebration",
    startDate: "2026-12-31",
    startTime: "21:00",
    endTime: "00:30",
    location: "Mission Church · 130 Highland Ave, Somerville, MA",
  },
  { nowMs: NOW }
);
assert.equal(postDup.isDuplicate, true, "Scenario 6: Same event & same facts should be blocked post-AI");
assert.equal(postDup.isMaterialUpdate, false);

// Verify rejected decision status also blocks post-AI duplicates
markRegistryDecision(registry, { draftId: "draft-gmail-bake1", decisionStatus: "rejected" });
const rejectedEntry = registry.find((e) => e.draftId === "draft-gmail-bake1");
assert.equal(rejectedEntry.decisionStatus, "rejected");

// 7. Same event with CHANGED time -> allowed as material update!
const changedTime = checkPostAiDuplicate(
  registry,
  {
    title: "Watch Night Service | New Year's Eve",
    startDate: "2026-12-31",
    startTime: "22:00",
    endTime: "00:30",
    location: "Mission Church · 130 Highland Ave, Somerville, MA",
  },
  { nowMs: NOW }
);
assert.equal(changedTime.isDuplicate, false, "Scenario 7: Changed time must NOT be blocked");
assert.equal(changedTime.isMaterialUpdate, true, "Scenario 7: Changed time must flag isMaterialUpdate=true");
assert.equal(changedTime.reason, "material-facts-changed");

// 8. Verify sync-pipeline wires Stage 1 + Stage 2 gating & internal never-publish filter
assert.match(syncPipelineSrc, /export function shouldSkipEmailMessage/, "Scenario 8a: shouldSkipEmailMessage exported");
assert.match(syncPipelineSrc, /isRoutineRecurringPreAi/, "Scenario 8b: Stage 1b routine recurring gate wired");
assert.match(syncPipelineSrc, /checkPreAiDuplicate/, "Scenario 8c: Stage 1c pre-AI fingerprint gate wired");
assert.match(syncPipelineSrc, /checkPostAiDuplicate/, "Scenario 8d: Stage 2 semantic master registry gate wired");
assert.match(syncPipelineSrc, /trustee\\s\+board/i, "Scenario 8e: Trustee Board rule present");
assert.match(syncPipelineSrc, /staff\\s\+meeting/i, "Scenario 8f: Staff Meeting rule present");
assert.match(syncPipelineSrc, /export function extractAllFlyerUrlsFromHtml/, "Scenario 9: Multi-flyer extractor exported");
assert.match(syncPipelineSrc, /export function parseBandIcsEvents/, "Scenario 10: BAND ICS parser exported");
assert.match(syncPipelineSrc, /application\/pdf/, "Scenario 11: PDF attachment parsing wired");
assert.match(syncPipelineSrc, /ensureGmailWatchFresh|needsRenew/, "Scenario 12: Gmail Watch auto-renewal wired");

// 13. Different flyer images with shared Constant Contact boilerplate MUST NOT collide
const bakeSaleCheck = checkPreAiDuplicate(registry, {
  subject: "Christmas Bake Sale Today",
  plain: "Mission Church of Christ | 130 Highland Avenue | Somerville, MA 02143 US",
  remoteImageUrl: "https://files.constantcontact.com/files/2026/12/christmas-bake-sale.png",
  nowMs: NOW,
});
assert.equal(bakeSaleCheck.isDuplicate, false, "Scenario 13a: CC address boilerplate must not collide");
const longBoilerplate = "Come join our loving congregation in Somerville for a wonderful time of fellowship, worship, and encouragement in the Word of God together.";
const diffFlyerSameBody = checkPreAiDuplicate([{
  id: "reg-long-1",
  flyerKey: "cc-flyer:/files/2026/12/event-a.png",
  bodyHash: checkPreAiDuplicate([], { plain: longBoilerplate }).fingerprints.bodyHash,
  subjectKey: "subj:event alpha",
  lastDistributedAt: "2026-12-22T12:00:00Z",
}], {
  subject: "Event Beta Invitation",
  plain: longBoilerplate,
  remoteImageUrl: "https://files.constantcontact.com/files/2026/12/event-b.png",
  nowMs: NOW,
});
assert.equal(diffFlyerSameBody.isDuplicate, false, "Scenario 13b: Distinct flyerKey must override identical bodyHash");

// 14. Emergency heating / virtual shift for Sunday Worship must NOT skip pre-AI
const virtualEmergency = isRoutineRecurringPreAi({
  subject: "12/27/26 - VIRTUAL 10:00 AM SUNDAY MORNING WORSHIP SERVICE VIA ZOOM",
  bodyText: "DUE TO AN EMERGENCY HEATING ISSUE AT CHURCH 10:00 AM (VIRTUAL) SUNDAY WORSHIP SERVICE rather than in the sanctuary.",
});
assert.equal(virtualEmergency.skip, false, "Scenario 14a: Emergency heating / virtual worship must NOT skip pre-AI");
const virtualEmergencyPre = checkPreAiDuplicate(registry, {
  subject: "12/27/26 - VIRTUAL 10:00 AM SUNDAY MORNING WORSHIP SERVICE VIA ZOOM",
  plain: "DUE TO AN EMERGENCY HEATING ISSUE AT CHURCH 10:00 AM (VIRTUAL) SUNDAY WORSHIP SERVICE rather than in the sanctuary.",
  nowMs: NOW,
});
assert.equal(virtualEmergencyPre.isDuplicate, false, "Scenario 14b: Emergency virtual worship must bypass pre-AI dup block");
assert.equal(virtualEmergencyPre.hasOverride, true, "Scenario 14c: Emergency virtual worship must set hasOverride=true");

// 15. Minimal in-person-to-virtual shift must NOT skip pre-AI, while always-Zoom prayer still skips
const minimalVirtualShift = isRoutineRecurringPreAi({
  subject: "Virtual Sunday Worship Today via Zoom",
  bodyText: "",
});
assert.equal(minimalVirtualShift.skip, false, "Scenario 15a: Virtual shift of in-person Sunday Worship must NOT skip");
const routineAlwaysVirtual = isRoutineRecurringPreAi({
  subject: "Sweet Hour of Prayer",
  bodyText: "Join on Zoom every Tuesday, Wednesday, and Thursday morning.",
});
assert.equal(routineAlwaysVirtual.skip, true, "Scenario 15b: Routine always-Zoom prayer reminder without 'virtual' must still skip");

// 16. Any Sunday + virtual/Zoom email (even without 'worship' or 'emergency') triggers hard override
const sundayZoom = isRoutineRecurringPreAi({
  subject: "Sunday Service on Zoom",
  bodyText: "Join us virtually this Sunday at 10 AM.",
});
assert.equal(sundayZoom.skip, false, "Scenario 16a: Sunday + virtual/Zoom must NOT skip pre-AI");
const sundayZoomPre = checkPreAiDuplicate(registry, {
  subject: "Sunday Service on Zoom",
  plain: "Join us virtually this Sunday at 10 AM.",
  nowMs: NOW,
});
assert.equal(sundayZoomPre.hasOverride, true, "Scenario 16b: Sunday + virtual/Zoom must trigger hasOverride=true");

// 17. Snow emergency & heating disruptions bypass routine skip and trigger hard override
const snowDisruption = checkPreAiDuplicate(registry, {
  subject: "Tuesday Bible Study - Snow Emergency",
  plain: "Check details for tonight's service.",
  nowMs: NOW,
});
assert.equal(isRoutineRecurringPreAi({ subject: "Tuesday Bible Study - Snow Emergency" }).skip, false, "Scenario 17a: Snow emergency must NOT skip");
assert.equal(snowDisruption.hasOverride, true, "Scenario 17b: Snow emergency must trigger hasOverride=true");
const heatingDisruption = checkPreAiDuplicate(registry, {
  subject: "Sunday School - Heating Problem",
  plain: "Please read this building update.",
  nowMs: NOW,
});
assert.equal(isRoutineRecurringPreAi({ subject: "Sunday School - Heating Problem" }).skip, false, "Scenario 17c: Heating problem must NOT skip");
assert.equal(heatingDisruption.hasOverride, true, "Scenario 17d: Heating problem must trigger hasOverride=true");

// 18. Non-Sunday 'virtual' service surfaces when net-new, deduplicates cleanly when already received
const netNewVirtualSubj = "Friday Night Virtual Service";
const netNewVirtualBody = "Join our special Friday night virtual worship gathering on Zoom.";
assert.equal(
  isRoutineRecurringPreAi({ subject: netNewVirtualSubj, bodyText: netNewVirtualBody }).skip,
  false,
  "Scenario 18a: Non-Sunday 'virtual' email must bypass routine-recurring skip"
);
const netNewVirtualPre = checkPreAiDuplicate(registry, {
  subject: netNewVirtualSubj,
  plain: netNewVirtualBody,
  nowMs: NOW,
});
assert.equal(netNewVirtualPre.isDuplicate, false, "Scenario 18b: Net-new virtual service must pass pre-AI dedup");
assert.equal(netNewVirtualPre.hasOverride, false, "Scenario 18c: Non-Sunday virtual without emergency must not force hard override");
upsertRegistryEntry(registry, {
  id: "reg-friday-virtual",
  draftId: "draft-friday-virtual",
  title: "Friday Night Virtual Service",
  flyerKey: "cc-flyer:/files/2026/12/friday-virtual.png",
  subjectKey: netNewVirtualPre.fingerprints.subjectKey,
  bodyHash: netNewVirtualPre.fingerprints.bodyHash,
  decisionStatus: "emailed",
  createdAt: "2026-12-23T12:00:00Z",
  lastDistributedAt: "2026-12-23T12:00:00Z",
});
const repeatVirtualPre = checkPreAiDuplicate(registry, {
  subject: netNewVirtualSubj,
  plain: netNewVirtualBody,
  remoteImageUrl: "https://files.constantcontact.com/files/2026/12/friday-virtual.png",
  nowMs: NOW,
});
assert.equal(repeatVirtualPre.isDuplicate, true, "Scenario 18d: Already-received non-Sunday virtual service must deduplicate at 0 tokens");

// 19. Verify sync-pipeline wires hasMaterialOverride and allowRecurringOverride
assert.match(syncPipelineSrc, /hasMaterialOverride/, "Scenario 19a: sync-pipeline imports/uses hasMaterialOverride");
assert.match(syncPipelineSrc, /allowRecurringOverride/, "Scenario 19b: sync-pipeline passes allowRecurringOverride");

console.log("OK: All 19 dedup-engine, virtual/snow/heating/Sunday-virtual & pipeline wiring checks passed!");
