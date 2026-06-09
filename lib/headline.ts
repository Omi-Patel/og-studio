import Groq from "groq-sdk";
import type { HeadlineResult, ScrapedMeta } from "./types";

// Override via GROQ_MODEL if this id is ever deprecated by Groq.
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const MAX_LEN = 60;

/**
 * Generate 3 conversion-focused OG headlines from page metadata.
 * Uses Groq when GROQ_API_KEY is set; otherwise falls back to a
 * deterministic rule so the whole flow works with no key during dev.
 */
export async function generateHeadlines(
  meta: ScrapedMeta,
): Promise<HeadlineResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { headlines: fallbackHeadlines(meta), source: "fallback" };

  try {
    const groq = new Groq({ apiKey: key });
    const completion = await groq.chat.completions.create({
      model: MODEL,
      max_tokens: 300,
      temperature: 0.7,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a conversion copywriter who writes social share (Open Graph) headlines. " +
            `Each headline must be under ${MAX_LEN} characters, concrete, and benefit-driven. ` +
            "No emojis, no clickbait, no surrounding quotes. " +
            'Respond ONLY with JSON of the form {"headlines": ["...", "...", "..."]} containing exactly 3 strings.',
        },
        {
          role: "user",
          content:
            `Page title: ${meta.title}\n` +
            `Description: ${meta.description || "(none)"}\n` +
            `Site: ${meta.domain}\n\n` +
            "Write 3 distinct headline variants.",
        },
      ],
    });

    const text = completion.choices[0]?.message?.content ?? "";
    const parsed = extractHeadlines(text);
    if (parsed && parsed.length) {
      return { headlines: parsed.slice(0, 3), source: "ai" };
    }
  } catch (err) {
    console.error("Headline generation failed, using fallback:", err);
  }

  return { headlines: fallbackHeadlines(meta), source: "fallback" };
}

/** Accept either {"headlines": [...]} or a bare JSON array, for robustness. */
function extractHeadlines(text: string): string[] | null {
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try {
      const obj = JSON.parse(objMatch[0]);
      if (Array.isArray(obj.headlines)) return toStringArray(obj.headlines);
    } catch {
      // fall through
    }
  }
  const arrMatch = text.match(/\[[\s\S]*\]/);
  if (arrMatch) {
    try {
      const arr = JSON.parse(arrMatch[0]);
      if (Array.isArray(arr)) return toStringArray(arr);
    } catch {
      // fall through
    }
  }
  return null;
}

function toStringArray(arr: unknown[]): string[] {
  return arr.filter((x): x is string => typeof x === "string" && !!x.trim());
}

function clamp(s: string, max = MAX_LEN): string {
  const t = s.trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

/** Heuristic headlines so the product is usable without an API key. */
function fallbackHeadlines(meta: ScrapedMeta): string[] {
  const title = clamp(meta.title);
  const out: string[] = [title];

  if (meta.description) {
    const firstSentence = meta.description.split(/[.!?]/)[0]?.trim();
    if (firstSentence) out.push(clamp(firstSentence));
  }
  if (meta.siteName && meta.siteName !== meta.title) {
    out.push(clamp(`${meta.title} — ${meta.siteName}`));
  }

  while (out.length < 3) out.push(title);
  return out.slice(0, 3);
}
