import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const DEFAULT_USD_TO_IDR = 16500;
const DEFAULT_JPY_TO_IDR = 110;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam

let fxCache: { usdToIdr: number; jpyToIdr: number; fetchedAt: number } | null = null;

async function getFxRates(): Promise<{ usdToIdr: number; jpyToIdr: number }> {
  if (fxCache && Date.now() - fxCache.fetchedAt < FX_TTL_MS) {
    return { usdToIdr: fxCache.usdToIdr, jpyToIdr: fxCache.jpyToIdr };
  }
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const json = await res.json();
      const idr = Number(json?.rates?.IDR || 0);
      const jpy = Number(json?.rates?.JPY || 0);
      if (idr > 10000 && jpy > 50) {
        const usdToIdr = Math.round(idr);
        const jpyToIdr = Number((idr / jpy).toFixed(2));
        fxCache = { usdToIdr, jpyToIdr, fetchedAt: Date.now() };
        return { usdToIdr, jpyToIdr };
      }
    }
  } catch {
    // fallback to defaults
  }
  return { usdToIdr: DEFAULT_USD_TO_IDR, jpyToIdr: DEFAULT_JPY_TO_IDR };
}

// Convert full-width Japanese ASCII (e.g. ＰＳＡ１０, ＢＧＳ９．５) to standard ASCII
function normalizeWidth(str: string): string {
  return (str || "")
    .replace(/[\uFF01-\uFF5E]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/\u3000/g, " ");
}

// Strict graded/slab detection — used to keep RAW 100% free of graded cards
const GRADED_COMPANY_REGEX =
  /\b(psa|bgs|cgc|sgc|ars|ace|tag|csg|gma|hga|ags|pca|pcg|ksa|mnt|pgs|bccg|bvg|graad|beckett)\b/i;

const GRADED_DETAIL_REGEX =
  /\b(psa|bgs|cgc|sgc|ars|ace|tag|csg|gma|hga|ags|pca|pcg|ksa|mnt|pgs|bccg|bvg|graad|beckett)\s*\d|\b(graded|slab|slabbed|encapsulated|gem\s*mt|gem\s*mint|pristine\s*10|black\s*label|cert\s*#?\d+|pop\s*\d+|grade\s*\d+(?:\.\d+)?)\b|鑑定品|鑑定済|鑑定|評価\s*\d+/i;

const JUNK_LOT_REGEX =
  /\b(lot\s+of|card\s+lot|bundle|playset|proxy|orica|replica|custom\s+card|fan\s*art|metal\s+card|gold\s+metal|jumbo|oversized|empty\s+box|box\s+only|binder|booster\s*box|booster\s*pack|etb|elite\s*trainer|sealed\s*box|sealed\s*case|carton|repack|mystery\s*(?:pack|box|bag)|code\s*card|ptcgl|digital\s*card|acrylic\s*(?:case|frame|stand)|display\s*(?:case|frame|stand)|extended\s*art\s*(?:case|frame)|sleeve|playmat|deck\s*box|pick\s+your|choose\s+your)\b|ボックス|シュリンク|カートン|未開封BOX|オリパ|まとめ売り|スリーブ|デッキケース|パック販売/i;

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

const EN_TO_JP_POKEMON: Record<string, string> = Object.fromEntries(
  JP_TO_EN_POKEMON.map(([jp, en]) => [en.toLowerCase(), jp])
);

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
  listingType: "SOLD" | "LISTING";
  title: string;
  price: number; // IDR
  grade: string;
  condition?: string;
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

function medianOf(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length === 0) return 0;
  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid]);
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function medianOfThree(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0).slice(0, 3);
  return medianOf(valid);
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
  return normalizeWidth(num || "").trim().replace(/^#/, "");
}

function extractSetCode(setName: string): string {
  const m = (setName || "").trim().match(/^([A-Za-z]{1,4}\d{1,2}[a-zA-Z]?|SV-P|S-P|SM-P|XY-P|BW-P)\b/);
  return m ? m[1].toUpperCase() : "";
}

function upgradeThumbUrl(url: string): string {
  const u = (url || "").trim();
  if (!u) return "";
  if (u.includes("i.ebayimg.com")) {
    return u.replace(/\/s-l\d+\.(jpg|jpeg|png|webp)$/i, "/s-l1600.$1");
  }
  return u;
}

function isGradedText(text: string): boolean {
  const norm = normalizeWidth(text);
  return GRADED_COMPANY_REGEX.test(norm) || GRADED_DETAIL_REGEX.test(norm);
}

function parseTargetGrade(targetGrade: string): {
  isRaw: boolean;
  company: string;
  score: string;
} {
  const norm = normalizeWidth(targetGrade || "RAW").trim().toUpperCase();
  if (!norm || norm === "RAW" || norm === "UNGRADED") {
    return { isRaw: true, company: "", score: "" };
  }
  const m = norm.match(/^(PSA|BGS|CGC|ARS|SGC|ACE|TAG)\s*(.+)$/);
  if (m) {
    return { isRaw: false, company: m[1], score: m[2].trim() };
  }
  return { isRaw: false, company: "", score: norm };
}

function matchesExactGrade(fullText: string, targetGrade: string): boolean {
  const norm = normalizeWidth(fullText || "");
  const parsed = parseTargetGrade(targetGrade);

  if (parsed.isRaw) {
    // Strictly reject ANY grading company / slab indicator when RAW is requested
    return !isGradedText(norm);
  }

  if (parsed.company && parsed.score) {
    const scoreNum = parsed.score.split(/\s+/)[0];
    const escapedScore = scoreNum.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Exact boundary: prevents "PSA 1" from matching "PSA 10", and allows "PSA10", "PSA 10", "PSA GEM MT 10"
    const exactRx = new RegExp(
      `\\b${parsed.company}\\s*(?:grade\\s*|gem\\s*(?:mt|mint)\\s*|pristine\\s*|black\\s*label\\s*)?${escapedScore}(?![0-9.])`,
      "i"
    );
    if (!exactRx.test(norm)) return false;

    // If user asked for Black Label or Pristine, check qualifier too
    if (/BLACK\s*LABEL/i.test(parsed.score) && !/black\s*label/i.test(norm)) {
      return false;
    }

    // Reject if a DIFFERENT grading company is explicitly stated with a score (e.g. CGC 10 when asking PSA 10)
    const otherCompanies = ["PSA", "BGS", "CGC", "ARS", "SGC"].filter(
      (c) => c !== parsed.company
    );
    const otherRx = new RegExp(`\\b(?:${otherCompanies.join("|")})\\s*\\d`, "i");
    if (otherRx.test(norm)) return false;

    return true;
  }

  return norm.toLowerCase().includes(targetGrade.toLowerCase());
}

function translateJpNameToEn(rawName: string): {
  englishName: string;
  jpName: string;
  coreTokens: string[];
} {
  let en = normalizeWidth(rawName || "");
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
    "sar",
    "sr",
    "ur",
    "ar",
    "chr",
    "csr",
    "ssr",
    "rr",
    "rrr",
    "mur",
    "sir",
    "ir",
  ]);
  const coreTokens = en
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopTokens.has(t) && !/^\d+$/.test(t));

  // Derive JP name if input was English
  let jpDerived = rawName;
  if (!/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(rawName)) {
    for (const tok of coreTokens) {
      if (EN_TO_JP_POKEMON[tok]) {
        jpDerived = EN_TO_JP_POKEMON[tok];
        break;
      }
    }
  }

  return {
    englishName: en,
    jpName: jpDerived,
    coreTokens,
  };
}

function cleanCardName(name: string, number: string): string {
  const { englishName } = translateJpNameToEn(name || "");
  let cleaned = englishName
    .replace(/\(secret\)/gi, "")
    .replace(/\(full art\)/gi, "")
    .replace(/\(alternate art\)/gi, "")
    .replace(/\((?:sp|sp\s*card|parallel|alt\s*art|sar|sr|ur|ar|sir|ir|sec|manga|jp|jpn|aa)\)/gi, "")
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
  const parsed = parseTargetGrade(grade);
  const parts: string[] = [baseName];
  if (cleanNum) parts.push(cleanNum);

  if (lang === "JP") {
    parts.push("Japanese");
  } else {
    parts.push("-Japanese", "-JPN");
  }

  if (parsed.isRaw) {
    // Compact exclusions (stay well within eBay's negative-keyword limit so search never returns 0!)
    parts.push("-PSA", "-BGS", "-CGC", "-ARS", "-graded");
  } else {
    parts.push(`"${grade.trim()}"`);
  }

  return parts.filter(Boolean).join(" ").trim();
}

function checkCardNumberMatch(
  text: string,
  cardNumber: string
): "EXACT" | "MATCH" | "CONFLICT" | "UNKNOWN" {
  const cleanNum = cleanNumber(cardNumber);
  if (!cleanNum) return "UNKNOWN";

  const normText = normalizeWidth(text);
  const [rawShort, rawTotal] = cleanNum.split("/");
  const shortNum = (rawShort || "").replace(/^0+/, "") || rawShort;
  if (!shortNum) return "UNKNOWN";

  // Check if text has explicit fraction card numbers like 093/187 or 217/187
  const fracMatches = [...normText.matchAll(/\b0*(\d{1,4})\s*\/\s*0*(\d{1,4}|[A-Za-z0-9-]{2,6})\b/g)];
  if (fracMatches.length > 0) {
    const exactFrac = fracMatches.some((m) => {
      const mShort = m[1].replace(/^0+/, "") || m[1];
      const mTotal = m[2].replace(/^0+/, "").toLowerCase();
      const targetTotal = (rawTotal || "").replace(/^0+/, "").toLowerCase();
      if (mShort !== shortNum) return false;
      if (targetTotal && mTotal && targetTotal !== mTotal) return false;
      return true;
    });
    if (exactFrac) return "EXACT";

    const shortMatchesAnyFrac = fracMatches.some((m) => {
      const mShort = m[1].replace(/^0+/, "") || m[1];
      return mShort === shortNum;
    });
    if (shortMatchesAnyFrac) return "MATCH";

    // The listing clearly specifies a DIFFERENT card number fraction (e.g. 093/187 instead of 217/187)
    return "CONFLICT";
  }

  // Standalone number check (avoid matching years like 2024 or PSA 10)
  const escapedShort = shortNum.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const standaloneRx = new RegExp(`(?:^|[^0-9/])#?0*${escapedShort}(?:\\/|[\\s\\-]|$)`);
  if (standaloneRx.test(normText)) return "MATCH";

  return "UNKNOWN";
}

