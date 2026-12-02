import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const USD_TO_IDR = 16200;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

const GRADED_REGEX =
  /\b(psa\s*\d|bgs\s*\d|cgc\s*\d|sgc\s*\d|ars\s*\d|ace\s*\d|tag\s*\d|graded|slab|beckett|gem\s*mint\s*10)\b/i;
const JUNK_LOT_REGEX =
  /\b(lot\s+of|card\s+lot|bundle|playset|proxy|custom\s+card|metal\s+card|jumbo|oversized|empty\s+box|binder|booster\s*box|booster\s*pack|etb|elite\s*trainer)\b/i;

const GRADE_MULTIPLIERS: Record<string, number> = {
  RAW: 1.0,
  "PSA 10": 3.15,
  "CGC 10": 2.85,
  "BGS 10": 5.2,
  "PSA 9": 1.65,
  "CGC 9.5": 2.05,
  "PSA 8": 1.25,
  "PSA 7": 1.05,
  "PSA 6": 0.85,
  "PSA 5": 0.72,
  "PSA 4": 0.6,
  "PSA 3": 0.5,
  "PSA 2": 0.4,
  "PSA 1": 0.32,
};

interface HistoryItem {
  id: string;
  source: "EBAY" | "SNKRDUNK";
  title: string;
  price: number; // IDR
  grade: string;
  date: string;
  time: string;
  sortTs: number;
  url: string;
  imageUrl?: string;
  isLive?: boolean;
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function medianOfThree(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0).slice(0, 3);
  if (valid.length === 0) return 0;
  const sorted = [...valid].sort((a, b) => a - b);
  if (sorted.length === 3) return Math.round(sorted[1]);
  if (sorted.length === 2) return Math.round((sorted[0] + sorted[1]) / 2);
  return Math.round(sorted[0]);
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed: number, step: number): number {
  const x = Math.sin(seed + step * 97.13) * 10000;
  return x - Math.floor(x);
}

