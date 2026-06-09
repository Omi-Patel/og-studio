import { NextResponse } from "next/server";
import { generateHeadlines } from "@/lib/headline";
import type { ScrapedMeta } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const meta = (await req.json()) as Partial<ScrapedMeta>;
    if (!meta?.title) {
      return NextResponse.json(
        { error: "Missing page metadata." },
        { status: 400 },
      );
    }
    const result = await generateHeadlines(meta as ScrapedMeta);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate headlines.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
