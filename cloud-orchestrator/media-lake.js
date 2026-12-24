import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

function loadHarnessConfig() {
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const candidates = [
      path.resolve(dir, "../harness.local.json"),
      path.resolve(process.cwd(), "harness.local.json"),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        return JSON.parse(fs.readFileSync(p, "utf8")) || {};
      }
    }
  } catch {
    // Ignore missing or unreadable local override config
  }
  return {};
}

const HARNESS_CFG = loadHarnessConfig();
const CATALOG_OBJECT = "catalog/media-asset-catalog.json";
const CATALOG_TTL_MS = 15 * 60_000;

let tokenCache = { token: "", expiresAt: 0 };
let catalogCache = { data: null, fetchedAt: 0, bucket: "" };
let placeholdersCache = { items: null, fetchedAt: 0, bucket: "" };

const SAFE_PLACEHOLDER_RULES = [
  {
    id: "shepherds-kitchen",
    re: /\b(shepherd'?s?\s+kitchen|food\s+pantry|pantry\s+distribution)\b/i,
    objectPaths: ["placeholders/shepherds_kitchen_jan2_2027.jpg"],
    fallbackWpUrlPattern: /Shepherds-Kitchen\.jpeg$/i,
  },
  {
    id: "fourth-tuesday-prayer-rooms",
    re: /\b(4th\s+tuesday|fourth\s+tuesday|divided\s+prayer|prayer\s+rooms?)\b/i,
    objectPaths: [
      "placeholders/prayer_rooms_flyer_refresh_v2.jpg",
      "placeholders/prayer_rooms_flyer_refresh.jpg",
    ],
  },
  {
    id: "brotherhood-sisterhood",
    re: /\b(brotherhood|sisterhood)\b.*\b(prayer|quarterly)\b|\b(quarterly)\b.*\b(brotherhood|sisterhood)\b/i,
    objectPaths: [
      "placeholders/brotherhood_sisterhood_jan8_opt1.jpg",
      "placeholders/brotherhood_sisterhood_jan8_aligned_burgundy.jpg",
    ],
  },
  {
    id: "plugged-in",
    re: /\bplugged\s+in\b/i,
    objectPaths: [
      "placeholders/plugged_in_fellowship_jan22_2027_tba.jpg",
      "placeholders/plugged_in_fellowship_jan22_2027.jpg",
    ],
  },
  {
    id: "abypu-youth",
    re: /\babypu\b|\bquarterly\s+youth\s+service\b/i,
    objectPaths: [
      "placeholders/abypu_youth_jan29_placeholder_tba.jpg",
      "placeholders/abypu_youth_jan29_placeholder.jpg",
    ],
  },
  {
    id: "family-friends",
    re: /\bfamily\s*(?:&|and)\s*friends\b|\b5th\s+sunday\b/i,
    objectPaths: ["placeholders/family_friends_winter_jan31.jpg"],
  },
  {
    id: "counseling",
    re: /\bcounsel(?:ing|ling)\s+ministry\b/i,
    wpMediaIds: [4625, 8508],
  },
];

export function getMediaLakeBucket() {
  return String(process.env.GCS_MEDIA_BUCKET || HARNESS_CFG.gcsMediaBucket || "").trim();
}

async function defaultGetAccessToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt - 60_000) {
    return tokenCache.token;
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    const res = await fetch(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
      { headers: { "Metadata-Flavor": "Google" }, signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json.access_token) {
        tokenCache = {
          token: json.access_token,
          expiresAt: Date.now() + Number(json.expires_in || 3000) * 1000,
        };
        return tokenCache.token;
      }
    }
  } catch {
    // Fallback to local gcloud CLI if available
  }
  if (process.env.DISABLE_GCLOUD_FIRESTORE_TOKEN === "1") return "";
  try {
    const { stdout } = await execFileAsync("gcloud", ["auth", "print-access-token"], { timeout: 4000 });
    const token = stdout.trim();
    if (token) {
      tokenCache = { token, expiresAt: Date.now() + 25 * 60_000 };
      return token;
    }
  } catch {
    // Offline or gcloud unavailable
  }
  return "";
}

