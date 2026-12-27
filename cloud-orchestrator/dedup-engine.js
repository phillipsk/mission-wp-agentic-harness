import crypto from "node:crypto";

export const DEFAULT_COOLDOWN_DAYS = Number(process.env.DEDUP_COOLDOWN_DAYS || 21);
export const MAX_REGISTRY_ENTRIES = 300;
export const MAX_RECENT_SKIPPED = 50;
export const ESTIMATED_TOKENS_PER_EMAIL = 2500;

export const MATERIAL_OVERRIDE_RE =
  /\b(cancel(?:led|ed|lation)?|no\s+service|postponed|rescheduled|time\s+change|new\s+time|new\s+date|moved\s+to|moved\s+(?:online|virtual(?:ly)?|to\s+zoom)|location\s+change|virtual\s+only|zoom\s+only|weather|snow(?:\s+(?:emergency|storm|day|warning|advisory))?|blizzard|ice\s+storm|inclement|emergency|urgent\s+notice|important\s+notice|broadcast\s+notice|heating(?:\s+(?:issue|problem|outage|failure|system))?|no\s+heat|heat\s+(?:issue|outage|failure|problem)|boiler|furnace|power\s+outage|building\s+(?:issue|closed|closure)|facility\s+issue|no\s+in[\s-]?person|not\s+in[\s-]?person|instead\s+of\s+(?:in[\s-]?person|the\s+sanctuary)|rather\s+than\s+(?:in[\s-]?person|in\s+the\s+sanctuary)|held\s+virtually|special\s+guest|guest\s+speaker)\b/i;

export const IN_PERSON_RECURRING_RE =
  /\b(sunday(?:\s+(?:morning\s+)?worship|\s+school)?|sanctuary\s+prayer)\b/i;

const VIRTUAL_SHIFT_RE = /\b(virtual(?:ly)?|via\s+zoom|on\s+zoom)\b/i;

export const VIRTUAL_NOTICE_RE = /\bvirtual(?:ly)?\b/i;

export function hasMaterialOverride(text = "") {
  const str = String(text || "");
  return (
    MATERIAL_OVERRIDE_RE.test(str) ||
    (IN_PERSON_RECURRING_RE.test(str) && VIRTUAL_SHIFT_RE.test(str))
  );
}

export const ROUTINE_RECURRING_RE =
  /\b(sunday\s+worship|sunday\s+school|sanctuary\s+prayer|monday\s+morning\s+prayer|weekly\s+prayer\s+line|sweet\s+hour\s+of\s+prayer|tuesday\s+(?:night\s+)?bible\s+study|bible\s+study|covenant\s+partners?)\b/i;

export const SPECIAL_EVENT_EXEMPT_RE =
  /\b(watch\s+night|anniversary|conference|concert|candlelight|fellowship|bake\s+sale|pantry|shepherd'?s?\s+kitchen|tabitha'?s?\s+closet|counseling|abypu|plugged\s+in|brotherhood|sisterhood|4th\s+tuesday|divided\s+prayer|family\s*(?:&|and)\s*friends|consecration|fast\s*(?:&|and)\s*prayer|youth\s+service|next\s+steps|baptism|revival|outreach|quarterly)\b/i;

const TITLE_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "our",
  "join",
  "mission",
  "church",
  "service",
  "event",
  "reminder",
  "update",
  "today",
  "tonight",
]);

function sha256Prefix(input, len = 24) {
  return crypto.createHash("sha256").update(String(input || "")).digest("hex").slice(0, len);
}

export function createEmptyDedupStats() {
  return {
    skippedPreAi: 0,
    skippedPostAi: 0,
    skippedRoutinePreAi: 0,
    skippedInternalPreAi: 0,
    materialUpdatesAllowed: 0,
    estimatedTokensSaved: 0,
    recentSkipped: [],
  };
}

export function ensureDedupStats(stats) {
  const base = createEmptyDedupStats();
  if (!stats || typeof stats !== "object") return base;
  return {
    skippedPreAi: Number(stats.skippedPreAi || 0),
    skippedPostAi: Number(stats.skippedPostAi || 0),
    skippedRoutinePreAi: Number(stats.skippedRoutinePreAi || 0),
    skippedInternalPreAi: Number(stats.skippedInternalPreAi || 0),
    materialUpdatesAllowed: Number(stats.materialUpdatesAllowed || 0),
    estimatedTokensSaved: Number(stats.estimatedTokensSaved || 0),
    recentSkipped: Array.isArray(stats.recentSkipped) ? stats.recentSkipped.slice(0, MAX_RECENT_SKIPPED) : [],
  };
}

