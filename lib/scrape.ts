import * as cheerio from "cheerio";
import type { ScrapedMeta } from "./types";

/** Prepend https:// if missing and validate the URL. */
export function normalizeUrl(input: string): string {
  let s = input.trim();
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  // Throws if invalid — caller surfaces the error.
  return new URL(s).toString();
}

/**
 * Fetch a URL and extract the metadata we need to compose an OG image.
 * Resilient: missing fields fall back to sensible defaults rather than throwing.
 */
export async function scrapeUrl(rawUrl: string): Promise<ScrapedMeta> {
  const url = normalizeUrl(rawUrl);

  const res = await fetch(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (compatible; OGImageBot/1.0; +https://og-image-generator.app)",
      accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`Could not fetch the page (HTTP ${res.status}).`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const u = new URL(res.url || url);
  const domain = u.hostname.replace(/^www\./, "");

  // Try each selector in order; first non-empty content/text wins.
  const pick = (selectors: string[]): string | null => {
    for (const sel of selectors) {
      const el = $(sel).first();
      const value = el.attr("content") ?? el.text();
      if (value && value.trim()) return value.trim();
    }
    return null;
  };

  const title =
    pick(['meta[property="og:title"]', 'meta[name="twitter:title"]']) ||
    $("title").first().text().trim() ||
    domain;

  const description =
    pick([
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
      'meta[name="description"]',
    ]) || "";

  const image = pick([
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ]);

  const themeColor = pick(['meta[name="theme-color"]']);
  const siteName = pick(['meta[property="og:site_name"]']);

  const faviconHref =
    $('link[rel="icon"]').attr("href") ||
    $('link[rel="shortcut icon"]').attr("href") ||
    $('link[rel="apple-touch-icon"]').attr("href") ||
    "/favicon.ico";

  return {
    url: res.url || url,
    domain,
    title,
    description,
    favicon: faviconHref ? new URL(faviconHref, u).toString() : null,
    image: image ? new URL(image, u).toString() : null,
    themeColor,
    siteName,
  };
}