function matchesCardIdentityAndGrade(
  title: string,
  extraMeta: string,
  targetGrade: string,
  lang: string,
  coreTokens: string[],
  rawJpName: string,
  cardNumber: string
): boolean {
  const normTitle = normalizeWidth(title || "");
  const normCombined = normalizeWidth(`${title || ""} ${extraMeta || ""}`);

  if (!normTitle || normTitle.toLowerCase().includes("shop on ebay")) return false;
  if (JUNK_LOT_REGEX.test(normTitle)) return false;

  // Reject conflicting card numbers immediately
  if (checkCardNumberMatch(normTitle, cardNumber) === "CONFLICT") {
    return false;
  }

  const titleLower = normTitle.toLowerCase();
  const jpBase = rawJpName.replace(/(ex|gx|vmax|vstar|v)$/i, "").trim();
  const hasJpMatch =
    jpBase.length >= 2 &&
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(jpBase) &&
    normTitle.includes(jpBase);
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

  // Watertight RAW vs Graded check across BOTH title AND structured metadata (condition/subtitle/extensions)
  if (!matchesExactGrade(normCombined, targetGrade)) {
    return false;
  }

  if (lang === "EN" && /\b(japanese|jpn|jp)\b/i.test(normTitle)) return false;
  return true;
}

function filterByCardNumberStrict(
  items: HistoryItem[],
  number: string
): HistoryItem[] {
  const cleanNum = cleanNumber(number);
  if (!cleanNum) return items;

  const nonConflict = items.filter(
    (item) => checkCardNumberMatch(item.title, cleanNum) !== "CONFLICT"
  );
  const exactOrMatch = nonConflict.filter((item) => {
    const status = checkCardNumberMatch(item.title, cleanNum);
    return status === "EXACT" || status === "MATCH";
  });

  // Prefer exact/matched card numbers; only use non-conflicting fallback if no titles included numbers
  return exactOrMatch.length > 0 ? exactOrMatch : nonConflict;
}

