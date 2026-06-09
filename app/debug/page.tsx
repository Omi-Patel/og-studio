"use client";

import { ArrowRight, ArrowUpRight, Check, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { InspectResult, OgIssue } from "@/lib/types";

const PLATFORMS = [
  { id: "x", label: "X" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "slack", label: "Slack" },
  { id: "discord", label: "Discord" },
] as const;
type Platform = (typeof PLATFORMS)[number]["id"];

export default function DebugPage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);
  const [platform, setPlatform] = useState<Platform>("x");

  async function inspect(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/inspect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to inspect that URL.");
      setResult(data as InspectResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const errors = result?.issues.filter((i) => i.level === "error").length ?? 0;
  const warnings = result?.issues.filter((i) => i.level === "warn").length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-6 pt-16 sm:pt-20">
      <header className="mb-9 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          OG Debugger
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-muted-foreground">
          See exactly how your link previews on X, LinkedIn, Slack and Discord — and what to fix.
        </p>
      </header>

      <form
        onSubmit={inspect}
        className="mx-auto flex max-w-xl items-center gap-2 rounded-xl border border-border bg-card p-2 shadow-lg shadow-black/5 focus-within:border-ring"
      >
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://yourdomain.com/page"
          className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Inspecting…" : "Inspect"}
        </button>
      </form>

      {error && (
        <p className="mx-auto mt-4 max-w-xl rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-12 space-y-8">
          {/* Health summary */}
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-lg font-semibold text-foreground">{result.domain}</p>
              <p className="text-sm text-muted-foreground">
                {result.image?.width && result.image?.height
                  ? `Image ${result.image.width}×${result.image.height}`
                  : "No image detected"}
                {result.image?.bytes ? ` · ${(result.image.bytes / 1024).toFixed(0)} KB` : ""}
              </p>
            </div>
            <HealthBadge errors={errors} warnings={warnings} />
          </Card>

          {/* Two columns: issues + tools (sticky) | previews */}
          <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
            <div className="min-w-0 space-y-6 lg:sticky lg:top-24">
              <section>
                <h2 className="mb-3 text-sm font-medium text-muted-foreground">Issues</h2>
                <ul className="space-y-2">
                  {result.issues.map((issue, i) => (
                    <IssueRow key={i} issue={issue} />
                  ))}
                </ul>
                {errors > 0 && (
                  <Link
                    href={`/?url=${encodeURIComponent(result.url)}`}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    Generate a proper image
                    <ArrowRight size={16} />
                  </Link>
                )}
              </section>

              <Card>
                <h2 className="text-sm font-medium text-foreground">
                  Old image stuck after a deploy?
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Platforms cache previews aggressively. After fixing your tags, force a re-scrape
                  with the official tools. (X and Slack refresh on their own within a few days, or
                  when the URL changes.)
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <ExternalLink
                    href={`https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(result.url)}`}
                    label="Facebook Debugger"
                  />
                  <ExternalLink
                    href={`https://www.linkedin.com/post-inspector/inspect/${encodeURIComponent(result.url)}`}
                    label="LinkedIn Inspector"
                  />
                </div>
              </Card>
            </div>

            {/* Platform preview — one at a time, switchable */}
            <div className="min-w-0 space-y-4">
              <h2 className="text-sm font-medium text-muted-foreground">Platform preview</h2>
              <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
                {PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setPlatform(p.id)}
                    className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                      platform === p.id
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div>
                {platform === "x" && <XCard result={result} />}
                {platform === "linkedin" && <LinkedInCard result={result} />}
                {platform === "slack" && <SlackCard result={result} />}
                {platform === "discord" && <DiscordCard result={result} />}
              </div>
            </div>
          </div>

          {/* Detected tags */}
          <section>
            <h2 className="mb-3 text-sm font-medium text-muted-foreground">Detected tags</h2>
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              {Object.entries(result.tags).map(([k, v]) => (
                <div
                  key={k}
                  className="flex gap-4 border-b border-border/60 px-4 py-2 text-xs last:border-0"
                >
                  <span className="w-44 shrink-0 font-mono text-muted-foreground">{k}</span>
                  <span className={v ? "break-all text-foreground" : "text-muted-foreground/50"}>
                    {v || "—"}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

// ---- pieces ----------------------------------------------------------------

function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-border bg-card p-5 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

function HealthBadge({ errors, warnings }: { errors: number; warnings: number }) {
  if (errors > 0) {
    return (
      <span className="rounded-full bg-destructive/10 px-3 py-1 text-sm font-medium text-destructive ring-1 ring-destructive/30">
        {errors} {errors === 1 ? "issue" : "issues"} to fix
      </span>
    );
  }
  if (warnings > 0) {
    return (
      <span className="rounded-full bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-600 ring-1 ring-amber-500/30">
        {warnings} {warnings === 1 ? "warning" : "warnings"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-sm font-medium text-emerald-600 ring-1 ring-emerald-500/30">
      <Check size={15} />
      All good
    </span>
  );
}

function IssueRow({ issue }: { issue: OgIssue }) {
  const styles: Record<OgIssue["level"], string> = {
    error: "border-destructive/30 bg-destructive/10 text-destructive",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-600",
    ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600",
  };
  const Icon = { error: X, warn: TriangleAlert, ok: Check }[issue.level];
  return (
    <li className={`flex gap-2 rounded-lg border px-4 py-3 text-sm ${styles[issue.level]}`}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <span>
        {issue.message}
        {issue.fix && <span className="ml-1 opacity-70">— {issue.fix}</span>}
      </span>
    </li>
  );
}

function ExternalLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-4 py-2 text-sm text-foreground hover:border-muted-foreground/40"
    >
      {label}
      <ArrowUpRight size={15} />
    </a>
  );
}

// ---- platform mockups (platform-accurate internals) ------------------------

function faviconFor(domain: string) {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}

function NoImage() {
  return (
    <div className="flex aspect-[1.91/1] w-full items-center justify-center bg-neutral-100 text-xs text-neutral-400">
      No preview image
    </div>
  );
}

function XCard({ result }: { result: InspectResult }) {
  const { preview, domain } = result;
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white">
      <div className="relative">
        {preview.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.image} alt="" className="aspect-[1.91/1] w-full object-cover" />
        ) : (
          <NoImage />
        )}
        <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
          {preview.title || domain}
        </span>
      </div>
    </div>
  );
}

function LinkedInCard({ result }: { result: InspectResult }) {
  const { preview, domain } = result;
  return (
    <div className="overflow-hidden rounded-md border border-[#e0e0e0] bg-white">
      {preview.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview.image} alt="" className="aspect-[1.91/1] w-full object-cover" />
      ) : (
        <NoImage />
      )}
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-semibold text-[#000000e6]">{preview.title}</p>
        <p className="mt-1 text-xs uppercase text-[#00000099]">{domain}</p>
      </div>
    </div>
  );
}

function SlackCard({ result }: { result: InspectResult }) {
  const { preview, domain, tags } = result;
  const accent = tags.themeColor || "#4a154b";
  return (
    <div className="rounded-md border border-[#e8e8e8] bg-white pl-3" style={{ borderLeft: `4px solid ${accent}` }}>
      <div className="py-2 pr-3">
        <div className="mb-1 flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={faviconFor(domain)} alt="" className="h-4 w-4 rounded-sm" />
          <span className="text-xs font-bold text-[#1d1c1d]">{tags.ogSiteName || domain}</span>
        </div>
        <p className="text-sm font-semibold text-[#1264a3]">{preview.title}</p>
        {preview.description && (
          <p className="mt-1 line-clamp-2 text-xs text-[#454245]">{preview.description}</p>
        )}
        {preview.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.image} alt="" className="mt-2 aspect-[1.91/1] w-full rounded object-cover" />
        )}
      </div>
    </div>
  );
}

function DiscordCard({ result }: { result: InspectResult }) {
  const { preview, domain, tags } = result;
  const accent = tags.themeColor || "#5865f2";
  return (
    <div className="rounded-md bg-[#2b2d31] p-3" style={{ borderLeft: `4px solid ${accent}` }}>
      <p className="text-xs text-[#949ba4]">{tags.ogSiteName || domain}</p>
      <p className="mt-0.5 text-sm font-semibold text-[#00a8fc]">{preview.title}</p>
      {preview.description && (
        <p className="mt-1 line-clamp-3 text-xs text-[#dbdee1]">{preview.description}</p>
      )}
      {preview.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview.image} alt="" className="mt-2 aspect-[1.91/1] w-full rounded object-cover" />
      )}
    </div>
  );
}
