#!/usr/bin/env node
/**
 * Automated Responsive UI & Header Integrity Audit
 *
 * Audits live WordPress + Elementor + MEC pages across mobile (390x844),
 * tablet portrait (768x1024), tablet landscape (1024x768), and desktop (1440x900).
 *
 * Checks:
 *  - HTTP status (< 400) & zero uncaught pageerror exceptions
 *  - Horizontal overflow (scrollWidth <= innerWidth + 1) + offending elements
 *  - Single full-width solid burgundy header (no duplicate .mc-injected-topbar)
 *  - Brand visibility & non-clipping + single-row brand/toggle alignment (<= 1024px)
 *  - Desktop nav link single-row layout (> 1024px)
 *  - Interactive mobile/tablet drawer open/close & readability
 *  - Sticky scroll header integrity on Single Post & Search templates
 *  - Broken images (complete && naturalWidth === 0) & stuck .elementor-invisible
 *  - Live-vs-local CSS (#8962) / JS (#8871) parity
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

function parseArgs(argv) {
  const opts = {
    baseUrl: process.env.QA_BASE_URL || "https://missionchurchcooljc.com",
    outDir: path.join(REPO_ROOT, "reports", "responsive-ui-audit"),
    strict: false,
    skipParity: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--base-url" && argv[i + 1]) opts.baseUrl = argv[++i];
    else if (a === "--out-dir" && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (a === "--strict") opts.strict = true;
    else if (a === "--skip-parity") opts.skipParity = true;
  }
  opts.baseUrl = opts.baseUrl.replace(/\/+$/, "");
  return opts;
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined; // Let playwright-core fall back to its managed Chromium
}

const ROUTES = [
  "/",
  "/about-mission/",
  "/im-new/",
  "/photo-gallery/",
  "/church-community-news/",
  "/mission-events/",
  "/message-nuggets/",
  "/ministries/",
  "/prayer/",
  "/tithes-and-offerings/",
  "/contact/",
  "/privacy-policy/",
  "/privacy-policy-2/",
  "/abundant-life-groups/",
  "/christmas-fellowship-and-gift-exchange-2/",
  "/sunday-school-christmas-program/",
  "/?s=christmas",
  "/events/watch-night-service-new-years-eve/",
];

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: "tablet-portrait", width: 768, height: 1024, isMobile: true, hasTouch: true },
  { name: "tablet-landscape", width: 1024, height: 768, isMobile: false, hasTouch: true },
  { name: "desktop", width: 1440, height: 900, isMobile: false, hasTouch: false },
];

const DRAWER_ROUTES = new Set([
  "/",
  "/christmas-fellowship-and-gift-exchange-2/",
  "/?s=christmas",
  "/events/watch-night-service-new-years-eve/",
]);

const STICKY_ROUTES = new Set([
  "/christmas-fellowship-and-gift-exchange-2/",
  "/?s=christmas",
]);

const SCREENSHOT_ROUTES = new Set([
  "/",
  "/christmas-fellowship-and-gift-exchange-2/",
  "/?s=christmas",
  "/mission-events/",
  "/events/watch-night-service-new-years-eve/",
]);

function slugifyRoute(route) {
  return route
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "") || "home";
}

function normalizeText(str) {
  return str
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n");
}

function countDiffLines(a, b) {
  const al = normalizeText(a).split("\n");
  const bl = normalizeText(b).split("\n");
  const max = Math.max(al.length, bl.length);
  let diffs = 0;
  for (let i = 0; i < max; i += 1) {
    if (al[i] !== bl[i]) diffs += 1;
  }
  return diffs;
}

async function checkParity(baseUrl) {
  const localPath = path.join(REPO_ROOT, "wordpress-ui", "mission-elementor-ui-overhaul.html");
  if (!fs.existsSync(localPath)) {
    return { skipped: true, reason: "Local overhaul file not found" };
  }
  const localHtml = fs.readFileSync(localPath, "utf8");
  const localCss = localHtml.match(/<style id="mission-cloud-ui-polish">[\s\S]*?<\/style>/)?.[0] || "";
  const localJs = localHtml.match(/<script id="mission-cloud-ui-overhaul-script">[\s\S]*?<\/script>/)?.[0] || "";

  const url = `${baseUrl}/christmas-fellowship-and-gift-exchange-2/?nocache=${Date.now()}`;
  const res = await fetch(url, { headers: { "User-Agent": "MissionResponsiveQA/1.0", "Cache-Control": "no-cache" } });
  if (!res.ok) {
    return { ok: false, status: res.status, cssDiffLines: -1, jsDiffLines: -1 };
  }
  const liveHtml = await res.text();
  const liveCss = liveHtml.match(/<style id="mission-cloud-ui-polish">[\s\S]*?<\/style>/)?.[0] || "";
  const liveJs = liveHtml.match(/<script id="mission-cloud-ui-overhaul-script">[\s\S]*?<\/script>/)?.[0] || "";

  const cssDiffLines = localCss && liveCss ? countDiffLines(localCss, liveCss) : -1;
  const jsDiffLines = localJs && liveJs ? countDiffLines(localJs, liveJs) : -1;
  return {
    ok: cssDiffLines === 0 && jsDiffLines === 0,
    checkedUrl: url,
    cssDiffLines,
    jsDiffLines,
    liveCssLen: liveCss.length,
    localCssLen: localCss.length,
    liveJsLen: liveJs.length,
    localJsLen: localJs.length,
  };
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderHtmlReport(summary) {
  const rows = summary.checks
    .map((c) => {
      const badgeClass = c.failures.length ? "fail" : c.warnings.length ? "warn" : "pass";
      const badgeLabel = c.failures.length ? `FAIL (${c.failures.length})` : c.warnings.length ? `WARN (${c.warnings.length})` : "PASS";
      const details = [...c.failures.map((f) => `<div class="msg-fail">✖ ${escapeHtml(f)}</div>`), ...c.warnings.map((w) => `<div class="msg-warn">▲ ${escapeHtml(w)}</div>`)].join("");
      const shotLink = c.screenshot ? `<a href="${escapeHtml(path.basename(c.screenshot))}">shot</a>` : "—";
      return `<tr>
        <td><code>${escapeHtml(c.route)}</code></td>
        <td>${escapeHtml(c.viewport)} <span class="muted">(${c.width}×${c.height})</span></td>
        <td>${c.status}</td>
        <td>${c.overflowPx}px</td>
        <td>${c.headerWidth}px / ${c.headerHeight}px</td>
        <td>${c.injectedTopbarCount}</td>
        <td><span class="badge ${badgeClass}">${badgeLabel}</span></td>
        <td>${shotLink}</td>
        <td>${details || '<span class="muted">OK</span>'}</td>
      </tr>`;
    })
    .join("\n");

  const parityLine = summary.parity.skipped
    ? `Skipped (${escapeHtml(summary.parity.reason)})`
    : summary.parity.ok
      ? `PASS (CSS diff: 0, JS diff: 0)`
      : `FAIL (CSS diff: ${summary.parity.cssDiffLines}, JS diff: ${summary.parity.jsDiffLines})`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Mission Church Responsive UI Audit</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 24px; color: #231b20; background: #faf7f5; }
  h1 { margin: 0 0 6px; color: #521016; }
  .meta { color: #5d5159; font-size: 13px; margin-bottom: 18px; }
  .kpis { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
  .kpi { background: #fff; border: 1px solid #eadfe1; border-top: 3px solid #c9a23f; border-radius: 10px; padding: 12px 16px; min-width: 140px; }
  .kpi .val { font-size: 22px; font-weight: 700; color: #521016; }
  .kpi .lbl { font-size: 12px; color: #5d5159; }
  .wrap { overflow-x: auto; background: #fff; border: 1px solid #eadfe1; border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #f2e9eb; text-align: left; vertical-align: top; }
  th { background: #521016; color: #fff; position: sticky; top: 0; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 11px; }
  .badge.pass { background: #e6f4ea; color: #137333; }
  .badge.warn { background: #fef7e0; color: #b06000; }
  .badge.fail { background: #fce8e6; color: #c5221f; }
  .msg-fail { color: #c5221f; margin-bottom: 2px; }
  .msg-warn { color: #9a5b00; margin-bottom: 2px; }
  .muted { color: #7a6f76; }
</style>
</head>
<body>
  <h1>Mission Church Responsive UI Audit</h1>
  <div class="meta">Base URL: ${escapeHtml(summary.baseUrl)} · Generated: ${escapeHtml(summary.timestamp)} · Parity: <strong>${parityLine}</strong></div>
  <div class="kpis">
    <div class="kpi"><div class="val">${summary.totalChecks}</div><div class="lbl">Page × Viewport Checks</div></div>
    <div class="kpi"><div class="val">${summary.passedChecks}</div><div class="lbl">Passed</div></div>
    <div class="kpi"><div class="val">${summary.warningChecks}</div><div class="lbl">With Warnings</div></div>
    <div class="kpi"><div class="val">${summary.failedChecks}</div><div class="lbl">Failed</div></div>
  </div>
  <div class="wrap">
    <table>
      <thead>
        <tr>
          <th>Route</th>
          <th>Viewport</th>
          <th>HTTP</th>
          <th>Overflow</th>
          <th>Header W/H</th>
          <th>Injected</th>
          <th>Status</th>
          <th>Shot</th>
          <th>Details</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, { recursive: true });

  const parity = opts.skipParity
    ? { skipped: true, reason: "--skip-parity flag" }
    : await checkParity(opts.baseUrl);

  const executablePath = findChromeExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  const checks = [];

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        userAgent: vp.isMobile
          ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
          : undefined,
      });
      const page = await context.newPage();

      for (const route of ROUTES) {
        const url = `${opts.baseUrl}${route}`;
        const failures = [];
        const warnings = [];
        const pageErrors = [];
        const onPageError = (err) => pageErrors.push(String(err?.message || err));
        page.on("pageerror", onPageError);

        let status = 0;
        let metrics = null;
        let screenshotPath = null;

        try {
          const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
          status = resp ? resp.status() : 0;
          await page.waitForTimeout(700);
          if (status >= 400 || status === 0) {
            failures.push(`HTTP status ${status}`);
          }

          metrics = await page.evaluate(() => {
            const vw = window.innerWidth;
            const docScrollW = document.documentElement.scrollWidth;
            const bodyScrollW = document.body ? document.body.scrollWidth : 0;
            const overflowPx = Math.max(0, Math.round(Math.max(docScrollW, bodyScrollW) - vw));

            const isVis = (el) => {
              if (!el) return false;
              const st = getComputedStyle(el);
              if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            };

            const isClippedByAncestor = (el) => {
              let p = el.parentElement;
              while (p && p !== document.documentElement) {
                const st = getComputedStyle(p);
                if (st.overflowX === "hidden" || st.overflowX === "clip" || st.overflow === "hidden" || st.overflow === "clip") {
                  const pr = p.getBoundingClientRect();
                  if (pr.right <= vw + 1 && pr.left >= -1) return true;
                }
                p = p.parentElement;
              }
              return false;
            };

            // Find overflowing visible elements
            const offenders = [];
            if (overflowPx > 1) {
              const all = document.querySelectorAll("body *");
              for (const el of all) {
                if (el.id === "wpadminbar" || el.closest("#wpadminbar")) continue;
                const tag = el.tagName.toLowerCase();
                if (["script", "style", "link", "meta", "noscript", "br"].includes(tag)) continue;
                if (!isVis(el)) continue;
                const r = el.getBoundingClientRect();
                if ((r.right > vw + 1.5 || r.left < -1.5) && !isClippedByAncestor(el)) {
                  const idPart = el.id ? `#${el.id}` : "";
                  const dataId = el.getAttribute("data-id") ? `[data-id="${el.getAttribute("data-id")}"]` : "";
                  const cls = (typeof el.className === "string" ? el.className : "").trim().split(/\s+/).slice(0, 3).join(".");
                  offenders.push(`${tag}${idPart}${dataId}${cls ? "." + cls : ""} (x=${Math.round(r.left)}..${Math.round(r.right)}, w=${Math.round(r.width)})`);
                  if (offenders.length >= 6) break;
                }
              }
            }

            const hasElNav = document.querySelectorAll(".elementor-widget-nav-menu").length > 0;
            const injectedTopbarCount = document.querySelectorAll(".mc-injected-topbar").length;

            // Find visible top bar candidate
            const navCandidates = [
              ...document.querySelectorAll("header.elementor-top-section, .elementor-widget-nav-menu, .mc-injected-topbar"),
            ].filter(isVis);
            let bar = navCandidates.find((el) => el.matches(".elementor-widget-nav-menu, .mc-injected-topbar")) || navCandidates[0] || null;
            // Prefer outer header if it matches the bar width & background
            const visHeader = [...document.querySelectorAll("header.elementor-top-section")].find(isVis);
            if (visHeader && bar && visHeader.contains(bar)) {
              const hr = visHeader.getBoundingClientRect();
              const br = bar.getBoundingClientRect();
              if (hr.width >= br.width && hr.height <= 120) bar = visHeader;
            }

            const barRect = bar ? bar.getBoundingClientRect() : null;
            const barStyle = bar ? getComputedStyle(bar) : null;
            const barBg = barStyle ? `${barStyle.backgroundColor} | ${barStyle.backgroundImage.slice(0, 60)}` : "";
            const isOpaqueBg = barStyle
              ? (!barStyle.backgroundColor.includes("rgba(0, 0, 0, 0)") && !/rgba\([^)]*,\s*0?\.[0-8]/.test(barStyle.backgroundColor)) ||
                barStyle.backgroundImage.includes("linear-gradient")
              : false;

            const brandEl = [...document.querySelectorAll(".mc-nav-brand")].find(isVis) || null;
            const brandRect = brandEl ? brandEl.getBoundingClientRect() : null;
            const brandTitle = brandEl ? brandEl.querySelector(".mc-nav-brand-title") : null;
            const brandClipped = brandTitle ? brandTitle.scrollWidth > brandTitle.clientWidth + 2 : false;

            const toggleEl = [...document.querySelectorAll(".elementor-menu-toggle, .mc-injected-toggle")].find(isVis) || null;
            const toggleRect = toggleEl ? toggleEl.getBoundingClientRect() : null;

            const desktopLinks = [];
            if (vw > 1024) {
              const linkEls = document.querySelectorAll(".elementor-nav-menu--main > ul > li > a, .mc-injected-links > a");
              for (const a of linkEls) {
                if (!isVis(a)) continue;
                const r = a.getBoundingClientRect();
                desktopLinks.push({
                  text: (a.textContent || "").trim(),
                  left: Math.round(r.left),
                  right: Math.round(r.right),
                  top: Math.round(r.top),
                  height: Math.round(r.height),
                  centerY: Math.round(r.top + r.height / 2),
                });
              }
            }

            // Broken images (only check eager/loaded visible imgs)
            const brokenImages = [];
            for (const img of document.querySelectorAll("img")) {
              if (!isVis(img)) continue;
              if (img.complete && img.naturalWidth === 0) {
                brokenImages.push(img.getAttribute("src") || "(no src)");
              }
            }

            // Stuck invisible sections (top-level sections visible in initial viewport)
            const stuckInvisible = [];
            for (const sec of document.querySelectorAll("header.elementor-top-section, section.elementor-top-section, footer.elementor-location-footer")) {
              const r = sec.getBoundingClientRect();
              if (r.top < window.innerHeight && r.bottom > 0 && sec.classList.contains("elementor-invisible")) {
                const st = getComputedStyle(sec);
                if (st.visibility === "hidden" || parseFloat(st.opacity) < 0.1) {
                  stuckInvisible.push(sec.getAttribute("data-id") || sec.className.slice(0, 50));
                }
              }
            }

            return {
              vw,
              docScrollW,
              bodyScrollW,
              overflowPx,
              offenders,
              hasElNav,
              injectedTopbarCount,
              hasBar: Boolean(bar),
              barRect: barRect ? { x: Math.round(barRect.left), y: Math.round(barRect.top), width: Math.round(barRect.width), height: Math.round(barRect.height), right: Math.round(barRect.right) } : null,
              barOpacity: barStyle ? parseFloat(barStyle.opacity) : 0,
              barVisibility: barStyle ? barStyle.visibility : "",
              barBg,
              isOpaqueBg,
              brandRect: brandRect ? { x: Math.round(brandRect.left), y: Math.round(brandRect.top), width: Math.round(brandRect.width), height: Math.round(brandRect.height), right: Math.round(brandRect.right), centerY: Math.round(brandRect.top + brandRect.height / 2) } : null,
              brandClipped,
              toggleRect: toggleRect ? { x: Math.round(toggleRect.left), y: Math.round(toggleRect.top), width: Math.round(toggleRect.width), height: Math.round(toggleRect.height), right: Math.round(toggleRect.right), centerY: Math.round(toggleRect.top + toggleRect.height / 2) } : null,
              desktopLinks,
              brokenImages,
              stuckInvisible,
            };
          });

          // Validate checks
          if (metrics.overflowPx > 1) {
            failures.push(`Horizontal overflow: ${metrics.overflowPx}px${metrics.offenders.length ? " -> " + metrics.offenders.join("; ") : ""}`);
          }

          if (metrics.hasElNav && metrics.injectedTopbarCount !== 0) {
            failures.push(`Duplicate injected topbar: found ${metrics.injectedTopbarCount} alongside .elementor-widget-nav-menu`);
          }
          if (!metrics.hasElNav && metrics.injectedTopbarCount !== 1) {
            failures.push(`Expected 1 .mc-injected-topbar on template without Elementor nav menu, found ${metrics.injectedTopbarCount}`);
          }

          if (!metrics.hasBar || !metrics.barRect) {
            failures.push("No visible top header/nav bar found");
          } else {
            if (metrics.barRect.width < vp.width - 2) {
              failures.push(`Header bar width ${metrics.barRect.width}px < viewport ${vp.width}px`);
            }
            if (metrics.barRect.x > 1 || metrics.barRect.right < vp.width - 1) {
              failures.push(`Header bar horizontal bounds x=${metrics.barRect.x}..${metrics.barRect.right} (expected 0..${vp.width})`);
            }
            if (metrics.barOpacity < 0.99 || metrics.barVisibility !== "visible") {
              failures.push(`Header bar hidden/translucent: opacity=${metrics.barOpacity}, visibility=${metrics.barVisibility}`);
            }
            if (!metrics.isOpaqueBg) {
              failures.push(`Header bar background is not opaque: ${metrics.barBg}`);
            }
          }

          if (!metrics.brandRect) {
            failures.push("Brand (.mc-nav-brand) is missing or hidden");
          } else {
            if (metrics.brandRect.x < -1 || metrics.brandRect.right > vp.width + 1) {
              failures.push(`Brand overflows viewport: x=${metrics.brandRect.x}..${metrics.brandRect.right}`);
            }
            if (metrics.brandClipped) {
              failures.push("Brand title text is horizontally clipped");
            }
          }

          if (vp.width <= 1024) {
            if (!metrics.toggleRect) {
              failures.push("Hamburger toggle missing or hidden at <=1024px");
            } else {
              if (metrics.toggleRect.x < -1 || metrics.toggleRect.right > vp.width + 1) {
                failures.push(`Hamburger toggle overflows viewport: x=${metrics.toggleRect.x}..${metrics.toggleRect.right}`);
              }
              if (metrics.brandRect) {
                const cyDiff = Math.abs(metrics.brandRect.centerY - metrics.toggleRect.centerY);
                if (cyDiff > 18) {
                  failures.push(`Brand and hamburger toggle misaligned vertically (centerY delta=${cyDiff}px)`);
                }
              }
            }
          } else if (metrics.desktopLinks.length > 0) {
            const ys = metrics.desktopLinks.map((l) => l.centerY);
            const ySpread = Math.max(...ys) - Math.min(...ys);
            if (ySpread > 18) {
              failures.push(`Desktop nav links wrapped onto multiple rows (centerY spread=${ySpread}px)`);
            }
            const oob = metrics.desktopLinks.filter((l) => l.right > vp.width + 1 || l.left < -1);
            if (oob.length) {
              failures.push(`Desktop nav link(s) overflow viewport: ${oob.map((l) => `${l.text}@${l.right}`).join(", ")}`);
            }
          }

          if (metrics.brokenImages.length) {
            warnings.push(`Broken visible images (${metrics.brokenImages.length}): ${metrics.brokenImages.slice(0, 3).join(", ")}`);
          }
          if (metrics.stuckInvisible.length) {
            warnings.push(`Stuck .elementor-invisible sections in viewport: ${metrics.stuckInvisible.join(", ")}`);
          }

          // Interactive drawer check on representative templates at 390px and 768px
          if ((vp.width === 390 || vp.width === 768) && DRAWER_ROUTES.has(route) && metrics.toggleRect) {
            const stickyToggle = page.locator("header.elementor-sticky--active .elementor-menu-toggle:visible, .elementor-widget-nav-menu.elementor-sticky--active .elementor-menu-toggle:visible");
            const toggleLoc = (await stickyToggle.count()) > 0
              ? stickyToggle.first()
              : page.locator(".elementor-menu-toggle:visible, .mc-injected-toggle:visible").last();
            await toggleLoc.click({ force: true });
            await page.waitForTimeout(480);
            const drawerRes = await page.evaluate(() => {
              const vw = window.innerWidth;
              const drawer =
                [...document.querySelectorAll("nav.elementor-nav-menu--dropdown.elementor-nav-menu__container, .mc-injected-topbar.is-open .mc-injected-links")].find((el) => {
                  const st = getComputedStyle(el);
                  const r = el.getBoundingClientRect();
                  return st.display !== "none" && st.visibility !== "hidden" && r.height > 40;
                }) || null;
              if (!drawer) return { ok: false, reason: "Drawer did not open" };
              const dr = drawer.getBoundingClientRect();
              const dst = getComputedStyle(drawer);
              const links = [...drawer.querySelectorAll("a")].filter((a) => {
                const r = a.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              });
              if (links.length === 0) return { ok: false, reason: "Drawer opened with 0 visible links" };
              const firstLinkSt = getComputedStyle(links[0]);
              const isWhiteText = /rgb\(\s*255,\s*255,\s*255\s*\)/.test(firstLinkSt.color);
              const isWhiteBg = /rgb\(\s*255,\s*255,\s*255\s*\)/.test(firstLinkSt.backgroundColor) || /rgb\(\s*255,\s*255,\s*255\s*\)/.test(dst.backgroundColor);
              if (isWhiteText && isWhiteBg) {
                return { ok: false, reason: `Drawer link contrast bug: white text on white background (${firstLinkSt.color} on ${firstLinkSt.backgroundColor})` };
              }
              return {
                ok: dr.width >= vw - 2 && dr.height >= 120,
                width: Math.round(dr.width),
                height: Math.round(dr.height),
                linkCount: links.length,
                color: firstLinkSt.color,
                bg: firstLinkSt.backgroundColor,
              };
            });
            if (!drawerRes.ok) {
              failures.push(`Mobile/tablet menu drawer failed: ${drawerRes.reason || `w=${drawerRes.width} h=${drawerRes.height}`}`);
            }
            // Close drawer cleanly
            await toggleLoc.click();
            await page.waitForTimeout(350);
          }

          // Sticky scroll check on Single Post #1483 & Search #1563
          if (STICKY_ROUTES.has(route) && (vp.width === 390 || vp.width === 768)) {
            await page.evaluate(() => window.scrollTo(0, 500));
            await page.waitForTimeout(350);
            const stickyRes = await page.evaluate(() => {
              const vw = window.innerWidth;
              const isVis = (el) => {
                const st = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                return st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0;
              };
              const hdr = [...document.querySelectorAll("header.elementor-top-section, .elementor-widget-nav-menu")].find(isVis);
              if (!hdr) return { ok: false, reason: "Header disappeared on scroll" };
              const r = hdr.getBoundingClientRect();
              const st = getComputedStyle(hdr);
              return {
                ok: r.width >= vw - 2 && parseFloat(st.opacity) >= 0.99 && r.top >= -2 && r.top <= 10,
                top: Math.round(r.top),
                width: Math.round(r.width),
                opacity: parseFloat(st.opacity),
              };
            });
            if (!stickyRes.ok) {
              warnings.push(`Sticky header check on scroll: ${JSON.stringify(stickyRes)}`);
            }
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.waitForTimeout(150);
          }

          if (pageErrors.length) {
            warnings.push(`Uncaught pageerror (${pageErrors.length}): ${pageErrors[0].slice(0, 120)}`);
          }

          // Capture screenshots on failures or representative pages
          if (failures.length > 0 || (SCREENSHOT_ROUTES.has(route) && (vp.name === "mobile" || vp.name === "tablet-portrait"))) {
            const fname = `${vp.name}__${slugifyRoute(route)}${failures.length ? "__FAIL" : ""}.png`;
            screenshotPath = path.join(opts.outDir, fname);
            await page.screenshot({ path: screenshotPath, fullPage: false });
          }
        } catch (err) {
          failures.push(`Navigation/check error: ${String(err?.message || err)}`);
        } finally {
          page.off("pageerror", onPageError);
        }

        checks.push({
          route,
          url,
          viewport: vp.name,
          width: vp.width,
          height: vp.height,
          status,
          overflowPx: metrics ? metrics.overflowPx : -1,
          headerWidth: metrics?.barRect ? metrics.barRect.width : 0,
          headerHeight: metrics?.barRect ? metrics.barRect.height : 0,
          injectedTopbarCount: metrics ? metrics.injectedTopbarCount : -1,
          offenders: metrics ? metrics.offenders : [],
          failures,
          warnings,
          screenshot: screenshotPath,
        });
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }

  const failedChecks = checks.filter((c) => c.failures.length > 0).length;
  const warningChecks = checks.filter((c) => c.failures.length === 0 && c.warnings.length > 0).length;
  const passedChecks = checks.length - failedChecks - warningChecks;

  const summary = {
    baseUrl: opts.baseUrl,
    timestamp: new Date().toISOString(),
    parity,
    totalChecks: checks.length,
    passedChecks,
    warningChecks,
    failedChecks,
    checks,
  };

  fs.writeFileSync(path.join(opts.outDir, "results.json"), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(opts.outDir, "report.html"), renderHtmlReport(summary));

  console.log(`Audit complete: ${checks.length} checks | PASS=${passedChecks} WARN=${warningChecks} FAIL=${failedChecks}`);
  console.log(`Parity: ${parity.skipped ? "SKIPPED" : parity.ok ? "PASS (0 diffs)" : `FAIL (css=${parity.cssDiffLines}, js=${parity.jsDiffLines})`}`);
  for (const c of checks) {
    if (c.failures.length || c.warnings.length) {
      console.log(`  [${c.viewport}] ${c.route}`);
      for (const f of c.failures) console.log(`    FAIL: ${f}`);
      for (const w of c.warnings) console.log(`    WARN: ${w}`);
    }
  }
  console.log(`Report written to: ${path.join(opts.outDir, "report.html")}`);

  const hasParityFail = !parity.skipped && !parity.ok;
  if (failedChecks > 0 || hasParityFail || (opts.strict && warningChecks > 0)) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
