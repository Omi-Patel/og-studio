import Groq from "groq-sdk";
import type { ScrapedMeta, TemplateResult, TemplateSpec } from "./types";

// Override via GROQ_MODEL if this id is ever deprecated by Groq.
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

/**
 * Ask the model to design a complete OG layout for this page, returned as a
 * constrained {@link TemplateSpec}. Uses Groq when GROQ_API_KEY is set; falls
 * back to a deterministic, brand-seeded design otherwise so the feature works
 * with no key during dev. The result is always sanitized before it leaves here.
 */
export async function generateTemplateSpec(
  meta: ScrapedMeta,
  headline: string,
  seedColor: string,
): Promise<TemplateResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { spec: fallbackSpec(seedColor), source: "fallback" };

  try {
    const groq = new Groq({ apiKey: key });
    const completion = await groq.chat.completions.create({
      model: MODEL,
      max_tokens: 700,
      temperature: 0.9,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content:
            `Headline that will appear on the image: ${headline}\n` +
            `Page description: ${meta.description || "(none)"}\n` +
            `Site: ${meta.domain}\n` +
            `Brand accent color to harmonize with: ${seedColor}\n\n` +
            "Design one striking, original Open Graph layout for this page.",
        },
      ],
    });

    const text = completion.choices[0]?.message?.content ?? "";
    const raw = extractObject(text);
    if (raw) return { spec: sanitizeSpec(raw, seedColor), source: "ai" };
  } catch (err) {
    console.error("Template generation failed, using fallback:", err);
  }

  return { spec: fallbackSpec(seedColor), source: "fallback" };
}

const SYSTEM_PROMPT =
  "You are a senior brand designer creating eye-catching Open Graph share images (1200x630). " +
  "Respond ONLY with a JSON object describing the design, with exactly these fields:\n" +
  '{\n' +
  '  "name": string (2-3 word design name),\n' +
  '  "background": { "type": "solid"|"linear"|"radial", "colors": [hex strings, 1-3], "angle": number 0-360 },\n' +
  '  "shapes": [ { "kind": "circle"|"ring", "color": rgba string, "size": 200-800, "x": -200..1400, "y": -200..830 } ] (0-3 items, use translucent rgba for soft depth),\n' +
  '  "title": { "color": hex, "size": 56-92, "weight": 400|600|800 },\n' +
  '  "description": { "show": boolean, "color": hex },\n' +
  '  "accent": { "color": hex, "style": "bar"|"dot"|"underline"|"none" },\n' +
  '  "domain": { "color": hex },\n' +
  '  "align": "left"|"center"\n' +
  "}\n" +
  "CONTRAST IS THE #1 RULE: pick ONE background brightness regime and commit. " +
  "For a dark background (dark/saturated colors) use near-white text (#ffffff / #f8fafc); " +
  "for a light background (pale/pastel colors) use near-black text (#0f172a / #111827). " +
  "Never make the title color close in brightness to the background, and keep gradient stops in the same brightness family so text stays readable across the whole image. " +
  "Description and domain share the title's color family, just slightly dimmer. " +
  "Make it bold and modern. Vary the palette and composition based on the content's mood. No markdown, no commentary, JSON only.";

// ---- validation / sanitization --------------------------------------------
//
// Everything below treats the model output as untrusted. Each field is parsed
// into a known shape with hard bounds; anything missing or invalid falls back
// to a safe default, and colors are reconstructed from validated numbers so no
// raw model string is ever interpolated into a CSS value.

function sanitizeSpec(raw: Record<string, unknown>, seed: string): TemplateSpec {
  const fb = fallbackSpec(seed);
  const bg = obj(raw.background);
  const title = obj(raw.title);
  const desc = obj(raw.description);
  const accent = obj(raw.accent);
  const domain = obj(raw.domain);

  const spec: TemplateSpec = {
    name: clampStr(raw.name, 40) || fb.name,
    background: {
      type: oneOf(bg.type, ["solid", "linear", "radial"], fb.background.type),
      colors: colorList(bg.colors, fb.background.colors),
      angle: num(bg.angle, 0, 360, fb.background.angle),
    },
    shapes: shapeList(raw.shapes),
    title: {
      color: color(title.color, fb.title.color),
      size: num(title.size, 48, 96, fb.title.size),
      weight: oneOf(title.weight, [400, 600, 800], fb.title.weight),
    },
    description: {
      show: typeof desc.show === "boolean" ? desc.show : true,
      color: color(desc.color, fb.description.color),
    },
    accent: {
      color: color(accent.color, fb.accent.color),
      style: oneOf(accent.style, ["bar", "dot", "underline", "none"], fb.accent.style),
    },
    domain: { color: color(domain.color, fb.domain.color) },
    align: oneOf(raw.align, ["left", "center"], fb.align),
  };

  // The model frequently picks a text color close to the background, leaving the
  // headline unreadable. Don't trust it: force every text color to meet a
  // contrast target against the actual background, keeping the model's choice
  // only when it already passes.
  return enforceContrast(spec);
}