function guessContentType(objectPath) {
  const ext = path.extname(String(objectPath || "")).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".svg") return "image/svg+xml";
  return "image/jpeg";
}

function isSafeFlyerEntry(entry) {
  if (!entry || typeof entry !== "object") return false;
  // ADR-005 strict privacy rule: never pick candid people/children photos
  if (entry.contains_people_or_children_flag !== false) return false;
  const rel = String(entry.rel_path || entry.object_path || "").toLowerCase();
  if (!/\.(png|jpe?g|webp)$/i.test(rel)) return false;
  if (rel.includes("portrait") || rel.includes("kids") || rel.includes("mothers_and_babies")) {
    return false;
  }
  return true;
}

export async function fetchMediaLakeCatalog({ force = false, getAccessToken = defaultGetAccessToken } = {}) {
  const bucket = getMediaLakeBucket();
  if (!bucket) return null;
  if (
    !force &&
    catalogCache.data &&
    catalogCache.bucket === bucket &&
    Date.now() - catalogCache.fetchedAt < CATALOG_TTL_MS
  ) {
    return catalogCache.data;
  }
  const token = await getAccessToken();
  if (!token) return null;
  try {
    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(CATALOG_OBJECT)}?alt=media`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    catalogCache = { data, fetchedAt: Date.now(), bucket };
    return data;
  } catch {
    return null;
  }
}

export async function listMediaLakePlaceholders({ force = false, getAccessToken = defaultGetAccessToken } = {}) {
  const bucket = getMediaLakeBucket();
  if (!bucket) return [];
  if (
    !force &&
    placeholdersCache.items &&
    placeholdersCache.bucket === bucket &&
    Date.now() - placeholdersCache.fetchedAt < CATALOG_TTL_MS
  ) {
    return placeholdersCache.items;
  }
  const token = await getAccessToken();
  if (!token) return [];
  try {
    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o?prefix=placeholders%2F&fields=items(name,contentType,size,updated)`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const json = await res.json();
    const items = (json.items || [])
      .filter((i) => i.name && /\.(png|jpe?g|webp)$/i.test(i.name))
      .map((i) => i.name);
    placeholdersCache = { items, fetchedAt: Date.now(), bucket };
    return items;
  } catch {
    return [];
  }
}

export async function downloadMediaLakeObject(objectPath, { getAccessToken = defaultGetAccessToken } = {}) {
  const bucket = getMediaLakeBucket();
  const cleanPath = String(objectPath || "").replace(/^\/+/, "").trim();
  if (!bucket || !cleanPath) return null;
  const token = await getAccessToken();
  if (!token) return null;
  try {
    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(cleanPath)}?alt=media`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length || buffer.length > 6_000_000) return null;
    const contentType = (res.headers.get("content-type") || guessContentType(cleanPath))
      .split(";")[0]
      .trim();
    return {
      buffer,
      contentType,
      filename: path.basename(cleanPath),
      objectPath: cleanPath,
      gcsUri: `gs://${bucket}/${cleanPath}`,
    };
  } catch {
    return null;
  }
}

/**
 * Matches a church event/post against approved Flyer-Only GCS Media Lake placeholders
 * or safe date-free WP archive templates (ADR-005). Never returns candid people/children photos.
 */
