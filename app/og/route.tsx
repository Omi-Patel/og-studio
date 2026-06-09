import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decodeSpec } from "@/lib/template";
import type { TemplateId, TemplateSpec } from "@/lib/types";

// Node runtime so we can read bundled fonts from disk and fetch logos
// without a per-request network dependency on a font CDN.
export const runtime = "nodejs";

const WIDTH = 1200;
const HEIGHT = 630;
const DEFAULT_COLOR = "#6366f1";

interface TemplateProps {
  title: string;
  description: string;
  domain: string;
  color: string;
  logo: string | null; // data: URL or null
}

interface AiTemplateProps extends TemplateProps {
  spec: TemplateSpec;
}

/**
 * The OG rendering engine. Driven by query params for the static
 * "generate & download" flow today; the future dynamic/hosted endpoint
 * is a thin wrapper that supplies the same params per page.
 *
 *   /og?title=...&desc=...&domain=...&color=%23ff0055&template=gradient&logo=...
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const color = sanitizeColor(searchParams.get("color")) || DEFAULT_COLOR;
  const logo = await fetchLogo(searchParams.get("logo"));

  const props: TemplateProps = {
    title: (searchParams.get("title") || "Untitled").slice(0, 120),
    description: (searchParams.get("desc") || "").slice(0, 200),
    domain: (searchParams.get("domain") || "").slice(0, 60),
    color,
    logo,
  };
  const template = (searchParams.get("template") || "gradient") as TemplateId;
  // For the AI template, the full design lives in an encoded `spec` param.
  // If it's missing or unusable, fall back to the gradient template.
  const spec = template === "ai" ? decodeSpec(searchParams.get("spec"), color) : null;

  const fonts = await loadFonts();
  return new ImageResponse(renderTemplate(template, props, spec), {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });
}

function renderTemplate(template: TemplateId, p: TemplateProps, spec: TemplateSpec | null) {
  switch (template) {
    case "minimal":
      return <MinimalTemplate {...p} />;
    case "bold":
      return <BoldTemplate {...p} />;
    case "dark":
      return <DarkTemplate {...p} />;
    case "ai":
      return spec ? <AiTemplate {...p} spec={spec} /> : <GradientTemplate {...p} />;
    default:
      return <GradientTemplate {...p} />;
  }
}

// ---- templates -------------------------------------------------------------

/**
 * The AI-designed template. Unlike the fixed templates, its palette, layout and
 * decorative shapes come from a validated {@link TemplateSpec} the model produced
 * for this specific page. All values are already sanitized in `lib/template`.
 */
function AiTemplate({ title, description, domain, logo, spec }: AiTemplateProps) {
  const centered = spec.align === "center";
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        overflow: "hidden",
        fontFamily: "Inter",
        ...specBackground(spec.background),
      }}
    >
      {/* Decorative shapes, drawn behind the content. */}
      {spec.shapes.map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: s.x - s.size / 2,
            top: s.y - s.size / 2,
            width: s.size,
            height: s.size,
            borderRadius: s.size,
            ...(s.kind === "ring"
              ? { border: `${Math.max(8, Math.round(s.size * 0.08))}px solid ${s.color}` }
              : { backgroundColor: s.color }),
          }}
        />
      ))}

      <div style={{ display: "flex" }}>
        <LogoBadge logo={logo} domain={domain} text={spec.domain.color} border={spec.domain.color} />
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: centered ? "center" : "flex-start",
          textAlign: centered ? "center" : "left",
          maxWidth: 1040,
        }}
      >
        {spec.accent.style === "bar" ? (
          <div
            style={{
              display: "flex",
              width: 90,
              height: 8,
              borderRadius: 4,
              backgroundColor: spec.accent.color,
              marginBottom: 28,
            }}
          />
        ) : null}
        {spec.accent.style === "dot" ? (
          <div
            style={{
              display: "flex",
              width: 22,
              height: 22,
              borderRadius: 22,
              backgroundColor: spec.accent.color,
              marginBottom: 28,
            }}
          />
        ) : null}
        <div
          style={{
            display: "flex",
            fontSize: spec.title.size,
            fontWeight: spec.title.weight,
            color: spec.title.color,
            lineHeight: 1.05,
            borderBottom:
              spec.accent.style === "underline" ? `8px solid ${spec.accent.color}` : "none",
            paddingBottom: spec.accent.style === "underline" ? 14 : 0,
          }}
        >
          {title}
        </div>
        {spec.description.show && description ? (
          <div
            style={{
              display: "flex",
              fontSize: 30,
              color: spec.description.color,
              marginTop: 22,
              maxWidth: 960,
            }}
          >
            {clamp(description, 120)}
          </div>
        ) : null}
      </div>

      <div style={{ display: "flex", fontSize: 22, color: spec.domain.color }}>{domain}</div>
    </div>
  );
}

/** Build a Satori-safe background style from validated spec colors. */
function specBackground(bg: TemplateSpec["background"]): Record<string, string> {
  const [a, b, c] = bg.colors;
  if (bg.type === "solid" || !b) return { backgroundColor: a };
  if (bg.type === "radial") {
    return { backgroundImage: `radial-gradient(circle at 30% 25%, ${a} 0%, ${b} 100%)` };
  }
  const stops = c ? `${a} 0%, ${b} 50%, ${c} 100%` : `${a} 0%, ${b} 100%`;
  return { backgroundImage: `linear-gradient(${bg.angle}deg, ${stops})` };
}

