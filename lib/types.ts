export interface ScrapedMeta {
  /** Final, normalized URL after redirects. */
  url: string;
  /** Bare hostname, e.g. "stripe.com". */
  domain: string;
  title: string;
  description: string;
  /** Absolute favicon URL, if discoverable. */
  favicon: string | null;
  /** Existing og:image, if the page already has one. */
  image: string | null;
  /** <meta name="theme-color">, used to seed the OG image accent color. */
  themeColor: string | null;
  siteName: string | null;
}

export type TemplateId = "gradient" | "minimal" | "bold" | "dark" | "ai";

export interface HeadlineResult {
  headlines: string[];
  /** Whether headlines came from the AI provider or the deterministic fallback. */
  source: "ai" | "fallback";
}

/**
 * A fully AI-designed OG layout, expressed as a constrained set of design
 * tokens rather than free-form markup. The renderer in `app/og` consumes this
 * deterministically, so a model can never inject arbitrary CSS or break a
 * render — every field is validated and clamped on the way in.
 */
export interface TemplateSpec {
  /** Short human label for the design, e.g. "Midnight Aurora". */
  name: string;
  background: {
    type: "solid" | "linear" | "radial";
    /** 1–3 CSS colors (hex or rgba), validated server-side. */
    colors: string[];
    /** Gradient angle in degrees (linear only). */
    angle: number;
  };
  /** Decorative translucent shapes for depth. Rendered absolutely-positioned. */
  shapes: Array<{
    kind: "circle" | "ring";
    color: string;
    /** Diameter in px. */
    size: number;
    /** Center position in px on the 1200×630 canvas (may sit off-canvas). */
    x: number;
    y: number;
  }>;
  title: {
    color: string;
    /** Font size in px. */
    size: number;
    weight: 400 | 600 | 800;
  };
  /** Whether to show the description, and in what color. */
  description: { show: boolean; color: string };
  accent: { color: string; style: "bar" | "dot" | "underline" | "none" };
  domain: { color: string };
  align: "left" | "center";
}

export interface TemplateResult {
  spec: TemplateSpec;
  /** Whether the spec came from the AI provider or the deterministic fallback. */
  source: "ai" | "fallback";
}

/** Every OG / Twitter tag we surface in the debugger. */
export interface OgTags {
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  ogUrl: string | null;
  ogType: string | null;
  ogSiteName: string | null;
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
  htmlTitle: string | null;
  themeColor: string | null;
  canonical: string | null;
  favicon: string | null;
}

export interface OgImageInfo {
  /** Absolute, resolved image URL. */
  url: string;
  contentType: string | null;
  width: number | null;
  height: number | null;
  bytes: number | null;
  reachable: boolean;
}

export type IssueLevel = "error" | "warn" | "ok";

export interface OgIssue {
  level: IssueLevel;
  message: string;
  /** Optional hint on how to resolve it. */
  fix?: string;
}

export interface InspectResult {
  url: string;
  domain: string;
  tags: OgTags;
  /** Resolved preview values (with fallbacks) used to render platform cards. */
  preview: {
    title: string;
    description: string;
    image: string | null;
  };
  image: OgImageInfo | null;
  issues: OgIssue[];
}