export async function findApprovedPlaceholderMatch({
  title = "",
  category = "",
  summary = "",
  getAccessToken = defaultGetAccessToken,
} = {}) {
  const haystack = `${title} ${category} ${summary}`.trim();
  if (!haystack) return null;

  const [catalog, livePlaceholders] = await Promise.all([
    fetchMediaLakeCatalog({ getAccessToken }),
    listMediaLakePlaceholders({ getAccessToken }),
  ]);

  const placeholderSet = new Set(livePlaceholders || []);
  const wpArchive = Array.isArray(catalog?.wp_media_archive) ? catalog.wp_media_archive : [];
  const catalogPlaceholders = Array.isArray(catalog?.placeholders) ? catalog.placeholders : [];

  for (const rule of SAFE_PLACEHOLDER_RULES) {
    if (!rule.re.test(haystack)) continue;

    for (const objPath of rule.objectPaths || []) {
      if (placeholderSet.size === 0 || placeholderSet.has(objPath)) {
        const downloaded = await downloadMediaLakeObject(objPath, { getAccessToken });
        if (downloaded) {
          return {
            ruleId: rule.id,
            source: "gcs-placeholder",
            objectPath: objPath,
            ...downloaded,
          };
        }
      }
      const catHit = catalogPlaceholders.find(
        (p) => (p.rel_path === objPath || p.object_path === objPath) && isSafeFlyerEntry(p)
      );
      if (catHit) {
        const rel = catHit.rel_path || catHit.object_path;
        const downloaded = await downloadMediaLakeObject(rel, { getAccessToken });
        if (downloaded) {
          return {
            ruleId: rule.id,
            source: "gcs-catalog-placeholder",
            objectPath: rel,
            ...downloaded,
          };
        }
      }
    }

    for (const wpId of rule.wpMediaIds || []) {
      const hit = wpArchive.find((e) => Number(e.wp_media_id) === Number(wpId) && isSafeFlyerEntry(e));
      if (hit?.rel_path) {
        const downloaded = await downloadMediaLakeObject(hit.rel_path, { getAccessToken });
        if (downloaded) {
          return {
            ruleId: rule.id,
            source: "gcs-wp-archive",
            objectPath: hit.rel_path,
            wpMediaId: wpId,
            sourceUrl: hit.source_url || "",
            ...downloaded,
          };
        }
      }
    }

    if (rule.fallbackWpUrlPattern) {
      const hit = wpArchive.find(
        (e) => rule.fallbackWpUrlPattern.test(String(e.source_url || "")) && isSafeFlyerEntry(e)
      );
      if (hit?.rel_path) {
        const downloaded = await downloadMediaLakeObject(hit.rel_path, { getAccessToken });
        if (downloaded) {
          return {
            ruleId: rule.id,
            source: "gcs-wp-archive-fallback",
            objectPath: hit.rel_path,
            wpMediaId: hit.wp_media_id || null,
            sourceUrl: hit.source_url || "",
            ...downloaded,
          };
        }
      }
    }
  }

  return null;
}

export async function getMediaLakeStatus({ force = false, getAccessToken = defaultGetAccessToken } = {}) {
  const bucket = getMediaLakeBucket();
  if (!bucket) {
    return {
      configured: false,
      bucket: "",
      reachable: false,
      catalogCounts: null,
      placeholdersCount: 0,
      cachedAt: null,
    };
  }
  const [catalog, livePlaceholders] = await Promise.all([
    fetchMediaLakeCatalog({ force, getAccessToken }),
    listMediaLakePlaceholders({ force, getAccessToken }),
  ]);
  const reachable = Boolean(catalog || livePlaceholders.length > 0);
  return {
    configured: true,
    bucket,
    reachable,
    catalogGeneratedAt: catalog?.generated_at_utc || null,
    catalogCounts: catalog
      ? {
          wpMediaArchive: Array.isArray(catalog.wp_media_archive)
            ? catalog.wp_media_archive.length
            : Number(catalog.summary?.wp_media_synced || 0),
          macDownloadsCurated: Array.isArray(catalog.mac_downloads_curated)
            ? catalog.mac_downloads_curated.length
            : Number(catalog.summary?.mac_downloads_curated_synced || 0),
          placeholders: Array.isArray(catalog.placeholders)
            ? catalog.placeholders.length
            : Number(catalog.summary?.placeholders_count || 0),
        }
      : null,
    placeholdersCount: livePlaceholders.length,
    placeholderObjects: livePlaceholders,
    cachedAt: catalogCache.fetchedAt ? new Date(catalogCache.fetchedAt).toISOString() : null,
  };
}
