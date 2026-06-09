import { NextResponse } from "next/server";
import { inspectUrl } from "@/lib/inspect";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Missing 'url'." }, { status: 400 });
    }
    const result = await inspectUrl(url);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to inspect that URL.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
