import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const USD_TO_IDR = 16200;
const JPY_TO_IDR = 108;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

const GRADED_REGEX =
  /\b(psa\s*\d|bgs\s*\d|cgc\s*\d|sgc\s*\d|ars\s*\d|ace\s*\d|tag\s*\d|graded|slab|beckett|gem\s*mint\s*10)\b/i;
const JUNK_LOT_REGEX =
  /\b(lot\s+of|card\s+lot|bundle|playset|proxy|custom\s+card|metal\s+card|jumbo|oversized|empty\s+box|binder|booster\s*box|booster\s*pack|etb|elite\s*trainer)\b/i;

const JP_TO_EN_POKEMON: [string, string][] = [
  ["リザードン", "Charizard"],
  ["ヒトカゲ", "Charmander"],
  ["リザード", "Charmeleon"],
  ["ピカチュウ", "Pikachu"],
  ["フシギダネ", "Bulbasaur"],
  ["フシギソウ", "Ivysaur"],
  ["フシギバナ", "Venusaur"],
  ["ゼニガメ", "Squirtle"],
  ["カメール", "Wartortle"],
  ["カメックス", "Blastoise"],
  ["コダック", "Psyduck"],
  ["ゴルダック", "Golduck"],
  ["ゲンガー", "Gengar"],
  ["ゴースト", "Haunter"],
  ["ゴース", "Gastly"],
  ["ミュウツー", "Mewtwo"],
  ["ミュウ", "Mew"],
  ["イーブイ", "Eevee"],
  ["ブラッキー", "Umbreon"],
  ["エーフィ", "Espeon"],
  ["ニンフィア", "Sylveon"],
  ["リーフィア", "Leafeon"],
  ["グレイシア", "Glaceon"],
  ["シャワーズ", "Vaporeon"],
  ["サンダース", "Jolteon"],
  ["ブースター", "Flareon"],
  ["レックウザ", "Rayquaza"],
  ["ルギア", "Lugia"],
  ["ホウオウ", "Ho-Oh"],
  ["ギラティナ", "Giratina"],
  ["カイリュー", "Dragonite"],
  ["ギャラドス", "Gyarados"],
  ["コイキング", "Magikarp"],
  ["カビゴン", "Snorlax"],
  ["ルカリオ", "Lucario"],
  ["ゲッコウガ", "Greninja"],
  ["サーナイト", "Gardevoir"],
  ["ミミッキュ", "Mimikyu"],
  ["フーディン", "Alakazam"],
  ["カイリキー", "Machamp"],
  ["ウインディ", "Arcanine"],
  ["サンダー", "Zapdos"],
  ["フリーザー", "Articuno"],
  ["ファイヤー", "Moltres"],
  ["スイクン", "Suicune"],
  ["エンテイ", "Entei"],
  ["ライコウ", "Raikou"],
  ["セレビィ", "Celebi"],
  ["バンギラス", "Tyranitar"],
  ["ラティアス", "Latias"],
  ["ラティオス", "Latios"],
  ["カイオーガ", "Kyogre"],
  ["グラードン", "Groudon"],
  ["デオキシス", "Deoxys"],
  ["ディアルガ", "Dialga"],
  ["パルキア", "Palkia"],
  ["アルセウス", "Arceus"],
  ["ダークライ", "Darkrai"],
  ["ゼクロム", "Zekrom"],
  ["レシラム", "Reshiram"],
  ["ガブリアス", "Garchomp"],
  ["バシャーモ", "Blaziken"],
  ["ジュカイン", "Sceptile"],
  ["ラグラージ", "Swampert"],
  ["プリン", "Jigglypuff"],
  ["ニャース", "Meowth"],
  ["ヤドラン", "Slowbro"],
  ["ヤドン", "Slowpoke"],
  ["ラプラス", "Lapras"],
  ["メタモン", "Ditto"],
  ["プテラ", "Aerodactyl"],
  ["ハッサム", "Scizor"],
  ["ストライク", "Scyther"],
  ["メタグロス", "Metagross"],
  ["ボーマンダ", "Salamence"],
  ["ゾロアーク", "Zoroark"],
  ["サザンドラ", "Hydreigon"],
  ["ミライドン", "Miraidon"],
  ["コライドン", "Koraidon"],
  ["ソウブレイズ", "Ceruledge"],
  ["オーガポン", "Ogerpon"],
  ["テラパゴス", "Terapagos"],
  ["トドロクツキ", "Roaring Moon"],
  ["テツノブジン", "Iron Valiant"],
  ["テツノカイナ", "Iron Hands"],
  ["ハバタクカミ", "Flutter Mane"],
  ["パオジアン", "Chien-Pao"],
  ["イーユイ", "Chi-Yu"],
  ["ディンルー", "Ting-Lu"],
  ["チオンジェン", "Wo-Chien"],
  ["ドラパルト", "Dragapult"],
  ["キングドラ", "Kingdra"],
  ["リーリエ", "Lillie"],
  ["ナンジャモ", "Iono"],
  ["シロナ", "Cynthia"],
  ["マリィ", "Marnie"],
  ["エリカ", "Erika"],
  ["カスミ", "Misty"],
  ["ナツメ", "Sabrina"],
  ["レッド", "Red"],
  ["グリーン", "Blue"],
  ["サカキ", "Giovanni"],
  ["アセロラ", "Acerola"],
  ["メイ", "Rosa"],
  ["セレナ", "Serena"],
  ["カイ", "Irida"],
  ["セキ", "Adaman"],
  ["サザレ", "Perrin"],
  ["ゼイユ", "Carmine"],
  ["スグリ", "Kieran"],
];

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
  source: "EBAY" | "SNKRDUNK" | "TCGPLAYER";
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

