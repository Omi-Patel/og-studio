"use client";

import { ArrowRight, Layers, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { encodeSpec } from "@/lib/template";
import type {
  HeadlineResult,
  ScrapedMeta,
  TemplateId,
  TemplateResult,
  TemplateSpec,
} from "@/lib/types";

const TEMPLATES: { id: TemplateId; label: string }[] = [
  { id: "gradient", label: "Gradient" },
  { id: "minimal", label: "Minimal" },
  { id: "bold", label: "Bold" },
  { id: "dark", label: "Dark" },
];

// active === CUSTOM selects the user-entered tagline instead of a suggestion.
const CUSTOM = -1;

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [meta, setMeta] = useState<ScrapedMeta | null>(null);
  const [headlines, setHeadlines] = useState<string[]>([]);
  const [headlineSource, setHeadlineSource] = useState<HeadlineResult["source"]>("fallback");

  const [template, setTemplate] = useState<TemplateId>("gradient");
  const [color, setColor] = useState("#c96442");
  const [active, setActive] = useState(0);
  const [custom, setCustom] = useState("");
  const [copied, setCopied] = useState(false);

  // AI-designed template: spec produced on demand, plus its loading/error state.
  const [aiSpec, setAiSpec] = useState<TemplateSpec | null>(null);
  const [aiSpecSource, setAiSpecSource] = useState<TemplateResult["source"]>("ai");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Prefill from ?url= (e.g. arriving from the debugger's "fix this" CTA).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("url");
    if (q) setUrl(q);
  }, []);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMeta(null);
    setHeadlines([]);
    setCustom("");
    setAiSpec(null);
    setAiError(null);
    setTemplate("gradient");
    try {
      const sRes = await fetch("/api/scrape", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const sData = await sRes.json();
      if (!sRes.ok) throw new Error(sData.error || "Failed to read the URL.");
      const scraped = sData as ScrapedMeta;
      setMeta(scraped);
      if (isHex(scraped.themeColor)) setColor(scraped.themeColor!);

      const hRes = await fetch("/api/headline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(scraped),
      });
      const hData = (await hRes.json()) as HeadlineResult;
      if (!hRes.ok) throw new Error((hData as unknown as { error: string }).error);
      setHeadlines(hData.headlines);
      setHeadlineSource(hData.source);
      setActive(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  // The headline currently chosen (an AI suggestion, or the custom tagline).
  const currentHeadline = useMemo(() => {
    if (!meta) return "";
    return active === CUSTOM ? custom.trim() || meta.title : headlines[active] ?? meta.title;
  }, [meta, headlines, active, custom]);

  const ogPath = useMemo(() => {
    if (!meta || headlines.length === 0) return null;
    return buildOgUrl({
      title: currentHeadline,
      desc: meta.description,
      domain: meta.domain,
      color,
      template,
      logo: meta.favicon ?? "",
      spec: template === "ai" ? aiSpec : null,
    });
  }, [meta, headlines, currentHeadline, color, template, aiSpec]);

  async function generateTemplate() {
    if (!meta) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/template", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ meta, headline: currentHeadline, color }),
      });
      const data = (await res.json()) as TemplateResult & { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to design a template.");
      setAiSpec(data.spec);
      setAiSpecSource(data.source);
      setTemplate("ai");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAiLoading(false);
    }
  }

  const ogAbsUrl =
    ogPath && typeof window !== "undefined" ? window.location.origin + ogPath : ogPath;
  const metaTags = ogAbsUrl ? metaSnippet(ogAbsUrl) : "";

  async function copyTags() {
    if (!metaTags) return;
    await navigator.clipboard.writeText(metaTags);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const hasResult = !!meta && headlines.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-6">
      {/* Hero */}
      <section className="pt-16 text-center sm:pt-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          AI-powered · zero design work
        </span>
        <h1 className="mx-auto mt-6 max-w-3xl text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
          Beautiful link previews{" "}
          <span className="text-primary">for any URL</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
          Paste a link. Get a professional, conversion-focused Open Graph image with
          AI-written headlines — in seconds.
        </p>

        <form
          onSubmit={generate}
          className="mx-auto mt-9 flex max-w-xl items-center gap-2 rounded-xl border border-border bg-card p-2 shadow-lg shadow-black/5 focus-within:border-ring"
        >
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://yourdomain.com/page"
            className="w-full min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            disabled={loading || !url.trim()}
            className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Generating…" : "Generate"}
          </button>
        </form>

        {error && (
          <p className="mx-auto mt-4 max-w-xl rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      {/* Results — two columns: sticky preview + scrolling configuration */}
      {hasResult && (
        <section className="mt-14 grid gap-8 lg:grid-cols-2 lg:items-start">
          {/* Preview (sticky on desktop) */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-24">
            <Panel>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ogPath!}
                alt="OG preview"
                width={1200}
                height={630}
                className="w-full rounded-lg border border-border"
              />
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-muted-foreground">
                  1200 × 630 ·{" "}
                  {headlineSource === "ai" ? "AI headlines" : "fallback headlines (no API key)"}
                </span>
                <a
                  href={ogPath!}
                  download={`og-${meta!.domain}.png`}
                  className="shrink-0 rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Download PNG
                </a>
              </div>
            </Panel>

            {meta!.image && (
              <Panel>
                <p className="mb-3 text-sm font-medium text-muted-foreground">
                  Current image on this page
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={meta!.image}
                  alt="Current OG image"
                  className="w-full max-w-sm rounded-lg border border-border"
                />
              </Panel>
            )}
          </div>

          {/* Configuration */}
          <div className="min-w-0 space-y-6">
            <Panel>
              <p className="mb-3 text-sm font-medium text-muted-foreground">Headline variant</p>
              <div className="grid gap-2">
                {headlines.map((h, i) => (
                  <button
                    key={i}
                    onClick={() => setActive(i)}
                    className={`rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                      i === active
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-card text-foreground hover:border-muted-foreground/40"
                    }`}
                  >
                    {h}
                  </button>
                ))}

                <div
                  className={`rounded-lg border px-4 py-3 transition-colors ${
                    active === CUSTOM
                      ? "border-primary bg-accent"
                      : "border-border bg-card hover:border-muted-foreground/40"
                  }`}
                >
                  <input
                    type="text"
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                    onFocus={() => setActive(CUSTOM)}
                    placeholder="Write your own tagline…"
                    className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                  />
                </div>
              </div>
            </Panel>

            <Panel>
              <div className="flex flex-wrap items-start gap-8">
                <div>
                  <p className="mb-2 text-sm font-medium text-muted-foreground">Template</p>
                  <div className="flex flex-wrap gap-2">
                    {TEMPLATES.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setTemplate(t.id)}
                        className={`rounded-lg border px-4 py-2 text-sm transition-colors ${
                          t.id === template
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-card text-foreground hover:border-muted-foreground/40"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}

                    {/* AI template: generate on first click, then selectable like the rest. */}
                    <button
                      onClick={() => (aiSpec ? setTemplate("ai") : generateTemplate())}
                      disabled={aiLoading}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm transition-colors disabled:opacity-60 ${
                        template === "ai"
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-primary/50 bg-primary/5 text-foreground hover:border-primary"
                      }`}
                    >
                      <Sparkles size={15} />
                      {aiLoading ? "Designing…" : aiSpec ? "AI design" : "Generate with AI"}
                    </button>
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium text-muted-foreground">Accent color</p>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-10 w-16 cursor-pointer rounded border border-border bg-card"
                  />
                </div>
              </div>

              {aiError && (
                <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {aiError}
                </p>
              )}

              {aiSpec && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-accent/40 px-4 py-3">
                  <span className="text-xs text-muted-foreground">
                    AI design:{" "}
                    <span className="font-medium text-foreground">“{aiSpec.name}”</span>
                    {aiSpecSource === "fallback" && " · sample design (no API key)"}
                  </span>
                  <button
                    onClick={generateTemplate}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-60"
                  >
                    <Sparkles size={14} />
                    {aiLoading ? "Designing…" : "Regenerate"}
                  </button>
                </div>
              )}

              <p className="mt-3 text-xs text-muted-foreground">
                The AI design adapts the layout, palette and shapes to your page and headline.
                Switch headlines, then regenerate to restyle around them.
              </p>
            </Panel>

            <Panel>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-medium text-muted-foreground">Add to your &lt;head&gt;</p>
                <button
                  onClick={copyTags}
                  className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-zinc-900 p-4 text-xs text-zinc-100">
                {metaTags}
              </pre>
              <p className="mt-2 text-xs text-muted-foreground">
                Points <code>og:image</code> at the hosted URL, so it updates when you regenerate.
                Prefer a static file? Use “Download PNG.”
              </p>
            </Panel>
          </div>
        </section>
      )}

      {/* Marketing */}
      <>
          <section className="mt-28">
            <div className="grid gap-5 sm:grid-cols-3">
              <Feature
                title="AI headlines"
                body="We rewrite your page title into punchy, click-worthy variants tuned for conversion."
                icon={<Sparkles size={20} />}
              />
              <Feature
                title="Pro templates"
                body="Four polished, brand-aware layouts with real typography. Pick a color and ship."
                icon={<Layers size={20} />}
              />
              <Feature
                title="Preview debugger"
                body="See exactly how your link looks on X, LinkedIn, Slack and Discord — and what to fix."
                icon={<ShieldCheck size={20} />}
              />
            </div>
          </section>

          <section className="mt-24">
            <h2 className="text-center text-2xl font-semibold tracking-tight text-foreground">
              How it works
            </h2>
            <div className="mx-auto mt-10 grid max-w-4xl gap-8 sm:grid-cols-3">
              <Step n={1} title="Paste a URL" body="We read your page's title, description, brand color and logo." />
              <Step n={2} title="Pick a variant" body="Choose an AI headline, template and accent color. Live preview." />
              <Step n={3} title="Ship it" body="Download the PNG or copy ready-made meta tags into your head." />
            </div>
            <div className="mt-12 text-center">
              <Link
                href="/debug"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground shadow-sm hover:border-muted-foreground/40"
              >
                Already deployed? Debug your link previews
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>
        </>
    </div>
  );
}

// ---- small presentational pieces ------------------------------------------

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">{children}</div>
  );
}

function Feature({
  title,
  body,
  icon,
}: {
  title: string;
  body: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-primary">
        {icon}
      </div>
      <h3 className="mt-4 font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div className="text-center">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card font-semibold text-primary shadow-sm">
        {n}
      </div>
      <h3 className="mt-4 font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

// ---- helpers ---------------------------------------------------------------

function buildOgUrl(params: {
  title: string;
  desc: string;
  domain: string;
  color: string;
  template: TemplateId;
  logo: string;
  spec: TemplateSpec | null;
}): string {
  const q = new URLSearchParams({
    title: params.title,
    desc: params.desc,
    domain: params.domain,
    color: params.color,
    template: params.template,
  });
  if (params.logo) q.set("logo", params.logo);
  if (params.template === "ai" && params.spec) q.set("spec", encodeSpec(params.spec));
  return `/og?${q.toString()}`;
}

function metaSnippet(absUrl: string): string {
  return [
    `<meta property="og:image" content="${absUrl}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${absUrl}" />`,
  ].join("\n");
}

function isHex(v: string | null): boolean {
  return !!v && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
}
