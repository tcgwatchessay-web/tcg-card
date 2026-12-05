import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { detectCardLanguage, hasJapaneseChars } from "@/lib/card-lang";

export const dynamic = "force-dynamic";

const USD_TO_IDR = 16200;

export interface CatalogCard {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  tcg: "Pokémon" | "One Piece" | "Yu-Gi-Oh!";
  language: "EN" | "JP";
  lang: "EN" | "JP";
  set_name: string;
  set: string;
  card_number: string;
  number: string;
  rarity?: string;
  image_url: string;
  imageUrl: string;
  market_price_usd: number;
  rawPrice: number;
  source?: string;
  tcgcsv_category_id?: number;
}

// Comprehensive EN -> JP dictionary for Pokémon & Trainers
const EN_TO_JP_POKEMON: Record<string, string> = {
  pikachu: "ピカチュウ",
  charizard: "リザードン",
  charmander: "ヒトカゲ",
  charmeleon: "リザード",
  bulbasaur: "フシギダネ",
  ivysaur: "フシギソウ",
  venusaur: "フシギバナ",
  squirtle: "ゼニガメ",
  wartortle: "カメール",
  blastoise: "カメックス",
  psyduck: "コダック",
  golduck: "ゴルダック",
  gengar: "ゲンガー",
  haunter: "ゴースト",
  gastly: "ゴース",
  mew: "ミュウ",
  mewtwo: "ミュウツー",
  eevee: "イーブイ",
  umbreon: "ブラッキー",
  espeon: "エーフィ",
  sylveon: "ニンフィア",
  leafeon: "リーフィア",
  glaceon: "グレイシア",
  vaporeon: "シャワーズ",
  jolteon: "サンダース",
  flareon: "ブースター",
  rayquaza: "レックウザ",
  lugia: "ルギア",
  "ho-oh": "ホウオウ",
  giratina: "ギラティナ",
  dragonite: "カイリュー",
  gyarados: "ギャラドス",
  magikarp: "コイキング",
  snorlax: "カビゴン",
  lucario: "ルカリオ",
  greninja: "ゲッコウガ",
  gardevoir: "サーナイト",
  mimikyu: "ミミッキュ",
  alakazam: "フーディン",
  machamp: "カイリキー",
  arcanine: "ウインディ",
  zapdos: "サンダー",
  articuno: "フリーザー",
  moltres: "ファイヤー",
  suicune: "スイクン",
  entei: "エンテイ",
  raikou: "ライコウ",
  celebi: "セレビィ",
  tyranitar: "バンギラス",
  latias: "ラティアス",
  latios: "ラティオス",
  kyogre: "カイオーガ",
  groudon: "グラードン",
  deoxys: "デオキシス",
  dialga: "ディアルガ",
  palkia: "パルキア",
  arceus: "アルセウス",
  darkrai: "ダークライ",
  zekrom: "ゼクロム",
  reshiram: "レシラム",
  garchomp: "ガブリアス",
  blaziken: "バシャーモ",
  sceptile: "ジュカイン",
  swampert: "ラグラージ",
  jigglypuff: "プリン",
  meowth: "ニャース",
  slowpoke: "ヤドン",
  slowbro: "ヤドラン",
  lapras: "ラプラス",
  ditto: "メタモン",
  aerodactyl: "プテラ",
  scizor: "ハッサム",
  scyther: "ストライク",
  metagross: "メタグロス",
  salamence: "ボーマンダ",
  zoroark: "ゾロアーク",
  hydreigon: "サザンドラ",
  miraidon: "ミライドン",
  koraidon: "コライドン",
  ceruledge: "ソウブレイズ",
  ogerpon: "オーガポン",
  terapagos: "テラパゴス",
  roaringmoon: "トドロクツキ",
  "roaring moon": "トドロクツキ",
  "iron valiant": "テツノブジン",
  "iron hands": "テツノカイナ",
  "flutter mane": "ハバタクカミ",
  "chien-pao": "パオジアン",
  "chi-yu": "イーユイ",
  "ting-lu": "ディンルー",
  "wo-chien": "チオンジェン",
  dragapult: "ドラパルト",
  kingdra: "キングドラ",
  umbreonex: "ブラッキーex",
  lillie: "リーリエ",
  iono: "ナンジャモ",
  cynthia: "シロナ",
  marnie: "マリィ",
  erika: "エリカ",
  misty: "カスミ",
  sabrina: "ナツメ",
  red: "レッド",
  blue: "グリーン",
  giovanni: "サカキ",
  acerola: "アセロラ",
  rosa: "メイ",
  serena: "セレナ",
  irida: "カイ",
  adaman: "セキ",
  perrin: "サザレ",
  carmine: "ゼイユ",
  kieran: "スグリ",
};