// ---- contrast enforcement -------------------------------------------------

/**
 * Guarantee legible text regardless of the palette the model returned. Each
 * text color is tested (composited, if translucent) against every background
 * gradient stop — the worst case — and snapped to black/white when it fails.
 */
function enforceContrast(spec: TemplateSpec): TemplateSpec {
  spec = cohereBackground(spec);
  const stops = spec.background.colors.map(toRgb).filter((c): c is Rgb => !!c);
  if (!stops.length) return spec;

  // Worst-case contrast of a (possibly translucent) text color over the bg.
  const worst = (c: string): number => {
    const fg = parseColor(c);
    if (!fg) return 0;
    return Math.min(...stops.map((bg) => contrast(composite(fg, bg), bg)));
  };

  const DARK = "#0f172a";
  const LIGHT = "#ffffff";
  // The base text color that reads best across the whole background.
  const base = worst(LIGHT) >= worst(DARK) ? LIGHT : DARK;
  const onDark = base === LIGHT;
  const muted = onDark ? "rgba(255,255,255,0.86)" : "rgba(15,23,42,0.72)";

  // Large bold title needs ~3:1; body/labels need ~4.5:1 (WCAG AA).
  const fix = (c: string, min: number, fallbackColor: string) =>
    worst(c) >= min ? c : worst(fallbackColor) >= min ? fallbackColor : base;

  return {
    ...spec,
    title: { ...spec.title, color: fix(spec.title.color, 3, base) },
    description: { ...spec.description, color: fix(spec.description.color, 4.5, muted) },
    domain: { ...spec.domain, color: fix(spec.domain.color, 4.5, muted) },
    // Accent is decorative, not text — it only needs to be visibly distinct.
    accent: { ...spec.accent, color: worst(spec.accent.color) >= 1.6 ? spec.accent.color : base },
  };
}

/**
 * Keep a multi-stop background cohesive. A gradient that runs from very light
 * to very dark has no single readable text color; when the luminance spread is
 * too wide we pull the other stops halfway toward the most saturated "hero"
 * color, tightening the range while preserving the design's dominant hue.
 */
function cohereBackground(spec: TemplateSpec): TemplateSpec {
  if (spec.background.type === "solid") return spec;
  const rgb = spec.background.colors.map(toRgb);
  if (rgb.length < 2 || rgb.some((c) => !c)) return spec;
  const stops = rgb as Rgb[];

  const lums = stops.map(luminance);
  if (Math.max(...lums) - Math.min(...lums) <= 0.4) return spec;

  let hero = 0;
  for (let i = 1; i < stops.length; i++) {
    if (saturation(stops[i]) > saturation(stops[hero])) hero = i;
  }
  const colors = stops.map((c, i) =>
    i === hero ? rgbToHex(c) : rgbToHex(mix(c, stops[hero], 0.55)),
  );
  return { ...spec, background: { ...spec.background, colors } };
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return a.map((c, i) => Math.round(c * (1 - t) + b[i] * t)) as Rgb;
}

