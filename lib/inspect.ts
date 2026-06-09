import * as cheerio from "cheerio";
import { imageSize } from "image-size";
import { normalizeUrl } from "./scrape";
import type { InspectResult, OgImageInfo, OgIssue, OgTags } from "./types";

const RECOMMENDED_W = 1200;
const RECOMMENDED_H = 630;
const MIN_W = 600;
const MIN_H = 315;
const MAX_BYTES = 5 * 1024 * 1024; // 5MB — most platforms reject or down-rank larger
const RASTER = /image\/(png|jpe?g|webp|gif)/i;

/** Inspect a URL's Open Graph setup the way a sharing platform would. */
export async function inspectUrl(rawUrl: string): Promise<InspectResult> {
  const url = normalizeUrl(rawUrl);

  const res = await fetch(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (compatible; OGImageBot/1.0; +https://og-image-generator.app)",
      accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Could not fetch the page (HTTP ${res.status}).`);

  const finalUrl = res.url || url;
  const base = new URL(finalUrl);
  const domain = base.hostname.replace(/^www\./, "");
  const $ = cheerio.load(await res.text());

  const attr = (sel: string): string | null => {
    const el = $(sel).first();
    const v = el.attr("content");
    return v && v.trim() ? v.trim() : null;
  };

  const tags: OgTags = {
    ogTitle: attr('meta[property="og:title"]'),
    ogDescription: attr('meta[property="og:description"]'),
    ogImage: attr('meta[property="og:image"]') || attr('meta[property="og:image:url"]'),
    ogUrl: attr('meta[property="og:url"]'),
    ogType: attr('meta[property="og:type"]'),
    ogSiteName: attr('meta[property="og:site_name"]'),
    twitterCard: attr('meta[name="twitter:card"]'),
    twitterTitle: attr('meta[name="twitter:title"]'),
    twitterDescription: attr('meta[name="twitter:description"]'),
    twitterImage: attr('meta[name="twitter:image"]'),
    htmlTitle: $("title").first().text().trim() || null,
    themeColor: attr('meta[name="theme-color"]'),
    canonical: $('link[rel="canonical"]').attr("href")?.trim() || null,
    favicon:
      $('link[rel="icon"]').attr("href") ||
      $('link[rel="shortcut icon"]').attr("href") ||
      $('link[rel="apple-touch-icon"]').attr("href") ||
      null,
  };

  // The raw image reference (may be relative — we keep that fact for validation).
  const rawImageRef = tags.ogImage || tags.twitterImage;
  const isAbsolute = !!rawImageRef && /^https?:\/\//i.test(rawImageRef);
  const resolvedImage = rawImageRef ? new URL(rawImageRef, base).toString() : null;

  const image = resolvedImage ? await probeImage(resolvedImage) : null;
  const issues = buildIssues(tags, rawImageRef, isAbsolute, image);

  return {
    url: finalUrl,
    domain,
    tags,
    preview: {
      title: tags.ogTitle || tags.twitterTitle || tags.htmlTitle || domain,
      description: tags.ogDescription || tags.twitterDescription || "",
      image: image?.reachable ? image.url : null,
    },
    image,
    issues,
  };
}

/** Fetch the image to learn its real type, dimensions and size. */
async function probeImage(url: string): Promise<OgImageInfo> {
  const info: OgImageInfo = {
    url,
    contentType: null,
    width: null,
    height: null,
    bytes: null,
    reachable: false,
  };
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return info;
    info.reachable = true;
    info.contentType = (res.headers.get("content-type") || "").split(";")[0] || null;
    const buf = Buffer.from(await res.arrayBuffer());
    info.bytes = buf.byteLength;
    try {
      const dim = imageSize(buf);
      info.width = dim.width ?? null;
      info.height = dim.height ?? null;
    } catch {
      // Unsupported/SVG: leave dimensions null; validation handles it.
    }
  } catch {
    // network/timeout — reachable stays false
  }
  return info;
}

function buildIssues(
  tags: OgTags,
  rawImageRef: string | null,
  isAbsolute: boolean,
  image: OgImageInfo | null,
): OgIssue[] {
  const issues: OgIssue[] = [];

  // --- image presence & URL ---
  if (!tags.ogImage) {
    issues.push({
      level: "error",
      message: "No og:image tag — most platforms will show a blank or text-only preview.",
      fix: "Generate one and add the og:image meta tag.",
    });
  }
  if (rawImageRef && !isAbsolute) {
    issues.push({
      level: "error",
      message: "og:image is a relative URL. Crawlers can't resolve it — it must be an absolute https:// URL.",
      fix: "Use the full https://… URL of the image.",
    });
  }
  if (rawImageRef && isAbsolute && rawImageRef.startsWith("http://")) {
    issues.push({
      level: "warn",
      message: "og:image is served over http://. Some platforms ignore non-https images.",
    });
  }
  if (rawImageRef && image && !image.reachable) {
    issues.push({
      level: "error",
      message: "The og:image URL could not be fetched (timeout, 404, or blocked).",
    });
  }

  // --- image properties ---
  if (image?.reachable) {
    if (image.contentType && !RASTER.test(image.contentType)) {
      issues.push({
        level: "warn",
        message: `Image type "${image.contentType}" may not render on all platforms. Prefer PNG or JPG.`,
      });
    }
    if (image.width && image.height) {
      if (image.width < MIN_W || image.height < MIN_H) {
        issues.push({
          level: "error",
          message: `Image is ${image.width}×${image.height}. Below ${MIN_W}×${MIN_H} it renders as a small square thumbnail, not a large card.`,
          fix: `Use ${RECOMMENDED_W}×${RECOMMENDED_H}.`,
        });
      } else {
        const ratio = image.width / image.height;
        if (Math.abs(ratio - 1.91) > 0.25) {
          issues.push({
            level: "warn",
            message: `Aspect ratio is ${ratio.toFixed(2)}:1. Platforms crop toward 1.91:1 (${RECOMMENDED_W}×${RECOMMENDED_H}), so edges may be cut.`,
          });
        }
      }
    }
    if (image.bytes && image.bytes > MAX_BYTES) {
      issues.push({
        level: "warn",
        message: `Image is ${(image.bytes / 1024 / 1024).toFixed(1)}MB. Keep it under 5MB — some platforms reject larger files.`,
      });
    }
  }

  // --- text tags ---
  if (!tags.ogTitle) {
    issues.push({
      level: "warn",
      message: "No og:title — platforms fall back to the <title>, which is often not optimized for sharing.",
    });
  }
  if (!tags.ogDescription) {
    issues.push({
      level: "warn",
      message: "No og:description — the preview card will have no supporting text.",
    });
  }

  // --- twitter ---
  if (!tags.twitterCard) {
    issues.push({
      level: "warn",
      message: 'No twitter:card — add twitter:card="summary_large_image" for a full-width preview on X.',
    });
  } else if (tags.twitterCard !== "summary_large_image" && (tags.ogImage || tags.twitterImage)) {
    issues.push({
      level: "warn",
      message: `twitter:card is "${tags.twitterCard}". Use "summary_large_image" to show the image full-width.`,
    });
  }

  if (!issues.some((i) => i.level === "error" || i.level === "warn")) {
    issues.push({ level: "ok", message: "Looks good — your Open Graph setup is solid." });
  }
  return issues;
}
