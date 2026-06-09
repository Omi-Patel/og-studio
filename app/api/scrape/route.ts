import { NextResponse } from "next/server";
import { scrapeUrl } from "@/lib/scrape";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Missing 'url'." }, { status: 400 });
    }
    const meta = await scrapeUrl(url);
    return NextResponse.json(meta);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to read that URL.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