function saturation([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function rgbToHex([r, g, b]: Rgb): string {
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}

type Rgb = [number, number, number];

function parseColor(c: string): { rgb: Rgb; a: number } | null {
  const s = c.trim();
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/i);
  if (m) {
    return {
      rgb: [+m[1], +m[2], +m[3]] as Rgb,
      a: m[4] === undefined ? 1 : Math.min(1, Math.max(0, parseFloat(m[4]))),
    };
  }
  const rgb = toRgb(s);
  return rgb ? { rgb, a: 1 } : null;
}

function toRgb(hex: string): Rgb | null {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Alpha-composite a foreground color over an opaque background. */
function composite(fg: { rgb: Rgb; a: number }, bg: Rgb): Rgb {
  return fg.rgb.map((c, i) => Math.round(c * fg.a + bg[i] * (1 - fg.a))) as Rgb;
}

function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminance([r, g, b]: Rgb): number {
  const lin = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function shapeList(input: unknown): TemplateSpec["shapes"] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 3)
    .map((s) => obj(s))
    .map((s) => ({
      kind: oneOf(s.kind, ["circle", "ring"] as const, "circle"),
      color: color(s.color, "rgba(255,255,255,0.12)"),
      size: num(s.size, 120, 900, 400),
      x: num(s.x, -300, 1500, 1000),
      y: num(s.y, -300, 930, 120),
    }));
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

function num(v: unknown, min: number, max: number, fb: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  if (!Number.isFinite(n)) return fb;
  return Math.min(max, Math.max(min, n));
}

function oneOf<T>(v: unknown, allowed: readonly T[], fb: T): T {
  return allowed.includes(v as T) ? (v as T) : fb;
}

function clampStr(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function colorList(v: unknown, fb: string[]): string[] {
  if (!Array.isArray(v)) return fb;
  const out = v.map((c) => color(c, "")).filter(Boolean);
  return out.length ? out.slice(0, 3) : fb;
}

/**
 * Accept only #hex (3/6/8) or rgb()/rgba() with numeric channels, and
 * re-emit a canonical string built from the parsed numbers. Anything else
 * yields the fallback — so a malicious value can never reach the CSS.
 */
function color(v: unknown, fb: string): string {
  if (typeof v !== "string") return fb;
  const s = v.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s.toLowerCase();
  const m = s.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/i,
  );
  if (m) {
    const ch = [m[1], m[2], m[3]].map((x) => Math.min(255, parseInt(x, 10)));
    const a = m[4] === undefined ? 1 : Math.min(1, Math.max(0, parseFloat(m[4])));
    return `rgba(${ch[0]},${ch[1]},${ch[2]},${a})`;
  }
  return fb;
}

function extractObject(text: string): Record<string, unknown> | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// ---- deterministic fallback -----------------------------------------------

/** A polished, brand-seeded design used when no API key is configured. */
export function fallbackSpec(seed: string): TemplateSpec {
  const base = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(seed) ? seed : "#6366f1";
  return {
    name: "Aurora",
    background: { type: "linear", colors: [base, darken(base, 0.55)], angle: 135 },
    shapes: [
      { kind: "circle", color: "rgba(255,255,255,0.10)", size: 520, x: 1040, y: 120 },
      { kind: "ring", color: "rgba(255,255,255,0.14)", size: 300, x: 120, y: 560 },
    ],
    title: { color: "#ffffff", size: 76, weight: 800 },
    description: { show: true, color: "rgba(255,255,255,0.85)" },
    accent: { color: "#ffffff", style: "bar" },
    domain: { color: "rgba(255,255,255,0.8)" },
    align: "left",
  };
}

function darken(hex: string, amount: number): string {
  const c = hex.replace("#", "");
  const full = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  const n = parseInt(full, 16);
  const r = Math.round(((n >> 16) & 255) * (1 - amount));
  const g = Math.round(((n >> 8) & 255) * (1 - amount));
  const b = Math.round((n & 255) * (1 - amount));
  return `rgb(${r},${g},${b})`;
}

// ---- transport (spec <-> url param) ---------------------------------------

/**
 * Encode a spec for the `?spec=` query param (base64url of compact JSON).
 * Runs in the browser, so it avoids Node's `Buffer` (whose bundled polyfill
 * lacks the "base64url" encoding) and uses TextEncoder + btoa instead.
 */
export function encodeSpec(spec: TemplateSpec): string {
  const bytes = new TextEncoder().encode(JSON.stringify(spec));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Decode a `?spec=` param back into a sanitized spec, or null if unusable. */
export function decodeSpec(param: string | null, seed: string): TemplateSpec | null {
  if (!param) return null;
  try {
    const json = Buffer.from(param, "base64url").toString("utf8");
    const raw = JSON.parse(json);
    if (!raw || typeof raw !== "object") return null;
    return sanitizeSpec(raw as Record<string, unknown>, seed);
  } catch {
    return null;
  }
}