const MODIFIER_WORDS = new Set([
  "mega",
  "dark",
  "light",
  "shining",
  "radiant",
  "alolan",
  "galarian",
  "hisuian",
  "paldean",
  "ex",
  "gx",
  "v",
  "vmax",
  "vstar",
  "prime",
  "break",
  "tag",
  "team",
  "star",
  "lv",
  "lvx",
  "delta",
  "species",
]);

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function normalizeText(str: string): string {
  return (str || "").toLowerCase().trim();
}

function normalizeGameParam(raw: string): "all" | "pokemon" | "onepiece" | "yugioh" {
  const g = normalizeText(raw).replace(/[^a-z]/g, "");
  if (g.includes("onepiece")) return "onepiece";
  if (g.includes("yugioh")) return "yugioh";
  if (g.includes("pokemon")) return "pokemon";
  return "all";
}

function gameToTcgLabel(game: "pokemon" | "onepiece" | "yugioh"): "Pokémon" | "One Piece" | "Yu-Gi-Oh!" {
  if (game === "onepiece") return "One Piece";
  if (game === "yugioh") return "Yu-Gi-Oh!";
  return "Pokémon";
}

function looksLikeJapanese(str: string): boolean {
  return hasJapaneseChars(str);
}

function upgradeImageUrl(rawUrl: string): string {
  const url = (rawUrl || "").trim();
  if (!url) return "";
  if (url.includes("assets.tcgdex.net")) {
    if (url.endsWith("/low.webp") || url.endsWith("/low.png")) {
      return url.replace(/\/low\.(webp|png)$/i, "/high.webp");
    }
    if (!/\.(webp|png|jpg|jpeg)$/i.test(url)) {
      return `${url.replace(/\/$/, "")}/high.webp`;
    }
  }
  if (url.includes("images.pokemontcg.io") && url.endsWith(".png") && !url.endsWith("_hires.png")) {
    return url.replace(/\.png$/i, "_hires.png");
  }
  return url;
}

async function resolveJapanesePokemonName(rawQuery: string): Promise<string | null> {
  const cleanedTokens = normalizeText(rawQuery)
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9-]/g, ""))
    .filter((t) => t && !/^[0-9]+(\/[0-9]+)?$/.test(t));

  if (cleanedTokens.length === 0) return null;

  // 1. Check multi-word match first (e.g., "roaring moon", "iron valiant")
  const joinedFull = cleanedTokens.join(" ");
  if (EN_TO_JP_POKEMON[joinedFull]) {
    return EN_TO_JP_POKEMON[joinedFull];
  }

  // 2. Strip modifier words ("mega", "ex", "vmax", "vstar", etc.) to find core species/trainer name
  const coreTokens = cleanedTokens.filter((t) => !MODIFIER_WORDS.has(t));
  const candidate = coreTokens[0] || cleanedTokens[0];

  if (EN_TO_JP_POKEMON[candidate]) {
    return EN_TO_JP_POKEMON[candidate];
  }

  // 3. Dynamic fallback via PokéAPI for any other Pokémon species
  if (candidate.length >= 3) {
    try {
      const res = await fetch(
        `https://pokeapi.co/api/v2/pokemon-species/${encodeURIComponent(candidate)}`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (res.ok) {
        const data = await res.json();
        const jpEntry = Array.isArray(data?.names)
          ? data.names.find(
              (n: { language?: { name?: string }; name?: string }) =>
                n?.language?.name === "ja-Hrkt" || n?.language?.name === "ja"
            )
          : null;
        if (jpEntry?.name) return String(jpEntry.name);
      }
    } catch {
      // ignore timeout
    }
  }
  return null;
}