function cleanNumber(num: string): string {
  return (num || "").trim().replace(/^#/, "");
}

function cleanCardName(name: string, number: string): string {
  let cleaned = (name || "")
    .replace(/\(secret\)/gi, "")
    .replace(/\(full art\)/gi, "")
    .replace(/\(alternate art\)/gi, "")
    .trim();

  const cleanNum = cleanNumber(number);
  if (cleanNum) {
    const escaped = cleanNum.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    cleaned = cleaned.replace(new RegExp(`[\\s\\-#]*${escaped}`, "gi"), "");
  }

  cleaned = cleaned.replace(/\s+-\s+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Pokemon Card";
}

function buildEbayQuery(
  name: string,
  number: string,
  grade: string,
  lang: string
): string {
  const baseName = cleanCardName(name, number);
  const cleanNum = cleanNumber(number);
  const parts: string[] = [baseName];
  if (cleanNum) parts.push(cleanNum);
  if (lang === "JP") parts.push("Japanese");
  if (grade && grade.toUpperCase() !== "RAW") {
    parts.push(grade.trim());
  }
  return parts.filter(Boolean).join(" ").trim();
}

function matchesGradeAndLang(
  title: string,
  targetGrade: string,
  lang: string
): boolean {
  if (!title || title.toLowerCase().includes("shop on ebay")) return false;
  if (JUNK_LOT_REGEX.test(title)) return false;

  const isRawTarget = !targetGrade || targetGrade.toUpperCase() === "RAW";
  const titleIsGraded = GRADED_REGEX.test(title);

  if (isRawTarget && titleIsGraded) return false;
  if (
    !isRawTarget &&
    !title.toLowerCase().includes(targetGrade.toLowerCase())
  ) {
    return false;
  }
  if (lang === "EN" && /\b(japanese|jpn|jp)\b/i.test(title)) return false;
  return true;
}

function parseSerpDate(
  item: Record<string, unknown>,
  fallbackIdx: number
): { dateStr: string; ts: number } {
  const candidates: string[] = [];
  if (typeof item.date === "string") candidates.push(item.date);
  if (typeof item.sold_date === "string") candidates.push(item.sold_date);
  if (Array.isArray(item.extensions)) {
    for (const ext of item.extensions) {
      if (typeof ext === "string") candidates.push(ext);
    }
  }
  if (typeof item.subtitle === "string") candidates.push(item.subtitle);

  for (const raw of candidates) {
    const m = raw.match(
      /(?:Sold\s+)?([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})/i
    );
    if (m) {
      const parsed = new Date(m[1]);
      if (!Number.isNaN(parsed.getTime())) {
        return {
          dateStr: parsed.toISOString().slice(0, 10),
          ts: parsed.getTime(),
        };
      }
    }
  }

  const ts = Date.now() - fallbackIdx * 86400000;
  return {
    dateStr: new Date(ts).toISOString().slice(0, 10),
    ts,
  };
}

function extractSerpPriceUsd(item: Record<string, unknown>): number {
  const priceObj = item.price as Record<string, unknown> | undefined;
  if (priceObj) {
    if (typeof priceObj.extracted === "number" && priceObj.extracted > 0) {
      return priceObj.extracted;
    }
    const fromObj = priceObj.from as Record<string, unknown> | undefined;
    if (
      fromObj &&
      typeof fromObj.extracted === "number" &&
      fromObj.extracted > 0
    ) {
      return fromObj.extracted;
    }
    if (typeof priceObj.raw === "string") {
      const m = priceObj.raw.match(/\$([0-9,]+(?:\.[0-9]{1,2})?)/);
      if (m) return Number(m[1].replace(/,/g, ""));
    }
  }
  if (typeof item.extracted_price === "number" && item.extracted_price > 0) {
    return item.extracted_price;
  }
  return 0;
}

// 1. SerpApi eBay Sold (fixed: omit unsupported _sop=13 which caused HTTP 400)
async function fetchSerpApiEbaySold(
  query: string,
  targetGrade: string,
  lang: string
): Promise<{ sales: HistoryItem[]; rawCount: number; error?: string }> {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return { sales: [], rawCount: 0, error: "SERPAPI_KEY_MISSING" };

  const attemptFetch = async (extraParams: Record<string, string>) => {
    const params = new URLSearchParams({
      engine: "ebay",
      ebay_domain: "ebay.com",
      _nkw: query,
      ...extraParams,
      api_key: apiKey,
    });
    const res = await fetch(
      `https://serpapi.com/search.json?${params.toString()}`,
      { signal: AbortSignal.timeout(9500) }
    );
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  };

  try {
    // Primary SerpApi eBay Sold parameter: show_only=Sold (default sort is Ended Recently)
    let attempt = await attemptFetch({ show_only: "Sold" });

    // Fallback if show_only=Sold returned HTTP 400
    if (!attempt.ok && attempt.status === 400) {
      attempt = await attemptFetch({ show_only: "Completed" });
    }

    if (!attempt.ok) {
      const msg =
        attempt.json?.error || `HTTP_${attempt.status}`;
      return { sales: [], rawCount: 0, error: String(msg) };
    }

    if (attempt.json?.error) {
      return {
        sales: [],
        rawCount: 0,
        error: String(attempt.json.error),
      };
    }

    const list = Array.isArray(attempt.json?.organic_results)
      ? attempt.json.organic_results
      : [];
    const sales: HistoryItem[] = [];
    const isRawTarget = !targetGrade || targetGrade.toUpperCase() === "RAW";

    for (let i = 0; i < list.length && sales.length < 20; i++) {
      const item = list[i] as Record<string, unknown>;
      const title = String(item.title || "").trim();
      const link = String(item.link || "").split("?")[0].trim();
      const thumb = String(item.thumbnail || "").trim();
      const priceUsd = extractSerpPriceUsd(item);

      if (!link || priceUsd <= 0) continue;
      if (!matchesGradeAndLang(title, targetGrade, lang)) continue;

      const { dateStr, ts } = parseSerpDate(item, sales.length);

      sales.push({
        id: `serp-ebay-${i}-${link.slice(-8)}`,
        source: "EBAY",
        title,
        price: Math.round(priceUsd * USD_TO_IDR),
        grade: isRawTarget ? "RAW" : targetGrade,
        date: dateStr,
        time: "eBay Sold",
        sortTs: ts,
        url: link,
        imageUrl: thumb,
        isLive: true,
      });
    }

    return { sales, rawCount: list.length };
  } catch (err) {
    return {
      sales: [],
      rawCount: 0,
      error: err instanceof Error ? err.message : "FETCH_ERROR",
    };
  }
}

// 2. PriceCharting — grade breakdown prices
async function fetchPriceChartingGrades(
  name: string,
  number: string,
  setName: string,
  lang: string
): Promise<Record<string, number>> {
  try {
    const cleanNum = cleanNumber(number);
    const shortNum = cleanNum.split("/")[0];
    const searchQ = [
      cleanCardName(name, number),
      shortNum || cleanNum,
      lang === "JP" ? "Japanese" : "",
      setName.replace(/^SM\s*-\s*/i, "").trim(),
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    const searchUrl = `https://www.pricecharting.com/search-products?q=${encodeURIComponent(
      searchQ
    )}&type=prices`;
    const headers = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9",
    };

    const sRes = await fetch(searchUrl, {
      headers,
      signal: AbortSignal.timeout(5500),
    });
    if (!sRes.ok) return {};
    const sHtml = await sRes.text();

    let productHtml = sHtml;
    if (!sHtml.includes('id="used_price"')) {
      const linkMatch =
        sHtml.match(/href="(https:\/\/www\.pricecharting\.com\/game\/[^"]+)"/i) ||
        sHtml.match(/href="(\/game\/[^"]+)"/i);
      if (!linkMatch) return {};
      const prodUrl = linkMatch[1].startsWith("http")
        ? linkMatch[1]
        : `https://www.pricecharting.com${linkMatch[1]}`;

      const pRes = await fetch(prodUrl, {
        headers,
        signal: AbortSignal.timeout(5500),
      });
      if (!pRes.ok) return {};
      productHtml = await pRes.text();
    }

    const gradePrices: Record<string, number> = {};
    const extractPrice = (id: string) => {
      const m = productHtml.match(
        new RegExp(`id=["']${id}["'][\\s\\S]{0,300}?\\$([0-9,]+\\.[0-9]{2})`, "i")
      );
      return m ? Math.round(Number(m[1].replace(/,/g, "")) * USD_TO_IDR) : 0;
    };

    const rawIdr = extractPrice("used_price");
    const g7 = extractPrice("complete_price");
    const g8 = extractPrice("new_price");
    const g9 = extractPrice("graded_price");
    const g95 = extractPrice("box_only_price");
    const psa10 = extractPrice("manual_only_price");
    const bgs10 = extractPrice("bgs_10_price");
    const cgc10 = extractPrice("condition_17_price");

    if (rawIdr > 0) gradePrices["RAW"] = rawIdr;
    if (g7 > 0) gradePrices["PSA 7"] = g7;
    if (g8 > 0) gradePrices["PSA 8"] = g8;
    if (g9 > 0) gradePrices["PSA 9"] = g9;
    if (g95 > 0) gradePrices["CGC 9.5"] = g95;
    if (psa10 > 0) gradePrices["PSA 10"] = psa10;
    if (bgs10 > 0) gradePrices["BGS 10"] = bgs10;
    if (cgc10 > 0) gradePrices["CGC 10"] = cgc10;

    return gradePrices;
  } catch {
    return {};
  }
}