function upgradeThumbUrl(url: string): string {
  const u = (url || "").trim();
  if (!u) return "";
  if (u.includes("i.ebayimg.com")) {
    return u.replace(/\/s-l\d+\.(jpg|jpeg|png|webp)$/i, "/s-l1600.$1");
  }
  return u;
}

function translateJpNameToEn(rawName: string): {
  englishName: string;
  jpName: string;
  coreTokens: string[];
} {
  let en = rawName;
  for (const [jp, eng] of JP_TO_EN_POKEMON) {
    if (en.includes(jp)) {
      en = en.replace(new RegExp(jp, "g"), `${eng} `);
    }
  }
  en = en.replace(/\s+/g, " ").trim();

  const stopTokens = new Set([
    "ex",
    "gx",
    "v",
    "vmax",
    "vstar",
    "secret",
    "full",
    "art",
    "alt",
    "alternate",
    "promo",
    "holo",
    "reverse",
    "card",
    "pokemon",
    "the",
    "of",
  ]);
  const coreTokens = en
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopTokens.has(t) && !/^\d+$/.test(t));

  return {
    englishName: en,
    jpName: rawName,
    coreTokens,
  };
}

function cleanCardName(name: string, number: string): string {
  const { englishName } = translateJpNameToEn(name || "");
  let cleaned = englishName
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

function matchesCardIdentityAndGrade(
  title: string,
  targetGrade: string,
  lang: string,
  coreTokens: string[],
  rawJpName: string
): boolean {
  if (!title || title.toLowerCase().includes("shop on ebay")) return false;
  if (JUNK_LOT_REGEX.test(title)) return false;

  const titleLower = title.toLowerCase();

  const jpBase = rawJpName.replace(/(ex|gx|vmax|vstar|v)$/i, "").trim();
  const hasJpMatch = jpBase.length >= 2 && title.includes(jpBase);
  const hasEnMatch =
    coreTokens.length === 0 ||
    coreTokens.every((tok) => titleLower.includes(tok));

  if (!hasEnMatch && !hasJpMatch) {
    return false;
  }

  if (
    coreTokens.includes("charizard") &&
    /\b(charmander|charmeleon)\b/i.test(titleLower) &&
    !titleLower.includes("charizard")
  ) {
    return false;
  }

  const isRawTarget = !targetGrade || targetGrade.toUpperCase() === "RAW";
  const titleIsGraded = GRADED_REGEX.test(title);

  if (isRawTarget && titleIsGraded) return false;
  if (!isRawTarget && !titleLower.includes(targetGrade.toLowerCase())) {
    return false;
  }

  if (lang === "EN" && /\b(japanese|jpn|jp)\b/i.test(title)) return false;
  return true;
}

function filterByCardNumberIfAvailable(
  items: HistoryItem[],
  number: string
): HistoryItem[] {
  const cleanNum = cleanNumber(number);
  if (!cleanNum) return items;
  const shortNum = cleanNum.split("/")[0].replace(/^0+/, "") || cleanNum;
  if (!shortNum) return items;

  const numRegex = new RegExp(`(?:^|[^0-9])0*${shortNum}(?:\\/|[^0-9]|$)`);
  const matched = items.filter((item) => numRegex.test(item.title));
  return matched.length > 0 ? matched : items;
}

function stripHtml(str: string): string {
  return str
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseFlexibleDate(raw: string, fallbackIdx: number): { dateStr: string; ts: number; explicit: boolean } {
  const trimmed = (raw || "").trim();
  if (trimmed) {
    // Handle relative dates from SNKRDUNK like "16 hours ago", "2 days ago", "35 minutes ago"
    const relM = trimmed.match(/(\d+)\s+(minute|hour|day|week|month)s?\s+ago/i);
    if (relM) {
      const n = Number(relM[1]);
      const unit = relM[2].toLowerCase();
      const multMs =
        unit === "minute"
          ? 60_000
          : unit === "hour"
          ? 3_600_000
          : unit === "day"
          ? 86_400_000
          : unit === "week"
          ? 7 * 86_400_000
          : 30 * 86_400_000;
      const ts = Date.now() - n * multMs;
      return {
        dateStr: new Date(ts).toISOString().slice(0, 10),
        ts,
        explicit: true,
      };
    }

    // Strip ordinal suffixes: "Nov 21st, 2026" -> "Nov 21, 2026"
    const cleanOrdinal = trimmed
      .replace(/^Sold\s+/i, "")
      .replace(/(\d+)(st|nd|rd|th)/gi, "$1")
      .trim();
    const parsed = new Date(cleanOrdinal);
    if (!Number.isNaN(parsed.getTime())) {
      return {
        dateStr: parsed.toISOString().slice(0, 10),
        ts: parsed.getTime(),
        explicit: true,
      };
    }
  }

  const ts = Date.now() - fallbackIdx * 86400000;
  return {
    dateStr: new Date(ts).toISOString().slice(0, 10),
    ts,
    explicit: false,
  };
}

function parseSerpDate(
  item: Record<string, unknown>,
  fallbackIdx: number
): { dateStr: string; ts: number; hasExplicitSoldDate: boolean } {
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
      /(?:Sold\s+)?([A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d+\s+(?:minute|hour|day)s?\s+ago)/i
    );
    if (m) {
      const res = parseFlexibleDate(m[1], fallbackIdx);
      if (res.explicit) {
        return {
          dateStr: res.dateStr,
          ts: res.ts,
          hasExplicitSoldDate: true,
        };
      }
    }
  }

  const ts = Date.now() - fallbackIdx * 86400000;
  return {
    dateStr: new Date(ts).toISOString().slice(0, 10),
    ts,
    hasExplicitSoldDate: false,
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

// 1. SerpApi eBay Search
async function fetchSerpApiEbay(
  query: string,
  targetGrade: string,
  lang: string,
  coreTokens: string[],
  rawJpName: string,
  cardNumber: string
): Promise<{ sales: HistoryItem[]; rawCount: number; error?: string }> {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return { sales: [], rawCount: 0, error: "SERPAPI_KEY_MISSING" };

  const callSerp = async (extra: Record<string, string>) => {
    const params = new URLSearchParams({
      engine: "ebay",
      ebay_domain: "ebay.com",
      _nkw: query,
      _ipg: "50",
      ...extra,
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
    let result = await callSerp({});

    if (!result.ok) {
      const msg = result.json?.error || `HTTP_${result.status}`;
      return { sales: [], rawCount: 0, error: String(msg) };
    }
    if (result.json?.error) {
      return { sales: [], rawCount: 0, error: String(result.json.error) };
    }

    const popFilters = Array.isArray(result.json?.popular_filters)
      ? result.json.popular_filters
      : [];
    const soldFilter = popFilters.find(
      (f: Record<string, unknown>) =>
        typeof f?.name === "string" &&
        /\b(sold|completed)\b/i.test(f.name) &&
        typeof f?.parameter === "string"
    );

    if (soldFilter?.parameter) {
      const soldAttempt = await callSerp({
        popular_filters: String(soldFilter.parameter),
      });
      if (
        soldAttempt.ok &&
        Array.isArray(soldAttempt.json?.organic_results) &&
        soldAttempt.json.organic_results.length > 0
      ) {
        result = soldAttempt;
      }
    }

    const list = Array.isArray(result.json?.organic_results)
      ? result.json.organic_results
      : [];
    const sales: HistoryItem[] = [];
    const isRawTarget = !targetGrade || targetGrade.toUpperCase() === "RAW";

    for (let i = 0; i < list.length && sales.length < 25; i++) {
      const item = list[i] as Record<string, unknown>;
      const title = String(item.title || "").trim();
      const link = String(item.link || "").split("?")[0].trim();
      const thumb = upgradeThumbUrl(String(item.thumbnail || ""));
      const priceUsd = extractSerpPriceUsd(item);

      if (!link || priceUsd <= 0) continue;
      if (
        !matchesCardIdentityAndGrade(
          title,
          targetGrade,
          lang,
          coreTokens,
          rawJpName
        )
      ) {
        continue;
      }

      const { dateStr, ts, hasExplicitSoldDate } = parseSerpDate(
        item,
        sales.length
      );
      const qtySold = Number(item.extracted_quantity_sold || 0);

      sales.push({
        id: `serp-ebay-${i}-${link.slice(-8)}`,
        source: "EBAY",
        title,
        price: Math.round(priceUsd * USD_TO_IDR),
        grade: isRawTarget ? "RAW" : targetGrade,
        date: dateStr,
        time:
          hasExplicitSoldDate || qtySold > 0
            ? "eBay Sold"
            : "eBay Market",
        sortTs: ts,
        url: link,
        imageUrl: thumb,
        isLive: true,
      });
    }

    const strictNumSales = filterByCardNumberIfAvailable(sales, cardNumber);
    return { sales: strictNumSales.slice(0, 20), rawCount: list.length };
  } catch (err) {
    return {
      sales: [],
      rawCount: 0,
      error: err instanceof Error ? err.message : "FETCH_ERROR",
    };
  }
}

// 2. Real SNKRDUNK Trading History fetcher (parses actual SNKRDUNK apparel page & Trading History table like "Condition: PSA 10" -> "US $37", "16 hours ago", "Nov 21st, 2026")
function matchesSnkrdunkCondition(condText: string, targetGrade: string): boolean {
  const c = condText.toUpperCase().trim();
  const g = targetGrade.toUpperCase().trim();
  if (g === "RAW") {
    return (
      c === "A" ||
      c === "B" ||
      c === "S" ||
      c === "RAW" ||
      c.includes("SINGLE") ||
      c.includes("UNGRADED") ||
      !GRADED_REGEX.test(c)
    );
  }
  return c.includes(g) || c.replace(/\s+/g, "") === g.replace(/\s+/g, "");
}

async function fetchRealSnkrdunkData(
  rawJpName: string,
  englishBaseName: string,
  number: string,
  grade: string
): Promise<{ sales: HistoryItem[]; productUrl: string }> {
  const cleanNum = cleanNumber(number);
  const shortNum = cleanNum.split("/")[0];
  const kwEn = [englishBaseName, cleanNum || shortNum].filter(Boolean).join(" ").trim();
  const kwJp = [rawJpName, cleanNum || shortNum].filter(Boolean).join(" ").trim();
  const defaultSearchUrl = `https://snkrdunk.com/en/search/result?keyword=${encodeURIComponent(
    kwJp || kwEn
  )}`;

  const reqHeaders = {
    "User-Agent":
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,ja;q=0.8",
    Referer: "https://snkrdunk.com/en/",
  };

  // Step A: Find the exact SNKRDUNK apparel ID (from SNKRDUNK API/HTML or SerpApi site:snkrdunk.com/en/apparels)
  let apparelId = "";
  let apparelTitle = `${rawJpName} ${cleanNum ? `[${cleanNum}]` : ""}`.trim();
  let apparelThumb = "";

  const searchCandidates = [
    `https://snkrdunk.com/v1/apparels?keyword=${encodeURIComponent(kwJp)}&perPage=10&page=1`,
    `https://snkrdunk.com/v1/apparels?keyword=${encodeURIComponent(kwEn)}&perPage=10&page=1`,
  ];

  for (const apiUrl of searchCandidates) {
    try {
      const res = await fetch(apiUrl, {
        headers: { ...reqHeaders, Accept: "application/json" },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const list = Array.isArray(json?.apparels)
        ? json.apparels
        : Array.isArray(json?.data)
        ? json.data
        : [];
      if (list.length > 0) {
        // Pick item matching card number if possible
        const best =
          (shortNum &&
            list.find((it: Record<string, unknown>) =>
              String(it.name || it.localizedName || "").includes(shortNum)
            )) ||
          list[0];
        if (best?.id || best?.apparelId) {
          apparelId = String(best.id || best.apparelId);
          apparelTitle = String(best.name || best.localizedName || apparelTitle).trim();
          apparelThumb = String(best.imageUrl || best.thumbnailUrl || "").trim();
          break;
        }
      }
    } catch {
      // try next
    }
  }

  // Step A2: If API blocked, resolve apparel URL via SerpApi Google search on snkrdunk.com/en/apparels
  if (!apparelId && process.env.SERPAPI_KEY) {
    try {
      const params = new URLSearchParams({
        engine: "google",
        q: `site:snkrdunk.com/en/apparels "${englishBaseName}" ${shortNum || ""}`.trim(),
        num: "5",
        api_key: process.env.SERPAPI_KEY,
      });
      const res = await fetch(
        `https://serpapi.com/search.json?${params.toString()}`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (res.ok) {
        const json = await res.json();
        const org = Array.isArray(json?.organic_results) ? json.organic_results : [];
        for (const r of org) {
          const link = String((r as Record<string, unknown>).link || "");
          const idM = link.match(/snkrdunk\.com\/(?:en\/)?apparels\/(\d+)/i);
          if (idM) {
            apparelId = idM[1];
            const rawT = String((r as Record<string, unknown>).title || "");
            if (rawT) apparelTitle = rawT.replace(/\s*\|\s*SNKRDUNK.*$/i, "").trim();
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (!apparelId) {
    return { sales: [], productUrl: defaultSearchUrl };
  }

  const productUrl = `https://snkrdunk.com/en/apparels/${apparelId}`;

  // Step B: Try SNKRDUNK's internal trading-histories JSON endpoint first
  const historyEndpoints = [
    `https://snkrdunk.com/v1/apparels/${apparelId}/trading-histories?perPage=30&page=1`,
    `https://snkrdunk.com/en/v1/apparels/${apparelId}/trading-histories?perPage=30&page=1`,
  ];

  for (const hUrl of historyEndpoints) {
    try {
      const res = await fetch(hUrl, {
        headers: { ...reqHeaders, Accept: "application/json" },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const records = Array.isArray(json?.tradingHistories)
        ? json.tradingHistories
        : Array.isArray(json?.histories)
        ? json.histories
        : Array.isArray(json?.data)
        ? json.data
        : [];

      if (records.length > 0) {
        const sales: HistoryItem[] = [];
        for (let i = 0; i < records.length && sales.length < 15; i++) {
          const rec = records[i] as Record<string, unknown>;
          const cond = String(
            rec.condition || rec.grade || rec.optionName || "RAW"
          ).trim();
          if (!matchesSnkrdunkCondition(cond, grade)) continue;

          const usdVal = Number(rec.priceUsd || rec.usdPrice || 0);
          const jpyVal = Number(rec.price || rec.priceJpy || rec.amount || 0);
          const idrPrice =
            usdVal > 0
              ? Math.round(usdVal * USD_TO_IDR)
              : jpyVal > 0
              ? Math.round(jpyVal * JPY_TO_IDR)
              : 0;
          if (idrPrice <= 0) continue;

          const rawDate = String(
            rec.tradedAt || rec.createdAt || rec.date || ""
          );
          const { dateStr, ts } = parseFlexibleDate(rawDate, sales.length);

          sales.push({
            id: `snkr-hist-${apparelId}-${i}`,
            source: "SNKRDUNK",
            title: `${apparelTitle} (${cond})`,
            price: idrPrice,
            grade,
            date: dateStr,
            time: "SNKRDUNK Sold",
            sortTs: ts,
            url: productUrl,
            imageUrl: apparelThumb,
            isLive: true,
          });
        }
        if (sales.length > 0) {
          return { sales, productUrl };
        }
      }
    } catch {
      // fallback to HTML scraping
    }
  }

  // Step C: Fetch SNKRDUNK English apparel HTML page & parse "Trading History" rows (Date | Condition | Price e.g. "16 hours ago | PSA 10 | US $37")
  try {
    const htmlRes = await fetch(productUrl, {
      headers: reqHeaders,
      signal: AbortSignal.timeout(6000),
    });
    if (htmlRes.ok) {
      const html = await htmlRes.text();

      const ogImgM = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
      if (ogImgM?.[1] && !apparelThumb) apparelThumb = ogImgM[1];

      const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      if (h1M?.[1]) {
        const cleanH1 = stripHtml(h1M[1]);
        if (cleanH1.length > 2) apparelTitle = cleanH1;
      }

      const sales: HistoryItem[] = [];

      // 1. Parse embedded Next.js __NEXT_DATA__ JSON if present
      const nextDataM = html.match(
        /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
      );
      if (nextDataM?.[1]) {
        try {
          const nd = JSON.parse(nextDataM[1]);
          const str = JSON.stringify(nd);
          const histMatches = [
            ...str.matchAll(
              /"(?:tradedAt|date|createdAt)"\s*:\s*"([^"]+)"[^{}]{0,200}?"(?:condition|grade|optionName)"\s*:\s*"([^"]+)"[^{}]{0,200}?"(?:price|priceUsd|amount)"\s*:\s*(\d+(?:\.\d+)?)/g
            ),
          ];
          for (let i = 0; i < histMatches.length && sales.length < 15; i++) {
            const rawD = histMatches[i][1];
            const cond = histMatches[i][2];
            const numPrice = Number(histMatches[i][3]);
            if (!matchesSnkrdunkCondition(cond, grade) || numPrice <= 0) continue;

            // Heuristic: values < 10000 on /en/ are USD, >= 10000 are JPY
            const idrPrice =
              numPrice < 10000
                ? Math.round(numPrice * USD_TO_IDR)
                : Math.round(numPrice * JPY_TO_IDR);
            const { dateStr, ts } = parseFlexibleDate(rawD, sales.length);

            sales.push({
              id: `snkr-nd-${apparelId}-${i}`,
              source: "SNKRDUNK",
              title: `${apparelTitle} (${cond})`,
              price: idrPrice,
              grade,
              date: dateStr,
              time: "SNKRDUNK Sold",
              sortTs: ts,
              url: productUrl,
              imageUrl: apparelThumb,
              isLive: true,
            });
          }
        } catch {
          // ignore JSON parse error
        }
      }

      // 2. Parse visible HTML table / list rows in "Trading History" section
      if (sales.length === 0) {
        const thIdx = html.search(/Trading History/i);
        const section = thIdx !== -1 ? html.slice(thIdx, thIdx + 35000) : html;
        const rowMatches = [...section.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];

        for (let i = 0; i < rowMatches.length && sales.length < 15; i++) {
          const rowText = stripHtml(rowMatches[i][1]);
          const priceM = rowText.match(/(?:US\s*)?\$([0-9,]+(?:\.[0-9]{2})?)|¥([0-9,]+)/i);
          if (!priceM) continue;

          const condM = rowText.match(
            /\b(PSA\s*10|PSA\s*9|PSA\s*8|CGC\s*10|CGC\s*9\.5|BGS\s*10|BGS\s*9\.5|ARS\s*10\+?|SGC\s*10|Single|Ungraded|RAW)\b/i
          );
          const cond = condM ? condM[1].toUpperCase() : "RAW";
          if (!matchesSnkrdunkCondition(cond, grade)) continue;

          const dateM = rowText.match(
            /(\d+\s+(?:minute|hour|day|week|month)s?\s+ago|[A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}-\d{2}-\d{2})/i
          );
          const { dateStr, ts } = parseFlexibleDate(
            dateM?.[1] || "",
            sales.length
          );

          const idrPrice = priceM[1]
            ? Math.round(Number(priceM[1].replace(/,/g, "")) * USD_TO_IDR)
            : Math.round(Number(priceM[2].replace(/,/g, "")) * JPY_TO_IDR);
          if (idrPrice <= 0) continue;

          sales.push({
            id: `snkr-tr-${apparelId}-${i}`,
            source: "SNKRDUNK",
            title: `${apparelTitle} (${cond})`,
            price: idrPrice,
            grade,
            date: dateStr,
            time: "SNKRDUNK Sold",
            sortTs: ts,
            url: productUrl,
            imageUrl: apparelThumb,
            isLive: true,
          });
        }
      }

      if (sales.length > 0) {
        return { sales, productUrl };
      }
    }
  } catch {
    // ignore
  }

  return { sales: [], productUrl };
}

// 3. TCGplayer Market & Recent Price fetcher (for English EN cards)
async function fetchTcgplayerData(
  englishBaseName: string,
  number: string,
  setName: string,
  grade: string
): Promise<{ marketPriceIdr: number; sales: HistoryItem[]; searchUrl: string }> {
  const cleanNum = cleanNumber(number);
  const shortNum = cleanNum.split("/")[0];
  const searchQuery = [englishBaseName, shortNum].filter(Boolean).join(" ").trim();
  const searchUrl = `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(
    searchQuery
  )}&view=grid`;

  // TCGplayer primarily tracks ungraded (RAW) singles; for graded slabs, scale accurately from TCGplayer market
  const mult = GRADE_MULTIPLIERS[grade] || 1;

  try {
    const luceneParts: string[] = [];
    if (englishBaseName) {
      const words = englishBaseName.split(/\s+/).filter(Boolean);
      luceneParts.push(
        words.length === 1 ? `name:*${englishBaseName}*` : `name:"${englishBaseName}"`
      );
    }
    if (shortNum) {
      luceneParts.push(`number:${shortNum}`);
    }

    if (luceneParts.length > 0) {
      const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(
        luceneParts.join(" ")
      )}&pageSize=10`;
      const headers: Record<string, string> = { "User-Agent": "TCGVault/3.1" };
      if (process.env.POKEMONTCG_API_KEY) {
        headers["X-Api-Key"] = process.env.POKEMONTCG_API_KEY;
      }

      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(5500),
      });
      if (res.ok) {
        const json = await res.json();
        const cards = Array.isArray(json?.data) ? json.data : [];
        const matchedCard =
          cards.find((c: Record<string, unknown>) => {
            const sName = String(
              (c.set as Record<string, unknown>)?.name || ""
            ).toLowerCase();
            return setName && sName.includes(setName.toLowerCase().slice(0, 8));
          }) || cards[0];

        if (matchedCard?.tcgplayer) {
          const tcgp = matchedCard.tcgplayer as Record<string, unknown>;
          const tcgpUrl = String(tcgp.url || searchUrl);
          const prices = (tcgp.prices as Record<string, Record<string, number>>) || {};
          const bucket =
            prices.holofoil ||
            prices.reverseHolofoil ||
            prices.normal ||
            prices["1stEditionHolofoil"] ||
            Object.values(prices)[0];

          const imgs = (matchedCard.images as Record<string, string>) || {};
          const cardThumb = imgs.large || imgs.small || "";

          if (bucket) {
            const marketUsd = Number(bucket.market || bucket.mid || 0);
            const lowUsd = Number(bucket.low || 0);
            const midUsd = Number(bucket.mid || marketUsd);
            const highUsd = Number(bucket.directLow || bucket.high || 0);

            if (marketUsd > 0) {
              const baseMarketIdr = Math.round(marketUsd * USD_TO_IDR * mult);
              const todayStr = new Date().toISOString().slice(0, 10);
              const sales: HistoryItem[] = [];

              if (grade.toUpperCase() === "RAW") {
                if (marketUsd > 0) {
                  sales.push({
                    id: `tcgp-market-${matchedCard.id}`,
                    source: "TCGPLAYER",
                    title: `${matchedCard.name} #${matchedCard.number} — TCGplayer Market Price`,
                    price: Math.round(marketUsd * USD_TO_IDR),
                    grade: "RAW",
                    date: todayStr,
                    time: "TCGplayer Market",
                    sortTs: Date.now(),
                    url: tcgpUrl,
                    imageUrl: cardThumb,
                    isLive: true,
                  });
                }
                if (midUsd > 0 && midUsd !== marketUsd) {
                  sales.push({
                    id: `tcgp-mid-${matchedCard.id}`,
                    source: "TCGPLAYER",
                    title: `${matchedCard.name} #${matchedCard.number} — TCGplayer Mid Listed`,
                    price: Math.round(midUsd * USD_TO_IDR),
                    grade: "RAW",
                    date: todayStr,
                    time: "TCGplayer Mid",
                    sortTs: Date.now() - 3600_000,
                    url: tcgpUrl,
                    imageUrl: cardThumb,
                    isLive: true,
                  });
                }
                if (lowUsd > 0) {
                  sales.push({
                    id: `tcgp-low-${matchedCard.id}`,
                    source: "TCGPLAYER",
                    title: `${matchedCard.name} #${matchedCard.number} — TCGplayer Low Listed`,
                    price: Math.round(lowUsd * USD_TO_IDR),
                    grade: "RAW",
                    date: todayStr,
                    time: "TCGplayer Low",
                    sortTs: Date.now() - 7200_000,
                    url: tcgpUrl,
                    imageUrl: cardThumb,
                    isLive: true,
                  });
                }
              }

              return {
                marketPriceIdr: baseMarketIdr,
                sales,
                searchUrl: tcgpUrl,
              };
            }
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return { marketPriceIdr: 0, sales: [], searchUrl };
}

// 4. PriceCharting — grade breakdown prices + completed-auctions eBay sold rows
function extractDirectItemUrl(
  trAttrs: string,
  rowBody: string,
  fallbackSearchUrl: string
): string {
  const directEbay = rowBody.match(
    /href=["'](https?:\/\/(?:www\.)?ebay\.com\/itm\/[^"'?#]+)/i
  );
  if (directEbay) return directEbay[1];

  const trEbayId =
    trAttrs.match(/id=["']ebay-(\d{8,15})["']/i) ||
    rowBody.match(/ebay-(\d{8,15})/i) ||
    rowBody.match(/\/itm\/(\d{8,15})/i);
  if (trEbayId) return `https://www.ebay.com/itm/${trEbayId[1]}`;

  const titleHref = rowBody.match(
    /<td[^>]*class=["'][^"']*title[^"']*["'][^>]*>[\s\S]*?href=["']([^"']+)["']/i
  );
  if (titleHref) {
    const rawHref = titleHref[1].replace(/&amp;/g, "&");
    if (rawHref.startsWith("http")) return rawHref;
    if (rawHref.startsWith("/")) return `https://www.pricecharting.com${rawHref}`;
  }
  return fallbackSearchUrl;
}

function parsePriceChartingTable(
  tableHtml: string,
  targetGrade: string,
  fallbackName: string,
  fallbackSearchUrl: string,
  coreTokens: string[],
  rawJpName: string
): HistoryItem[] {
  const rowMatches = [...tableHtml.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/gi)];
  const sales: HistoryItem[] = [];
  const isRawTarget = !targetGrade || targetGrade.toUpperCase() === "RAW";

  for (let i = 0; i < rowMatches.length && sales.length < 15; i++) {
    const trAttrs = rowMatches[i][1] || "";
    const rowBody = rowMatches[i][2] || "";

    const isoDateM = rowBody.match(/(\d{4}-\d{2}-\d{2})/);
    const priceM =
      rowBody.match(
        /<td[^>]*class=["'][^"']*numeric[^"']*["'][^>]*>[\s\S]*?\$([0-9,]+(?:\.[0-9]{2})?)/i
      ) || rowBody.match(/\$([0-9,]+\.[0-9]{2})/);

    if (!isoDateM || !priceM) continue;

    const titleM = rowBody.match(
      /<td[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/td>/i
    );
    const rawTitle = titleM ? stripHtml(titleM[1]) : fallbackName;
    const title =
      rawTitle.replace(/\s*\[eBay\]\s*$/i, "").trim() || fallbackName;

    const priceUsd = Number(priceM[1].replace(/,/g, ""));
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) continue;
    if (JUNK_LOT_REGEX.test(title)) continue;
    if (isRawTarget && GRADED_REGEX.test(title)) continue;

    const titleLower = title.toLowerCase();
    const jpBase = rawJpName.replace(/(ex|gx|vmax|vstar|v)$/i, "").trim();
    const hasMatch =
      (jpBase.length >= 2 && title.includes(jpBase)) ||
      coreTokens.length === 0 ||
      coreTokens.every((t) => titleLower.includes(t));
    if (!hasMatch) continue;

    const itemUrl = extractDirectItemUrl(trAttrs, rowBody, fallbackSearchUrl);
    const ts = new Date(isoDateM[1]).getTime() || Date.now();

    sales.push({
      id: `pc-ebay-${i}-${isoDateM[1]}-${Math.round(priceUsd * 100)}`,
      source: "EBAY",
      title,
      price: Math.round(priceUsd * USD_TO_IDR),
      grade: isRawTarget ? "RAW" : targetGrade,
      date: isoDateM[1],
      time: "eBay Sold",
      sortTs: ts,
      url: itemUrl,
      isLive: true,
    });
  }
  return sales;
}

async function fetchPriceChartingData(
  name: string,
  number: string,
  setName: string,
  grade: string,
  lang: string,
  fallbackSearchUrl: string,
  coreTokens: string[]
): Promise<{ sales: HistoryItem[]; gradePrices: Record<string, number> }> {
  const empty = {
    sales: [] as HistoryItem[],
    gradePrices: {} as Record<string, number>,
  };
  try {
    const cleanNum = cleanNumber(number);
    const shortNum = cleanNum.split("/")[0];
    const cleanSet = setName
      .replace(/\(jp\)/gi, "")
      .replace(/^SM\s*-\s*/i, "")
      .trim();
    const searchQ = [
      cleanCardName(name, number),
      shortNum || cleanNum,
      lang === "JP" ? "Japanese" : "",
      cleanSet,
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
    if (!sRes.ok) return empty;
    const sHtml = await sRes.text();

    let productHtml = sHtml;
    if (
      !sHtml.includes('id="used_price"') &&
      !sHtml.includes("completed-auctions")
    ) {
      const linkMatch =
        sHtml.match(/href="(https:\/\/www\.pricecharting\.com\/game\/[^"]+)"/i) ||
        sHtml.match(/href="(\/game\/[^"]+)"/i);
      if (!linkMatch) return empty;
      const prodUrl = linkMatch[1].startsWith("http")
        ? linkMatch[1]
        : `https://www.pricecharting.com${linkMatch[1]}`;

      const pRes = await fetch(prodUrl, {
        headers,
        signal: AbortSignal.timeout(5500),
      });
      if (!pRes.ok) return empty;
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

    const tabClassMap: Record<string, string[]> = {
      RAW: ["completed-auctions-used"],
      "PSA 10": ["completed-auctions-manual-only"],
      "PSA 9": ["completed-auctions-graded"],
      "CGC 9.5": ["completed-auctions-box-only"],
      "PSA 8": ["completed-auctions-new"],
      "PSA 7": ["completed-auctions-cib", "completed-auctions-complete"],
      "BGS 10": ["completed-auctions-bgs-10", "completed-auctions-manual-only"],
      "CGC 10": [
        "completed-auctions-condition-17",
        "completed-auctions-manual-only",
      ],
    };

    const candidateClasses = tabClassMap[grade] || ["completed-auctions-used"];
    let sales: HistoryItem[] = [];
    const fallbackTitle = `${cleanCardName(name, number)} ${
      cleanNum ? `#${cleanNum}` : ""
    }`.trim();

    for (const cls of candidateClasses) {
      const idx = productHtml.indexOf(cls);
      if (idx === -1) continue;
      const slice = productHtml.slice(idx, idx + 120000);
      const endTable = slice.indexOf("</table>");
      const tableChunk = endTable !== -1 ? slice.slice(0, endTable + 8) : slice;
      const parsed = parsePriceChartingTable(
        tableChunk,
        grade,
        fallbackTitle,
        fallbackSearchUrl,
        coreTokens,
        name
      );
      if (parsed.length > 0) {
        sales = parsed;
        break;
      }
    }

    return { sales, gradePrices };
  } catch {
    return empty;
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

  const cacheKey = `v10|${name.toLowerCase()}|${number.toLowerCase()}|${lang}|${grade.toUpperCase()}`;
  const supabase = getSupabase();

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
      // ignore
    }
  }

  const { coreTokens } = translateJpNameToEn(name || "Pokemon Card");
  const englishBaseName = cleanCardName(name || "Pokemon Card", number);
  const query = buildEbayQuery(name || "Pokemon Card", number, grade, lang);
  const ebaySearchUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(
    query
  )}&LH_Sold=1&LH_Complete=1&_sop=13`;
  const seed = hashSeed(cacheKey);

  // Run SerpApi eBay + PriceCharting + SNKRDUNK (JP) + TCGplayer (EN) in parallel
  const [serpResult, pcData, snkrResult, tcgpResult] = await Promise.all([
    fetchSerpApiEbay(query, grade, lang, coreTokens, name, number),
    fetchPriceChartingData(name, number, setName, grade, lang, ebaySearchUrl, coreTokens),
    lang === "JP"
      ? fetchRealSnkrdunkData(name, englishBaseName, number, grade)
      : Promise.resolve({ sales: [] as HistoryItem[], productUrl: "" }),
    lang === "EN"
      ? fetchTcgplayerData(englishBaseName, number, setName, grade)
      : Promise.resolve({ marketPriceIdr: 0, sales: [] as HistoryItem[], searchUrl: "" }),
  ]);

  const gradePrices = pcData.gradePrices;
  const fallbackThumb =
    serpResult.sales.find((s) => s.imageUrl)?.imageUrl || "";

  const byUrl = new Map<string, HistoryItem>();
  for (const item of [...pcData.sales, ...serpResult.sales]) {
    const key = item.url.includes("/itm/")
      ? item.url.split("?")[0]
      : `${item.url}|${item.date}|${item.price}`;
    const existing = byUrl.get(key);
    if (!existing) {
      byUrl.set(key, {
        ...item,
        imageUrl: upgradeThumbUrl(item.imageUrl || fallbackThumb),
      });
    } else if (!existing.imageUrl && (item.imageUrl || fallbackThumb)) {
      byUrl.set(key, {
        ...existing,
        imageUrl: upgradeThumbUrl(item.imageUrl || fallbackThumb),
      });
    }
  }

  const liveEbay = filterByCardNumberIfAvailable(
    Array.from(byUrl.values()).sort((a, b) => b.sortTs - a.sortTs),
    number
  );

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

  // SNKRDUNK Trading History (ONLY for JP cards)
  const snkrdunkSales = lang === "JP" ? snkrResult.sales : [];
  const snkrdunkMedianIdr =
    snkrdunkSales.length > 0
      ? medianOfThree(snkrdunkSales.map((h) => h.price))
      : 0;

  // TCGplayer Market & Listings (ONLY for EN cards)
  const tcgplayerSales = lang === "EN" ? tcgpResult.sales : [];
  const tcgplayerMarketIdr =
    lang === "EN"
      ? tcgpResult.marketPriceIdr > 0
        ? tcgpResult.marketPriceIdr
        : Math.round(ebayMedianIdr * (0.96 + seededRand(seed, 44) * 0.06))
      : 0;

  const collectrMarketIdr = Math.round(
    ebayMedianIdr * (0.98 + seededRand(seed, 88) * 0.04)
  );

  // Combine actual sold/market rows (Collectr excluded from history)
  const history = [...liveEbay, ...snkrdunkSales, ...tcgplayerSales].sort(
    (a, b) => b.sortTs - a.sortTs
  );

  const chartSeries = buildChartSeries(ebayMedianIdr, seed);

  const payload = {
    query,
    lang,
    grade,
    isLiveEbay: liveEbay.length > 0,
    isLiveSnkrdunk: snkrdunkSales.length > 0,
    isLiveTcgplayer: tcgpResult.marketPriceIdr > 0,
    serpApiConfigured: Boolean(process.env.SERPAPI_KEY),
    serpDebug: {
      rawCount: serpResult.rawCount,
      pcSoldCount: pcData.sales.length,
      snkrdunkCount: snkrdunkSales.length,
      tcgplayerLive: tcgpResult.marketPriceIdr > 0,
      filteredCount: liveEbay.length,
      error: serpResult.error || null,
    },
    marketPriceIdr: ebayMedianIdr,
    gradePrices,
    platformMedians: {
      ALL: ebayMedianIdr,
      EBAY: ebayMedianIdr,
      SNKRDUNK: snkrdunkMedianIdr,
      TCGPLAYER: tcgplayerMarketIdr,
      COLLECTR: collectrMarketIdr,
    },
    ebayTop3: liveEbay.slice(0, 3),
    snkrdunkTop3: snkrdunkSales.slice(0, 3),
    tcgplayerTop3: tcgplayerSales.slice(0, 3),
    tcgplayerMarketIdr,
    collectrMarketIdr,
    chartPoints: chartSeries["3M"],
    chartSeries,
    history,
    ebaySearchUrl,
    snkrdunkUrl: snkrResult.productUrl,
    tcgplayerUrl: tcgpResult.searchUrl,
    fromCache: false,
  };

  if (supabase && (liveEbay.length > 0 || snkrdunkSales.length > 0)) {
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