function makeCard(params: {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  language: "EN" | "JP";
  set_name: string;
  card_number: string;
  rarity?: string;
  image_url: string;
  market_price_usd: number;
  raw_price_idr?: number;
  source?: string;
  tcgcsv_category_id?: number;
}): CatalogCard {
  const usd = Number((params.market_price_usd || 0).toFixed(2));
  const idr =
    params.raw_price_idr && params.raw_price_idr > 0
      ? Math.round(params.raw_price_idr)
      : Math.round(usd * USD_TO_IDR);
  const hdImage = upgradeImageUrl(params.image_url);

  return {
    id: params.id,
    name: params.name,
    game: params.game,
    tcg: gameToTcgLabel(params.game),
    language: params.language,
    lang: params.language,
    set_name: params.set_name || "Unknown Set",
    set: params.set_name || "Unknown Set",
    card_number: params.card_number || "",
    number: params.card_number || "",
    rarity: params.rarity || "",
    image_url: hdImage,
    imageUrl: hdImage,
    market_price_usd: usd,
    rawPrice: idr,
    source: params.source,
    ...(params.tcgcsv_category_id ? { tcgcsv_category_id: params.tcgcsv_category_id } : {}),
  };
}

function matchesAllTokens(card: CatalogCard, tokens: string[]): boolean {
  const haystack = normalizeText(
    `${card.name} ${card.set_name} ${card.card_number} ${card.game} ${card.tcg} ${card.language}`
  );
  const compactNumber = normalizeText(card.card_number).replace(/[^a-z0-9]/g, "");
  return tokens.every((t) => {
    if (haystack.includes(t)) return true;
    const cleanT = t.replace(/[^a-z0-9]/g, "");
    if (cleanT && compactNumber.includes(cleanT)) return true;
    return false;
  });
}