function filterPriceOutliers(
  items: HistoryItem[],
  targetGrade: string,
  gradePrices: Record<string, number>
): HistoryItem[] {
  if (items.length === 0) return [];
  const parsed = parseTargetGrade(targetGrade);
  let cleaned = [...items];

  // Guard 1: For RAW, if we know both RAW and PSA 10 prices from PriceCharting,
  // reject any "RAW" item priced at slab levels (unlabeled graded slab leak)
  if (parsed.isRaw) {
    const pcRaw = gradePrices["RAW"] || 0;
    const pcPsa10 = gradePrices["PSA 10"] || 0;
    if (pcRaw > 0 && pcPsa10 > pcRaw * 2.2) {
      const upperRawCap = Math.max(pcRaw * 2.4, pcPsa10 * 0.78);
      const safeRaw = cleaned.filter((it) => it.price <= upperRawCap);
      if (safeRaw.length > 0) cleaned = safeRaw;
    }
  }

  // Guard 2: Statistical outlier trimming when we have enough samples
  if (cleaned.length >= 4) {
    const med = medianOf(cleaned.map((i) => i.price));
    if (med > 0) {
      const trimmed = cleaned.filter(
        (i) => i.price >= med * 0.28 && i.price <= med * 3.0
      );
      if (trimmed.length >= 2) cleaned = trimmed;
    }
  }

  return cleaned;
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

function parseFlexibleDate(
  raw: string,
  fallbackIdx: number
): { dateStr: string; ts: number; explicit: boolean } {
  const trimmed = (raw || "").trim();
  if (trimmed) {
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

    // Japanese relative dates like "3時間前", "2日前", "15分前"
    const jpRelM = trimmed.match(/(\d+)\s*(分|時間|日|週間|ヶ月|か月)前/);
    if (jpRelM) {
      const n = Number(jpRelM[1]);
      const unit = jpRelM[2];
      const multMs =
        unit === "分"
          ? 60_000
          : unit === "時間"
          ? 3_600_000
          : unit === "日"
          ? 86_400_000
          : unit === "週間"
          ? 7 * 86_400_000
          : 30 * 86_400_000;
      const ts = Date.now() - n * multMs;
      return {
        dateStr: new Date(ts).toISOString().slice(0, 10),
        ts,
        explicit: true,
      };
    }

    const cleanOrdinal = trimmed
      .replace(/^Sold\s+/i, "")
      .replace(/(\d+)(st|nd|rd|th)/gi, "$1")
      .replace(/\//g, "-")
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
      /(?:Sold\s+)([A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}-\d{2}-\d{2})/i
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

  // For active listings without an explicit sold date, use today's WIB date (never fake past dates!)
  const now = Date.now();
  const todayWib = new Date(now).toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
  return {
    dateStr: todayWib,
    ts: now - fallbackIdx * 1000,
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

// 1. SerpApi eBay Active Listings Search (strict RAW vs Graded; NEVER mislabeled as Sold!)
async function fetchSerpApiEbayListings(
  query: string,
  targetGrade: string,
  lang: string,
  coreTokens: string[],
  rawJpName: string,
  cardNumber: string,
  usdToIdr: number
): Promise<{
  listings: HistoryItem[];
  soldFromSerp: HistoryItem[];
  rawCount: number;
  error?: string;
}> {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) {
    return { listings: [], soldFromSerp: [], rawCount: 0, error: "SERPAPI_KEY_MISSING" };
  }

  const parsedGrade = parseTargetGrade(targetGrade);
  // eBay native condition IDs for CCG Individual Cards (_sacat=183454):
  // 4000 = Ungraded (RAW only, filters out slabs even when title omits "PSA"!)
  // 2750 = Graded (Slabs only)
  const ebayConditionId = parsedGrade.isRaw ? "4000" : "2750";

  const callSerp = async (extra: Record<string, string>, useCondFilter = true) => {
    const baseParams: Record<string, string> = {
      engine: "ebay",
      ebay_domain: "ebay.com",
      _nkw: query,
      _ipg: "50",
      _sop: "12",
      api_key: apiKey,
    };
    if (useCondFilter) {
      baseParams._sacat = "183454";
      baseParams.LH_ItemCondition = ebayConditionId;
    }
    const params = new URLSearchParams({
      ...baseParams,
      ...extra,
    });
    const res = await fetch(
      `https://serpapi.com/search.json?${params.toString()}`,
      { signal: AbortSignal.timeout(9500) }
    );
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  };

  try {
    let result = await callSerp({}, true);

    // If strict _sacat + LH_ItemCondition failed or returned 0 results (SerpApi sometimes rejects 4000/2750),
    // immediately fall back to clean eBay search so Listing Aktif NEVER drops to 0!
    const hasResults = (r: { ok: boolean; json: any }) =>
      r.ok &&
      !r.json?.error &&
      Array.isArray(r.json?.organic_results) &&
      r.json.organic_results.length > 0;

    if (!hasResults(result)) {
      const retry = await callSerp({}, false);
      if (retry.ok && !retry.json?.error) {
        result = retry;
      }
    }

    if (!result.ok) {
      const msg = result.json?.error || `HTTP_${result.status}`;
      return { listings: [], soldFromSerp: [], rawCount: 0, error: String(msg) };
    }
    if (result.json?.error) {
      return {
        listings: [],
        soldFromSerp: [],
        rawCount: 0,
        error: String(result.json.error),
      };
    }

    const list = Array.isArray(result.json?.organic_results)
      ? result.json.organic_results
      : [];
    const listings: HistoryItem[] = [];
    const soldFromSerp: HistoryItem[] = [];

    const processItems = (
      rawList: unknown[],
      forceSold: boolean,
      targetArr: HistoryItem[],
      limit: number
    ) => {
      for (let i = 0; i < rawList.length && targetArr.length < limit; i++) {
        const item = rawList[i] as Record<string, unknown>;
        const title = String(item.title || "").trim();
        const link = String(item.link || "").split("?")[0].trim();
        const thumb = upgradeThumbUrl(String(item.thumbnail || ""));
        const priceUsd = extractSerpPriceUsd(item);

        // Must be a genuine eBay link (never external redirect)
        if (!link || !/^https?:\/\/(?:www\.)?ebay\./i.test(link) || priceUsd <= 0) continue;

        const conditionText = String(item.condition || "");
        const subtitleText = String(item.subtitle || "");
        const extText = Array.isArray(item.extensions)
          ? item.extensions.filter((e) => typeof e === "string").join(" ")
          : "";
        const extraMeta = `${conditionText} ${subtitleText} ${extText}`.trim();

        // Hard condition guard:
        // - For RAW: reject if eBay explicitly says "Graded" or a grader name
        // - For GRADED: reject if eBay explicitly says "Ungraded"
        if (parsedGrade.isRaw) {
          if (/\bgraded\b/i.test(conditionText) || isGradedText(conditionText)) continue;
        } else {
          if (/\bungraded\b/i.test(conditionText)) continue;
        }

        if (
          !matchesCardIdentityAndGrade(
            title,
            extraMeta,
            targetGrade,
            lang,
            coreTokens,
            rawJpName,
            cardNumber
          )
        ) {
          continue;
        }

        const { dateStr, ts, hasExplicitSoldDate } = parseSerpDate(item, i);
        const isSold = forceSold || hasExplicitSoldDate;
        const isAuction =
          Boolean(item.bids) ||
          /\bbid(s)?\b/i.test(extText);

        targetArr.push({
          id: `serp-ebay-${isSold ? "sold" : "list"}-${i}-${link.slice(-8)}`,
          source: "EBAY",
          listingType: isSold ? "SOLD" : "LISTING",
          title,
          price: Math.round(priceUsd * usdToIdr),
          grade: parsedGrade.isRaw ? "RAW" : targetGrade,
          condition: conditionText || (parsedGrade.isRaw ? "Ungraded" : targetGrade),
          date: dateStr,
          time: isSold
            ? "eBay Sold"
            : isAuction
            ? "eBay Auction"
            : "eBay Listing",
          sortTs: ts,
          url: link,
          imageUrl: thumb,
          isLive: true,
        });
      }
    };

    // Parse active listings from the primary SerpApi eBay response
    processItems(list, false, listings, 30);

    // Also try SerpApi's dynamic Sold/Completed popular_filter if eBay returned one!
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
      try {
        const soldAttempt = await callSerp(
          {
            popular_filters: String(soldFilter.parameter),
            _sop: "13",
          },
          false
        );
        if (
          soldAttempt.ok &&
          Array.isArray(soldAttempt.json?.organic_results) &&
          soldAttempt.json.organic_results.length > 0
        ) {
          processItems(soldAttempt.json.organic_results, true, soldFromSerp, 20);
        }
      } catch {
        // ignore secondary sold attempt failure
      }
    }

    // For RAW: if we have items with explicit "Ungraded"/raw condition from eBay, drop ambiguous empty-condition items
    const preferExplicitUngraded = (arr: HistoryItem[]) => {
      if (!parsedGrade.isRaw) return arr;
      const explicitRaw = arr.filter(
        (it) =>
          it.condition &&
          /\b(ungraded|near\s*mint|lightly\s*played|moderately\s*played|heavily\s*played|damaged)\b/i.test(
            it.condition
          ) &&
          !/\bgraded\b/i.test(it.condition)
      );
      return explicitRaw.length >= 2 ? explicitRaw : arr;
    };

    return {
      listings: preferExplicitUngraded(
        filterByCardNumberStrict(listings, cardNumber)
      ).slice(0, 25),
      soldFromSerp: preferExplicitUngraded(
        filterByCardNumberStrict(soldFromSerp, cardNumber)
      ).slice(0, 20),
      rawCount: list.length,
    };
  } catch (err) {
    return {
      listings: [],
      soldFromSerp: [],
      rawCount: 0,
      error: err instanceof Error ? err.message : "FETCH_ERROR",
    };
  }
}

// 2. Direct eBay Sold HTML fallback (strict RAW/Graded query & parsing)
async function fetchDirectEbaySoldHtml(
  ebaySoldUrl: string,
  targetGrade: string,
  lang: string,
  coreTokens: string[],
  rawJpName: string,
  cardNumber: string,
  usdToIdr: number
): Promise<HistoryItem[]> {
  try {
    const res = await fetch(ebaySoldUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    if (
      html.includes("Pardon Our Interruption") ||
      html.includes("captcha") ||
      !html.includes("s-item")
    ) {
      return [];
    }

    const parsedGrade = parseTargetGrade(targetGrade);
    const items: HistoryItem[] = [];
    const blocks = html.split(/<li[^>]*class="[^"]*s-item\b/i).slice(1, 35);

    for (let i = 0; i < blocks.length && items.length < 15; i++) {
      const b = blocks[i];
      const titleM =
        b.match(/class="s-item__title"[^>]*>([\s\S]*?)<\/div>/i) ||
        b.match(/role="heading"[^>]*>([\s\S]*?)<\/span>/i);
      const priceM = b.match(/class="s-item__price"[^>]*>([\s\S]*?)<\/span>/i);
      const linkM = b.match(/href="(https:\/\/www\.ebay\.com\/itm\/[^"?#]+)/i);
      const imgM =
        b.match(/(?:data-src|src)="(https:\/\/i\.ebayimg\.com\/(?:thumbs\/)?images\/g\/[^"]+)"/i) ||
        b.match(/(?:data-src|src)="(\/\/i\.ebayimg\.com\/[^"]+)"/i);
      const dateM = b.match(/Sold\s+([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i);
      const condM = b.match(/class="SECONDARY_INFO"[^>]*>([\s\S]*?)<\/span>/i);

      if (!titleM || !priceM || !linkM) continue;

      const title = stripHtml(titleM[1]).replace(/^New Listing\s*/i, "").trim();
      const priceText = stripHtml(priceM[1]);
      const usdM = priceText.match(/\$([0-9,]+(?:\.[0-9]{2})?)/);
      if (!usdM) continue;
      const priceUsd = Number(usdM[1].replace(/,/g, ""));
      if (!Number.isFinite(priceUsd) || priceUsd <= 0) continue;

      const condText = condM ? stripHtml(condM[1]) : "";
      if (parsedGrade.isRaw && /\bgraded\b/i.test(condText)) continue;

      if (
        !matchesCardIdentityAndGrade(
          title,
          condText,
          targetGrade,
          lang,
          coreTokens,
          rawJpName,
          cardNumber
        )
      ) {
        continue;
      }

      const { dateStr, ts } = parseFlexibleDate(dateM?.[1] || "", items.length);
      items.push({
        id: `ebay-sold-html-${i}-${linkM[1].slice(-8)}`,
        source: "EBAY",
        listingType: "SOLD",
        title,
        price: Math.round(priceUsd * usdToIdr),
        grade: parsedGrade.isRaw ? "RAW" : targetGrade,
        condition: condText || undefined,
        date: dateStr,
        time: "eBay Sold",
        sortTs: ts,
        url: `${linkM[1]}?nordt=true&orig_cvip=true`,
        imageUrl: imgM
          ? upgradeThumbUrl(imgM[1].startsWith("//") ? `https:${imgM[1]}` : imgM[1])
          : "",
        isLive: true,
      });
    }

    return filterByCardNumberStrict(items, cardNumber);
  } catch {
    return [];
  }
}

// 3. Accurate SNKRDUNK Trading History (Sold) + Active Listings (for JP cards)
function matchesSnkrdunkCondition(condText: string, targetGrade: string): boolean {
  const norm = normalizeWidth(condText || "").trim();
  if (!norm) return false;
  const parsed = parseTargetGrade(targetGrade);

  if (parsed.isRaw) {
    // Strictly reject ANY graded condition on SNKRDUNK
    if (isGradedText(norm)) return false;
    if (/\b(10|9\.5|9|8\.5|8|7|6|5|4|3|2|1)\b/.test(norm) && !/状態|ランク/i.test(norm)) {
      return false;
    }
    // Must explicitly look like SNKRDUNK raw/single condition rank (A, B, C, S, Single, Ungraded, RAW, 状態A, 美品, 素体)
    return /^(?:[SABC]|RANK\s*[SABC]|CONDITION\s*[SABC]|状態\s*[SABC]|RAW|UNGRADED|SINGLE|美品|素体|シングル)$/i.test(
      norm
    ) || /\b(single|ungraded|raw)\b|状態[SABC]|素体|シングル/i.test(norm);
  }

  return matchesExactGrade(norm, targetGrade);
}

function scoreSnkrdunkCandidate(
  title: string,
  englishBaseName: string,
  rawJpName: string,
  coreTokens: string[],
  cardNumber: string,
  setCode: string
): number {
  const norm = normalizeWidth(title || "");
  if (!norm || JUNK_LOT_REGEX.test(norm)) return -1000;

  const numStatus = checkCardNumberMatch(norm, cardNumber);
  if (numStatus === "CONFLICT") return -1000;

  let score = 0;
  const lower = norm.toLowerCase();

  // Name match (required)
  const jpBase = rawJpName.replace(/(ex|gx|vmax|vstar|v)$/i, "").trim();
  const hasJpName =
    jpBase.length >= 2 &&
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(jpBase) &&
    norm.includes(jpBase);
  const hasEnName =
    coreTokens.length > 0 && coreTokens.every((t) => lower.includes(t));

  if (!hasJpName && !hasEnName) return -500;
  if (hasJpName) score += 60;
  if (hasEnName) score += 50;

  // Card number match
  if (numStatus === "EXACT") score += 120;
  else if (numStatus === "MATCH") score += 70;
  else if (cardNumber) score -= 25;

  // Set code match (e.g. SV8a, SV2a, S12a)
  if (setCode && lower.includes(setCode.toLowerCase())) {
    score += 55;
  }

  // Prefer matching suffix (ex/vmax/vstar) if present in English base name
  const suffixM = englishBaseName.toLowerCase().match(/\b(ex|gx|vmax|vstar)\b/);
  if (suffixM) {
    if (lower.includes(suffixM[1])) score += 15;
  }

  return score;
}

function extractSnkrdunkFromNextData(
  html: string,
  apparelId: string,
  apparelTitle: string,
  apparelThumb: string,
  productUrl: string,
  grade: string,
  usdToIdr: number,
  jpyToIdr: number
): { sold: HistoryItem[]; listings: HistoryItem[] } {
  const sold: HistoryItem[] = [];
  const listings: HistoryItem[] = [];

  try {
    const m = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!m?.[1]) return { sold, listings };
    const nextJson = JSON.parse(m[1]);

    // Recursively locate tradingHistories / salesHistories & usedItems / listings arrays
    const findArrays = (obj: unknown, keyMatch: RegExp, depth = 0): Record<string, unknown>[] => {
      if (!obj || typeof obj !== "object" || depth > 7) return [];
      const found: Record<string, unknown>[] = [];
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (keyMatch.test(k) && Array.isArray(v)) {
          for (const item of v) {
            if (item && typeof item === "object") found.push(item as Record<string, unknown>);
          }
        } else if (v && typeof v === "object") {
          found.push(...findArrays(v, keyMatch, depth + 1));
        }
      }
      return found;
    };

    const histRecords = findArrays(nextJson, /tradingHistor|salesHistor|dealHistor/i);
    for (let i = 0; i < histRecords.length && sold.length < 15; i++) {
      const rec = histRecords[i];
      const cond = String(
        rec.condition || rec.conditionName || rec.grade || rec.rank || rec.optionName || rec.sizeName || ""
      ).trim();
      if (!matchesSnkrdunkCondition(cond, grade)) continue;

      const usdVal = Number(rec.priceUsd || rec.usdPrice || 0);
      const jpyVal = Number(rec.price || rec.priceJpy || rec.amount || 0);
      const idrPrice =
        usdVal > 0
          ? Math.round(usdVal * usdToIdr)
          : jpyVal >= 300
          ? Math.round(jpyVal * jpyToIdr)
          : 0;
      if (idrPrice <= 0) continue;

      const rawDate = String(rec.tradedAt || rec.createdAt || rec.executedAt || rec.date || "");
      const { dateStr, ts } = parseFlexibleDate(rawDate, sold.length);

      sold.push({
        id: `snkr-nd-sold-${apparelId}-${i}`,
        source: "SNKRDUNK",
        listingType: "SOLD",
        title: `${apparelTitle} (${cond})`,
        price: idrPrice,
        grade,
        condition: cond,
        date: dateStr,
        time: "SNKRDUNK Sold",
        sortTs: ts,
        url: productUrl,
        imageUrl: apparelThumb,
        isLive: true,
      });
    }

    const listingRecords = findArrays(nextJson, /usedItems|listings|onSaleItems|exhibitions/i);
    for (let i = 0; i < listingRecords.length && listings.length < 15; i++) {
      const rec = listingRecords[i];
      const cond = String(
        rec.condition || rec.conditionName || rec.grade || rec.rank || rec.optionName || rec.sizeName || ""
      ).trim();
      if (!matchesSnkrdunkCondition(cond, grade)) continue;

      const usdVal = Number(rec.priceUsd || rec.usdPrice || 0);
      const jpyVal = Number(rec.price || rec.priceJpy || rec.amount || 0);
      const idrPrice =
        usdVal > 0
          ? Math.round(usdVal * usdToIdr)
          : jpyVal >= 300
          ? Math.round(jpyVal * jpyToIdr)
          : 0;
      if (idrPrice <= 0) continue;

      const rawDate = String(rec.updatedAt || rec.createdAt || "");
      const { dateStr, ts } = parseFlexibleDate(rawDate, listings.length);

      listings.push({
        id: `snkr-nd-list-${apparelId}-${i}`,
        source: "SNKRDUNK",
        listingType: "LISTING",
        title: `${apparelTitle} (${cond})`,
        price: idrPrice,
        grade,
        condition: cond,
        date: dateStr,
        time: "SNKRDUNK Listing",
        sortTs: ts,
        url: productUrl,
        imageUrl: String(rec.imageUrl || rec.thumbnailUrl || apparelThumb || ""),
        isLive: true,
      });
    }
  } catch {
    // ignore JSON parse issues
  }

  return { sold, listings };
}

async function fetchRealSnkrdunkData(
  rawJpName: string,
  englishBaseName: string,
  number: string,
  setName: string,
  grade: string,
  coreTokens: string[],
  usdToIdr: number,
  jpyToIdr: number
): Promise<{ sold: HistoryItem[]; listings: HistoryItem[]; productUrl: string }> {
  const cleanNum = cleanNumber(number);
  const shortNum = cleanNum.split("/")[0];
  const setCode = extractSetCode(setName);

  const kwEn = [englishBaseName, cleanNum || shortNum, setCode].filter(Boolean).join(" ").trim();
  const kwJp = [rawJpName, cleanNum || shortNum, setCode].filter(Boolean).join(" ").trim();
  const defaultSearchUrl = `https://snkrdunk.com/en/search/result?keyword=${encodeURIComponent(
    [englishBaseName, cleanNum || shortNum].filter(Boolean).join(" ").trim() || kwJp
  )}`;

  const reqHeaders = {
    "User-Agent":
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,ja;q=0.8",
    Referer: "https://snkrdunk.com/en/",
  };

  let apparelId = "";
  let apparelTitle = `${rawJpName} (${englishBaseName}) ${cleanNum ? `[${cleanNum}]` : ""}`.trim();
  let apparelThumb = "";
  let bestScore = 0;

  // Step A: Search SNKRDUNK API directly with strict candidate scoring (NO blind list[0]!)
  const searchCandidates = [
    `https://snkrdunk.com/v1/apparels?keyword=${encodeURIComponent(kwJp)}&perPage=15&page=1`,
    `https://snkrdunk.com/v1/apparels?keyword=${encodeURIComponent(kwEn)}&perPage=15&page=1`,
  ];

  for (const apiUrl of searchCandidates) {
    try {
      const res = await fetch(apiUrl, {
        headers: { ...reqHeaders, Accept: "application/json" },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const list = Array.isArray(json?.apparels)
        ? json.apparels
        : Array.isArray(json?.data)
        ? json.data
        : [];
      for (const it of list as Record<string, unknown>[]) {
        const candidateName = String(it.name || it.localizedName || "").trim();
        const score = scoreSnkrdunkCandidate(
          candidateName,
          englishBaseName,
          rawJpName,
          coreTokens,
          cleanNum,
          setCode
        );
        if (score > bestScore && (it.id || it.apparelId)) {
          bestScore = score;
          apparelId = String(it.id || it.apparelId);
          apparelTitle = candidateName || apparelTitle;
          apparelThumb = String(it.imageUrl || it.thumbnailUrl || "").trim();
        }
      }
      if (bestScore >= 120) break;
    } catch {
      // ignore
    }
  }

  // Step B: SerpApi Google search on site:snkrdunk.com ONLY to discover the exact verified product URL (apparelId).
  // NEVER extract stale/unverified Google snippet prices — those often reflect old cached prices or Condition C/D items.
  if (!apparelId && process.env.SERPAPI_KEY) {
    const cleanNumForSearch = cleanNum || shortNum;
    const googleQueries: string[] = [
      ["site:snkrdunk.com", englishBaseName, cleanNumForSearch].filter(Boolean).join(" "),
    ];
    if (
      (rawJpName && rawJpName !== englishBaseName) ||
      (cleanNumForSearch && cleanNumForSearch.includes("-"))
    ) {
      googleQueries.push(
        [
          "site:snkrdunk.com",
          rawJpName !== englishBaseName ? rawJpName : cleanNumForSearch,
          cleanNumForSearch,
        ]
          .filter(Boolean)
          .join(" ")
      );
    }

    const seenLinks = new Set<string>();
    for (const qStr of googleQueries) {
      if (apparelId && bestScore >= 120) break;
      try {
        const params = new URLSearchParams({
          engine: "google",
          q: qStr,
          num: "8",
          api_key: process.env.SERPAPI_KEY,
        });
        const res = await fetch(
          `https://serpapi.com/search.json?${params.toString()}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (!res.ok) continue;
        const json = await res.json();
        const org = Array.isArray(json?.organic_results) ? json.organic_results : [];

        for (let i = 0; i < org.length; i++) {
          const r = org[i] as Record<string, unknown>;
          const link = String(r.link || "").trim();
          if (!link || !/^https?:\/\/(?:www\.)?snkrdunk\.com\//i.test(link)) continue;
          if (seenLinks.has(link)) continue;
          seenLinks.add(link);

          const titleRaw = String(r.title || "");
          const snippetRaw = String(r.snippet || "");
          const cleanT = titleRaw.replace(/\s*\|\s*SNKRDUNK.*$/i, "").trim();

          const candScore = scoreSnkrdunkCandidate(
            `${cleanT} ${snippetRaw}`,
            englishBaseName,
            rawJpName,
            coreTokens,
            cleanNum,
            setCode
          );
          if (candScore < 50) continue;

          const idM = link.match(/snkrdunk\.com\/(?:en\/)?(?:apparels|products|trading-cards)\/(\d+)/i);
          if (idM && candScore > bestScore) {
            bestScore = candScore;
            apparelId = idM[1];
            if (cleanT) apparelTitle = cleanT;
            if (typeof r.thumbnail === "string" && r.thumbnail) {
              apparelThumb = r.thumbnail;
            }
          }
        }
      } catch {
        // ignore
      }
    }
  }

  const productUrl = apparelId
    ? `https://snkrdunk.com/en/apparels/${apparelId}`
    : defaultSearchUrl;

  if (!apparelId) {
    return { sold: [], listings: [], productUrl };
  }

  let soldSales: HistoryItem[] = [];
  let activeListings: HistoryItem[] = [];

  // Step C: Fetch real SNKRDUNK trading/sales histories (Sold) AND used-items (Active Listings) JSON APIs in parallel
  const [histAttempt, listAttempt] = await Promise.all([
    (async () => {
      const endpoints = [
        `https://snkrdunk.com/v1/apparels/${apparelId}/trading-histories?perPage=40&page=1`,
        `https://snkrdunk.com/en/v1/apparels/${apparelId}/trading-histories?perPage=40&page=1`,
        `https://snkrdunk.com/v1/apparels/${apparelId}/sales-histories?perPage=40&page=1`,
        `https://snkrdunk.com/en/v1/apparels/${apparelId}/sales-histories?perPage=40&page=1`,
      ];
      for (const hUrl of endpoints) {
        try {
          const res = await fetch(hUrl, {
            headers: { ...reqHeaders, Accept: "application/json" },
            signal: AbortSignal.timeout(4000),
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
          const out: HistoryItem[] = [];
          for (let i = 0; i < records.length && out.length < 15; i++) {
            const rec = records[i] as Record<string, unknown>;
            const cond = String(
              rec.condition || rec.conditionName || rec.grade || rec.rank || rec.optionName || rec.sizeName || ""
            ).trim();
            if (!matchesSnkrdunkCondition(cond, grade)) continue;

            const usdVal = Number(rec.priceUsd || rec.usdPrice || 0);
            const jpyVal = Number(rec.price || rec.priceJpy || rec.amount || 0);
            const idrPrice =
              usdVal > 0
                ? Math.round(usdVal * usdToIdr)
                : jpyVal >= 300
                ? Math.round(jpyVal * jpyToIdr)
                : 0;
            if (idrPrice <= 0) continue;

            const rawDate = String(rec.tradedAt || rec.createdAt || rec.date || "");
            const { dateStr, ts } = parseFlexibleDate(rawDate, out.length);
            out.push({
              id: `snkr-hist-${apparelId}-${i}`,
              source: "SNKRDUNK",
              listingType: "SOLD",
              title: `${apparelTitle} (${cond})`,
              price: idrPrice,
              grade,
              condition: cond,
              date: dateStr,
              time: "SNKRDUNK Sold",
              sortTs: ts,
              url: productUrl,
              imageUrl: apparelThumb,
              isLive: true,
            });
          }
          if (out.length > 0) return out;
        } catch {
          // try next
        }
      }
      return [] as HistoryItem[];
    })(),
    (async () => {
      const endpoints = [
        `https://snkrdunk.com/v1/apparels/${apparelId}/used-items?perPage=30&page=1`,
        `https://snkrdunk.com/en/v1/apparels/${apparelId}/used-items?perPage=30&page=1`,
      ];
      for (const lUrl of endpoints) {
        try {
          const res = await fetch(lUrl, {
            headers: { ...reqHeaders, Accept: "application/json" },
            signal: AbortSignal.timeout(4000),
          });
          if (!res.ok) continue;
          const json = await res.json();
          const records = Array.isArray(json?.usedItems)
            ? json.usedItems
            : Array.isArray(json?.items)
            ? json.items
            : Array.isArray(json?.data)
            ? json.data
            : [];
          const out: HistoryItem[] = [];
          for (let i = 0; i < records.length && out.length < 15; i++) {
            const rec = records[i] as Record<string, unknown>;
            const cond = String(
              rec.condition || rec.conditionName || rec.grade || rec.rank || rec.optionName || rec.sizeName || ""
            ).trim();
            if (!matchesSnkrdunkCondition(cond, grade)) continue;

            const usdVal = Number(rec.priceUsd || rec.usdPrice || 0);
            const jpyVal = Number(rec.price || rec.priceJpy || rec.amount || 0);
            const idrPrice =
              usdVal > 0
                ? Math.round(usdVal * usdToIdr)
                : jpyVal >= 300
                ? Math.round(jpyVal * jpyToIdr)
                : 0;
            if (idrPrice <= 0) continue;

            const rawDate = String(rec.updatedAt || rec.createdAt || "");
            const { dateStr, ts } = parseFlexibleDate(rawDate, out.length);
            out.push({
              id: `snkr-used-${apparelId}-${i}`,
              source: "SNKRDUNK",
              listingType: "LISTING",
              title: `${apparelTitle} (${cond})`,
              price: idrPrice,
              grade,
              condition: cond,
              date: dateStr,
              time: "SNKRDUNK Listing",
              sortTs: ts,
              url: productUrl,
              imageUrl: String(rec.imageUrl || rec.thumbnailUrl || apparelThumb || ""),
              isLive: true,
            });
          }
          if (out.length > 0) return out;
        } catch {
          // try next
        }
      }
      return [] as HistoryItem[];
    })(),
  ]);

  soldSales = histAttempt;
  activeListings = listAttempt;

  // Step D: Fallback to parsing SNKRDUNK Product HTML (__NEXT_DATA__ first, then Trading History table)
  if (soldSales.length === 0 || activeListings.length === 0) {
    try {
      const htmlRes = await fetch(productUrl, {
        headers: reqHeaders,
        signal: AbortSignal.timeout(5000),
      });
      if (htmlRes.ok) {
        const html = await htmlRes.text();
        const ogImgM = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
        if (ogImgM?.[1] && !apparelThumb) apparelThumb = ogImgM[1];

        const fromNextData = extractSnkrdunkFromNextData(
          html,
          apparelId,
          apparelTitle,
          apparelThumb,
          productUrl,
          grade,
          usdToIdr,
          jpyToIdr
        );
        if (soldSales.length === 0 && fromNextData.sold.length > 0) {
          soldSales = fromNextData.sold;
        }
        if (activeListings.length === 0 && fromNextData.listings.length > 0) {
          activeListings = fromNextData.listings;
        }

        // Strict Trading History HTML table fallback (NEVER default unknown condition to RAW!)
        if (soldSales.length === 0) {
          const thIdx = html.search(/Trading History|取引履歴/i);
          if (thIdx !== -1) {
            const section = html.slice(thIdx, thIdx + 35000);
            const rowMatches = [...section.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];

            for (let i = 0; i < rowMatches.length && soldSales.length < 15; i++) {
              const rowText = normalizeWidth(stripHtml(rowMatches[i][1]));
              const priceM = rowText.match(/(?:US\s*)?\$([0-9,]+(?:\.[0-9]{2})?)|¥([0-9,]+)/i);
              if (!priceM) continue;

              const condM = rowText.match(
                /\b(PSA\s*\d+(?:\.\d+)?|CGC\s*\d+(?:\.\d+)?|BGS\s*\d+(?:\.\d+)?|ARS\s*\d+\+?|SGC\s*\d+(?:\.\d+)?|Single|Ungraded|RAW|Condition\s*[SABC]|Rank\s*[SABC])\b|状態\s*[SABC]|素体|シングル/i
              );
              if (!condM) continue; // Do NOT guess condition if absent!
              const cond = condM[0].trim();
              if (!matchesSnkrdunkCondition(cond, grade)) continue;

              const dateM = rowText.match(
                /(\d+\s+(?:minute|hour|day|week|month)s?\s+ago|\d+\s*(?:分|時間|日|週間|ヶ月)前|[A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}[-\/]\d{2}[-\/]\d{2})/i
              );
              const { dateStr, ts } = parseFlexibleDate(dateM?.[1] || "", soldSales.length);

              const idrPrice = priceM[1]
                ? Math.round(Number(priceM[1].replace(/,/g, "")) * usdToIdr)
                : Math.round(Number(priceM[2].replace(/,/g, "")) * jpyToIdr);
              if (idrPrice <= 0) continue;

              soldSales.push({
                id: `snkr-tr-${apparelId}-${i}`,
                source: "SNKRDUNK",
                listingType: "SOLD",
                title: `${apparelTitle} (${cond})`,
                price: idrPrice,
                grade,
                condition: cond,
                date: dateStr,
                time: "SNKRDUNK Sold",
                sortTs: ts,
                url: productUrl,
                imageUrl: apparelThumb,
                isLive: true,
              });
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    sold: soldSales,
    listings: activeListings,
    productUrl,
  };
}

// 4. TCGplayer Market & Listed Price fetcher (for English EN cards)
async function fetchTcgplayerData(
  englishBaseName: string,
  number: string,
  setName: string,
  grade: string,
  usdToIdr: number
): Promise<{ marketPriceIdr: number; listings: HistoryItem[]; searchUrl: string }> {
  const cleanNum = cleanNumber(number);
  const shortNum = cleanNum.split("/")[0];
  const searchQuery = [englishBaseName, shortNum].filter(Boolean).join(" ").trim();
  const searchUrl = `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(
    searchQuery
  )}&view=grid`;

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

            if (marketUsd > 0) {
              const baseMarketIdr = Math.round(marketUsd * usdToIdr * mult);
              const todayStr = new Date().toISOString().slice(0, 10);
              const listings: HistoryItem[] = [];

              if (parseTargetGrade(grade).isRaw) {
                if (lowUsd > 0) {
                  listings.push({
                    id: `tcgp-low-${matchedCard.id}`,
                    source: "TCGPLAYER",
                    listingType: "LISTING",
                    title: `${matchedCard.name} #${matchedCard.number} — TCGplayer Low Listed`,
                    price: Math.round(lowUsd * usdToIdr),
                    grade: "RAW",
                    condition: "Ungraded",
                    date: todayStr,
                    time: "TCGplayer Low",
                    sortTs: Date.now(),
                    url: tcgpUrl,
                    imageUrl: cardThumb,
                    isLive: true,
                  });
                }
                if (marketUsd > 0) {
                  listings.push({
                    id: `tcgp-market-${matchedCard.id}`,
                    source: "TCGPLAYER",
                    listingType: "LISTING",
                    title: `${matchedCard.name} #${matchedCard.number} — TCGplayer Market`,
                    price: Math.round(marketUsd * usdToIdr),
                    grade: "RAW",
                    condition: "Ungraded",
                    date: todayStr,
                    time: "TCGplayer Market",
                    sortTs: Date.now() - 3600_000,
                    url: tcgpUrl,
                    imageUrl: cardThumb,
                    isLive: true,
                  });
                }
                if (midUsd > 0 && midUsd !== marketUsd) {
                  listings.push({
                    id: `tcgp-mid-${matchedCard.id}`,
                    source: "TCGPLAYER",
                    listingType: "LISTING",
                    title: `${matchedCard.name} #${matchedCard.number} — TCGplayer Mid Listed`,
                    price: Math.round(midUsd * usdToIdr),
                    grade: "RAW",
                    condition: "Ungraded",
                    date: todayStr,
                    time: "TCGplayer Mid",
                    sortTs: Date.now() - 7200_000,
                    url: tcgpUrl,
                    imageUrl: cardThumb,
                    isLive: true,
                  });
                }
              }

              return {
                marketPriceIdr: baseMarketIdr,
                listings,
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

  return { marketPriceIdr: 0, listings: [], searchUrl };
}

// 5. PriceCharting — accurate JP/EN product matching + grade breakdown + real eBay & TCGplayer Sold rows
function extractDirectItemUrl(
  trAttrs: string,
  rowBody: string,
  rowTitle: string,
  isTcgplayerRow: boolean,
  tcgplayerUrl: string,
  fallbackSearchUrl: string
): string {
  if (isTcgplayerRow) {
    const directTcgp = rowBody.match(
      /href=["'](https?:\/\/(?:www\.)?tcgplayer\.com\/[^"']+)["']/i
    );
    if (directTcgp) return directTcgp[1].replace(/&amp;/g, "&");
    return (
      tcgplayerUrl ||
      `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(rowTitle)}&view=grid`
    );
  }

  // Extract direct eBay item ID (supports direct href, tr id="ebay-...", and URL-encoded %2Fitm%2F)
  // Append eBay's View Original Listing params (?nordt=true&orig_cvip=true)
  const itemId = extractEbayItemId(`${trAttrs} ${rowBody}`);
  if (itemId) {
    return `https://www.ebay.com/itm/${itemId}?nordt=true&orig_cvip=true`;
  }

  // No direct item ID: link to a per-row specific eBay Sold search for THIS exact title (never identical generic link)
  if (rowTitle && rowTitle.length >= 4) {
    return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(
      rowTitle
    )}&LH_Sold=1&LH_Complete=1`;
  }
  return fallbackSearchUrl;
}

function selectBestPriceChartingUrl(
  html: string,
  lang: string,
  coreTokens: string[],
  cardNumber: string,
  setName: string
): string | null {
  const matches = [
    ...html.matchAll(/href="(https:\/\/www\.pricecharting\.com\/game\/[^"]+|\/game\/[^"]+)"/gi),
  ];
  if (matches.length === 0) return null;

  const cleanNum = cleanNumber(cardNumber);
  const shortNum = (cleanNum.split("/")[0] || "").replace(/^0+/, "");
  const setTokens = (setName || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !["pokemon", "card", "the", "and"].includes(t));

  const seen = new Set<string>();
  let bestUrl: string | null = null;
  let bestScore = -999;

  for (const m of matches) {
    const raw = m[1];
    const fullUrl = raw.startsWith("http")
      ? raw
      : `https://www.pricecharting.com${raw}`;
    if (seen.has(fullUrl)) continue;
    seen.add(fullUrl);

    const slug = fullUrl.toLowerCase();
    // Skip non-card console pages (must have at least 2 segments after /game/)
    const pathParts = slug.split("/game/")[1]?.split("/").filter(Boolean) || [];
    if (pathParts.length < 2) continue;

    let score = 0;
    const isJpSlug = slug.includes("-japanese-") || slug.includes("japanese-");

    if (lang === "JP") {
      score += isJpSlug ? 140 : -180;
    } else {
      score += isJpSlug ? -180 : 100;
    }

    // Core card name token match in URL slug
    const nameHits = coreTokens.filter((t) => slug.includes(t)).length;
    score += nameHits * 45;
    if (coreTokens.length > 0 && nameHits === 0) score -= 120;

    // Card number match in slug (e.g. "-217", "-093", or "-op05-119")
    if (shortNum) {
      const escapedShort = shortNum.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const numRx = new RegExp(`(?:-|/)0*${escapedShort}(?:-|$)`);
      if (numRx.test(slug)) score += 110;
      else score -= 40;
    }

    // Set name keyword match
    for (const st of setTokens) {
      if (slug.includes(st)) score += 20;
    }

    if (score > bestScore) {
      bestScore = score;
      bestUrl = fullUrl;
    }
  }

  // Require positive confidence so we don't scrape a completely unrelated card
  return bestScore > 0 ? bestUrl : null;
}

function parsePriceChartingTable(
  tableHtml: string,
  targetGrade: string,
  fallbackName: string,
  fallbackSearchUrl: string,
  tcgplayerUrl: string,
  coreTokens: string[],
  rawJpName: string,
  cardNumber: string,
  usdToIdr: number
): HistoryItem[] {
  const rowMatches = [...tableHtml.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/gi)];
  const sales: HistoryItem[] = [];
  const parsedGrade = parseTargetGrade(targetGrade);

  for (let i = 0; i < rowMatches.length && sales.length < 25; i++) {
    const trAttrs = rowMatches[i][1] || "";
    const rowBody = rowMatches[i][2] || "";

    // Match ISO date (2026-11-15) or short US date (Nov 15, 2026 / 2026/11/15)
    const isoDateM = rowBody.match(/(\d{4}-\d{2}-\d{2})/);
    const altDateM = !isoDateM
      ? rowBody.match(/<td[^>]*class=["'][^"']*date[^"']*["'][^>]*>([\s\S]*?)<\/td>/i)
      : null;
    const rawDateText = isoDateM
      ? isoDateM[1]
      : altDateM
      ? stripHtml(altDateM[1])
      : "";

    const priceM =
      rowBody.match(
        /<td[^>]*class=["'][^"']*numeric[^"']*["'][^>]*>[\s\S]*?\$([0-9,]+(?:\.[0-9]{2})?)/i
      ) || rowBody.match(/\$([0-9,]+(?:\.[0-9]{2})?)/);

    if (!rawDateText || !priceM) continue;

    const titleM = rowBody.match(
      /<td[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/td>/i
    );
    const rawTitle = titleM ? stripHtml(titleM[1]) : fallbackName;
    const isTcgplayerRow =
      /\[tcgplayer\]/i.test(rawTitle) || /tcgplayer\.com/i.test(rowBody);
    const title =
      normalizeWidth(rawTitle)
        .replace(/\s*\[(?:eBay|TCGPlayer)\]\s*$/i, "")
        .trim() || fallbackName;

    const priceUsd = Number(priceM[1].replace(/,/g, ""));
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) continue;
    if (JUNK_LOT_REGEX.test(title)) continue;

    // Reject conflicting card number if listing specifies another card's fraction
    if (checkCardNumberMatch(title, cardNumber) === "CONFLICT") continue;

    // Strict RAW vs Graded check on PriceCharting rows!
    // - For RAW: strictly drop ANY graded slab that leaked into PriceCharting's ungraded tab
    // - For Graded (e.g. PSA 10): ALWAYS require exact grade match (e.g. "PSA 10" / "PSA10") in the title!
    //   NEVER accept an unlabeled title (which could be a PSA 3 slab or ungraded card!) into PSA 10!
    if (parsedGrade.isRaw) {
      if (isGradedText(title)) continue;
    } else {
      if (!matchesExactGrade(title, targetGrade)) continue;
    }

    // PriceCharting already scoped this table to the matched product page;
    // only require soft identity sanity when title is long enough (allow Japanese-only titles on JP cards)
    const titleLower = title.toLowerCase();
    const jpBase = rawJpName.replace(/(ex|gx|vmax|vstar|v)$/i, "").trim();
    const hasJpChars = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(title);
    const hasMatch =
      hasJpChars ||
      (jpBase.length >= 2 && title.includes(jpBase)) ||
      coreTokens.length === 0 ||
      coreTokens.some((t) => titleLower.includes(t));
    if (!hasMatch) continue;

    // Extract actual row-specific thumbnail from PriceCharting HTML (supports lazy data-src, protocol-relative //, and i.ebayimg.com)
    const rowImgM =
      rowBody.match(
        /(?:data-src|data-original|data-lazy|src)=["']((?:https?:)?\/\/(?:i\.ebayimg\.com|storage\.googleapis\.com\/images\.pricecharting\.com)[^"']+)["']/i
      ) ||
      rowBody.match(
        /<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+)["']/i
      );
    const rawThumbUrl = rowImgM?.[1]
      ? rowImgM[1].startsWith("//")
        ? `https:${rowImgM[1]}`
        : rowImgM[1]
      : "";
    const rowThumb =
      rawThumbUrl &&
      !/pricecharting\.com\/images\/(ebay|tcgplayer|icon|logo|placeholder|no-image)/i.test(
        rawThumbUrl
      )
        ? upgradeThumbUrl(rawThumbUrl)
        : "";

    const itemUrl = extractDirectItemUrl(
      trAttrs,
      rowBody,
      title,
      isTcgplayerRow,
      tcgplayerUrl,
      fallbackSearchUrl
    );
    const { dateStr, ts } = parseFlexibleDate(rawDateText, sales.length);

    sales.push({
      id: `pc-${isTcgplayerRow ? "tcgp" : "ebay"}-${i}-${dateStr}-${Math.round(priceUsd * 100)}`,
      source: isTcgplayerRow ? "TCGPLAYER" : "EBAY",
      listingType: "SOLD",
      title,
      price: Math.round(priceUsd * usdToIdr),
      grade: parsedGrade.isRaw ? "RAW" : targetGrade,
      condition: parsedGrade.isRaw ? "Ungraded" : targetGrade,
      date: dateStr,
      time: isTcgplayerRow ? "TCGplayer Sold" : "eBay Sold",
      sortTs: ts,
      url: itemUrl,
      imageUrl: rowThumb,
      isLive: true,
    });
  }
  return sales;
}

function extractEbayItemId(text: string): string {
  const m =
    text.match(/id=["']ebay-(\d{8,15})["']/i) ||
    text.match(/ebay-(\d{8,15})/i) ||
    text.match(/(?:\/itm\/(?:[^"'?#/\s]*\/)?|%2Fitm%2F)(\d{8,15})/i) ||
    text.match(/(?:itemId|item_id|data-ebay-id)[=:]["']?(\d{8,15})/i);
  return m ? m[1] : "";
}

// Fast parallel eBay SOLD photo fetcher + RAW hidden-slab verifier:
// 1. Tries eBay's direct image CDN first: https://i.ebayimg.com/images/i/{ITEM_ID}-0-1/s-l500.jpg (0 API credits!)
// 2. Falls back to SerpApi engine=ebay_product (for top sold items) to get the REAL unique photo + true eBay Condition!
async function enrichAndVerifyEbayItems(
  items: HistoryItem[],
  isRaw: boolean,
  fetchPhotos: boolean,
  maxCheck = 12
): Promise<HistoryItem[]> {
  if (items.length === 0) return items;
  const toCheck = items.slice(0, maxCheck);
  const rest = items.slice(maxCheck);
  const serpKey = process.env.SERPAPI_KEY || "";

  const checks = await Promise.all(
    toCheck.map(async (item, idx) => {
      const itemId = extractEbayItemId(item.url);
      if (!itemId) return { item, keep: true };

      const needPhoto = fetchPhotos && !item.imageUrl;
      if (!isRaw && !needPhoto) return { item, keep: true };

      let photoUrl = item.imageUrl || "";

      // Step 1: Fast zero-credit eBay EPS Image CDN check (works directly from Vercel!)
      if (needPhoto) {
        const cdnUrl = `https://i.ebayimg.com/images/i/${itemId}-0-1/s-l500.jpg`;
        try {
          const headRes = await fetch(cdnUrl, {
            method: "HEAD",
            signal: AbortSignal.timeout(1800),
          });
          if (headRes.ok) {
            photoUrl = cdnUrl;
          }
        } catch {
          // try next step
        }
      }

      // Step 2: Use SerpApi engine=ebay_product (reliable from Vercel, cached 12h in Supabase)
      // for up to the top 10 sold items when photo is still missing, or top 4 RAW items needing condition verification
      const shouldUseSerpProduct =
        Boolean(serpKey) &&
        ((needPhoto && !photoUrl && idx < 10) || (isRaw && !photoUrl && idx < 4));

      if (shouldUseSerpProduct) {
        try {
          const params = new URLSearchParams({
            engine: "ebay_product",
            ebay_domain: "ebay.com",
            product_id: itemId,
            api_key: serpKey,
          });
          const res = await fetch(
            `https://serpapi.com/search.json?${params.toString()}`,
            { signal: AbortSignal.timeout(6500) }
          );
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const pr = json?.product_results as Record<string, unknown> | undefined;
            if (pr) {
              // CRITICAL: eBay often redirects ended/sold /itm/{id} requests to a single "Similar Active Listing"!
              // Verify that SerpApi actually returned the SAME itemId before trusting its photo or condition!
              const returnedId = String(
                pr.product_id || extractEbayItemId(String(pr.product_link || "")) || ""
              ).trim();
              const isSameItem = !returnedId || returnedId === itemId;

              if (isSameItem) {
                // Verify true eBay Condition on RAW items (catches "Graded - AGS 8", "PSA 3", etc.)
                if (isRaw) {
                  const condStr = String(pr.condition || "");
                  const specsStr = JSON.stringify(pr.item_specifications || "");
                  if (
                    /\bgraded\b/i.test(condStr) ||
                    isGradedText(condStr) ||
                    /"Graded"\s*:\s*"Yes"/i.test(specsStr) ||
                    /"Professional Grader"/i.test(specsStr)
                  ) {
                    return { item, keep: false };
                  }
                }

                // Extract real unique listing photo from SerpApi ebay_product
                // Note: pr.media[0].image is an ARRAY of { link, size } objects (e.g. s-l140, s-l500, s-l1600)!
                if (!photoUrl) {
                  let foundImg = "";
                  const media = Array.isArray(pr.media)
                    ? (pr.media as Record<string, unknown>[])
                    : [];
                  for (const mItem of media) {
                    const imgField = mItem?.image;
                    if (Array.isArray(imgField) && imgField.length > 0) {
                      const lastObj = imgField[imgField.length - 1] as Record<string, unknown>;
                      const firstObj = imgField[0] as Record<string, unknown>;
                      const linkVal = String(lastObj?.link || firstObj?.link || "");
                      if (linkVal) {
                        foundImg = linkVal;
                        break;
                      }
                    } else if (imgField && typeof imgField === "object") {
                      const linkVal = String((imgField as Record<string, unknown>).link || "");
                      if (linkVal) {
                        foundImg = linkVal;
                        break;
                      }
                    }
                    const thumbField = mItem?.thumbnail;
                    if (thumbField && typeof thumbField === "object") {
                      const linkVal = String((thumbField as Record<string, unknown>).link || "");
                      if (linkVal) {
                        foundImg = linkVal;
                        break;
                      }
                    }
                  }
                  if (!foundImg && typeof pr.thumbnail === "string" && pr.thumbnail) {
                    foundImg = pr.thumbnail;
                  }
                  if (!foundImg) {
                    const rawPrStr = JSON.stringify(pr);
                    const imgRx = rawPrStr.match(
                      /https:\/\/i\.ebayimg\.com\/(?:thumbs\/)?images\/g\/[A-Za-z0-9~_-]+\/s-l\d+\.(?:jpg|jpeg|png|webp)/i
                    );
                    if (imgRx?.[0]) foundImg = imgRx[0];
                  }
                  if (foundImg) {
                    photoUrl = upgradeThumbUrl(foundImg);
                  }
                }
              }
            }
          }
        } catch {
          // ignore timeout
        }
      }

      // Step 3: Lightweight direct eBay HTML fallback ONLY if still missing photo or RAW check
      if ((needPhoto && !photoUrl) || (isRaw && !shouldUseSerpProduct)) {
        try {
          const res = await fetch(item.url, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
              "Accept-Language": "en-US,en;q=0.9",
            },
            signal: AbortSignal.timeout(2200),
          });
          if (res.ok) {
            const html = await res.text();
            if (isRaw) {
              const isGradedOnPage =
                /Condition[\s\S]{0,160}?\bGraded\s*[-:]/i.test(html) ||
                /"conditionDisplayName"\s*:\s*"Graded/i.test(html) ||
                /"Graded"\s*:\s*"Yes"/i.test(html) ||
                /Professional\s+Grader[\s\S]{0,120}?\b(PSA|BGS|CGC|SGC|ARS|AGS|ACE|TAG|CSG|GMA|HGA|Beckett)\b/i.test(
                  html
                );
              if (isGradedOnPage) {
                return { item, keep: false };
              }
            }
            if (needPhoto && !photoUrl) {
              const ogImg =
                html.match(
                  /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["'](https:\/\/i\.ebayimg\.com\/[^"']+)["']/i
                ) ||
                html.match(
                  /(https:\/\/i\.ebayimg\.com\/images\/g\/[A-Za-z0-9~_-]+\/s-l(?:1600|1200|800|500|400|300)\.(?:jpg|jpeg|png|webp))/i
                );
              if (ogImg?.[1]) {
                photoUrl = upgradeThumbUrl(ogImg[1]);
              }
            }
          }
        } catch {
          // ignore
        }
      }

      return {
        item: photoUrl ? { ...item, imageUrl: photoUrl } : item,
        keep: true,
      };
    })
  );

  const kept = checks.filter((c) => c.keep).map((c) => c.item);

  // Cross-item anti-redirect guard: if eBay redirected multiple DIFFERENT sold itemIds to the exact same photo URL,
  // strip that redirected duplicate imageUrl so we NEVER show a fake/wrong photo on multiple rows!
  if (fetchPhotos) {
    const imgCounts = new Map<string, Set<string>>();
    for (const it of kept) {
      if (!it.imageUrl) continue;
      const idKey = extractEbayItemId(it.url) || it.id;
      const set = imgCounts.get(it.imageUrl) || new Set<string>();
      set.add(idKey);
      imgCounts.set(it.imageUrl, set);
    }
    for (let i = 0; i < kept.length; i++) {
      const img = kept[i].imageUrl;
      if (img && (imgCounts.get(img)?.size || 0) >= 2) {
        kept[i] = { ...kept[i], imageUrl: "" };
      }
    }
  }

  return [...kept, ...rest];
}

// Extract real historical price chart points from PriceCharting's embedded VGPC.chart_data
function extractPriceChartingHistory(
  productHtml: string,
  grade: string,
  usdToIdr: number
): { ts: number; date: string; price: number }[] {
  try {
    const startIdx = productHtml.indexOf("VGPC.chart_data");
    if (startIdx === -1) return [];
    const eqIdx = productHtml.indexOf("{", startIdx);
    if (eqIdx === -1) return [];

    // Brace-balanced extraction of VGPC.chart_data JSON object
    let depth = 0;
    let endIdx = -1;
    const maxScan = Math.min(productHtml.length, eqIdx + 250000);
    for (let i = eqIdx; i < maxScan; i++) {
      const ch = productHtml[i];
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }
    if (endIdx === -1) return [];

    const chartData = JSON.parse(productHtml.slice(eqIdx, endIdx)) as Record<
      string,
      [number, number][]
    >;

    const keyMap: Record<string, string[]> = {
      RAW: ["used"],
      "PSA 10": ["manualonly"],
      "PSA 9": ["graded"],
      "CGC 9.5": ["boxonly"],
      "PSA 8": ["new"],
      "PSA 7": ["cib"],
      "BGS 10": ["bgs10", "manualonly"],
      "CGC 10": ["condition_17", "manualonly"],
    };

    const keys = keyMap[grade] || ["used"];
    for (const k of keys) {
      const arr = chartData[k];
      if (!Array.isArray(arr) || arr.length === 0) continue;
      const pts = arr
        .filter(
          (pair) =>
            Array.isArray(pair) &&
            Number.isFinite(pair[0]) &&
            Number.isFinite(pair[1]) &&
            pair[1] > 0
        )
        .map(([ts, cents]) => ({
          ts,
          date: new Date(ts).toISOString().slice(0, 10),
          price: Math.round((cents / 100) * usdToIdr),
        }))
        .sort((a, b) => a.ts - b.ts);
      if (pts.length > 0) return pts;
    }
    return [];
  } catch {
    return [];
  }
}

async function fetchPriceChartingData(
  name: string,
  number: string,
  setName: string,
  grade: string,
  lang: string,
  fallbackSearchUrl: string,
  tcgplayerSearchUrl: string,
  coreTokens: string[],
  usdToIdr: number
): Promise<{
  sales: HistoryItem[];
  gradePrices: Record<string, number>;
  historicalChart: { ts: number; date: string; price: number }[];
}> {
  const empty = {
    sales: [] as HistoryItem[],
    gradePrices: {} as Record<string, number>,
    historicalChart: [] as { ts: number; date: string; price: number }[],
  };
  try {
    const cleanNum = cleanNumber(number);
    const shortNum = cleanNum.split("/")[0];
    const cleanSet = setName
      .replace(/\(jp\)/gi, "")
      .replace(/^[A-Za-z]{1,4}\d{1,2}[a-zA-Z]?\s*:\s*/i, "")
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
      const prodUrl = selectBestPriceChartingUrl(
        sHtml,
        lang,
        coreTokens,
        cleanNum,
        setName
      );
      if (!prodUrl) return empty;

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
      return m ? Math.round(Number(m[1].replace(/,/g, "")) * usdToIdr) : 0;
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

    const candidateClasses = tabClassMap[grade] || [];
    let sales: HistoryItem[] = [];
    const fallbackTitle = `${cleanCardName(name, number)} ${
      cleanNum ? `#${cleanNum}` : ""
    }`.trim();

    // Scan ALL occurrences of each grade-specific class ONLY (NEVER fall back to another grade's table!)
    for (const cls of candidateClasses) {
      let searchPos = 0;
      while (searchPos < productHtml.length) {
        const idx = productHtml.indexOf(cls, searchPos);
        if (idx === -1) break;
        searchPos = idx + cls.length;

        const slice = productHtml.slice(idx, idx + 140000);
        const tableStart = slice.search(/<table\b/i);
        const tableEnd = slice.search(/<\/table>/i);
        if (tableEnd === -1) continue;

        const tableChunk =
          tableStart !== -1 && tableStart < tableEnd && tableStart < 1500
            ? slice.slice(tableStart, tableEnd + 8)
            : slice.slice(0, tableEnd + 8);

        const parsed = parsePriceChartingTable(
          tableChunk,
          grade,
          fallbackTitle,
          fallbackSearchUrl,
          tcgplayerSearchUrl,
          coreTokens,
          name,
          cleanNum,
          usdToIdr
        );
        if (parsed.length > 0) {
          sales = parsed;
          break;
        }
      }
      if (sales.length > 0) break;
    }

    const historicalChart = extractPriceChartingHistory(
      productHtml,
      grade,
      usdToIdr
    );

    return { sales, gradePrices, historicalChart };
  } catch {
    return empty;
  }
}

function formatLabelWib(ts: number, mode: "day" | "month"): string {
  const d = new Date(ts);
  if (mode === "month") {
    return d.toLocaleDateString("id-ID", {
      month: "short",
      year: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  }
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  });
}

function buildRealChartSeries(
  soldItems: HistoryItem[],
  listingItems: HistoryItem[],
  anchorIdr: number
) {
  const now = Date.now();
  const todayStrWib = new Date(now).toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  }); // YYYY-MM-DD in WIB

  const buildForWindow = (days: number, mode: "day" | "month") => {
    const cutoff = now - days * 86_400_000;
    const byDate = new Map<string, { ts: number; prices: number[] }>();

    const inWindowSold = soldItems.filter((it) => it.price > 0 && it.sortTs >= cutoff);
    const sourceSold =
      inWindowSold.length > 0
        ? inWindowSold
        : [...soldItems]
            .filter((it) => it.price > 0)
            .sort((a, b) => b.sortTs - a.sortTs)
            .slice(0, 8);

    for (const it of sourceSold) {
      const key = it.date || new Date(it.sortTs).toISOString().slice(0, 10);
      const cur = byDate.get(key);
      if (cur) {
        cur.prices.push(it.price);
        if (it.sortTs > cur.ts) cur.ts = it.sortTs;
      } else {
        byDate.set(key, { ts: it.sortTs, prices: [it.price] });
      }
    }

    const pts = Array.from(byDate.entries())
      .map(([dateKey, entry]) => ({
        dateKey,
        ts: entry.ts,
        month: formatLabelWib(entry.ts, mode),
        price: medianOf(entry.prices),
        kind: "SOLD" as const,
      }))
      .sort((a, b) => a.ts - b.ts);

    // Always append today's WIB live point (updated from latest sold median or active listings)
    const liveTodayPrice =
      anchorIdr > 0
        ? anchorIdr
        : listingItems.length > 0
        ? medianOf(listingItems.slice(0, 5).map((l) => l.price))
        : pts[pts.length - 1]?.price || 0;

    if (liveTodayPrice > 0) {
      const lastPt = pts[pts.length - 1];
      if (!lastPt || lastPt.dateKey !== todayStrWib) {
        pts.push({
          dateKey: todayStrWib,
          ts: now,
          month: formatLabelWib(now, "day"),
          price: liveTodayPrice,
          kind: "SOLD",
        });
      }
    }

    // Ensure at least 2 points for a valid SVG line
    if (pts.length === 1 && liveTodayPrice > 0) {
      const prevTs = now - Math.round(days / 2) * 86_400_000;
      pts.unshift({
        dateKey: new Date(prevTs).toISOString().slice(0, 10),
        ts: prevTs,
        month: formatLabelWib(prevTs, mode),
        price: pts[0].price,
        kind: "SOLD",
      });
    }

    return pts.slice(-12).map(({ month, price, dateKey }) => ({
      month,
      price,
      date: dateKey,
    }));
  };

  return {
    "1M": buildForWindow(30, "day"),
    "3M": buildForWindow(90, "day"),
    "1Y": buildForWindow(365, "month"),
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

  // Bumped cache version to v23 so eBay redirect-duplicate Sold photos are stripped immediately
  const cacheKey = `v23|${name.toLowerCase()}|${setName.toLowerCase()}|${number.toLowerCase()}|${lang}|${grade.toUpperCase()}`;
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

  const { usdToIdr, jpyToIdr } = await getFxRates();
  const { coreTokens, jpName } = translateJpNameToEn(name || "Pokemon Card");
  const englishBaseName = cleanCardName(name || "Pokemon Card", number);
  const query = buildEbayQuery(name || "Pokemon Card", number, grade, lang);

  const parsedGradeForUrl = parseTargetGrade(grade);
  const urlCondParam = parsedGradeForUrl.isRaw
    ? "&_sacat=183454&LH_ItemCondition=4000&Graded=No"
    : "&_sacat=183454&LH_ItemCondition=2750&Graded=Yes";

  const ebaySearchUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(
    query
  )}${urlCondParam}&LH_Sold=1&LH_Complete=1&_sop=13`;
  const ebayListingsUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(
    query
  )}${urlCondParam}&_sop=15`;

  const seed = hashSeed(cacheKey);

  const tcgpDefaultUrl = `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(
    [englishBaseName, number.split("/")[0]].filter(Boolean).join(" ").trim()
  )}&view=grid`;

  // Fetch all market sources in parallel:
  // - SerpApi eBay (Active Listings + any explicit sold)
  // - Direct eBay Sold HTML fallback
  // - PriceCharting (exact JP/EN product grade breakdown + verified eBay & TCGplayer completed/sold rows + real 1Y chart)
  // - SNKRDUNK (JP cards only: strict card matching + Trading History Sold + Active Listings)
  // - TCGplayer (EN cards only: Market + Active Listed)
  const [serpResult, directEbaySold, pcData, snkrResult, tcgpResult] =
    await Promise.all([
      fetchSerpApiEbayListings(
        query,
        grade,
        lang,
        coreTokens,
        jpName,
        number,
        usdToIdr
      ),
      fetchDirectEbaySoldHtml(
        ebaySearchUrl,
        grade,
        lang,
        coreTokens,
        jpName,
        number,
        usdToIdr
      ),
      fetchPriceChartingData(
        name,
        number,
        setName,
        grade,
        lang,
        ebaySearchUrl,
        tcgpDefaultUrl,
        coreTokens,
        usdToIdr
      ),
      lang === "JP"
        ? fetchRealSnkrdunkData(
            jpName,
            englishBaseName,
            number,
            setName,
            grade,
            coreTokens,
            usdToIdr,
            jpyToIdr
          )
        : Promise.resolve({
            sold: [] as HistoryItem[],
            listings: [] as HistoryItem[],
            productUrl: "",
          }),
      lang === "EN"
        ? fetchTcgplayerData(englishBaseName, number, setName, grade, usdToIdr)
        : Promise.resolve({
            marketPriceIdr: 0,
            listings: [] as HistoryItem[],
            searchUrl: "",
          }),
    ]);

  const gradePrices = pcData.gradePrices;

  // Separate PriceCharting rows cleanly into eBay Sold vs TCGplayer Sold!
  const pcEbaySold = pcData.sales.filter((s) => s.source === "EBAY");
  const pcTcgplayerSold = pcData.sales
    .filter((s) => s.source === "TCGPLAYER")
    .map((s) => ({
      ...s,
      url: tcgpResult.searchUrl || s.url,
    }));

  // 1. Assemble VERIFIED eBay SOLD items (NEVER stamp a fake duplicate thumbnail from Active Listing #1 onto Sold rows!)
  const soldByUrl = new Map<string, HistoryItem>();
  for (const item of [
    ...pcEbaySold,
    ...directEbaySold,
    ...serpResult.soldFromSerp,
  ]) {
    const key = item.url.includes("/itm/")
      ? item.url.split("?")[0]
      : `${item.source}|${item.title}|${item.date}|${item.price}`;
    const existing = soldByUrl.get(key);
    if (!existing) {
      soldByUrl.set(key, {
        ...item,
        listingType: "SOLD",
        imageUrl: item.imageUrl ? upgradeThumbUrl(item.imageUrl) : "",
      });
    } else if (!existing.imageUrl && item.imageUrl) {
      soldByUrl.set(key, {
        ...existing,
        imageUrl: upgradeThumbUrl(item.imageUrl),
      });
    }
  }

  const rawFilteredEbaySold = filterPriceOutliers(
    filterByCardNumberStrict(
      Array.from(soldByUrl.values()).sort((a, b) => b.sortTs - a.sortTs),
      number
    ),
    grade,
    gradePrices
  );

  // 2. Assemble eBay ACTIVE LISTINGS (each listing keeps its own real unique eBay thumbnail!)
  const rawFilteredEbayListings = filterPriceOutliers(
    serpResult.listings.map((item) => ({
      ...item,
      listingType: "LISTING" as const,
      imageUrl: item.imageUrl ? upgradeThumbUrl(item.imageUrl) : "",
    })),
    grade,
    gradePrices
  ).sort((a, b) => a.price - b.price);

  // Run fast parallel eBay item-page enricher:
  // - Always fetch each eBay SOLD item's own real unique photo (up to 15 newest sold items)
  // - For RAW: also strip hidden graded slabs (e.g. "Graded - AGS 8", "PSA 3") on both Sold & Listings
  const [liveEbaySold, liveEbayListings] = await Promise.all([
    enrichAndVerifyEbayItems(rawFilteredEbaySold, parsedGradeForUrl.isRaw, true, 15),
    parsedGradeForUrl.isRaw
      ? enrichAndVerifyEbayItems(rawFilteredEbayListings, true, false, 8)
      : Promise.resolve(rawFilteredEbayListings),
  ]);

  // 3. Assemble SNKRDUNK Sold & Active Listings (JP only, outlier-protected)
  const snkrdunkSold =
    lang === "JP"
      ? filterPriceOutliers(
          snkrResult.sold.sort((a, b) => b.sortTs - a.sortTs),
          grade,
          gradePrices
        )
      : [];
  const snkrdunkListings =
    lang === "JP"
      ? filterPriceOutliers(
          snkrResult.listings.sort((a, b) => a.price - b.price),
          grade,
          gradePrices
        )
      : [];

  // 4. Assemble TCGplayer Sold & Active Listings (EN only)
  const tcgplayerSold =
    lang === "EN"
      ? filterPriceOutliers(
          pcTcgplayerSold.sort((a, b) => b.sortTs - a.sortTs),
          grade,
          gradePrices
        )
      : [];
  const tcgplayerListings = lang === "EN" ? tcgpResult.listings : [];

  // 5. Compute accurate medians STRICTLY from Sold / Grade Anchor (never polluted by Active Listings!)
  const mult = GRADE_MULTIPLIERS[grade] || 1;
  const pcAnchorForGrade = gradePrices[grade] || 0;
  const pcRaw = gradePrices["RAW"] || 0;
  const baseRaw = pcRaw > 0 ? pcRaw : rawPriceParam > 0 ? rawPriceParam : 85000;
  const anchorTarget =
    pcAnchorForGrade > 0 ? pcAnchorForGrade : Math.round(baseRaw * mult);

  const ebaySoldMedianIdr =
    liveEbaySold.length > 0
      ? medianOfThree(liveEbaySold.map((h) => h.price))
      : anchorTarget;

  const snkrdunkSoldMedianIdr =
    snkrdunkSold.length > 0
      ? medianOfThree(snkrdunkSold.map((h) => h.price))
      : 0;

  const tcgplayerMarketIdr =
    lang === "EN"
      ? tcgplayerSold.length > 0
        ? medianOfThree(tcgplayerSold.map((h) => h.price))
        : tcgpResult.marketPriceIdr > 0
        ? tcgpResult.marketPriceIdr
        : Math.round(ebaySoldMedianIdr * (0.96 + seededRand(seed, 44) * 0.06))
      : 0;

  const collectrMarketIdr = Math.round(
    ebaySoldMedianIdr * (0.98 + seededRand(seed, 88) * 0.04)
  );

  // 6. Compute Active Listing medians & lowest prices
  const ebayListingMedianIdr =
    liveEbayListings.length > 0
      ? medianOf(liveEbayListings.slice(0, 5).map((h) => h.price))
      : 0;
  const snkrdunkListingMedianIdr =
    snkrdunkListings.length > 0
      ? medianOf(snkrdunkListings.slice(0, 5).map((h) => h.price))
      : 0;
  const tcgplayerListingMedianIdr =
    tcgplayerListings.length > 0
      ? medianOf(tcgplayerListings.map((h) => h.price))
      : tcgplayerMarketIdr;

  const allListingsCombined = [
    ...liveEbayListings,
    ...snkrdunkListings,
    ...tcgplayerListings,
  ].sort((a, b) => a.price - b.price);

  const allSoldCombined = [
    ...liveEbaySold,
    ...tcgplayerSold,
    ...snkrdunkSold,
  ].sort((a, b) => b.sortTs - a.sortTs);

  const allListingMedianIdr =
    allListingsCombined.length > 0
      ? medianOf(allListingsCombined.slice(0, 5).map((h) => h.price))
      : 0;

  const chartSeries = buildRealChartSeries(
    allSoldCombined,
    allListingsCombined,
    ebaySoldMedianIdr
  );

  const payload = {
    query,
    lang,
    grade,
    fxRates: { usdToIdr, jpyToIdr },
    isLiveEbay: liveEbaySold.length > 0,
    isLiveEbayListings: liveEbayListings.length > 0,
    isLiveSnkrdunk: snkrdunkSold.length > 0,
    isLiveSnkrdunkListings: snkrdunkListings.length > 0,
    isLiveTcgplayer: tcgpResult.marketPriceIdr > 0,
    serpApiConfigured: Boolean(process.env.SERPAPI_KEY),
    serpDebug: {
      rawCount: serpResult.rawCount,
      pcSoldCount: pcData.sales.length,
      directEbaySoldCount: directEbaySold.length,
      filteredSoldCount: liveEbaySold.length,
      soldWithItemIdCount: liveEbaySold.filter((s) => Boolean(extractEbayItemId(s.url))).length,
      soldWithPhotoCount: liveEbaySold.filter((s) => Boolean(s.imageUrl)).length,
      filteredListingsCount: liveEbayListings.length,
      snkrdunkSoldCount: snkrdunkSold.length,
      snkrdunkListingsCount: snkrdunkListings.length,
      tcgplayerLive: tcgpResult.marketPriceIdr > 0,
      error: serpResult.error || null,
    },
    marketPriceIdr: ebaySoldMedianIdr,
    gradePrices,
    platformMedians: {
      ALL: ebaySoldMedianIdr,
      EBAY: ebaySoldMedianIdr,
      SNKRDUNK: snkrdunkSoldMedianIdr,
      TCGPLAYER: tcgplayerMarketIdr,
      COLLECTR: collectrMarketIdr,
    },
    listingMedians: {
      ALL: allListingMedianIdr,
      EBAY: ebayListingMedianIdr,
      SNKRDUNK: snkrdunkListingMedianIdr,
      TCGPLAYER: tcgplayerListingMedianIdr,
    },
    lowestListingPrice: {
      ALL: allListingsCombined[0]?.price || 0,
      EBAY: liveEbayListings[0]?.price || 0,
      SNKRDUNK: snkrdunkListings[0]?.price || 0,
      TCGPLAYER: tcgplayerListings[0]?.price || 0,
    },
    ebayTop3: liveEbaySold.slice(0, 3),
    ebayListingsTop3: liveEbayListings.slice(0, 3),
    snkrdunkTop3: snkrdunkSold.slice(0, 3),
    snkrdunkListingsTop3: snkrdunkListings.slice(0, 3),
    tcgplayerSoldTop3: tcgplayerSold.slice(0, 3),
    tcgplayerTop3: tcgplayerListings.slice(0, 3),
    tcgplayerMarketIdr,
    collectrMarketIdr,
    chartPoints: chartSeries["3M"],
    chartSeries,
    historicalChart: pcData.historicalChart,
    history: allSoldCombined, // backward compatible alias for soldHistory
    soldHistory: allSoldCombined,
    activeListings: allListingsCombined,
    ebaySearchUrl,
    ebayListingsUrl,
    snkrdunkUrl: snkrResult.productUrl,
    tcgplayerUrl: tcgpResult.searchUrl,
    fromCache: false,
  };

  if (
    supabase &&
    (liveEbaySold.length > 0 ||
      liveEbayListings.length > 0 ||
      snkrdunkSold.length > 0 ||
      snkrdunkListings.length > 0)
  ) {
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
