import { NextResponse } from "next/server";
import { generateTemplateSpec } from "@/lib/template";
import type { ScrapedMeta } from "@/lib/types";

export const runtime = "nodejs";

interface Body {
  meta?: Partial<ScrapedMeta>;
  headline?: string;
  color?: string;
}

export async function POST(req: Request) {
  try {
    const { meta, headline, color } = (await req.json()) as Body;
    if (!meta?.title) {
      return NextResponse.json({ error: "Missing page metadata." }, { status: 400 });
    }
    const result = await generateTemplateSpec(
      meta as ScrapedMeta,
      (headline || meta.title || "").trim(),
      color || "#6366f1",
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate template.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