async function searchSupabase(
  q: string,
  game: string,
  lang: string,
  jpTranslatedName: string | null
): Promise<CatalogCard[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  try {
    const tokens = normalizeText(q)
      .split(/\s+/)
      .filter((t) => t.length > 0);
    if (tokens.length === 0) return [];

    // Choose the most informative token for the initial SQL ILIKE filter (prefer non-modifier / longest token)
    const primaryToken =
      tokens.find((t) => !MODIFIER_WORDS.has(t) && t.length >= 2) || tokens[0];
    const primary = primaryToken.replace(/[%_,()]/g, "");

    const orClauses: string[] = [];
    if (primary) {
      orClauses.push(
        `name.ilike.%${primary}%`,
        `set_name.ilike.%${primary}%`,
        `card_number.ilike.%${primary}%`
      );
    }
    if (jpTranslatedName) {
      orClauses.push(`name.ilike.%${jpTranslatedName}%`);
    }

    const buildQuery = (categoryMode: "all" | "jp85" | "non_jp85", limitCount: number) => {
      let query = supabase.from("catalog_cards").select("*").limit(limitCount);
      if (game && game !== "all") {
        // Match DB values like "ONE_PIECE", "POKEMON", "YUGIOH" accurately
        const dbGamePattern =
          game === "onepiece"
            ? "%one%piece%"
            : game === "yugioh"
            ? "%yu%gi%oh%"
            : `%${game}%`;
        query = query.ilike("game", dbGamePattern);
      }
      if (categoryMode === "jp85") {
        query = query.eq("tcgcsv_category_id", 85);
      } else if (categoryMode === "non_jp85") {
        query = query.neq("tcgcsv_category_id", 85);
      }
      if (orClauses.length > 0) {
        query = query.or(orClauses.join(","));
      }
      return query;
    };

    const queries: ReturnType<typeof buildQuery>[] = [];
    const wantPokemon = !game || game === "all" || game === "pokemon";

    if (lang === "jp") {
      if (wantPokemon) {
        queries.push(buildQuery("jp85", 200));
      }
      // Also query general rows in case there are JP cards outside category 85 (e.g. One Piece/YGO JP or custom rows)
      queries.push(buildQuery("all", 120));
    } else if (lang === "en") {
      queries.push(buildQuery(wantPokemon ? "non_jp85" : "all", 200));
    } else {
      // lang === "all": run both non-JP and JP(85) so JP cards are never drowned out by 200 EN rows
      queries.push(buildQuery("non_jp85", 160));
      if (wantPokemon) {
        queries.push(buildQuery("jp85", 160));
      }
    }

    const queryResults = await Promise.allSettled(queries);
    const allRows: Record<string, unknown>[] = [];
    const seenRowIds = new Set<string>();

    for (const qr of queryResults) {
      if (qr.status !== "fulfilled" || qr.value.error || !Array.isArray(qr.value.data)) continue;
      for (const row of qr.value.data as Record<string, unknown>[]) {
        const key = String(
          row.id || `${row.tcgcsv_category_id || ""}-${row.tcgcsv_product_id || ""}-${row.name || ""}`
        );
        if (seenRowIds.has(key)) continue;
        seenRowIds.add(key);
        allRows.push(row);
      }
    }

    if (allRows.length === 0) return [];

    const mapped: CatalogCard[] = allRows.map((row: Record<string, unknown>) => {
      const rawGame = normalizeText(String(row.game || row.tcg || "pokemon"));
      const normalizedGame: "pokemon" | "onepiece" | "yugioh" =
        rawGame.includes("one")
          ? "onepiece"
          : rawGame.includes("yu")
          ? "yugioh"
          : "pokemon";

      const rawName = String(row.name || "");
      const rawSet = String(row.set_name || row.set || "");
      const catId = Number(row.tcgcsv_category_id || 0);
      let detectedLang = detectCardLanguage({
        lang: row.lang,
        language: row.language,
        name: rawName,
        set_name: rawSet,
        card_number: row.card_number || row.number,
        id: row.id,
        image_url: row.image_url || row.imageUrl,
        tcgcsv_category_id: catId,
      });

      // One Piece (cat 68) and Yu-Gi-Oh! (cat 2) share one TCGCSV catalog without a separate JP category ID;
      // when user explicitly filters Japanese (JP), expose their JP/OCG edition so they appear & price via JP markets
      let finalSet = rawSet || "Unknown Set";
      let finalId = String(row.id || `${normalizedGame}-${catId || "db"}-${rawName}-${row.card_number}`);
      if (lang === "jp" && (normalizedGame === "onepiece" || normalizedGame === "yugioh") && detectedLang !== "JP") {
        detectedLang = "JP";
        const suffix = normalizedGame === "yugioh" ? " (OCG JP)" : " (JP)";
        if (!/\(jp\)|\(ocg jp\)/i.test(finalSet)) {
          finalSet = `${finalSet}${suffix}`;
        }
        finalId = `${finalId}-jp`;
      }

      const priceIdr = Number(row.market_price_idr || row.raw_price || row.rawPrice || 0);
      const priceUsd =
        Number(row.market_price_usd) ||
        (priceIdr > 0 ? priceIdr / USD_TO_IDR : 0) ||
        0;

      return makeCard({
        id: finalId,
        name: rawName,
        game: normalizedGame,
        language: detectedLang,
        set_name: finalSet,
        card_number: String(row.card_number || row.number || ""),
        rarity: String(row.rarity || ""),
        image_url: String(row.image_url || row.imageUrl || ""),
        market_price_usd: priceUsd,
        raw_price_idr: priceIdr,
        source: "supabase",
        tcgcsv_category_id: catId || undefined,
      });
    });

    return mapped.filter((c) => {
      if (game && game !== "all" && c.game !== game) return false;
      if (lang && lang !== "all" && c.language !== lang.toUpperCase()) return false;
      if (jpTranslatedName && c.name.includes(jpTranslatedName)) return true;
      return matchesAllTokens(c, tokens);
    });
  } catch {
    return [];
  }
}