function LogoBadge({
  logo,
  domain,
  border,
  text,
}: {
  logo: string | null;
  domain: string;
  border: string;
  text: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logo}
          width={56}
          height={56}
          style={{ borderRadius: 12, marginRight: 18, objectFit: "cover" }}
          alt=""
        />
      ) : null}
      <div
        style={{
          display: "flex",
          fontSize: 26,
          fontWeight: 600,
          color: text,
          padding: logo ? 0 : "10px 26px",
          borderRadius: 999,
          border: logo ? "none" : `2px solid ${border}`,
        }}
      >
        {domain}
      </div>
    </div>
  );
}

function GradientTemplate({ title, description, domain, color, logo }: TemplateProps) {
  const onLight = isLight(color);
  const fg = onLight ? "#0f172a" : "#ffffff";
  const subtle = onLight ? "rgba(15,23,42,0.7)" : "rgba(255,255,255,0.9)";
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        color: fg,
        fontFamily: "Inter",
        backgroundImage: `linear-gradient(135deg, ${color} 0%, ${shift(color, 0.4)} 100%)`,
      }}
    >
      <LogoBadge
        logo={logo}
        domain={domain}
        text={fg}
        border={onLight ? "rgba(15,23,42,0.35)" : "rgba(255,255,255,0.45)"}
      />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            fontSize: 70,
            fontWeight: 800,
            lineHeight: 1.05,
            maxWidth: 1000,
            marginBottom: description ? 24 : 0,
          }}
        >
          {title}
        </div>
        {description ? (
          <div style={{ fontSize: 30, color: subtle, maxWidth: 940 }}>
            {clamp(description, 120)}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", fontSize: 22, color: subtle }}>{domain}</div>
    </div>
  );
}

function MinimalTemplate({ title, description, domain, color, logo }: TemplateProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        backgroundColor: "#ffffff",
        fontFamily: "Inter",
      }}
    >
      <div style={{ width: 16, height: "100%", backgroundColor: color }} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          flex: 1,
        }}
      >
        <div style={{ display: "flex", marginBottom: 28 }}>
          <LogoBadge logo={logo} domain={domain} text={color} border={color} />
        </div>
        <div
          style={{
            fontSize: 66,
            fontWeight: 800,
            color: "#0f172a",
            lineHeight: 1.05,
            marginBottom: description ? 24 : 0,
          }}
        >
          {title}
        </div>
        {description ? (
          <div style={{ fontSize: 30, color: "#475569" }}>
            {clamp(description, 120)}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BoldTemplate({ title, domain, color, logo }: TemplateProps) {
  const onLight = isLight(color);
  const fg = onLight ? "#0f172a" : "#ffffff";
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 90,
        backgroundColor: color,
        color: fg,
        fontFamily: "Inter",
      }}
    >
      <LogoBadge
        logo={logo}
        domain={domain}
        text={fg}
        border={onLight ? "rgba(15,23,42,0.35)" : "rgba(255,255,255,0.45)"}
      />
      <div style={{ fontSize: 88, fontWeight: 800, lineHeight: 1.02 }}>{title}</div>
      <div style={{ display: "flex", fontSize: 26, fontWeight: 600, opacity: 0.85 }}>
        {domain}
      </div>
    </div>
  );
}

function DarkTemplate({ title, description, domain, color, logo }: TemplateProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        backgroundColor: "#0a0a0f",
        fontFamily: "Inter",
      }}
    >
      <LogoBadge logo={logo} domain={domain} text="#e5e7eb" border="rgba(255,255,255,0.18)" />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", width: 90, height: 6, backgroundColor: color, marginBottom: 28 }} />
        <div
          style={{
            fontSize: 72,
            fontWeight: 800,
            color: "#f8fafc",
            lineHeight: 1.04,
            maxWidth: 1000,
            marginBottom: description ? 22 : 0,
          }}
        >
          {title}
        </div>
        {description ? (
          <div style={{ fontSize: 30, color: "#94a3b8", maxWidth: 940 }}>
            {clamp(description, 120)}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", fontSize: 22, color: "#64748b" }}>{domain}</div>
    </div>
  );
}

// ---- helpers ---------------------------------------------------------------

let fontCache: { name: string; data: Buffer; weight: 400 | 600 | 800; style: "normal" }[] | null =
  null;

async function loadFonts() {
  if (fontCache) return fontCache;
  const dir = join(process.cwd(), "assets", "fonts");
  const [r, sb, eb] = await Promise.all([
    readFile(join(dir, "inter-400.woff")),
    readFile(join(dir, "inter-600.woff")),
    readFile(join(dir, "inter-800.woff")),
  ]);
  fontCache = [
    { name: "Inter", data: r, weight: 400, style: "normal" },
    { name: "Inter", data: sb, weight: 600, style: "normal" },
    { name: "Inter", data: eb, weight: 800, style: "normal" },
  ];
  return fontCache;
}

/**
 * Fetch a logo and return a data: URL. Returns null on any problem so a
 * broken/slow/unsupported icon never crashes the render. Only raster formats
 * are embedded (Satori can't reliably rasterize .ico / .svg).
 */
async function fetchLogo(src: string | null): Promise<string | null> {
  if (!src) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!/image\/(png|jpe?g|webp)/.test(ct)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 1_500_000) return null;
    return `data:${ct};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

function clamp(s: string, max: number): string {
  const t = s.trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

/** Accept only #rgb / #rrggbb to avoid injecting arbitrary CSS. */
function sanitizeColor(input: string | null): string | null {
  if (!input) return null;
  const v = input.trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : null;
}

function toRgb(hex: string): [number, number, number] {
  const c = hex.replace("#", "");
  const full = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/** WCAG relative luminance; true when a color is light enough to need dark text. */
function isLight(hex: string): boolean {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

/** Darken a color toward black by `amount` (0..1) for gradient depth. */
function shift(hex: string, amount: number): string {
  const mix = (c: number) => Math.round(c * (1 - amount));
  const [r, g, b] = toRgb(hex);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}