export function normalizeSubjectForDedup(subject = "") {
  const cleaned = String(subject || "")
    .toLowerCase()
    .replace(/^(?:\s*(?:re|fwd?|reminder|update|final\s+reminder)\s*:\s*)+/gi, " ")
    .replace(/\b(?:final\s+reminder|reminder|update|today|tonight|this\s+morning|this\s+sunday|this\s+tuesday|this\s+friday|join\s+us\s+for|join\s+us|you\s+are\s+invited\s+to|you\s+are\s+invited|invite\s+someone\s+to|invite\s+someone|please|re|fwd)\b/gi, " ")
    .replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{2,4})?\b/gi, " ")
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, " ")
    .replace(/\b20\d{2}\b/g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 8) return "";
  return `subj:${cleaned.slice(0, 80)}`;
}

export function normalizeBodyFingerprint(plain = "", html = "") {
  let text = String(plain || "");
  if (text.trim().length < 40 && html) {
    text = String(html || "")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&[a-z0-9#]+;/gi, " ");
  }

  const cleaned = text
    // Remove unsubscribe / Constant Contact footer boilerplate
    .replace(/(?:unsubscribe|update\s+profile|constant\s+contact|sent\s+by|manage\s+your\s+preferences|view\s+as\s+a?\s*web\s*page|powered\s+by\s+constant\s+contact)[\s\S]*$/i, " ")
    // Remove Mission Church Constant Contact masthead/address boilerplate so flyer-only emails don't collide
    .replace(/mission\s+church\s+(?:of\s+(?:our\s+lord\s+jesus\s+)?christ)\s*\|\s*130\s+highland\s+ave(?:nue)?\s*\|\s*somerville\s*,?\s*ma\s*02143(?:\s+us)?/gi, " ")
    .replace(/130\s+highland\s+ave(?:nue)?\s*,?\s*somerville\s*,?\s*ma\s*02143(?:\s+us)?/gi, " ")
    .replace(/\(?\s*617\s*\)?[\s.-]*863[\s.-]*6614/g, " ")
    // Remove URLs and email addresses
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, " ")
    // Remove greeting lines
    .replace(/^\s*(?:dear|hello|hi|greetings|good\s+(?:morning|afternoon|evening)|blessings)[^.\n]{0,60}[,!.:]?\s*/gim, " ")
    // Remove volatile date/weekday words
    .replace(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|today|tonight|tomorrow|this\s+morning|this\s+evening|this\s+week)\b/gi, " ")
    .replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{2,4})?\b/gi, " ")
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 60) return "";
  return `body:${sha256Prefix(cleaned, 24)}`;
}

export function normalizeFlyerKey(remoteImageUrl = "", imageBase64 = "") {
  const urlStr = String(remoteImageUrl || "").trim();
  if (urlStr && /files\.constantcontact\.com/i.test(urlStr)) {
    try {
      const u = new URL(urlStr);
      return `cc-flyer:${u.pathname.toLowerCase()}`;
    } catch {
      return `cc-flyer:${urlStr.split("?")[0].toLowerCase()}`;
    }
  }
  const b64 = String(imageBase64 || "").replace(/\s+/g, "");
  if (b64.length > 100) {
    const buf = Buffer.from(b64, "base64");
    return `img:${crypto.createHash("sha256").update(buf).digest("hex").slice(0, 24)}`;
  }
  if (urlStr && /^https:\/\//i.test(urlStr)) {
    const lower = urlStr.toLowerCase();
    const isGeneric =
      lower.includes("/assets/photos/00_cover") ||
      lower.includes("logo") ||
      lower.includes("spacer") ||
      lower.includes("on.jsp") ||
      lower.includes("constantcontact.com/images") ||
      lower.includes("imgssl.constantcontact.com/letters/images") ||
      lower.endsWith(".gif");
    if (!isGeneric) {
      return `url:${lower.split("?")[0].split("#")[0]}`;
    }
  }
  return "";
}

function cleanTitleTokens(title = "") {
  return String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !TITLE_STOPWORDS.has(tok));
}

