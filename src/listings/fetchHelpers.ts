import type { PropertyType } from "./types.js";

export function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function guessPropertyType(raw: string | undefined): PropertyType {
  const t = (raw ?? "").toLowerCase();
  if (t.includes("studio")) return "studio";
  // Check townhouse before house ("townhouse".includes("house") === true).
  if (t.includes("town")) return "townhouse";
  if (t.includes("house")) return "house";
  if (t.includes("unit")) return "unit";
  return "apartment";
}

/** True for furnished / partly furnished; false for unfurnished or unknown. */
export function guessFurnished(...texts: Array<string | undefined>): boolean {
  const blob = texts.filter(Boolean).join(" ").toLowerCase();
  if (!blob) return false;
  if (/\bunfurnished\b/.test(blob)) return false;
  return /\b(partly\s+)?furnished\b/.test(blob);
}

/** True when listing mentions visitor parking / visitor car spaces. */
export function guessVisitorParking(
  ...texts: Array<string | undefined>
): boolean {
  const blob = texts.filter(Boolean).join(" ").toLowerCase();
  if (!blob) return false;
  return /\bvisitor\s+(parking|car|bay|bays|space|spaces)\b/.test(blob);
}

export function extractJsonBlobs(html: string): unknown[] {
  const blobs: unknown[] = [];

  const nextDataMatch = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/,
  );
  if (nextDataMatch?.[1]) {
    try {
      blobs.push(JSON.parse(nextDataMatch[1]));
    } catch {
      // ignore
    }
  }

  const scriptJsonMatches = html.matchAll(
    /<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const match of scriptJsonMatches) {
    const body = match[1];
    if (!body || body.includes("__NEXT_DATA__")) continue;
    try {
      blobs.push(JSON.parse(body));
    } catch {
      // ignore
    }
  }

  // REA and others often embed large JSON in application/ld+json or window bootstraps.
  const ldMatches = html.matchAll(
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const match of ldMatches) {
    const body = match[1];
    if (!body) continue;
    try {
      blobs.push(JSON.parse(body));
    } catch {
      // ignore
    }
  }

  return blobs;
}

export async function fetchHtml(url: string, timeoutMs = 12_000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-AU,en;q=0.9",
      },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeAddressKey(
  address: string | undefined,
  suburb: string,
  postcode: string,
): string {
  const raw = [address, suburb, postcode].filter(Boolean).join(" ").toLowerCase();
  return raw
    .replace(/\bunit\b/g, "")
    .replace(/\bu\//g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}