async function searchTCGdex(
  q: string,
  langCode: "en" | "ja",
  jpTranslatedName: string | null
): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const isNumberQuery = /^[0-9]+(\/[0-9]+)?$/.test(trimmed);
    const localNum = trimmed.split("/")[0].replace(/^0+/, "") || trimmed;

    const endpoints: string[] = [];
    if (isNumberQuery) {
      endpoints.push(
        `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(trimmed)}`,
        `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(localNum)}`
      );
      if (localNum.length < 3) {
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(localNum.padStart(3, "0"))}`
        );
      }
    } else {
      const tokens = trimmed.split(/\s+/);
      const namePart = tokens.filter((t) => !/^[0-9]+(\/[0-9]+)?$/.test(t)).join(" ");
      const numPart = tokens.find((t) => /^[0-9]+(\/[0-9]+)?$/.test(t));

      if (langCode === "ja") {
        const jaName = looksLikeJapanese(namePart) ? namePart : jpTranslatedName;
        if (jaName) {
          endpoints.push(
            `https://api.tcgdex.net/v2/ja/cards?name=${encodeURIComponent(jaName)}`
          );
        }
      } else if (namePart) {
        endpoints.push(
          `https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(namePart)}`
        );
      }

      if (numPart) {
        const cleanNum = numPart.split("/")[0];
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(cleanNum)}`
        );
      }
    }

    if (endpoints.length === 0) return [];

    const responses = await Promise.allSettled(
      endpoints.map((url) =>
        fetch(url, {
          headers: { "User-Agent": "TCGVault/3.1" },
          signal: AbortSignal.timeout(6500),
        }).then((r) => (r.ok ? r.json() : []))
      )
    );

    const seen = new Set<string>();
    const results: CatalogCard[] = [];

    for (const res of responses) {
      if (res.status !== "fulfilled" || !Array.isArray(res.value)) continue;
      for (const item of res.value.slice(0, 100)) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);

        const setPrefix = String(item.id).split("-")[0] || "Pokémon";
        const imageBase = item.image ? `${item.image}/high.webp` : "";

        results.push(
          makeCard({
            id: `tcgdex-${langCode}-${item.id}`,
            name: String(item.name || "Unknown Card"),
            game: "pokemon",
            language: langCode === "ja" ? "JP" : "EN",
            set_name:
              langCode === "ja"
                ? `${setPrefix.toUpperCase()} (JP)`
                : setPrefix.toUpperCase(),
            card_number: String(item.localId || ""),
            image_url: imageBase,
            market_price_usd: 0,
            source: `tcgdex-${langCode}`,
          })
        );
      }
    }

    // If user typed modifier like "ex", "vmax", "vstar", prioritize matching suffix
    const lowerQ = normalizeText(trimmed);
    const suffixMatch = lowerQ.match(/\b(ex|gx|vmax|vstar|v)\b/);
    if (suffixMatch) {
      const sfx = suffixMatch[1];
      const withSuffix = results.filter((c) =>
        normalizeText(c.name).includes(sfx)
      );
      if (withSuffix.length > 0) {
        return withSuffix;
      }
    }

    const numToken = trimmed.split(/\s+/).find((t) => /^[0-9]+(\/[0-9]+)?$/.test(t));
    if (numToken) {
      const numClean = numToken.split("/")[0].replace(/^0+/, "");
      const numFiltered = results.filter((c) => {
        const cn = c.card_number.split("/")[0].replace(/^0+/, "");
        return cn === numClean || c.card_number.includes(numToken);
      });
      if (numFiltered.length > 0) return numFiltered;
    }

    return results;
  } catch {
    return [];
  }
}

async function searchPokemonTCGEn(q: string): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const isNumberOnly = /^[0-9]+(\/[0-9]+)?$/.test(trimmed);
    const numOnly = trimmed.split("/")[0];

    let lucene = "";
    if (isNumberOnly) {
      lucene = `number:${numOnly} OR number:${numOnly.replace(/^0+/, "")}`;
    } else {
      const tokens = trimmed.split(/\s+/);
      const numToken = tokens.find((t) => /^[0-9]+(\/[0-9]+)?$/.test(t));
      const nameTokens = tokens.filter((t) => !/^[0-9]+(\/[0-9]+)?$/.test(t));
      const parts: string[] = [];
      if (nameTokens.length > 0) {
        const joined = nameTokens.join(" ");
        parts.push(
          nameTokens.length === 1
            ? `name:*${joined}*`
            : `name:"${joined}"`
        );
      }
      if (numToken) {
        parts.push(`number:${numToken.split("/")[0]}`);
      }
      lucene = parts.join(" ");
    }

    if (!lucene) return [];

    const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(
      lucene
    )}&pageSize=60&orderBy=-set.releaseDate`;

    const headers: Record<string, string> = { "User-Agent": "TCGVault/3.1" };
    if (process.env.POKEMONTCG_API_KEY) {
      headers["X-Api-Key"] = process.env.POKEMONTCG_API_KEY;
    }

    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(8500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    return list.map((c: Record<string, unknown>) => {
      const setObj = (c.set as Record<string, unknown>) || {};
      const images = (c.images as Record<string, string>) || {};
      const tcgp = (c.tcgplayer as Record<string, unknown>) || {};
      const prices = (tcgp.prices as Record<string, Record<string, number>>) || {};
      const firstPriceBucket =
        prices.holofoil ||
        prices.reverseHolofoil ||
        prices.normal ||
        Object.values(prices)[0];

      const cm = (c.cardmarket as Record<string, unknown>) || {};
      const cmPrices = (cm.prices as Record<string, number>) || {};

      const market =
        firstPriceBucket?.market ||
        firstPriceBucket?.mid ||
        firstPriceBucket?.low ||
        cmPrices.trendPrice ||
        cmPrices.averageSellPrice ||
        0;

      const total = setObj.printedTotal ? `/${setObj.printedTotal}` : "";
      return makeCard({
        id: `ptcg-${String(c.id)}`,
        name: String(c.name || ""),
        game: "pokemon",
        language: "EN",
        set_name: String(setObj.name || "Pokémon"),
        card_number: `${String(c.number || "")}${total}`,
        rarity: String(c.rarity || ""),
        image_url: images.large || images.small || "",
        market_price_usd: Number(market || 0),
        source: "pokemontcg",
      });
    });
  } catch {
    return [];
  }
}