export function titleTokenSimilarity(a = "", b = "") {
  const setA = new Set(cleanTitleTokens(a));
  const setB = new Set(cleanTitleTokens(b));
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function computeCanonicalEventKey(title = "", startDate = "", dateDisplay = "") {
  const cleanedTitle = cleanTitleTokens(title).join(" ") ||
    String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const isoMatch = String(startDate || "").match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const datePart = isoMatch
    ? isoMatch[1]
    : String(dateDisplay || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16);
  return `${cleanedTitle}::${datePart}`;
}

export function computeMaterialFactsHash({
  startDate = "",
  startTime = "",
  endTime = "",
  location = "",
  zoomUrl = "",
} = {}) {
  const norm = (val) =>
    String(val || "")
      .toLowerCase()
      .replace(/[^a-z0-9:/._-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const raw = [
    norm(startDate),
    norm(startTime),
    norm(endTime),
    norm(location),
    norm(zoomUrl),
  ].join("|");
  return sha256Prefix(raw, 16);
}

export function isRoutineRecurringPreAi({ subject = "", bodyText = "" } = {}) {
  const subj = String(subject || "");
  const bodyLead = String(bodyText || "").slice(0, 400);
  const combined = `${subj} ${bodyLead}`;
  if (SPECIAL_EVENT_EXEMPT_RE.test(combined)) {
    return { skip: false, reason: "" };
  }
  if (hasMaterialOverride(combined)) {
    return { skip: false, reason: "" };
  }
  if (VIRTUAL_NOTICE_RE.test(combined)) {
    return { skip: false, reason: "" };
  }
  if (ROUTINE_RECURRING_RE.test(subj) || ROUTINE_RECURRING_RE.test(bodyLead)) {
    return { skip: true, reason: "routine-recurring-pre-ai" };
  }
  return { skip: false, reason: "" };
}

function isWithinCooldown(entry, nowMs, cooldownDays) {
  const ts = Date.parse(entry?.lastDistributedAt || entry?.createdAt || "");
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= cooldownDays * 86400_000;
}

export function checkPreAiDuplicate(
  registry = [],
  {
    subject = "",
    plain = "",
    html = "",
    remoteImageUrl = "",
    imageBase64 = "",
    nowMs = Date.now(),
    cooldownDays = DEFAULT_COOLDOWN_DAYS,
  } = {}
) {
  const subjectKey = normalizeSubjectForDedup(subject);
  const bodyHash = normalizeBodyFingerprint(plain, html);
  const flyerKey = normalizeFlyerKey(remoteImageUrl, imageBase64);
  const hasOverride = hasMaterialOverride(`${subject} ${String(plain || "").slice(0, 600)}`);
  const fingerprints = { subjectKey, bodyHash, flyerKey };

  if (hasOverride) {
    return { isDuplicate: false, hasOverride: true, reason: "", matchedEntry: null, fingerprints };
  }

  const list = Array.isArray(registry) ? registry : [];
  const active = list.filter((entry) => entry && isWithinCooldown(entry, nowMs, cooldownDays));

  if (flyerKey) {
    const match = active.find((e) => e.flyerKey && e.flyerKey === flyerKey);
    if (match) {
      return { isDuplicate: true, hasOverride: false, reason: "duplicate-flyer-pre-ai", matchedEntry: match, fingerprints };
    }
  }
  if (bodyHash) {
    // Do NOT collide two emails with DIFFERENT flyer images via generic template body text
    const match = active.find(
      (e) =>
        e.bodyHash &&
        e.bodyHash === bodyHash &&
        !(flyerKey && e.flyerKey && e.flyerKey !== flyerKey)
    );
    if (match) {
      return { isDuplicate: true, hasOverride: false, reason: "duplicate-body-pre-ai", matchedEntry: match, fingerprints };
    }
  }
  if (subjectKey && subjectKey.length >= 13) {
    const match = active.find((e) => e.subjectKey && e.subjectKey === subjectKey);
    if (match) {
      return { isDuplicate: true, hasOverride: false, reason: "duplicate-subject-pre-ai", matchedEntry: match, fingerprints };
    }
  }

  return { isDuplicate: false, hasOverride: false, reason: "", matchedEntry: null, fingerprints };
}

export function checkPostAiDuplicate(
  registry = [],
  item = {},
  {
    nowMs = Date.now(),
    cooldownDays = DEFAULT_COOLDOWN_DAYS,
    hasOverride = false,
  } = {}
) {
  const canonicalEventKey = computeCanonicalEventKey(item.title, item.startDate, item.dateDisplay);
  const materialFactsHash = computeMaterialFactsHash(item);
  const normStartDate = String(item.startDate || "").trim();
  const list = Array.isArray(registry) ? registry : [];

  let matchedEntry = null;
  for (const entry of list) {
    if (!entry) continue;
    const within = isWithinCooldown(entry, nowMs, cooldownDays);
    const sameStartDate = Boolean(normStartDate && entry.startDate && normStartDate === String(entry.startDate).trim());

    if (canonicalEventKey && entry.canonicalEventKey && entry.canonicalEventKey === canonicalEventKey && (within || sameStartDate)) {
      matchedEntry = entry;
      break;
    }
    if (sameStartDate && titleTokenSimilarity(entry.title, item.title) >= 0.6) {
      matchedEntry = entry;
      break;
    }
    if (!normStartDate && within && titleTokenSimilarity(entry.title, item.title) >= 0.8) {
      matchedEntry = entry;
      break;
    }
  }

  if (!matchedEntry) {
    return {
      isDuplicate: false,
      isMaterialUpdate: false,
      reason: "",
      matchedEntry: null,
      canonicalEventKey,
      materialFactsHash,
    };
  }

  if (!hasOverride && matchedEntry.materialFactsHash && matchedEntry.materialFactsHash === materialFactsHash) {
    return {
      isDuplicate: true,
      isMaterialUpdate: false,
      reason: "duplicate-event-same-facts-post-ai",
      matchedEntry,
      canonicalEventKey,
      materialFactsHash,
    };
  }

  return {
    isDuplicate: false,
    isMaterialUpdate: true,
    reason: hasOverride ? "material-override-keyword" : "material-facts-changed",
    matchedEntry,
    canonicalEventKey,
    materialFactsHash,
  };
}

export function upsertRegistryEntry(registry, entry) {
  if (!Array.isArray(registry)) return [entry];
  const nowIso = new Date().toISOString();
  const merged = {
    duplicateHits: 0,
    decisionStatus: "pending_approval",
    createdAt: nowIso,
    lastDistributedAt: nowIso,
    ...entry,
  };
  const idx = registry.findIndex(
    (e) =>
      e &&
      ((merged.id && e.id === merged.id) ||
        (merged.draftId && e.draftId === merged.draftId) ||
        (merged.canonicalEventKey && !merged.canonicalEventKey.endsWith("::") && e.canonicalEventKey === merged.canonicalEventKey))
  );
  if (idx >= 0) {
    const existing = registry[idx];
    const updated = {
      ...existing,
      ...merged,
      duplicateHits: Number(existing.duplicateHits || 0) + Number(merged.duplicateHits || 0),
      createdAt: existing.createdAt || merged.createdAt,
      lastDistributedAt: merged.lastDistributedAt || nowIso,
    };
    registry.splice(idx, 1);
    registry.unshift(updated);
  } else {
    registry.unshift(merged);
  }
  if (registry.length > MAX_REGISTRY_ENTRIES) {
    registry.length = MAX_REGISTRY_ENTRIES;
  }
  return registry[0];
}

export function recordDuplicateHit(
  registry,
  dedupStats,
  {
    matchedEntry = null,
    sourceId = "",
    subject = "",
    stage = "pre_ai",
    reason = "duplicate",
    estimatedTokensSaved = ESTIMATED_TOKENS_PER_EMAIL,
  } = {}
) {
  const nowIso = new Date().toISOString();
  if (matchedEntry && typeof matchedEntry === "object") {
    matchedEntry.duplicateHits = Number(matchedEntry.duplicateHits || 0) + 1;
    matchedEntry.lastDuplicateAt = nowIso;
    matchedEntry.lastDuplicateSourceId = sourceId;
  }
  const stats = ensureDedupStats(dedupStats);
  if (stage === "post_ai") {
    stats.skippedPostAi += 1;
  } else {
    stats.skippedPreAi += 1;
    if (reason === "routine-recurring-pre-ai") {
      stats.skippedRoutinePreAi += 1;
    } else if (
      reason === "internal-never-publish" ||
      reason === "band-daily-recap-digest" ||
      reason === "band-late-reminder-truncated" ||
      reason === "approval-loop-self"
    ) {
      stats.skippedInternalPreAi += 1;
    }
  }
  stats.estimatedTokensSaved += Number(estimatedTokensSaved || 0);
  stats.recentSkipped.unshift({
    at: nowIso,
    sourceId,
    subject: String(subject || "").slice(0, 120),
    stage,
    reason,
    matchedTitle: matchedEntry?.title || "",
    matchedId: matchedEntry?.id || "",
  });
  if (stats.recentSkipped.length > MAX_RECENT_SKIPPED) {
    stats.recentSkipped.length = MAX_RECENT_SKIPPED;
  }
  if (dedupStats && typeof dedupStats === "object") {
    Object.assign(dedupStats, stats);
  }
  return stats;
}

export function markRegistryDecision(registry, { draftId = "", decisionStatus = "", wpResult = null } = {}) {
  if (!Array.isArray(registry) || !draftId) return null;
  const entry = registry.find((e) => e && (e.draftId === draftId || e.id === draftId));
  if (!entry) return null;
  if (decisionStatus) entry.decisionStatus = decisionStatus;
  entry.decidedAt = new Date().toISOString();
  if (wpResult && typeof wpResult === "object") {
    entry.wpResult = {
      postId: wpResult.post?.id || null,
      eventId: wpResult.event?.id || null,
      status: wpResult.post?.status || wpResult.event?.status || null,
    };
  }
  return entry;
}