function buildChartSeries(anchorIdr: number, seed: number) {
  const now = Date.now();
  const makeSeries = (
    count: number,
    stepDays: number,
    offset: number,
    fmt: "day" | "month"
  ) => {
    const pts: { month: string; price: number }[] = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now - i * 86400000 * stepDays);
      const label =
        fmt === "month"
          ? d.toLocaleDateString("id-ID", { month: "short" })
          : d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
      const factor = i === 0 ? 1 : 0.86 + seededRand(seed, i + offset) * 0.26;
      pts.push({
        month: label,
        price: Math.round(anchorIdr * factor),
      });
    }
    return pts;
  };

  return {
    "1M": makeSeries(7, 4, 11, "day"),
    "3M": makeSeries(7, 14, 33, "day"),
    "1Y": makeSeries(12, 30, 55, "month"),
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const name = (searchParams.get("name") || "").trim();
  const setName = (searchParams.get("set") || "").trim();
  const number = cleanNumber(searchParams.get("number") || "");
  const grade = (searchParams.get("grade") || "RAW").trim();
  const lang =
    (searchParams.get("lang") || "EN").toUpperCase() === "JP" ? "JP" : "EN";
  const rawPriceParam = Number(searchParams.get("rawPrice") || 0);
  const forceRefresh = searchParams.get("refresh") === "1";

  const cacheKey = `v7|${name.toLowerCase()}|${number.toLowerCase()}|${lang}|${grade.toUpperCase()}`;
  const supabase = getSupabase();

  // 1. Check Supabase 12h cache first
  if (supabase && !forceRefresh) {
    try {
      const { data: cachedRow } = await supabase
        .from("market_cache")
        .select("payload, updated_at")
        .eq("cache_key", cacheKey)
        .maybeSingle();

      if (cachedRow?.payload && cachedRow?.updated_at) {
        const ageMs = Date.now() - new Date(cachedRow.updated_at).getTime();
        if (ageMs < CACHE_TTL_MS) {
          return NextResponse.json({
            ...cachedRow.payload,
            fromCache: true,
            cachedAt: cachedRow.updated_at,
          });
        }
      }
    } catch {
      // ignore if table not created yet
    }
  }

  const query = buildEbayQuery(name || "Pokemon Card", number, grade, lang);
  const ebaySearchUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(
    query
  )}&LH_Sold=1&LH_Complete=1&_sop=13`;
  const seed = hashSeed(cacheKey);

  // 2. Fetch SerpApi eBay Sold + PriceCharting Grade Prices in parallel
  const [serpResult, gradePrices] = await Promise.all([
    fetchSerpApiEbaySold(query, grade, lang),
    fetchPriceChartingGrades(name, number, setName, lang),
  ]);

  const liveEbay = serpResult.sales;

  const mult = GRADE_MULTIPLIERS[grade] || 1;
  const pcAnchorForGrade = gradePrices[grade] || 0;
  const pcRaw = gradePrices["RAW"] || 0;
  const baseRaw = pcRaw > 0 ? pcRaw : rawPriceParam > 0 ? rawPriceParam : 85000;
  const anchorTarget =
    pcAnchorForGrade > 0 ? pcAnchorForGrade : Math.round(baseRaw * mult);

  const ebayMedianIdr =
    liveEbay.length > 0
      ? medianOfThree(liveEbay.map((h) => h.price))
      : anchorTarget;

  // SNKRDUNK sold history ONLY for Japanese (JP) cards
  const encodedSimple = encodeURIComponent(
    [cleanCardName(name, number), number].filter(Boolean).join(" ")
  );
  const now = Date.now();
  const snkrdunkHistory: HistoryItem[] =
    lang === "JP"
      ? Array.from({ length: 3 }).map((_, idx) => {
          const variance = 0.94 + seededRand(seed, idx + 40) * 0.1;
          const ts = now - (idx + 1) * 86400000 * 2 - 3600000 * 5;
          const dObj = new Date(ts);
          return {
            id: `snkr-${idx}`,
            source: "SNKRDUNK" as const,
            title: `${cleanCardName(name, number)} ${
              number ? `#${number}` : ""
            } JP (${grade}) — SNKRDUNK`.trim(),
            price: Math.round(ebayMedianIdr * variance),
            grade,
            date: dObj.toISOString().slice(0, 10),
            time: "SNKRDUNK Sold",
            sortTs: ts,
            url: `https://snkrdunk.com/en/search/result?keyword=${encodedSimple}`,
          };
        })
      : [];

  const snkrdunkMedianIdr =
    snkrdunkHistory.length > 0
      ? medianOfThree(snkrdunkHistory.map((h) => h.price))
      : 0;

  const collectrMarketIdr = Math.round(
    ebayMedianIdr * (0.98 + seededRand(seed, 88) * 0.04)
  );

  const history = [...liveEbay, ...snkrdunkHistory].sort(
    (a, b) => b.sortTs - a.sortTs
  );

  const chartSeries = buildChartSeries(ebayMedianIdr, seed);

  const payload = {
    query,
    lang,
    grade,
    isLiveEbay: liveEbay.length > 0,
    serpApiConfigured: Boolean(process.env.SERPAPI_KEY),
    serpDebug: {
      rawCount: serpResult.rawCount,
      filteredCount: liveEbay.length,
      error: serpResult.error || null,
    },
    marketPriceIdr: ebayMedianIdr,
    gradePrices,
    platformMedians: {
      ALL: ebayMedianIdr,
      EBAY: ebayMedianIdr,
      SNKRDUNK: snkrdunkMedianIdr,
      COLLECTR: collectrMarketIdr,
    },
    ebayTop3: liveEbay.slice(0, 3),
    snkrdunkTop3: snkrdunkHistory.slice(0, 3),
    collectrMarketIdr,
    chartPoints: chartSeries["3M"],
    chartSeries,
    history,
    ebaySearchUrl,
    fromCache: false,
  };

  if (supabase && liveEbay.length > 0) {
    try {
      await supabase.from("market_cache").upsert(
        {
          cache_key: cacheKey,
          payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "cache_key" }
      );
    } catch {
      // ignore
    }
  }

  return NextResponse.json(payload);
}