let onePieceCache: { data: Record<string, unknown>[]; fetchedAt: number } | null = null;
const ONEPIECE_CACHE_TTL_MS = 15 * 60 * 1000;

async function getOnePieceCatalog(): Promise<Record<string, unknown>[]> {
  if (onePieceCache && Date.now() - onePieceCache.fetchedAt < ONEPIECE_CACHE_TTL_MS) {
    return onePieceCache.data;
  }
  const endpoints = [
    "https://optcgapi.com/api/allSetCards/",
    "https://optcgapi.com/api/allSTCards/",
    "https://optcgapi.com/api/allPromos/",
  ];
  const results = await Promise.allSettled(
    endpoints.map((ep) =>
      fetch(ep, {
        headers: { "User-Agent": "TCGVault/3.1" },
        signal: AbortSignal.timeout(6500),
      }).then((r) => (r.ok ? r.json() : []))
    )
  );
  const combined: Record<string, unknown>[] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      combined.push(...(r.value as Record<string, unknown>[]));
    }
  }
  if (combined.length > 0) {
    onePieceCache = { data: combined, fetchedAt: Date.now() };
  }
  return combined;
}

async function searchOnePiece(
  q: string,
  targetLang: "EN" | "JP" = "EN"
): Promise<CatalogCard[]> {
  if (q.trim().length < 2) return [];
  try {
    const list = await getOnePieceCatalog();
    if (!Array.isArray(list) || list.length === 0) return [];

    const tokens = normalizeText(q).split(/\s+/).filter(Boolean);
    const matched: CatalogCard[] = [];

    for (const item of list) {
      const baseSet = String(item.set_name || item.set_id || "One Piece");
      const setLabel =
        targetLang === "JP" && !/\(jp\)/i.test(baseSet)
          ? `${baseSet} (JP)`
          : baseSet;
      const card = makeCard({
        id: `op-${targetLang.toLowerCase()}-${item.card_set_id || item.card_image_id || Math.random()}`,
        name: String(item.card_name || ""),
        game: "onepiece",
        language: targetLang,
        set_name: setLabel,
        card_number: String(item.card_set_id || ""),
        rarity: String(item.rarity || ""),
        image_url: String(item.card_image || ""),
        market_price_usd: Number(item.market_price || 0),
        source: targetLang === "JP" ? "optcgapi-jp" : "optcgapi",
      });
      if (matchesAllTokens(card, tokens)) {
        matched.push(card);
        if (matched.length >= 80) break;
      }
    }
    return matched;
  } catch {
    return [];
  }
}

async function searchYugioh(
  q: string,
  targetLang: "EN" | "JP" = "EN"
): Promise<CatalogCard[]> {
  if (q.trim().length < 2) return [];
  try {
    const trimmed = q.trim();
    const isCode = /^[A-Za-z0-9]+-[A-Za-z0-9]+$/.test(trimmed);
    const url = isCode
      ? `https://db.ygoprodeck.com/api/v7/cardinfo.php?cardset=${encodeURIComponent(trimmed)}`
      : `https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${encodeURIComponent(trimmed)}&num=60&offset=0`;

    const res = await fetch(url, {
      headers: { "User-Agent": "TCGVault/3.1" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    return list.slice(0, 60).map((c: Record<string, unknown>) => {
      const sets = Array.isArray(c.card_sets) ? c.card_sets : [];
      const firstSet = (sets[0] as Record<string, string>) || {};
      const imgs = Array.isArray(c.card_images) ? c.card_images : [];
      const firstImg = (imgs[0] as Record<string, string>) || {};
      const prices = Array.isArray(c.card_prices) ? c.card_prices : [];
      const firstPrice = (prices[0] as Record<string, string>) || {};
      const market =
        Number(firstPrice.tcgplayer_price) ||
        Number(firstPrice.ebay_price) ||
        0;

      const baseSet = firstSet.set_name || "Yu-Gi-Oh!";
      const setLabel =
        targetLang === "JP" && !/\(ocg jp\)|\(jp\)/i.test(baseSet)
          ? `${baseSet} (OCG JP)`
          : baseSet;

      return makeCard({
        id: `ygo-${targetLang.toLowerCase()}-${String(c.id)}`,
        name: String(c.name || ""),
        game: "yugioh",
        language: targetLang,
        set_name: setLabel,
        card_number: firstSet.set_code || String(c.id || ""),
        rarity: firstSet.set_rarity || "",
        image_url: firstImg.image_url || firstImg.image_url_small || "",
        market_price_usd: market,
        source: targetLang === "JP" ? "ygoprodeck-jp" : "ygoprodeck",
      });
    });
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const game = normalizeGameParam(searchParams.get("game") || "all");
  const lang = normalizeText(searchParams.get("lang") || "all");

  if (!q) {
    return NextResponse.json({ results: [], total: 0 });
  }

  const wantPokemon = game === "all" || game === "pokemon";
  const wantOnePiece = game === "all" || game === "onepiece";
  const wantYugioh = game === "all" || game === "yugioh";

  const wantEN = lang === "all" || lang === "en";
  const wantJP = lang === "all" || lang === "jp" || looksLikeJapanese(q);

  const jpTranslatedName =
    wantPokemon && wantJP && !looksLikeJapanese(q)
      ? await resolveJapanesePokemonName(q)
      : null;

  const tasks: Promise<CatalogCard[]>[] = [
    searchSupabase(q, game, lang, jpTranslatedName),
  ];

  if (wantPokemon) {
    if (wantEN) {
      tasks.push(searchPokemonTCGEn(q));
      tasks.push(searchTCGdex(q, "en", null));
    }
    if (wantJP) {
      tasks.push(searchTCGdex(q, "ja", jpTranslatedName));
    }
  }
  if (wantOnePiece) {
    if (wantEN) tasks.push(searchOnePiece(q, "EN"));
    if (lang === "jp") tasks.push(searchOnePiece(q, "JP"));
  }
  if (wantYugioh) {
    if (wantEN) tasks.push(searchYugioh(q, "EN"));
    if (lang === "jp") tasks.push(searchYugioh(q, "JP"));
  }

  const settled = await Promise.allSettled(tasks);
  const byKey = new Map<string, CatalogCard>();

  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    for (const card of s.value) {
      if (lang !== "all" && card.language.toLowerCase() !== lang) continue;
      if (game !== "all" && card.game !== game) continue;
      if (lang === "en" && looksLikeJapanese(card.name)) continue;

      const cleanNum = normalizeText(card.card_number).split("/")[0].replace(/^0+/, "");
      const dedupeKey = `${card.game}|${card.language}|${normalizeText(
        card.name
      )}|${cleanNum || normalizeText(card.card_number)}|${normalizeText(
        card.set_name
      )}`;

      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, card);
      } else {
        if ((card.rawPrice || 0) > (existing.rawPrice || 0)) {
          byKey.set(dedupeKey, {
            ...card,
            image_url: card.image_url || existing.image_url,
            imageUrl: card.imageUrl || existing.imageUrl,
          });
        } else if (!existing.imageUrl && card.imageUrl) {
          byKey.set(dedupeKey, {
            ...existing,
            image_url: card.image_url,
            imageUrl: card.imageUrl,
          });
        }
      }
    }
  }

  const combined = Array.from(byKey.values());
  const qLower = normalizeText(q);
  const escapedQ = qLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Word-start boundary regex: matches "Monkey.D.Luffy" for "luffy", but NOT "Fluffy Berry"!
  const wordStartRx = escapedQ ? new RegExp(`(?:^|[\\s.\\-/(#])${escapedQ}`, "i") : null;

  const isWordMatch = (c: CatalogCard) => {
    if (!wordStartRx) return true;
    return (
      wordStartRx.test(c.name) ||
      wordStartRx.test(c.card_number) ||
      wordStartRx.test(c.set_name) ||
      (jpTranslatedName ? c.name.includes(jpTranslatedName) : false)
    );
  };

  // If we have genuine word-boundary matches (e.g. "Monkey.D.Luffy"), exclude mid-word accidents (e.g. "Fluffy Berry")
  const wordMatches = combined.filter(isWordMatch);
  const finalList = wordMatches.length > 0 ? wordMatches : combined;

  finalList.sort((a, b) => {
    const aWord = isWordMatch(a) ? 1 : 0;
    const bWord = isWordMatch(b) ? 1 : 0;
    if (aWord !== bWord) return bWord - aWord;

    const aExact =
      normalizeText(a.name).startsWith(qLower) ||
      normalizeText(a.card_number).includes(qLower)
        ? 1
        : 0;
    const bExact =
      normalizeText(b.name).startsWith(qLower) ||
      normalizeText(b.card_number).includes(qLower)
        ? 1
        : 0;
    if (aExact !== bExact) return bExact - aExact;

    const aHasPrice = a.rawPrice > 0 ? 1 : 0;
    const bHasPrice = b.rawPrice > 0 ? 1 : 0;
    if (aHasPrice !== bHasPrice) return bHasPrice - aHasPrice;

    const aHasImg = a.image_url ? 1 : 0;
    const bHasImg = b.image_url ? 1 : 0;
    if (aHasImg !== bHasImg) return bHasImg - aHasImg;

    return (b.rawPrice || 0) - (a.rawPrice || 0);
  });

  const sliced = finalList.slice(0, 200);
  return NextResponse.json({
    results: sliced,
    total: finalList.length,
  });
}
